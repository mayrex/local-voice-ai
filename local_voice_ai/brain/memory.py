"""Memory CRUD operations for the Personal Brain.

All database operations run in asyncio.to_thread() to keep the event loop free.
"""
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime

from .database import get_connection
from .embeddings import blob_to_embedding, embed_text, embedding_to_blob
from .exceptions import MemoryNotFoundError
from . import knowledge_graph as _knowledge_graph
from .models import Memory, MemoryCategory, MemoryCreate, MemoryStatus, MemoryUpdate, MemoryVersion
from .utils import _now_iso

logger = logging.getLogger("brain.memory")


def _row_to_memory(row) -> Memory:
    return Memory(
        id=row["id"],
        title=row["title"],
        content=row["content"],
        category=row["category"],
        tags=json.loads(row["tags"] or "[]"),
        project_id=row["project_id"],
        source=row["source"],
        source_type=row["source_type"],
        reliability=row["reliability"],
        verified=bool(row["verified"]),
        status=row["status"],
        created_at=datetime.fromisoformat(row["created_at"]),
        updated_at=datetime.fromisoformat(row["updated_at"]),
        last_used_at=datetime.fromisoformat(row["last_used_at"]) if row["last_used_at"] else None,
    )


# ---------------------------------------------------------------------------
# Internal sync helpers (run inside to_thread)
# ---------------------------------------------------------------------------


def _create_memory_sync(data: MemoryCreate, embedding: list[float] | None) -> Memory:
    mem_id = str(uuid.uuid4())
    now = _now_iso()
    blob = embedding_to_blob(embedding) if embedding else None
    conn = get_connection()
    try:
        conn.execute(
            """INSERT INTO memories
               (id, title, content, category, tags, project_id, source, source_type,
                reliability, verified, status, embedding, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                mem_id,
                data.title,
                data.content,
                data.category.value,
                json.dumps(data.tags),
                data.project_id,
                data.source,
                data.source_type.value,
                data.reliability,
                int(data.verified),
                MemoryStatus.ACTIVE.value,
                blob,
                now,
                now,
            ),
        )
        # Keep FTS in sync
        conn.execute(
            "INSERT INTO memories_fts(id, title, content, tags) VALUES (?,?,?,?)",
            (mem_id, data.title, data.content, json.dumps(data.tags)),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM memories WHERE id=?", (mem_id,)).fetchone()
        return _row_to_memory(row)
    finally:
        conn.close()


def _get_memory_sync(memory_id: str) -> Memory:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM memories WHERE id=?", (memory_id,)).fetchone()
        if row is None:
            raise MemoryNotFoundError(memory_id)
        return _row_to_memory(row)
    finally:
        conn.close()


def _update_memory_sync(
    memory_id: str, updates: MemoryUpdate, embedding: list[float] | None
) -> Memory:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM memories WHERE id=?", (memory_id,)).fetchone()
        if row is None:
            raise MemoryNotFoundError(memory_id)

        old_title = row["title"]
        old_content = row["content"]

        # Save version if content/title changes
        content_changed = (updates.content is not None and updates.content != old_content) or (
            updates.title is not None and updates.title != old_title
        )
        if content_changed:
            version_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO memory_versions (id, memory_id, title, content, changed_at) VALUES (?,?,?,?,?)",
                (version_id, memory_id, old_title, old_content, _now_iso()),
            )

        fields: list[str] = []
        vals: list = []

        if updates.title is not None:
            fields.append("title=?")
            vals.append(updates.title)
        if updates.content is not None:
            fields.append("content=?")
            vals.append(updates.content)
        if updates.category is not None:
            fields.append("category=?")
            vals.append(updates.category.value)
        if updates.tags is not None:
            fields.append("tags=?")
            vals.append(json.dumps(updates.tags))
        if updates.project_id is not None:
            fields.append("project_id=?")
            vals.append(updates.project_id)
        if updates.source is not None:
            fields.append("source=?")
            vals.append(updates.source)
        if updates.reliability is not None:
            fields.append("reliability=?")
            vals.append(updates.reliability)
        if updates.verified is not None:
            fields.append("verified=?")
            vals.append(int(updates.verified))
        if updates.status is not None:
            fields.append("status=?")
            vals.append(updates.status.value)
        if embedding is not None:
            fields.append("embedding=?")
            vals.append(embedding_to_blob(embedding))

        if fields:
            fields.append("updated_at=?")
            vals.append(_now_iso())
            vals.append(memory_id)
            conn.execute(f"UPDATE memories SET {', '.join(fields)} WHERE id=?", vals)

            # Refresh FTS
            updated_row = conn.execute(
                "SELECT * FROM memories WHERE id=?", (memory_id,)
            ).fetchone()
            conn.execute("DELETE FROM memories_fts WHERE id=?", (memory_id,))
            conn.execute(
                "INSERT INTO memories_fts(id, title, content, tags) VALUES (?,?,?,?)",
                (
                    memory_id,
                    updated_row["title"],
                    updated_row["content"],
                    updated_row["tags"],
                ),
            )

        conn.commit()
        final_row = conn.execute("SELECT * FROM memories WHERE id=?", (memory_id,)).fetchone()
        return _row_to_memory(final_row)
    finally:
        conn.close()


def _delete_memory_sync(memory_id: str) -> None:
    conn = get_connection()
    try:
        row = conn.execute("SELECT id FROM memories WHERE id=?", (memory_id,)).fetchone()
        if row is None:
            raise MemoryNotFoundError(memory_id)
        conn.execute("DELETE FROM memories WHERE id=?", (memory_id,))
        conn.execute("DELETE FROM memories_fts WHERE id=?", (memory_id,))
        conn.commit()
    finally:
        conn.close()


def _list_memories_sync(
    *,
    status: str | None = "active",
    category: str | None = None,
    project_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Memory], int]:
    conn = get_connection()
    try:
        conditions = []
        params: list = []

        if status:
            conditions.append("status=?")
            params.append(status)
        if category:
            conditions.append("category=?")
            params.append(category)
        if project_id:
            conditions.append("project_id=?")
            params.append(project_id)

        where = "WHERE " + " AND ".join(conditions) if conditions else ""

        total = conn.execute(
            f"SELECT COUNT(*) FROM memories {where}", params
        ).fetchone()[0]

        rows = conn.execute(
            f"SELECT * FROM memories {where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()

        return [_row_to_memory(r) for r in rows], total
    finally:
        conn.close()


def _get_versions_sync(memory_id: str) -> list[MemoryVersion]:
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM memory_versions WHERE memory_id=? ORDER BY changed_at DESC",
            (memory_id,),
        ).fetchall()
        return [
            MemoryVersion(
                id=r["id"],
                memory_id=r["memory_id"],
                title=r["title"],
                content=r["content"],
                changed_at=datetime.fromisoformat(r["changed_at"]),
                change_reason=r["change_reason"],
            )
            for r in rows
        ]
    finally:
        conn.close()


def _touch_memory_sync(memory_id: str) -> None:
    conn = get_connection()
    try:
        conn.execute(
            "UPDATE memories SET last_used_at=? WHERE id=?",
            (_now_iso(), memory_id),
        )
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Public async API
# ---------------------------------------------------------------------------


_KG_MIN_CONTENT_LEN = 100  # skip KG extraction for very short memories
_KG_SEM = asyncio.Semaphore(5)  # shortcut: max 5 concurrent Gemini calls, raise if rate limits persist


async def _extract_kg_if_substantial(mem_id: str, content: str) -> None:
    """Fire KG entity extraction for a new memory. Errors are swallowed."""
    if len(content) <= _KG_MIN_CONTENT_LEN:
        return
    async with _KG_SEM:
        try:
            await _knowledge_graph.extract_and_store(content, source_id=mem_id)
        except Exception:
            logger.warning("KG extraction failed for memory %s", mem_id, exc_info=True)


async def create_memory(data: MemoryCreate) -> Memory:
    """Create a new memory, optionally generating an embedding."""
    embedding = await embed_text(f"{data.title}\n{data.content}")
    mem = await asyncio.to_thread(_create_memory_sync, data, embedding)
    asyncio.create_task(_extract_kg_if_substantial(mem.id, data.content))
    return mem


async def get_memory(memory_id: str) -> Memory:
    mem = await asyncio.to_thread(_get_memory_sync, memory_id)
    await asyncio.to_thread(_touch_memory_sync, memory_id)
    return mem


async def update_memory(memory_id: str, updates: MemoryUpdate) -> Memory:
    new_text = None
    if updates.content is not None or updates.title is not None:
        mem = await asyncio.to_thread(_get_memory_sync, memory_id)
        title = updates.title or mem.title
        content = updates.content or mem.content
        new_text = f"{title}\n{content}"
    embedding = await embed_text(new_text) if new_text else None
    return await asyncio.to_thread(_update_memory_sync, memory_id, updates, embedding)


async def delete_memory(memory_id: str) -> None:
    await asyncio.to_thread(_delete_memory_sync, memory_id)


async def list_memories(
    *,
    status: str | None = "active",
    category: str | None = None,
    project_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Memory], int]:
    return await asyncio.to_thread(
        _list_memories_sync,
        status=status,
        category=category,
        project_id=project_id,
        limit=limit,
        offset=offset,
    )


async def get_memory_versions(memory_id: str) -> list[MemoryVersion]:
    return await asyncio.to_thread(_get_versions_sync, memory_id)
