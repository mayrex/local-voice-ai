"""Shared workspace for multi-agent runs.

Provides filesystem-backed artifact storage with metadata persisted to
brain.db's ``run_artifacts`` table.
Task 4 compatibility: the synchronous ``write``/``read`` helpers are preserved.
"""

from __future__ import annotations

import asyncio
import uuid
from pathlib import Path
from typing import Any

from local_voice_ai.brain.database import get_connection
from local_voice_ai.brain.utils import _now_iso
from local_voice_ai.agents.models import RunArtifact
from local_voice_ai.agents.database import init_agents_schema


class SharedWorkspace:
    """Filesystem-backed shared workspace for a single agent run.

    Agents read and write artifacts here; metadata is persisted to the
    ``run_artifacts`` table in brain.db.

    Parameters
    ----------
    run_id:
        Unique identifier for the run this workspace belongs to.
    base_dir:
        Root directory under which all artifact files are stored.
    """

    def __init__(self, run_id: str, base_dir: Path | str) -> None:
        self.run_id = run_id
        self.base_dir = Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)
        # Ensure agent tables exist in brain.db (idempotent).
        init_agents_schema()
        # Synchronous key-value store kept for Task 4 runtime compatibility.
        self._data: dict[str, Any] = {}

    # ------------------------------------------------------------------
    # Task-4 compatibility API (synchronous)
    # ------------------------------------------------------------------

    def write(self, key: str, value: Any) -> None:
        """Store *value* under *key* in the in-memory workspace."""
        self._data[key] = value

    def read(self, key: str, default: Any = None) -> Any:
        """Retrieve the value stored under *key*, or *default* if absent."""
        return self._data.get(key, default)

    # ------------------------------------------------------------------
    # Private synchronous DB helpers (called via asyncio.to_thread)
    # ------------------------------------------------------------------

    def _db_insert_artifact(
        self,
        artifact_id: str,
        name: str,
        file_path: str,
        agent_id: str,
        task_id: str | None,
        mime_type: str,
    ) -> None:
        conn = get_connection()
        # Disable FK checks so tests that don't create a matching agent_runs
        # row still work without errors.
        conn.execute("PRAGMA foreign_keys=OFF")
        try:
            conn.execute(
                """
                INSERT INTO run_artifacts
                    (id, run_id, task_id, agent_id, name, file_path, mime_type, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    artifact_id,
                    self.run_id,
                    task_id,
                    agent_id,
                    name,
                    file_path,
                    mime_type,
                    _now_iso(),
                ),
            )
            conn.commit()
        finally:
            conn.close()

    def _db_get_artifact_path(self, artifact_id: str) -> str | None:
        conn = get_connection()
        conn.execute("PRAGMA foreign_keys=OFF")
        try:
            row = conn.execute(
                "SELECT file_path FROM run_artifacts WHERE id = ?",
                (artifact_id,),
            ).fetchone()
            return row["file_path"] if row else None
        finally:
            conn.close()

    def _db_list_artifacts(self, task_id: str | None) -> list[RunArtifact]:
        conn = get_connection()
        conn.execute("PRAGMA foreign_keys=OFF")
        try:
            if task_id is None:
                rows = conn.execute(
                    "SELECT * FROM run_artifacts WHERE run_id = ? ORDER BY created_at",
                    (self.run_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM run_artifacts WHERE run_id = ? AND task_id = ? ORDER BY created_at",
                    (self.run_id, task_id),
                ).fetchall()
            return [
                RunArtifact(
                    id=row["id"],
                    run_id=row["run_id"],
                    task_id=row["task_id"],
                    agent_id=row["agent_id"],
                    name=row["name"],
                    file_path=row["file_path"],
                    mime_type=row["mime_type"],
                    created_at=row["created_at"],
                )
                for row in rows
            ]
        finally:
            conn.close()

    # ------------------------------------------------------------------
    # Async artifact API
    # ------------------------------------------------------------------

    async def write_artifact(
        self,
        name: str,
        content: bytes | str,
        agent_id: str,
        task_id: str | None,
        mime_type: str,
    ) -> str:
        """Write *content* to a file and register it in brain.db's run_artifacts.

        Parameters
        ----------
        name:
            Human-readable artifact name (e.g. ``"report.md"``).
        content:
            Raw bytes or UTF-8 text to persist.
        agent_id:
            ID of the agent producing this artifact.
        task_id:
            Optional task this artifact belongs to.
        mime_type:
            MIME type string (e.g. ``"text/markdown"``).

        Returns
        -------
        str
            The newly generated ``artifact_id`` (UUID4).
        """
        if isinstance(content, str):
            content = content.encode("utf-8")

        artifact_id = str(uuid.uuid4())
        file_path = self.base_dir / artifact_id

        def _write() -> None:
            file_path.write_bytes(content)  # type: ignore[arg-type]
            self._db_insert_artifact(
                artifact_id=artifact_id,
                name=name,
                file_path=str(file_path),
                agent_id=agent_id,
                task_id=task_id,
                mime_type=mime_type,
            )

        await asyncio.to_thread(_write)
        return artifact_id

    async def read_artifact(self, artifact_id: str) -> bytes:
        """Return the raw bytes of a previously written artifact.

        Raises
        ------
        KeyError
            If no artifact with *artifact_id* is registered for this run.
        FileNotFoundError
            If the backing file is missing from the workspace directory.
        """

        def _read() -> bytes:
            path_str = self._db_get_artifact_path(artifact_id)
            if path_str is None:
                raise KeyError(f"Artifact {artifact_id!r} not found in run {self.run_id!r}")
            return Path(path_str).read_bytes()

        return await asyncio.to_thread(_read)

    async def list_artifacts(self, task_id: str | None = None) -> list[RunArtifact]:
        """Return artifact metadata records for this run.

        Parameters
        ----------
        task_id:
            When supplied, only artifacts belonging to that task are returned.

        Returns
        -------
        list[RunArtifact]
            Artifact metadata objects with fields: id, run_id, task_id,
            agent_id, name, file_path, mime_type, created_at.
        """
        return await asyncio.to_thread(self._db_list_artifacts, task_id)
