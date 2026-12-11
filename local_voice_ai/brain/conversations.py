"""Conversation storage for Personal Brain.

Saves conversations and messages to the brain database so they can be
searched, summarised, and linked to memories and projects.
"""
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone

from .database import get_connection
from .exceptions import ConversationNotFoundError
from .models import Conversation, ConversationCreate, Message, MessageCreate

logger = logging.getLogger("brain.conversations")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_conversation(row) -> Conversation:
    return Conversation(
        id=row["id"],
        session_id=row["session_id"],
        title=row["title"],
        summary=row["summary"],
        project_id=row["project_id"],
        started_at=datetime.fromisoformat(row["started_at"]),
        ended_at=datetime.fromisoformat(row["ended_at"]) if row["ended_at"] else None,
        message_count=row["message_count"],
    )


def _row_to_message(row) -> Message:
    return Message(
        id=row["id"],
        conversation_id=row["conversation_id"],
        role=row["role"],
        content=row["content"],
        timestamp=datetime.fromisoformat(row["timestamp"]),
        tools_used=json.loads(row["tools_used"] or "[]"),
    )


# ---------------------------------------------------------------------------
# Sync helpers
# ---------------------------------------------------------------------------


def _create_conversation_sync(data: ConversationCreate) -> Conversation:
    conv_id = str(uuid.uuid4())
    now = _now_iso()
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO conversations (id, session_id, title, project_id, started_at, message_count) VALUES (?,?,?,?,?,?)",
            (conv_id, data.session_id, data.title, data.project_id, now, 0),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM conversations WHERE id=?", (conv_id,)).fetchone()
        return _row_to_conversation(row)
    finally:
        conn.close()


def _add_message_sync(conversation_id: str, data: MessageCreate) -> Message:
    msg_id = str(uuid.uuid4())
    ts = data.timestamp.isoformat() if data.timestamp else _now_iso()
    conn = get_connection()
    try:
        # Verify conversation exists
        if not conn.execute(
            "SELECT id FROM conversations WHERE id=?", (conversation_id,)
        ).fetchone():
            raise ConversationNotFoundError(conversation_id)

        conn.execute(
            "INSERT INTO messages (id, conversation_id, role, content, timestamp, tools_used) VALUES (?,?,?,?,?,?)",
            (
                msg_id,
                conversation_id,
                data.role,
                data.content,
                ts,
                json.dumps(data.tools_used),
            ),
        )
        # Keep FTS in sync
        conn.execute(
            "INSERT INTO messages_fts(id, conversation_id, content) VALUES (?,?,?)",
            (msg_id, conversation_id, data.content),
        )
        # Update message count
        conn.execute(
            "UPDATE conversations SET message_count = message_count + 1 WHERE id=?",
            (conversation_id,),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM messages WHERE id=?", (msg_id,)).fetchone()
        return _row_to_message(row)
    finally:
        conn.close()


def _list_conversations_sync(
    *,
    project_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Conversation], int]:
    conn = get_connection()
    try:
        conditions = []
        params: list = []
        if project_id:
            conditions.append("project_id=?")
            params.append(project_id)
        where = "WHERE " + " AND ".join(conditions) if conditions else ""
        total = conn.execute(
            f"SELECT COUNT(*) FROM conversations {where}", params
        ).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM conversations {where} ORDER BY started_at DESC LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return [_row_to_conversation(r) for r in rows], total
    finally:
        conn.close()


def _get_conversation_sync(conversation_id: str) -> Conversation:
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM conversations WHERE id=?", (conversation_id,)
        ).fetchone()
        if row is None:
            raise ConversationNotFoundError(conversation_id)
        return _row_to_conversation(row)
    finally:
        conn.close()


def _get_messages_sync(conversation_id: str) -> list[Message]:
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id=? ORDER BY timestamp ASC",
            (conversation_id,),
        ).fetchall()
        return [_row_to_message(r) for r in rows]
    finally:
        conn.close()


def _close_conversation_sync(conversation_id: str, title: str | None, summary: str | None) -> None:
    conn = get_connection()
    try:
        updates = ["ended_at=?"]
        vals: list = [_now_iso()]
        if title:
            updates.append("title=?")
            vals.append(title)
        if summary:
            updates.append("summary=?")
            vals.append(summary)
        vals.append(conversation_id)
        conn.execute(f"UPDATE conversations SET {', '.join(updates)} WHERE id=?", vals)
        conn.commit()
    finally:
        conn.close()


def _delete_conversation_sync(conversation_id: str) -> None:
    conn = get_connection()
    try:
        if not conn.execute(
            "SELECT id FROM conversations WHERE id=?", (conversation_id,)
        ).fetchone():
            raise ConversationNotFoundError(conversation_id)
        conn.execute("DELETE FROM conversations WHERE id=?", (conversation_id,))
        conn.commit()
    finally:
        conn.close()


def _update_conversation_sync(
    conversation_id: str, project_id: str | None, title: str | None
) -> Conversation:
    conn = get_connection()
    try:
        updates = []
        vals: list = []
        if project_id is not None:
            updates.append("project_id=?")
            vals.append(project_id)
        if title is not None:
            updates.append("title=?")
            vals.append(title)
        if updates:
            vals.append(conversation_id)
            conn.execute(f"UPDATE conversations SET {', '.join(updates)} WHERE id=?", vals)
            conn.commit()
        row = conn.execute(
            "SELECT * FROM conversations WHERE id=?", (conversation_id,)
        ).fetchone()
        if row is None:
            raise ConversationNotFoundError(conversation_id)
        return _row_to_conversation(row)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Public async API
# ---------------------------------------------------------------------------


async def create_conversation(data: ConversationCreate) -> Conversation:
    return await asyncio.to_thread(_create_conversation_sync, data)


async def add_message(conversation_id: str, data: MessageCreate) -> Message:
    return await asyncio.to_thread(_add_message_sync, conversation_id, data)


async def list_conversations(
    *,
    project_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Conversation], int]:
    return await asyncio.to_thread(
        _list_conversations_sync, project_id=project_id, limit=limit, offset=offset
    )


async def get_conversation(conversation_id: str) -> Conversation:
    return await asyncio.to_thread(_get_conversation_sync, conversation_id)


async def get_messages(conversation_id: str) -> list[Message]:
    return await asyncio.to_thread(_get_messages_sync, conversation_id)


async def close_conversation(
    conversation_id: str,
    title: str | None = None,
    summary: str | None = None,
) -> None:
    await asyncio.to_thread(_close_conversation_sync, conversation_id, title, summary)


async def delete_conversation(conversation_id: str) -> None:
    await asyncio.to_thread(_delete_conversation_sync, conversation_id)


async def update_conversation(
    conversation_id: str,
    project_id: str | None = None,
    title: str | None = None,
) -> Conversation:
    return await asyncio.to_thread(_update_conversation_sync, conversation_id, project_id, title)
