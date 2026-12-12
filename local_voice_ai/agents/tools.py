"""Tool registry for the Jarvis multi-agent ecosystem.

Each tool is stored with its callable, description, JSON-schema parameters, and
an optional ``allowed_agents`` list.  ``None`` means the tool is available to
every agent.  ``get_tools_for_agent()`` returns the filtered list in OpenAI
function-calling format.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Callable

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------


class ToolRegistry:
    """Central store of agent-callable tools."""

    def __init__(self) -> None:
        self._tools: dict[str, dict[str, Any]] = {}

    def register_tool(
        self,
        name: str,
        fn: Callable,
        description: str,
        schema: dict,
        allowed_agents: list[str] | None = None,
    ) -> None:
        """Register *fn* under *name*.

        Parameters
        ----------
        name:
            Unique tool name (must be a valid Python identifier).
        fn:
            Async callable that implements the tool.
        description:
            Human-readable description shown to the model.
        schema:
            JSON Schema ``object`` describing the function's parameters.
        allowed_agents:
            List of agent IDs that may call this tool.  ``None`` = all agents.
        """
        self._tools[name] = {
            "fn": fn,
            "description": description,
            "schema": schema,
            "allowed_agents": allowed_agents,
        }

    def get_tools_for_agent(self, agent_id: str) -> list[dict]:
        """Return OpenAI-format tool descriptors available to *agent_id*."""
        result: list[dict] = []
        for name, entry in self._tools.items():
            allowed = entry["allowed_agents"]
            if allowed is None or agent_id in allowed:
                result.append(
                    {
                        "type": "function",
                        "function": {
                            "name": name,
                            "description": entry["description"],
                            "parameters": entry["schema"],
                        },
                    }
                )
        return result

    async def call_tool(self, name: str, kwargs: dict) -> str:
        """Invoke the named tool with *kwargs* and return its string result."""
        entry = self._tools.get(name)
        if entry is None:
            return f"[tool_not_found: {name}]"
        return await entry["fn"](**kwargs)


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

_registry = ToolRegistry()


def get_tool_registry() -> ToolRegistry:
    """Return the global :class:`ToolRegistry` singleton."""
    return _registry


# ---------------------------------------------------------------------------
# Placeholder tool implementations
# ---------------------------------------------------------------------------


async def _search_the_web(query: str) -> str:  # noqa: RUF029
    return f"[search_the_web: placeholder - query={query!r}]"


async def _read_brain_memories_fn(query: str, limit: int = 5) -> str:
    """Search memories stored in the Jarvis brain and return a formatted string."""
    try:
        from local_voice_ai.brain import search as brain_search

        results = await brain_search.search_memories(query, limit=limit)
    except Exception as exc:  # noqa: BLE001
        logger.warning("brain search_memories failed: %s", exc)
        return "No memories found."

    if not results:
        return "No memories found."

    lines: list[str] = []
    for i, r in enumerate(results, 1):
        title = r.title or "(no title)"
        content = r.content or ""
        lines.append(f"{i}. Title: {title}\n   Content: {content}")
    return "\n".join(lines)


# Keep the old name as an alias so existing registrations still work
_read_brain_memories = _read_brain_memories_fn


async def _search_brain_documents_fn(query: str, limit: int = 5) -> str:
    """Search documents stored in the Jarvis brain and return a formatted string."""
    try:
        from local_voice_ai.brain import search as brain_search

        results = await brain_search.search_all(query, limit=limit, types=["document"])
    except Exception as exc:  # noqa: BLE001
        logger.warning("brain search_all(documents) failed: %s", exc)
        return "No documents found."

    if not results:
        return "No documents found."

    lines: list[str] = []
    for i, r in enumerate(results, 1):
        title = r.title or "(no title)"
        content = r.content or ""
        lines.append(f"{i}. Title: {title}\n   Content: {content}")
    return "\n".join(lines)


_search_brain_documents = _search_brain_documents_fn


async def _save_to_brain_fn(title: str, content: str, category: str = "general") -> str:
    """Create a pending memory proposal in the Jarvis brain."""
    try:
        from local_voice_ai.brain import memory as brain_memory
        from local_voice_ai.brain.models import MemoryCategory, MemoryCreate, SourceType

        # Map category string to MemoryCategory enum, defaulting to SEMANTIC
        _category_map = {
            "episodic": MemoryCategory.EPISODIC,
            "semantic": MemoryCategory.SEMANTIC,
            "procedural": MemoryCategory.PROCEDURAL,
            "preference": MemoryCategory.PREFERENCE,
            "project": MemoryCategory.PROJECT,
        }
        mem_category = _category_map.get(category.lower(), MemoryCategory.SEMANTIC)

        data = MemoryCreate(
            title=title,
            content=content,
            category=mem_category,
            source_type=SourceType.AGENT,
            verified=False,
        )
        memory_obj = await brain_memory.create_memory(data)
        return f"Memory saved: {memory_obj.id}"
    except Exception as exc:  # noqa: BLE001
        logger.warning("brain create_memory failed: %s", exc)
        return f"Failed to save memory: {exc}"


async def _get_brain_project_context_fn(project_id: str) -> str:
    """Return project details and related memories from the Jarvis brain."""
    try:
        from local_voice_ai.brain import context as brain_context

        result = await brain_context.build_context(project_id)
    except Exception as exc:  # noqa: BLE001
        logger.warning("brain build_context failed: %s", exc)
        return f"Project context unavailable: {exc}"
    return result or "No context found for this project."


async def _read_file(path: str) -> str:  # noqa: RUF029
    return f"[read_file: placeholder - path={path!r}]"


async def _write_file(path: str, content: str) -> str:  # noqa: RUF029
    return f"[write_file: placeholder - path={path!r}, content_len={len(content)}]"


# ---------------------------------------------------------------------------
# Initial tool registrations
# ---------------------------------------------------------------------------

_registry.register_tool(
    name="search_the_web",
    fn=_search_the_web,
    description="Search the web for information on a given query.",
    schema={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Search query"},
        },
        "required": ["query"],
    },
    allowed_agents=["researcher", "analyst", "monitor"],
)

_registry.register_tool(
    name="read_brain_memories",
    fn=_read_brain_memories_fn,
    description="Search and retrieve memories stored in the Jarvis brain.",
    schema={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Memory search query"},
            "limit": {"type": "integer", "description": "Max results to return", "default": 5},
        },
        "required": ["query"],
    },
    allowed_agents=["researcher", "analyst", "document_specialist", "monitor", "reviewer"],
)

_registry.register_tool(
    name="search_brain_documents",
    fn=_search_brain_documents_fn,
    description="Search documents stored in the Jarvis brain.",
    schema={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Document search query"},
            "limit": {"type": "integer", "description": "Max results to return", "default": 5},
        },
        "required": ["query"],
    },
    allowed_agents=["document_specialist"],
)

_registry.register_tool(
    name="save_to_brain",
    fn=_save_to_brain_fn,
    description="Save a new memory to the Jarvis brain as a pending proposal.",
    schema={
        "type": "object",
        "properties": {
            "title": {"type": "string", "description": "Memory title"},
            "content": {"type": "string", "description": "Memory content"},
            "category": {
                "type": "string",
                "description": "Memory category (episodic/semantic/procedural/preference/project)",
                "default": "general",
            },
        },
        "required": ["title", "content"],
    },
    allowed_agents=None,  # all agents can propose memories
)

_registry.register_tool(
    name="get_brain_project_context",
    fn=_get_brain_project_context_fn,
    description="Retrieve project details and related memories from the Jarvis brain for a given project ID.",
    schema={
        "type": "object",
        "properties": {
            "project_id": {"type": "string", "description": "ID of the project to retrieve context for"},
        },
        "required": ["project_id"],
    },
    allowed_agents=["researcher", "analyst", "developer", "reviewer", "document_specialist", "monitor"],
)

_registry.register_tool(
    name="read_file",
    fn=_read_file,
    description="Read the contents of a file from the workspace.",
    schema={
        "type": "object",
        "properties": {
            "path": {"type": "string", "description": "Absolute or workspace-relative file path"},
        },
        "required": ["path"],
    },
    allowed_agents=["developer", "reviewer", "analyst", "document_specialist"],
)

_registry.register_tool(
    name="write_file",
    fn=_write_file,
    description="Write content to a file in the workspace.",
    schema={
        "type": "object",
        "properties": {
            "path": {"type": "string", "description": "File path to write"},
            "content": {"type": "string", "description": "Content to write"},
        },
        "required": ["path", "content"],
    },
    allowed_agents=["developer"],
)
