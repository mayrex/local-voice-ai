"""Shared workspace for multi-agent runs.

This module is a forward stub created for Task 4.  Task 5 will replace this
with the full implementation.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any


class SharedWorkspace:
    """Filesystem-backed shared workspace for a single agent run.

    Agents read and write artifacts here; the orchestrator coordinates access.

    Parameters
    ----------
    run_id:
        Unique identifier for the run this workspace belongs to.
    base_dir:
        Root directory under which all artifacts are stored.
    """

    def __init__(self, run_id: str, base_dir: Path | str) -> None:
        self.run_id = run_id
        self.base_dir = Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self._data: dict[str, Any] = {}

    def write(self, key: str, value: Any) -> None:
        """Store *value* under *key* in the in-memory workspace."""
        self._data[key] = value

    def read(self, key: str, default: Any = None) -> Any:
        """Retrieve the value stored under *key*, or *default* if absent."""
        return self._data.get(key, default)
