"""Integration tests A–G for the Jarvis multi-agent ecosystem.

These tests exercise the full pipeline with mocked AI providers and no real
network calls.  They complement the unit tests in test_agents_foundation.py
and test_agents_orchestrator.py by wiring components together end-to-end.
"""
from __future__ import annotations

import asyncio
import shutil
import sqlite3
import subprocess
import sys
import time

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from local_voice_ai.agents.models import AgentDef, AgentMessage, MessageType, TaskSpec, TaskStatus


# ---------------------------------------------------------------------------
# Test A — Research team end-to-end pipeline
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_A_research_team_pipeline(tmp_path, monkeypatch):
    """Start run → plan → parallel tasks → final report.

    Mocks plan() to return a 2-task plan (sequential) and AgentRuntime.execute
    to return canned text, then checks execute_run() sets a final_output.
    """
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")

    from local_voice_ai.agents.database import init_agents_schema
    from local_voice_ai.agents.orchestrator import JarvisManager
    from local_voice_ai.brain.utils import _now_iso

    init_agents_schema()

    cfg = MagicMock()
    cfg.jarvis_max_agents = 5

    mgr = JarvisManager(cfg=cfg)
    run_id = await mgr.start_run("Research Tech", "Find and compare frameworks")

    # Build a simple 2-task plan: t2 depends on t1
    tasks = [
        TaskSpec(
            id="t1",
            run_id=run_id,
            title="Research",
            description="Find tech frameworks",
            agent_id="researcher",
            priority=1,
            status=TaskStatus.PENDING,
            input_data={},
            expected_output="list",
            acceptance_criteria="",
            depends_on=[],
            created_at=_now_iso(),
        ),
        TaskSpec(
            id="t2",
            run_id=run_id,
            title="Analyze",
            description="Compare frameworks",
            agent_id="analyst",
            priority=1,
            status=TaskStatus.PENDING,
            input_data={},
            expected_output="table",
            acceptance_criteria="",
            depends_on=["t1"],
            created_at=_now_iso(),
        ),
    ]

    async def mock_execute(task, context, workspace):
        return f"Risultato per {task.id}"

    with patch.object(mgr, "plan", new=AsyncMock(return_value=tasks)):
        with patch("local_voice_ai.agents.orchestrator.AgentRuntime") as MockRT:
            with patch("local_voice_ai.agents.orchestrator.get_registry") as MockReg:
                MockReg.return_value.get.return_value = MagicMock()
                MockRT.return_value.execute = mock_execute
                # Also patch _insert_tasks_sync so plan() skip doesn't matter
                with patch("local_voice_ai.agents.orchestrator._load_tasks_sync", return_value=[]):
                    final_output = await mgr.execute_run(run_id)

    assert "t1" in final_output
    assert "t2" in final_output
    assert "Risultato" in final_output


# ---------------------------------------------------------------------------
# Test B — Parallel execution with _run_tasks_parallel directly
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_B_parallel_execution_overlap(tmp_path, monkeypatch):
    """Two independent tasks must start within 0.5s of each other.

    This variant calls _run_tasks_parallel directly with 2 independent tasks
    (no dependency) and verifies they started concurrently, not sequentially.
    """
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")

    from local_voice_ai.agents.orchestrator import JarvisManager
    from local_voice_ai.brain.utils import _now_iso

    start_times: list[float] = []

    async def mock_execute(task, context, workspace):
        start_times.append(time.monotonic())
        await asyncio.sleep(0.1)
        return "done"

    tasks = [
        TaskSpec("tb1", "rb1", "Alpha", "Alpha task", "researcher", 0, TaskStatus.PENDING,
                 {}, "", "", [], _now_iso()),
        TaskSpec("tb2", "rb1", "Beta", "Beta task", "analyst", 0, TaskStatus.PENDING,
                 {}, "", "", [], _now_iso()),
    ]

    cfg = MagicMock()
    cfg.jarvis_max_agents = 5
    mgr = JarvisManager(cfg=cfg)

    with patch("local_voice_ai.agents.orchestrator.AgentRuntime") as MockRT:
        with patch("local_voice_ai.agents.orchestrator.get_registry") as MockReg:
            MockReg.return_value.get.return_value = MagicMock()
            MockRT.return_value.execute = mock_execute
            results = await mgr._run_tasks_parallel(
                run_id="rb1",
                tasks=tasks,
                workspace=MagicMock(),
            )

    assert len(start_times) == 2
    # Both tasks must have started within 0.5s — proving concurrency
    assert abs(start_times[1] - start_times[0]) < 0.5
    assert results["tb1"] == "done"
    assert results["tb2"] == "done"


# ---------------------------------------------------------------------------
# Test C — Agent communication via MessageBus
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_C_agent_communication_message_bus(tmp_path, monkeypatch):
    """Publish 2 messages from different agents; verify history and queue delivery."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))

    from local_voice_ai.agents.database import init_agents_schema
    from local_voice_ai.agents.messaging import MessageBus
    from local_voice_ai.brain.database import init_database
    from local_voice_ai.brain.utils import _now_iso

    init_database()
    init_agents_schema()

    # FK constraints are now enforced — create the parent run first
    from local_voice_ai.agents.database import get_connection
    conn = get_connection()
    conn.execute(
        "INSERT OR IGNORE INTO agent_runs (id, title, status, created_at) VALUES (?,?,?,?)",
        ("run-c1", "test run C", "RUNNING", _now_iso()),
    )
    conn.commit()
    conn.close()

    bus = MessageBus(run_id="run-c1")

    # Subscribe analyst to receive messages
    q = await bus.subscribe("analyst")

    msg1 = AgentMessage(
        id="mc1",
        run_id="run-c1",
        task_id=None,
        sender_id="researcher",
        recipient_id="analyst",
        msg_type=MessageType.INFO_RESPONSE,
        content="Found 5 frameworks",
        artifact_ids=[],
        timestamp=_now_iso(),
    )
    msg2 = AgentMessage(
        id="mc2",
        run_id="run-c1",
        task_id=None,
        sender_id="developer",
        recipient_id="analyst",
        msg_type=MessageType.TASK_UPDATE,
        content="Code is ready for review",
        artifact_ids=[],
        timestamp=_now_iso(),
    )

    await bus.publish(msg1)
    await bus.publish(msg2)

    # Verify both messages arrived on the subscriber queue
    received1 = await asyncio.wait_for(q.get(), timeout=1.0)
    received2 = await asyncio.wait_for(q.get(), timeout=1.0)

    assert received1.content == "Found 5 frameworks"
    assert received2.content == "Code is ready for review"

    # Verify persistence: get_history returns both messages
    history = await bus.get_history("run-c1")
    contents = [m.content for m in history]
    assert "Found 5 frameworks" in contents
    assert "Code is ready for review" in contents


# ---------------------------------------------------------------------------
# Test D — Parallel execution timing assertion (elapsed < sum)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_D_parallel_tasks_faster_than_sequential(tmp_path, monkeypatch):
    """Two independent tasks should complete in ~0.1s, not ~0.2s (sequential)."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")

    from local_voice_ai.agents.orchestrator import JarvisManager
    from local_voice_ai.brain.utils import _now_iso

    task_duration = 0.1  # each task "takes" 100ms

    async def mock_execute(task, context, workspace):
        await asyncio.sleep(task_duration)
        return "ok"

    tasks = [
        TaskSpec("td1", "rd1", "P1", "Parallel task 1", "researcher", 0, TaskStatus.PENDING,
                 {}, "", "", [], _now_iso()),
        TaskSpec("td2", "rd1", "P2", "Parallel task 2", "analyst", 0, TaskStatus.PENDING,
                 {}, "", "", [], _now_iso()),
    ]

    cfg = MagicMock()
    cfg.jarvis_max_agents = 5
    mgr = JarvisManager(cfg=cfg)

    with patch("local_voice_ai.agents.orchestrator.AgentRuntime") as MockRT:
        with patch("local_voice_ai.agents.orchestrator.get_registry") as MockReg:
            MockReg.return_value.get.return_value = MagicMock()
            MockRT.return_value.execute = mock_execute
            start = time.monotonic()
            await mgr._run_tasks_parallel(
                run_id="rd1",
                tasks=tasks,
                workspace=MagicMock(),
            )
            elapsed = time.monotonic() - start

    # Sequential would take 0.2s; parallel should be < 0.18s with generous buffer
    assert elapsed < task_duration * 2 * 0.9, (
        f"Tasks appear to have run sequentially: {elapsed:.3f}s >= {task_duration * 2 * 0.9:.3f}s"
    )


# ---------------------------------------------------------------------------
# Test E — Persistence and recovery
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_E_persistence_recover_runs(tmp_path, monkeypatch):
    """Insert a RUNNING run+task into DB, call recover_runs(), verify count=1 and task reset."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")

    from local_voice_ai.agents.database import init_agents_schema
    from local_voice_ai.agents.orchestrator import JarvisManager
    from local_voice_ai.brain.database import get_db_path

    init_agents_schema()

    # Insert a run + task with status=RUNNING to simulate interrupted run
    db_path = get_db_path()
    conn = sqlite3.connect(db_path)
    conn.execute(
        "INSERT INTO agent_runs VALUES ('re1','Recovery Test','desc','RUNNING',NULL,"
        "'2026-01-01T00:00:00',NULL,NULL)"
    )
    conn.execute(
        "INSERT INTO run_tasks VALUES ('te1','re1','T','D','researcher',0,'RUNNING','{}','',"
        "'','[]','2026-01-01T00:00:00',NULL,NULL,NULL)"
    )
    conn.commit()
    conn.close()

    cfg = MagicMock()
    cfg.jarvis_max_agents = 5
    mgr = JarvisManager(cfg=cfg)

    with patch("asyncio.create_task") as mock_ct:
        count = await mgr.recover_runs()

    assert count == 1
    mock_ct.assert_called_once()

    # Verify the RUNNING task was reset to PENDING
    conn = sqlite3.connect(db_path)
    row = conn.execute(
        "SELECT status FROM run_tasks WHERE id = 'te1'"
    ).fetchone()
    conn.close()
    assert row is not None
    assert row[0] == "PENDING"


# ---------------------------------------------------------------------------
# Test F — Voice: Assistant.delegate_task creates a background task
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_F_voice_delegate_task_returns_run_id(tmp_path, monkeypatch):
    """delegate_task() must return an Italian string containing the run_id."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))

    from local_voice_ai.agent import Assistant
    from local_voice_ai.agents.database import init_agents_schema

    init_agents_schema()

    known_run_id = "test-run-f1-integration"

    mock_manager = MagicMock()
    mock_manager.start_run = AsyncMock(return_value=known_run_id)
    mock_manager.execute_run = AsyncMock(return_value="done")

    assistant = Assistant()

    # delegate_task does `from local_voice_ai.agents.orchestrator import get_manager`
    # inside the method body, so patch the function in the orchestrator module.
    mock_manager._launch_run = MagicMock(return_value=MagicMock())
    with patch("local_voice_ai.agents.orchestrator.get_manager", return_value=mock_manager):
        context = MagicMock()
        result = await assistant.delegate_task(
            context, description="Analyze the quarterly report"
        )

    # Result must be a string
    assert isinstance(result, str)
    # Must contain the known run_id
    assert known_run_id in result
    # Must be Italian (contains common Italian words from the template)
    assert "avviato" in result or "run_id" in result
    # _launch_run must have been called (tracked background execution)
    mock_manager._launch_run.assert_called_once_with(known_run_id)
    # start_run must have been called with the description
    mock_manager.start_run.assert_awaited_once()


# ---------------------------------------------------------------------------
# Test G — Frontend build smoke test
# ---------------------------------------------------------------------------


@pytest.mark.skipif(
    shutil.which("pnpm") is None,
    reason="pnpm not found in PATH — skipping frontend build test",
)
def test_G_frontend_build_exits_zero():
    """pnpm --dir frontend build must exit 0 (no type/lint errors)."""
    import pathlib
    worktree = str(pathlib.Path(__file__).resolve().parents[1])
    # On Windows pnpm is a .cmd script; shell=True ensures it is found.
    # encoding="utf-8" + errors="replace" avoids cp1252 decode failures on
    # Windows when pnpm output contains non-ASCII bytes.
    result = subprocess.run(
        "pnpm --dir frontend build",
        cwd=worktree,
        capture_output=True,
        text=True,
        shell=True,
        encoding="utf-8",
        errors="replace",
        timeout=300,
    )
    assert result.returncode == 0, (
        f"pnpm build failed (rc={result.returncode}).\n"
        f"STDOUT:\n{result.stdout[-3000:]}\n"
        f"STDERR:\n{result.stderr[-3000:]}"
    )
