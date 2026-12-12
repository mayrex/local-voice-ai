"""Agent runtime for the Jarvis multi-agent ecosystem.

:class:`AgentRuntime` drives a single agent through one task execution:
it builds a messages list, calls the model provider, handles tool-call
rounds (up to :data:`MAX_TOOL_ROUNDS`), and returns the final text.
"""

from __future__ import annotations

import json
from typing import TYPE_CHECKING, Any

from .models import AgentDef, TaskSpec
from .providers import get_provider
from .tools import get_tool_registry

if TYPE_CHECKING:
    from local_voice_ai.config import Config
    from local_voice_ai.agents.workspace import SharedWorkspace

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

MAX_TOOL_ROUNDS: int = 10


# ---------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------


class AgentRuntime:
    """Executes a single :class:`~local_voice_ai.agents.models.TaskSpec` for one agent.

    Parameters
    ----------
    agent_def:
        Static definition of the agent (persona, provider, model, …).
    cfg:
        Application :class:`~local_voice_ai.config.Config` used to resolve
        API keys when instantiating the model provider.
    """

    def __init__(self, agent_def: AgentDef, cfg: "Config") -> None:
        self._agent_def = agent_def
        self._cfg = cfg

    async def execute(
        self,
        task: TaskSpec,
        context: dict[str, Any],
        workspace: "SharedWorkspace",
    ) -> str:
        """Run *task* and return the agent's final text output.

        The method:

        1. Builds a ``messages`` list with the agent's system prompt followed
           by a user message containing the task description.
        2. Fetches the filtered tool list from the global :class:`ToolRegistry`.
        3. Calls the provider.  If the response carries tool calls, executes
           each tool and appends the results as ``tool`` role messages, then
           calls the provider again.
        4. Stops after :data:`MAX_TOOL_ROUNDS` rounds even if the model keeps
           requesting tool calls.
        5. Returns the final ``content`` string.
        """
        agent_def = self._agent_def
        registry = get_tool_registry()

        # --- build initial messages ---
        # context injection handled in Task 7
        messages: list[dict] = [
            {"role": "system", "content": agent_def.system_prompt},
            {"role": "user", "content": task.description},
        ]

        tools = registry.get_tools_for_agent(agent_def.id)
        provider = get_provider(agent_def.provider, agent_def.model, self._cfg)

        for _round in range(MAX_TOOL_ROUNDS):
            response = await provider.call(messages, tools, agent_def.max_tokens)

            # The real OpenAI SDK returns a response object; our mock (and
            # direct provider implementations) may return a plain string.
            # Handle both cases.
            if isinstance(response, str):
                # No tool calls — plain text response.
                return response

            # --- OpenAI response object path ---
            message = response.choices[0].message  # type: ignore[union-attr]
            tool_calls = getattr(message, "tool_calls", None)

            if not tool_calls:
                # No tool calls requested; return whatever text we got.
                return message.content or ""

            # Append assistant message (with tool calls) to history.
            messages.append(message)  # type: ignore[arg-type]

            # Execute each requested tool call and persist intermediate results.
            for tc in tool_calls:
                fn_name = tc.function.name
                try:
                    fn_args: dict = json.loads(tc.function.arguments or "{}")
                except json.JSONDecodeError:
                    fn_args = {}

                tool_result = await registry.call_tool(fn_name, fn_args)

                # Write intermediate result to the shared workspace.
                workspace.write(f"tool_result_round_{_round}_{fn_name}", tool_result)

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.id,
                        "content": tool_result,
                    }
                )

        # Exceeded MAX_TOOL_ROUNDS — do a final call without tools.
        final = await provider.call(messages, [], agent_def.max_tokens)
        if isinstance(final, str):
            return final
        return final.choices[0].message.content or ""  # type: ignore[union-attr]
