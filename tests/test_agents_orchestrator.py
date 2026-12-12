"""Tests for the JarvisManager orchestrator (Task 6)."""
import asyncio
import time
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from local_voice_ai.agents.models import AgentDef, TaskSpec, TaskStatus
from local_voice_ai.agents.orchestrator import (
    JarvisManager,
    CyclicDependencyError,
    build_dep_graph,
    get_ready_tasks,
)
from local_voice_ai.agents.tools import ToolRegistry, _registry
from local_voice_ai.agents import tools as tools_mod


def test_build_dep_graph_no_cycle():
    t1 = TaskSpec("t1", "r1", "A", "A", "researcher", 0, TaskStatus.PENDING, {}, "", "", [], "2026-01-01", None, None, None)
    t2 = TaskSpec("t2", "r1", "B", "B", "analyst", 0, TaskStatus.PENDING, {}, "", "", ["t1"], "2026-01-01", None, None, None)
    graph = build_dep_graph([t1, t2])
    assert "t1" in graph["t2"]


def test_build_dep_graph_cycle_raises():
    t1 = TaskSpec("t1", "r1", "A", "A", "researcher", 0, TaskStatus.PENDING, {}, "", "", ["t2"], "2026-01-01", None, None, None)
    t2 = TaskSpec("t2", "r1", "B", "B", "analyst", 0, TaskStatus.PENDING, {}, "", "", ["t1"], "2026-01-01", None, None, None)
    with pytest.raises(CyclicDependencyError):
        build_dep_graph([t1, t2])


def test_get_ready_tasks():
    t1 = TaskSpec("t1", "r1", "A", "A", "researcher", 0, TaskStatus.COMPLETED, {}, "", "", [], "2026-01-01", None, None, None)
    t2 = TaskSpec("t2", "r1", "B", "B", "analyst", 0, TaskStatus.PENDING, {}, "", "", ["t1"], "2026-01-01", None, None, None)
    t3 = TaskSpec("t3", "r1", "C", "C", "developer", 0, TaskStatus.PENDING, {}, "", "", ["t2"], "2026-01-01", None, None, None)
    ready = get_ready_tasks([t1, t2, t3], completed_ids={"t1"})
    assert len(ready) == 1
    assert ready[0].id == "t2"


@pytest.mark.asyncio
async def test_parallel_execution_runs_concurrent_tasks(tmp_path, monkeypatch):
    """Two tasks with no dependency must start within 0.5s of each other."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")
    start_times = []

    async def mock_execute(task, context, workspace):
        start_times.append(time.monotonic())
        await asyncio.sleep(0.1)
        return "done"

    # shortcut: test scheduler directly with two independent tasks
    tasks = [
        TaskSpec("t1", "r1", "A", "A", "researcher", 0, TaskStatus.PENDING, {}, "", "", [], "2026-01-01", None, None, None),
        TaskSpec("t2", "r1", "B", "B", "analyst", 0, TaskStatus.PENDING, {}, "", "", [], "2026-01-01", None, None, None),
    ]
    with patch("local_voice_ai.agents.orchestrator.AgentRuntime") as MockRT:
        with patch("local_voice_ai.agents.orchestrator.get_registry") as MockReg:
            MockReg.return_value.get.return_value = MagicMock()
            MockRT.return_value.execute = mock_execute
            cfg = MagicMock()
            cfg.jarvis_max_agents = 5
            mgr = JarvisManager(cfg=cfg)
            await mgr._run_tasks_parallel(run_id="r1", tasks=tasks, workspace=MagicMock())

    assert len(start_times) == 2
    assert abs(start_times[1] - start_times[0]) < 0.5  # started concurrently


@pytest.mark.asyncio
async def test_read_brain_memories_tool_registered():
    tools_for_researcher = _registry.get_tools_for_agent("researcher")
    names = [t["function"]["name"] for t in tools_for_researcher]
    assert "read_brain_memories" in names


@pytest.mark.asyncio
async def test_read_brain_memories_calls_search(monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    # init empty DB
    from local_voice_ai.brain.database import init_database
    init_database()
    result = await tools_mod._read_brain_memories_fn("test query", limit=3)
    assert isinstance(result, str)


@pytest.mark.asyncio
async def test_get_brain_project_context_tool_registered():
    """get_brain_project_context must be in the ToolRegistry."""
    names = [t["function"]["name"] for t in _registry.get_tools_for_agent("researcher")]
    assert "get_brain_project_context" in names


@pytest.mark.asyncio
async def test_get_brain_project_context_returns_string(monkeypatch, tmp_path):
    """Calling the tool with an unknown project_id returns a non-empty string (not an exception)."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.brain.database import init_database
    init_database()
    result = await tools_mod._get_brain_project_context_fn("nonexistent-project-id")
    assert isinstance(result, str)
    assert len(result) > 0


@pytest.mark.asyncio
async def test_save_to_brain_uses_agent_source_type(monkeypatch, tmp_path):
    """save_to_brain must create memories with source_type=AGENT."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.brain.database import init_database
    from local_voice_ai.brain.models import SourceType
    init_database()
    result = await tools_mod._save_to_brain_fn("Test title", "Test content", "semantic")
    assert result.startswith("Memory saved:")
    # Verify source_type stored is "agent"
    from local_voice_ai.brain import memory as brain_memory
    memories, _ = await brain_memory.list_memories(limit=5)
    assert any(m.source_type == SourceType.AGENT for m in memories)


@pytest.mark.asyncio
async def test_api_agents_list_returns_builtin_agents(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.database import init_agents_schema
    init_agents_schema()
    from fastapi.testclient import TestClient
    from local_voice_ai.config import Config
    from local_voice_ai.api import build_app
    cfg = Config.__new__(Config)
    cfg.gateway = False
    cfg.frontend_dir = None
    cfg.client_origins = set()
    cfg.livekit_api_key = "k"
    cfg.livekit_api_secret = "s"
    cfg.livekit_url = "ws://localhost:7880"
    cfg.livekit_public_url = ""
    cfg.wake_word = None
    cfg.openrouter_api_key = ""
    cfg.jarvis_max_agents = 2
    app = build_app(cfg)
    with TestClient(app) as client:
        resp = client.get("/api/agents")
    assert resp.status_code == 200
    agents = resp.json()
    ids = [a["id"] for a in agents]
    assert "researcher" in ids


def test_agent_has_delegate_task_tool():
    from local_voice_ai.agent import Assistant
    assert hasattr(Assistant, "delegate_task")
    assert hasattr(Assistant, "list_calendar_events")
    assert hasattr(Assistant, "create_calendar_event")
    assert hasattr(Assistant, "update_calendar_event")


def test_delegate_task_returns_string():
    import inspect
    from local_voice_ai.agent import Assistant
    sig = inspect.signature(Assistant.delegate_task)
    assert sig.return_annotation is str


@pytest.mark.asyncio
async def test_recover_runs_resets_interrupted_tasks(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")
    from local_voice_ai.agents.database import init_agents_schema
    init_agents_schema()
    # Insert a run + task with status=RUNNING (simulates interrupted run)
    import sqlite3
    from local_voice_ai.brain.database import get_db_path
    conn = sqlite3.connect(get_db_path())
    conn.execute("INSERT INTO agent_runs VALUES ('r1','Test','desc','RUNNING',NULL,'2026-01-01T00:00:00',NULL,NULL)")
    conn.execute("INSERT INTO run_tasks VALUES ('t1','r1','T','D','researcher',0,'RUNNING','{}','','','[]','2026-01-01T00:00:00',NULL,NULL,NULL)")
    conn.commit(); conn.close()

    from local_voice_ai.agents.orchestrator import JarvisManager
    from unittest.mock import MagicMock, patch, AsyncMock
    cfg = MagicMock(); cfg.jarvis_max_agents = 5
    mgr = JarvisManager(cfg=cfg)
    with patch.object(mgr, "execute_run", new_callable=AsyncMock) as mock_exec:
        import asyncio
        with patch("asyncio.create_task") as mock_ct:
            count = await mgr.recover_runs()
    assert count == 1
