"""Activity log for Personal Brain."""
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from .database import get_connection
from .models import ActivityEntry, ActivityType

logger = logging.getLogger("brain.activity")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_entry(row) -> ActivityEntry:
    return ActivityEntry(
        id=row["id"],
        action_type=row["action_type"],
        entity_type=row["entity_type"],
        entity_id=row["entity_id"],
        description=row["description"],
        metadata=json.loads(row["metadata"] or "{}"),
        created_at=datetime.fromisoformat(row["created_at"]),
    )


def _log_sync(
    action_type: ActivityType,
    description: str,
    *,
    entity_type: str | None = None,
    entity_id: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    entry_id = str(uuid.uuid4())
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO activity_log (id, action_type, entity_type, entity_id, description, metadata, created_at) VALUES (?,?,?,?,?,?,?)",
            (
                entry_id,
                action_type.value,
                entity_type,
                entity_id,
                description,
                json.dumps(metadata or {}),
                _now_iso(),
            ),
        )
        conn.commit()
    except Exception as exc:
        logger.debug("activity log write failed: %s", exc)
    finally:
        conn.close()


def _list_sync(
    *,
    action_type: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[ActivityEntry], int]:
    conn = get_connection()
    try:
        conditions = []
        params: list = []
        if action_type:
            conditions.append("action_type=?")
            params.append(action_type)
        where = "WHERE " + " AND ".join(conditions) if conditions else ""
        total = conn.execute(f"SELECT COUNT(*) FROM activity_log {where}", params).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM activity_log {where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return [_row_to_entry(r) for r in rows], total
    finally:
        conn.close()


def log(
    action_type: ActivityType,
    description: str,
    *,
    entity_type: str | None = None,
    entity_id: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Fire-and-forget activity log (synchronous, non-blocking)."""
    try:
        _log_sync(
            action_type,
            description,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata=metadata,
        )
    except Exception as exc:
        logger.debug("activity log failed: %s", exc)


async def list_activity(
    *,
    action_type: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[ActivityEntry], int]:
    return await asyncio.to_thread(
        _list_sync, action_type=action_type, limit=limit, offset=offset
    )
