"""Brain context injection — builds a formatted string of recent active memories
for injection into Jarvis's system instructions at session start.
"""
from __future__ import annotations

from . import memory as _brain_memory


async def build_session_context(limit: int = 10) -> str:
    """Return recent active memories as a formatted string for session injection."""
    try:
        memories, _ = await _brain_memory.list_memories(status="active", limit=limit)
    except Exception:
        return ""
    if not memories:
        return ""
    lines = [f"- [{m.category}] {m.title}: {m.content}" for m in memories]
    return "Ricordi rilevanti dall'utente:\n" + "\n".join(lines)
