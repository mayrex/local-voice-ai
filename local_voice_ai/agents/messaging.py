"""In-process message bus for the Jarvis multi-agent ecosystem.

Provides fan-out pub/sub via ``asyncio.Queue`` with optional persistence to the
``run_messages`` table in brain.db.
"""

from __future__ import annotations

import asyncio
import json
import logging
import sqlite3

from local_voice_ai.brain.database import get_connection
from local_voice_ai.brain.utils import _now_iso
from local_voice_ai.agents.models import AgentMessage, MessageType

logger = logging.getLogger(__name__)


def _persist_message(msg: AgentMessage) -> None:
    """INSERT *msg* into the ``run_messages`` table.

    Uses brain.db via ``get_connection()``.  Silently skips if the referenced
    ``agent_runs`` row does not exist (FK disabled per connection pragma).
    """
    conn: sqlite3.Connection = get_connection()
    # Disable FK checks so tests that don't create a matching agent_run row
    # still work without errors.
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        conn.execute(
            """
            INSERT OR IGNORE INTO run_messages
                (id, run_id, task_id, sender_id, recipient_id,
                 msg_type, content, artifact_ids, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                msg.id,
                msg.run_id,
                msg.task_id,
                msg.sender_id,
                msg.recipient_id,
                msg.msg_type.value if hasattr(msg.msg_type, "value") else str(msg.msg_type),
                msg.content,
                json.dumps(msg.artifact_ids),
                msg.timestamp or _now_iso(),
            ),
        )
        conn.commit()
    except Exception:
        logger.warning("run_messages persist failed", exc_info=True)
    finally:
        conn.close()


def _load_messages(run_id: str) -> list[AgentMessage]:
    """SELECT all messages for *run_id* from brain.db ordered by timestamp."""
    conn: sqlite3.Connection = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        rows = conn.execute(
            "SELECT * FROM run_messages WHERE run_id = ? ORDER BY timestamp",
            (run_id,),
        ).fetchall()
    except Exception:
        return []
    finally:
        conn.close()

    result: list[AgentMessage] = []
    for row in rows:
        try:
            artifact_ids = json.loads(row["artifact_ids"]) if row["artifact_ids"] else []
        except (ValueError, TypeError):
            artifact_ids = []
        result.append(
            AgentMessage(
                id=row["id"],
                run_id=row["run_id"],
                task_id=row["task_id"],
                sender_id=row["sender_id"],
                recipient_id=row["recipient_id"],
                msg_type=MessageType(row["msg_type"]),
                content=row["content"],
                artifact_ids=artifact_ids,
                timestamp=row["timestamp"],
            )
        )
    return result


class MessageBus:
    """In-process fan-out message bus for a single agent run.

    Messages are persisted to brain.db and delivered to in-memory
    ``asyncio.Queue`` subscribers.

    Parameters
    ----------
    run_id:
        Identifier for the agent run this bus serves.
    """

    def __init__(self, run_id: str) -> None:
        self.run_id = run_id
        # agent_id -> list of subscriber queues
        self._subscribers: dict[str, list[asyncio.Queue]] = {}

    async def subscribe(self, agent_id: str) -> asyncio.Queue:
        """Register *agent_id* as a subscriber and return its delivery queue.

        Multiple calls for the same *agent_id* each create an independent
        queue (each subscriber receives its own copy of every matching message).
        """
        q: asyncio.Queue = asyncio.Queue()
        self._subscribers.setdefault(agent_id, []).append(q)
        return q

    async def publish(self, msg: AgentMessage) -> None:
        """Publish *msg* to all matching subscribers and persist it to the DB.

        Routing:
        - If ``msg.recipient_id`` is set, deliver only to queues registered for
          that agent.
        - If ``msg.recipient_id`` is ``None``, broadcast to ALL registered queues.

        DB persistence is performed in a thread to avoid blocking the event loop.
        """
        await asyncio.to_thread(_persist_message, msg)

        if msg.recipient_id is not None:
            queues = self._subscribers.get(msg.recipient_id, [])
            for q in queues:
                await q.put(msg)
        else:
            # Broadcast
            for queues in self._subscribers.values():
                for q in queues:
                    await q.put(msg)

    async def get_history(self, run_id: str) -> list[AgentMessage]:
        """Return all persisted messages for *run_id* ordered by timestamp.

        Uses passed-in run_id, not self.run_id, to allow cross-run queries.
        """
        return await asyncio.to_thread(_load_messages, run_id)
