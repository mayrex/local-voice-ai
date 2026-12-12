"""Tool registry for the Jarvis multi-agent ecosystem.

Each tool is stored with its callable, description, JSON-schema parameters, and
an optional ``allowed_agents`` list.  ``None`` means the tool is available to
every agent.  ``get_tools_for_agent()`` returns the filtered list in OpenAI
function-calling format.
"""

from __future__ import annotations

from typing import Any, Callable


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


async def _read_brain_memories(query: str, limit: int = 5) -> str:  # noqa: RUF029
    return f"[read_brain_memories: placeholder - query={query!r}, limit={limit}]"


async def _search_brain_documents(query: str, limit: int = 5) -> str:  # noqa: RUF029
    return f"[search_brain_documents: placeholder - query={query!r}, limit={limit}]"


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
    fn=_read_brain_memories,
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
    fn=_search_brain_documents,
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
