"""Brain context injection — builds a formatted string of recent active memories
and conversation summaries for injection into Jarvis's system instructions at
session start.
"""
from __future__ import annotations

from . import conversations as _conversations
from . import memory as _brain_memory


async def build_session_context(limit: int = 10) -> str:
    """Return recent memories + conversation summaries as a formatted string.

    Errors from either source are swallowed so agent startup is never blocked.
    """
    parts: list[str] = []

    # --- Recent active memories ---
    try:
        memories, _ = await _brain_memory.list_memories(status="active", limit=limit)
        if memories:
            lines = [f"- [{m.category}] {m.title}: {m.content}" for m in memories]
            parts.append("Ricordi rilevanti dall'utente:\n" + "\n".join(lines))
    except Exception:
        pass

    # --- Recent conversation summaries (closed sessions with a summary) ---
    try:
        convs, _ = await _conversations.list_conversations(limit=10)
        summarised = [c for c in convs if c.summary and c.ended_at][:3]
        if summarised:
            lines = [
                f"- {c.title or 'Conversazione'}: {c.summary}"
                for c in summarised
            ]
            parts.append("Conversazioni recenti:\n" + "\n".join(lines))
    except Exception:
        pass

    return "\n\n".join(parts)
