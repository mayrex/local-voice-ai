"""Brain context injection — builds a formatted string of recent active memories
for injection into Jarvis's system instructions at session start.
"""
from __future__ import annotations

from . import memory as _brain_memory
from . import projects as _brain_projects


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
