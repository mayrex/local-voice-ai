"""Orchestrator for the Jarvis multi-agent ecosystem.

:class:`JarvisManager` decomposes a user request into :class:`TaskSpec` objects,
schedules them respecting declared dependencies, and runs them concurrently up to
``cfg.jarvis_max_agents`` at a time using :class:`AgentRuntime`.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections import deque
from pathlib import Path
from typing import TYPE_CHECKING, Any

from local_voice_ai.brain.database import get_connection
from local_voice_ai.brain.utils import _now_iso
from local_voice_ai.brain.context import build_session_context
from local_voice_ai.agents.models import AgentDef, TaskSpec, TaskStatus
from local_voice_ai.agents.registry import get_registry
from local_voice_ai.agents.runtime import AgentRuntime
from local_voice_ai.agents.workspace import SharedWorkspace

if TYPE_CHECKING:
    from local_voice_ai.config import Config

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------


class CyclicDependencyError(Exception):
    """Raised when :func:`build_dep_graph` detects a cycle in the task graph."""


# ---------------------------------------------------------------------------
# Graph helpers
# ---------------------------------------------------------------------------


def build_dep_graph(tasks: list[TaskSpec]) -> dict[str, set[str]]:
    """Build a dependency graph from *tasks* using Kahn's algorithm.

    Returns
    -------
    dict[str, set[str]]
        Mapping ``task_id -> set of dependency ids``.

    Raises
    ------
    CyclicDependencyError
        If the dependency graph contains a cycle.
    """
    # Build adjacency: graph[id] = set of ids that *id* depends on
    graph: dict[str, set[str]] = {t.id: set(t.depends_on) for t in tasks}

    # Kahn's algorithm — compute in-degrees in the *reverse* direction:
    # for cycle detection we build a forward adjacency (dependents) and
    # process nodes that have no unresolved dependencies.
    in_degree: dict[str, int] = {t.id: len(t.depends_on) for t in tasks}
    dependents: dict[str, list[str]] = {t.id: [] for t in tasks}
    for t in tasks:
        for dep in t.depends_on:
            if dep in dependents:
                dependents[dep].append(t.id)

    queue: deque[str] = deque(tid for tid, deg in in_degree.items() if deg == 0)
    visited: int = 0

    while queue:
        node = queue.popleft()
        visited += 1
        for child in dependents.get(node, []):
            in_degree[child] -= 1
            if in_degree[child] == 0:
                queue.append(child)

    if visited != len(tasks):
        raise CyclicDependencyError(
            "Cycle detected in task dependency graph. "
            f"Processed {visited}/{len(tasks)} nodes."
        )

    return graph


def get_ready_tasks(tasks: list[TaskSpec], completed_ids: set[str]) -> list[TaskSpec]:
    """Return PENDING tasks whose every dependency has been completed.

    Parameters
    ----------
    tasks:
        Full list of :class:`TaskSpec` objects for the run.
    completed_ids:
        Set of task ids that have already been completed.
    """
    return [
        t
        for t in tasks
        if t.status == TaskStatus.PENDING and set(t.depends_on).issubset(completed_ids)
    ]


# ---------------------------------------------------------------------------
# DB helpers (synchronous, called via asyncio.to_thread)
# ---------------------------------------------------------------------------


def _insert_run_sync(run_id: str, title: str, description: str, team_template: str | None) -> None:
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        conn.execute(
            """
            INSERT INTO agent_runs (id, title, description, status, team_template, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (run_id, title, description or "", TaskStatus.PENDING.value, team_template, _now_iso()),
        )
        conn.commit()
    finally:
        conn.close()


def _insert_tasks_sync(tasks: list[TaskSpec]) -> None:
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        for t in tasks:
            conn.execute(
                """
                INSERT OR REPLACE INTO run_tasks
                    (id, run_id, title, description, agent_id, priority, status,
                     input_data, expected_output, acceptance_criteria, depends_on,
                     created_at, completed_at, error, output)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    t.id,
                    t.run_id,
                    t.title,
                    t.description,
                    t.agent_id,
                    t.priority,
                    t.status.value,
                    json.dumps(t.input_data),
                    t.expected_output,
                    t.acceptance_criteria,
                    json.dumps(t.depends_on),
                    t.created_at or _now_iso(),
                    t.completed_at,
                    t.error,
                    t.output,
                ),
            )
        conn.commit()
    finally:
        conn.close()


def _load_tasks_sync(run_id: str) -> list[TaskSpec]:
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        rows = conn.execute(
            "SELECT * FROM run_tasks WHERE run_id = ? ORDER BY priority DESC, created_at",
            (run_id,),
        ).fetchall()
    finally:
        conn.close()

    result: list[TaskSpec] = []
    for row in rows:
        try:
            input_data = json.loads(row["input_data"]) if row["input_data"] else {}
        except (ValueError, TypeError):
            input_data = {}
        try:
            depends_on = json.loads(row["depends_on"]) if row["depends_on"] else []
        except (ValueError, TypeError):
            depends_on = []
        result.append(
            TaskSpec(
                id=row["id"],
                run_id=row["run_id"],
                title=row["title"],
                description=row["description"],
                agent_id=row["agent_id"],
                priority=row["priority"],
                status=TaskStatus(row["status"]),
                input_data=input_data,
                expected_output=row["expected_output"],
                acceptance_criteria=row["acceptance_criteria"],
                depends_on=depends_on,
                created_at=row["created_at"] or "",
                completed_at=row["completed_at"],
                error=row["error"],
                output=row["output"],
            )
        )
    return result


def _update_task_status_sync(
    task_id: str, status: TaskStatus, output: str | None = None, error: str | None = None
) -> None:
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        completed_at = _now_iso() if status in (TaskStatus.COMPLETED, TaskStatus.FAILED) else None
        conn.execute(
            """
            UPDATE run_tasks
            SET status = ?, output = ?, error = ?, completed_at = ?
            WHERE id = ?
            """,
            (status.value, output, error, completed_at, task_id),
        )
        conn.commit()
    finally:
        conn.close()


def _update_run_status_sync(
    run_id: str, status: TaskStatus, final_output: str | None = None
) -> None:
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        completed_at = _now_iso() if status in (TaskStatus.COMPLETED, TaskStatus.FAILED, TaskStatus.CANCELLED) else None
        conn.execute(
            """
            UPDATE agent_runs
            SET status = ?, final_output = ?, completed_at = ?
            WHERE id = ?
            """,
            (status.value, final_output, completed_at, run_id),
        )
        conn.commit()
    finally:
        conn.close()


def _get_run_description_sync(run_id: str) -> str:
    """Return the description (or title fallback) for a run from brain.db."""
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        row = conn.execute(
            "SELECT title, description FROM agent_runs WHERE id = ?", (run_id,)
        ).fetchone()
    finally:
        conn.close()
    if row is None:
        return run_id
    return row["description"] or row["title"] or run_id


def _recover_runs_sync() -> list[str]:
    """Find non-terminal runs and reset their RUNNING tasks to PENDING.

    Returns the list of run_ids that need to be re-queued.
    """
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        rows = conn.execute(
            """
            SELECT id FROM agent_runs
            WHERE status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED')
            """
        ).fetchall()
        run_ids = [row["id"] for row in rows]
        for run_id in run_ids:
            conn.execute(
                """
                UPDATE run_tasks SET status = 'PENDING'
                WHERE run_id = ? AND status = 'RUNNING'
                """,
                (run_id,),
            )
        conn.commit()
    finally:
        conn.close()
    return run_ids


def _get_run_status_sync(run_id: str) -> dict[str, Any]:
    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        run_row = conn.execute(
            "SELECT id, status FROM agent_runs WHERE id = ?", (run_id,)
        ).fetchone()
        task_rows = conn.execute(
            "SELECT id, title, status, agent_id FROM run_tasks WHERE run_id = ? ORDER BY created_at",
            (run_id,),
        ).fetchall()
    finally:
        conn.close()

    run_status = run_row["status"] if run_row else "UNKNOWN"
    return {
        "run_id": run_id,
        "status": run_status,
        "tasks": [
            {
                "id": r["id"],
                "title": r["title"],
                "status": r["status"],
                "agent_id": r["agent_id"],
            }
            for r in task_rows
        ],
    }


# ---------------------------------------------------------------------------
# JarvisManager
# ---------------------------------------------------------------------------

_MANAGER_AGENT_DEF = AgentDef(
    id="manager",
    name="Jarvis Manager",
    role="orchestrator",
    description="Decomposes user requests into structured task plans.",
    system_prompt="You are a task planner. Return ONLY a JSON array of task objects.",
    provider="openrouter",
    model="deepseek/deepseek-chat:free",
)


class JarvisManager:
    """Orchestrates multi-agent runs for the Jarvis ecosystem.

    Parameters
    ----------
    cfg:
        Application :class:`~local_voice_ai.config.Config` instance.
    """

    def __init__(self, cfg: "Config") -> None:
        self._cfg = cfg
        self._active_runs: dict[str, asyncio.Task[str]] = {}

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def start_run(
        self, title: str, description: str, team_template: str | None = None
    ) -> str:
        """Create a new run record in the database and return its id."""
        from local_voice_ai.agents.database import init_agents_schema

        await asyncio.to_thread(init_agents_schema)
        run_id = str(uuid.uuid4())
        await asyncio.to_thread(_insert_run_sync, run_id, title, description, team_template)
        return run_id

    def _launch_run(self, run_id: str) -> asyncio.Task[str]:
        """Create a background task for *run_id* and register it in ``_active_runs``."""
        task: asyncio.Task[str] = asyncio.create_task(self.execute_run(run_id))
        self._active_runs[run_id] = task
        return task

    async def plan(self, run_id: str, user_request: str) -> list[TaskSpec]:
        """Use AI to decompose *user_request* into :class:`TaskSpec` objects.

        On parse failure, returns a single fallback task assigned to "researcher".
        """
        from local_voice_ai.agents.providers import get_provider, ProviderUnavailableError

        tasks: list[TaskSpec] = []

        # Inject recent brain conversation summaries as context for the planner
        system_msg = "You are a task planner. Return ONLY a JSON array of task objects."
        try:
            brain_context = await build_session_context()
            if brain_context:
                system_msg = f"Recent context:\n{brain_context}\n\n{system_msg}"
        except Exception:  # noqa: BLE001
            pass  # brain failures must not break planning

        try:
            provider = get_provider(
                _MANAGER_AGENT_DEF.provider, _MANAGER_AGENT_DEF.model, self._cfg
            )
            messages = [
                {
                    "role": "system",
                    "content": system_msg,
                },
                {
                    "role": "user",
                    "content": (
                        f"Decompose this into tasks: {user_request}\n\n"
                        "Return JSON array with fields: id, title, description, "
                        "agent_id (one of: researcher/developer/reviewer/analyst/"
                        "document_specialist/monitor), priority (int), depends_on (list of task ids)"
                    ),
                },
            ]
            response_text = await provider.call(messages, [], _MANAGER_AGENT_DEF.max_tokens)

            # Attempt to parse JSON from the response
            try:
                # Strip markdown code fences if present
                cleaned = response_text.strip()
                if cleaned.startswith("```"):
                    lines = cleaned.splitlines()
                    cleaned = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])
                raw_tasks = json.loads(cleaned)
                if not isinstance(raw_tasks, list):
                    raise ValueError("Expected a JSON array")
                for item in raw_tasks:
                    tasks.append(
                        TaskSpec(
                            id=str(item.get("id", uuid.uuid4())),
                            run_id=run_id,
                            title=str(item.get("title", "Task")),
                            description=str(item.get("description", "")),
                            agent_id=str(item.get("agent_id", "researcher")),
                            priority=int(item.get("priority", 0)),
                            status=TaskStatus.PENDING,
                            input_data={},
                            expected_output=None,
                            acceptance_criteria=None,
                            depends_on=list(item.get("depends_on", [])),
                            created_at=_now_iso(),
                        )
                    )
            except (json.JSONDecodeError, ValueError, KeyError) as exc:
                logger.warning("Failed to parse AI task plan (%s); using fallback task.", exc)
                tasks = [self._fallback_task(run_id, user_request)]

        except ProviderUnavailableError as exc:
            logger.warning("Provider unavailable (%s); using fallback task.", exc)
            tasks = [self._fallback_task(run_id, user_request)]

        await asyncio.to_thread(_insert_tasks_sync, tasks)
        return tasks

    async def _run_tasks_parallel(
        self,
        run_id: str,
        tasks: list[TaskSpec],
        workspace: SharedWorkspace,
    ) -> dict[str, str]:
        """Run *tasks* concurrently, respecting dependencies.

        Returns a mapping ``{task_id: result_text}``.
        """
        semaphore = asyncio.Semaphore(self._cfg.jarvis_max_agents)
        results: dict[str, str] = {}
        # Mutable copies we can update during the scheduling loop
        remaining = list(tasks)
        completed_ids: set[str] = {
            t.id for t in tasks if t.status == TaskStatus.COMPLETED
        }
        failed_ids: set[str] = {
            t.id for t in tasks if t.status == TaskStatus.FAILED
        }

        registry = get_registry()

        async def _run_one(task: TaskSpec) -> None:
            async with semaphore:
                try:
                    agent_def = registry.get(task.agent_id)
                except KeyError:
                    # Fallback: use researcher
                    agent_def = registry.get("researcher")

                runtime = AgentRuntime(agent_def=agent_def, cfg=self._cfg)
                try:
                    result = await runtime.execute(task, context={}, workspace=workspace)
                except Exception as exc:
                    logger.error("Task %s failed: %s", task.id, exc)
                    results[task.id] = f"ERROR: {exc}"
                    task.status = TaskStatus.FAILED
                    failed_ids.add(task.id)
                    try:
                        await asyncio.to_thread(
                            _update_task_status_sync,
                            task.id,
                            TaskStatus.FAILED,
                            None,
                            str(exc),
                        )
                    except Exception:
                        pass
                    return

                results[task.id] = result
                task.status = TaskStatus.COMPLETED
                completed_ids.add(task.id)
                try:
                    await asyncio.to_thread(
                        _update_task_status_sync, task.id, TaskStatus.COMPLETED, result
                    )
                except Exception:
                    pass

        # Scheduling loop: keep dispatching ready tasks until all are done
        in_flight: set[str] = set()
        while True:
            done_count = len(completed_ids) + len(failed_ids)
            if done_count >= len(tasks):
                break

            ready = get_ready_tasks(
                [t for t in remaining if t.id not in in_flight],
                completed_ids,
            )
            if not ready:
                # Nothing ready yet — either all in-flight or we're stuck
                if in_flight:
                    await asyncio.sleep(0.01)
                    continue
                # No in-flight tasks and nothing ready → deadlock (shouldn't happen)
                break

            coros = []
            for task in ready:
                in_flight.add(task.id)
                remaining = [t for t in remaining if t.id != task.id]
                task.status = TaskStatus.RUNNING
                coros.append(_run_one(task))

            await asyncio.gather(*coros)

        return results

    async def execute_run(self, run_id: str) -> str:
        """Execute a full run: plan tasks, schedule them, return combined output."""
        from local_voice_ai.agents.database import init_agents_schema

        await asyncio.to_thread(init_agents_schema)

        # Load any pre-existing tasks
        tasks = await asyncio.to_thread(_load_tasks_sync, run_id)

        if not tasks:
            # We need a user_request; use the run title/description as a fallback
            user_request = await asyncio.to_thread(_get_run_description_sync, run_id)
            tasks = await self.plan(run_id, user_request)

        workspace_dir = Path.home() / ".jarvis" / "workspaces" / run_id
        workspace = SharedWorkspace(run_id=run_id, base_dir=workspace_dir)

        results = await self._run_tasks_parallel(run_id, tasks, workspace)

        final_output = "\n\n".join(
            f"[{tid}]: {text}" for tid, text in results.items()
        )

        await asyncio.to_thread(
            _update_run_status_sync, run_id, TaskStatus.COMPLETED, final_output
        )

        return final_output

    async def recover_runs(self) -> int:
        """Recover interrupted runs from a previous server session.

        Finds all runs that are not COMPLETED, FAILED, or CANCELLED, resets
        any RUNNING tasks back to PENDING (they were mid-flight when the
        server died), and re-queues each run via :func:`asyncio.create_task`.

        Returns the number of runs recovered.
        """
        from local_voice_ai.agents.database import init_agents_schema

        await asyncio.to_thread(init_agents_schema)
        run_ids = await asyncio.to_thread(_recover_runs_sync)
        for run_id in run_ids:
            logger.info("recovering interrupted run %s", run_id)
            self._launch_run(run_id)
        return len(run_ids)

    async def get_run_status(self, run_id: str) -> dict[str, Any]:
        """Return a status summary for *run_id*."""
        return await asyncio.to_thread(_get_run_status_sync, run_id)

    async def cancel_run(self, run_id: str) -> None:
        """Cancel the in-flight asyncio task (if any) and mark a run as CANCELLED in the database."""
        if run_id in self._active_runs:
            self._active_runs.pop(run_id).cancel()
        await asyncio.to_thread(_update_run_status_sync, run_id, TaskStatus.CANCELLED)

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _fallback_task(run_id: str, user_request: str) -> TaskSpec:
        return TaskSpec(
            id=str(uuid.uuid4()),
            run_id=run_id,
            title="Process request",
            description=user_request,
            agent_id="researcher",
            priority=0,
            status=TaskStatus.PENDING,
            input_data={},
            expected_output=None,
            acceptance_criteria=None,
            depends_on=[],
            created_at=_now_iso(),
        )


# ---------------------------------------------------------------------------
# Singleton
# ---------------------------------------------------------------------------

_manager: JarvisManager | None = None


def get_manager(cfg: "Config") -> JarvisManager:
    """Return the module-level :class:`JarvisManager` singleton."""
    global _manager
    if _manager is None:
        _manager = JarvisManager(cfg=cfg)
    return _manager
