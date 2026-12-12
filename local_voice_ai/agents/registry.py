"""Agent registry for the Jarvis multi-agent ecosystem.

Provides ``AgentRegistry`` for registering and retrieving ``AgentDef`` objects,
plus a module-level singleton ``get_registry()`` pre-loaded with the 6 built-in
worker agents.
"""
from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from local_voice_ai.agents.models import AgentDef

if TYPE_CHECKING:
    pass


# ---------------------------------------------------------------------------
# Built-in agents
# ---------------------------------------------------------------------------

from local_voice_ai.agents.workers.researcher import AGENT_DEF as _RESEARCHER
from local_voice_ai.agents.workers.developer import AGENT_DEF as _DEVELOPER
from local_voice_ai.agents.workers.reviewer import AGENT_DEF as _REVIEWER
from local_voice_ai.agents.workers.analyst import AGENT_DEF as _ANALYST
from local_voice_ai.agents.workers.document_specialist import AGENT_DEF as _DOC_SPECIALIST
from local_voice_ai.agents.workers.monitor import AGENT_DEF as _MONITOR

BUILTIN_AGENTS: list[AgentDef] = [
    _RESEARCHER,
    _DEVELOPER,
    _REVIEWER,
    _ANALYST,
    _DOC_SPECIALIST,
    _MONITOR,
]


# ---------------------------------------------------------------------------
# Registry class
# ---------------------------------------------------------------------------


class AgentRegistry:
    """In-memory registry of ``AgentDef`` objects keyed by agent id."""

    def __init__(self) -> None:
        self._agents: dict[str, AgentDef] = {}

    def register(self, agent_def: AgentDef) -> None:
        """Add or replace an agent definition in the registry."""
        self._agents[agent_def.id] = agent_def

    def get(self, agent_id: str) -> AgentDef:
        """Return the ``AgentDef`` for *agent_id*.

        Raises :class:`KeyError` if the agent is not registered.
        """
        return self._agents[agent_id]

    def list_all(self) -> list[AgentDef]:
        """Return all registered agent definitions."""
        return list(self._agents.values())

    # ------------------------------------------------------------------
    # Persistence helpers
    # ------------------------------------------------------------------

    def _save_to_db_sync(self, agent_def: AgentDef) -> None:
        """Synchronous implementation — called via ``asyncio.to_thread``."""
        from local_voice_ai.brain.database import get_connection

        now = datetime.now(timezone.utc).isoformat()
        conn = get_connection()
        try:
            conn.execute(
                """
                INSERT OR REPLACE INTO agent_defs
                    (id, name, role, description, system_prompt, provider, model,
                     tool_names, max_tokens, enabled, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1,
                        COALESCE(
                            (SELECT created_at FROM agent_defs WHERE id = ?),
                            ?
                        ),
                        ?)
                """,
                (
                    agent_def.id,
                    agent_def.name,
                    agent_def.role,
                    agent_def.description,
                    agent_def.system_prompt,
                    agent_def.provider,
                    agent_def.model,
                    json.dumps(agent_def.tool_names),
                    agent_def.max_tokens,
                    agent_def.id,  # for the COALESCE sub-select
                    now,           # fallback created_at
                    now,           # updated_at
                ),
            )
            conn.commit()
        finally:
            conn.close()

    async def save_to_db(self, agent_def: AgentDef) -> None:
        """Persist *agent_def* to the ``agent_defs`` table in brain.db."""
        await asyncio.to_thread(self._save_to_db_sync, agent_def)

    def _load_from_db_sync(self) -> None:
        """Synchronous implementation — called via ``asyncio.to_thread``."""
        from local_voice_ai.brain.database import get_connection

        conn = get_connection()
        try:
            rows = conn.execute(
                "SELECT id, name, role, description, system_prompt, provider, model, "
                "tool_names, max_tokens FROM agent_defs WHERE enabled = 1"
            ).fetchall()
        finally:
            conn.close()

        for row in rows:
            (agent_id, name, role, description, system_prompt,
             provider, model, tool_names_json, max_tokens) = row
            try:
                tool_names = json.loads(tool_names_json)
            except (json.JSONDecodeError, TypeError):
                tool_names = []
            self._agents[agent_id] = AgentDef(
                id=agent_id,
                name=name,
                role=role,
                description=description or "",
                system_prompt=system_prompt,
                provider=provider,
                model=model,
                tool_names=tool_names,
                max_tokens=max_tokens,
            )

    async def load_from_db(self) -> None:
        """Load all enabled agent definitions from brain.db into the registry."""
        await asyncio.to_thread(self._load_from_db_sync)


# ---------------------------------------------------------------------------
# Singleton
# ---------------------------------------------------------------------------

_registry: AgentRegistry | None = None


def get_registry() -> AgentRegistry:
    """Return the module-level singleton registry pre-loaded with built-in agents."""
    global _registry
    if _registry is None:
        _registry = AgentRegistry()
        for agent_def in BUILTIN_AGENTS:
            _registry.register(agent_def)
    return _registry
