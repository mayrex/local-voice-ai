"""Brain context injection — builds a formatted string of recent active memories
and conversation summaries for injection into Jarvis's system instructions at
session start.
"""
from __future__ import annotations

from . import conversations as _conversations
from . import memory as _brain_memory
from . import projects as _brain_projects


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


async def build_context(project_id: str, limit: int = 20) -> str:
    """Return project details + related memories as a formatted string.

    Parameters
    ----------
    project_id:
        ID of the project to build context for.
    limit:
        Maximum number of memories to include.

    Returns
    -------
    str
        Formatted context string, or empty string if the project is not found.
    """
    try:
        project = await _brain_projects.get_project(project_id)
    except Exception:
        return ""

    lines: list[str] = [
        f"Progetto: {project.name}",
    ]
    if project.description:
        lines.append(f"Descrizione: {project.description}")

    try:
        memories, _ = await _brain_memory.list_memories(
            project_id=project_id, status="active", limit=limit
        )
    except Exception:
        memories = []

    if memories:
        lines.append(f"\nRicordi correlati al progetto ({len(memories)}):")
        for m in memories:
            lines.append(f"- [{m.category}] {m.title}: {m.content}")

    return "\n".join(lines)
