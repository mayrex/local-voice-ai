import asyncio
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from local_voice_ai.agents.models import (
    AgentDef,
    TaskSpec,
    TaskStatus,
)
from local_voice_ai.agents.registry import AgentRegistry, get_registry


def test_task_status_values():
    assert TaskStatus.PENDING.value == "PENDING"
    assert TaskStatus.RUNNING.value == "RUNNING"
    assert TaskStatus.COMPLETED.value == "COMPLETED"


def test_agent_def_fields():
    a = AgentDef(id="researcher", name="Researcher", role="research",
                 description="Finds info", system_prompt="You research.",
                 provider="openrouter", model="deepseek/deepseek-chat:free",
                 tool_names=["search_the_web"], max_tokens=4096)
    assert a.provider == "openrouter"
    assert "search_the_web" in a.tool_names


def test_task_spec_depends_on_defaults_empty():
    t = TaskSpec(id="t1", run_id="r1", title="Research", description="Find tech",
                 agent_id="researcher", priority=1, status=TaskStatus.PENDING,
                 input_data={}, expected_output="report", acceptance_criteria="",
                 depends_on=[], created_at="2026-01-01T00:00:00", completed_at=None,
                 error=None, output=None)
    assert t.depends_on == []


def test_init_agents_schema_idempotent(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.database import init_agents_schema
    init_agents_schema()
    init_agents_schema()  # must not raise


@pytest.mark.asyncio
async def test_openrouter_provider_calls_openai_client(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    from local_voice_ai.agents.providers import OpenRouterProvider
    provider = OpenRouterProvider(api_key="test-key", model="deepseek/deepseek-chat:free")
    mock_resp = MagicMock()
    mock_resp.choices = [MagicMock(message=MagicMock(content="hello"))]
    with patch("openai.AsyncOpenAI") as mock_cls:
        mock_client = AsyncMock()
        mock_cls.return_value = mock_client
        mock_client.chat.completions.create = AsyncMock(return_value=mock_resp)
        result = await provider.call([{"role": "user", "content": "hi"}], [], 100)
    assert result == "hello"


def test_get_provider_missing_key_raises():
    from local_voice_ai.agents.providers import ProviderUnavailableError, get_provider
    from local_voice_ai.config import Config
    cfg = Config.__new__(Config)
    cfg.openrouter_api_key = None
    with pytest.raises(ProviderUnavailableError):
        get_provider("openrouter", "deepseek/deepseek-chat:free", cfg)


def test_registry_get_researcher():
    registry = get_registry()
    agent = registry.get("researcher")
    assert agent.name == "Researcher"
    assert "search_the_web" in agent.tool_names


def test_registry_list_all_has_six_builtins():
    agents = get_registry().list_all()
    ids = {a.id for a in agents}
    assert {"researcher", "developer", "reviewer", "analyst",
            "document_specialist", "monitor"}.issubset(ids)


def test_registry_register_custom():
    r = AgentRegistry()
    custom = AgentDef(id="cfd_specialist", name="CFD Specialist",
                      role="engineering", description="CFD analysis",
                      system_prompt="You are a CFD expert.",
                      provider="openrouter", model="deepseek/deepseek-chat:free",
                      tool_names=["search_the_web", "read_file"], max_tokens=8192)
    r.register(custom)
    assert r.get("cfd_specialist").name == "CFD Specialist"


@pytest.mark.asyncio
async def test_runtime_returns_string_result(monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.models import AgentDef, TaskSpec, TaskStatus
    from local_voice_ai.agents.runtime import AgentRuntime
    from local_voice_ai.agents.workspace import SharedWorkspace

    agent_def = AgentDef(id="researcher", name="Researcher", role="research",
                         description="", system_prompt="You research.",
                         provider="openrouter", model="deepseek/deepseek-chat:free",
                         tool_names=[], max_tokens=100)
    task = TaskSpec(id="t1", run_id="r1", title="Test", description="Do research",
                    agent_id="researcher", priority=0, status=TaskStatus.PENDING,
                    input_data={}, expected_output="result",
                    acceptance_criteria="", depends_on=[],
                    created_at="2026-01-01T00:00:00", completed_at=None,
                    error=None, output=None)
    ws = SharedWorkspace(run_id="r1", base_dir=tmp_path / "ws")

    mock_provider = AsyncMock()
    mock_provider.call = AsyncMock(return_value="Ricerca completata.")
    cfg = MagicMock()
    cfg.openrouter_api_key = "test"

    with patch("local_voice_ai.agents.runtime.get_provider", return_value=mock_provider):
        rt = AgentRuntime(agent_def=agent_def, cfg=cfg)
        result = await rt.execute(task=task, context={}, workspace=ws)

    assert result == "Ricerca completata."


@pytest.mark.asyncio
async def test_runtime_tool_call_round_limit(monkeypatch, tmp_path):
    """Runtime must stop after MAX_TOOL_ROUNDS rounds even if the model keeps requesting tools."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.models import AgentDef, TaskSpec, TaskStatus
    from local_voice_ai.agents.runtime import MAX_TOOL_ROUNDS, AgentRuntime
    from local_voice_ai.agents.workspace import SharedWorkspace

    assert MAX_TOOL_ROUNDS == 10

    agent_def = AgentDef(id="developer", name="Developer", role="dev",
                         description="", system_prompt="You code.",
                         provider="openrouter", model="deepseek/deepseek-chat:free",
                         tool_names=[], max_tokens=100)
    task = TaskSpec(id="t2", run_id="r2", title="Loop test", description="Loop forever",
                    agent_id="developer", priority=0, status=TaskStatus.PENDING,
                    input_data={}, expected_output="done", acceptance_criteria="",
                    depends_on=[], created_at="2026-01-01T00:00:00", completed_at=None,
                    error=None, output=None)
    ws = SharedWorkspace(run_id="r2", base_dir=tmp_path / "ws2")

    # Build a fake tool-call response that the provider returns every time.
    fake_tc = MagicMock()
    fake_tc.id = "tc-1"
    fake_tc.function.name = "write_file"
    fake_tc.function.arguments = '{"path": "out.txt", "content": "hi"}'

    fake_message = MagicMock()
    fake_message.tool_calls = [fake_tc]
    fake_message.content = None

    fake_response = MagicMock()
    fake_response.choices = [MagicMock(message=fake_message)]

    # After MAX_TOOL_ROUNDS the runtime does one final call with no tools;
    # return a plain string so it terminates cleanly.
    call_count = 0

    async def _always_tool_call(messages, tools, max_tokens):
        nonlocal call_count
        call_count += 1
        if not tools:
            # Final fallback call — return plain text
            return "stopped"
        return fake_response

    mock_provider = MagicMock()
    mock_provider.call = _always_tool_call

    with patch("local_voice_ai.agents.runtime.get_provider", return_value=mock_provider):
        rt = AgentRuntime(agent_def=agent_def, cfg=MagicMock())
        result = await rt.execute(task=task, context={}, workspace=ws)

    # MAX_TOOL_ROUNDS calls with tools + 1 final call without tools
    assert call_count == MAX_TOOL_ROUNDS + 1
    assert result == "stopped"


@pytest.mark.asyncio
async def test_workspace_write_read(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.database import get_connection, init_agents_schema
    from local_voice_ai.brain.utils import _now_iso
    init_agents_schema()
    conn = get_connection()
    conn.execute(
        "INSERT OR IGNORE INTO agent_runs (id, title, status, created_at) VALUES (?,?,?,?)",
        ("r1", "test run", "RUNNING", _now_iso()),
    )
    conn.commit()
    conn.close()
    from local_voice_ai.agents.workspace import SharedWorkspace
    ws = SharedWorkspace(run_id="r1", base_dir=tmp_path)
    art_id = await ws.write_artifact("report.md", "# Report", "researcher",
                                     "t1", "text/markdown")
    assert art_id
    content = await ws.read_artifact(art_id)
    assert b"# Report" in content


@pytest.mark.asyncio
async def test_message_bus_pubsub():
    from local_voice_ai.agents.messaging import MessageBus
    from local_voice_ai.agents.models import AgentMessage, MessageType
    from local_voice_ai.brain.utils import _now_iso
    bus = MessageBus(run_id="r1")
    q = await bus.subscribe("developer")
    msg = AgentMessage(id="m1", run_id="r1", task_id="t1",
                       sender_id="researcher", recipient_id="developer",
                       msg_type=MessageType.INFO_RESPONSE,
                       content="Found 3 libraries",
                       artifact_ids=[], timestamp=_now_iso())
    await bus.publish(msg)
    received = await asyncio.wait_for(q.get(), timeout=1.0)
    assert received.content == "Found 3 libraries"


def test_disabled_agent_hands_its_tasks_over():
    def agent(agent_id: str, enabled: bool = True) -> AgentDef:
        return AgentDef(id=agent_id, name=agent_id, role="r", description="", system_prompt="",
                        provider="openrouter", model="m", enabled=enabled)

    registry = AgentRegistry()
    registry.register(agent("researcher"))
    registry.register(agent("developer", enabled=False))
    assert registry.resolve("developer").id == "researcher"
    assert registry.resolve("unknown").id == "researcher"

    registry.get("researcher").enabled = False
    with pytest.raises(LookupError):
        registry.resolve("developer")


def test_patch_agent_enabled_is_kept(monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from local_voice_ai.agents import registry as registry_module
    from local_voice_ai.api_agents import agents_router

    registry = AgentRegistry()
    registry.register(AgentDef(id="a", name="A", role="r", description="", system_prompt="",
                               provider="openrouter", model="m"))
    monkeypatch.setattr(registry_module, "_registry", registry)
    app = FastAPI()
    app.include_router(agents_router)
    client = TestClient(app)
    assert client.get("/api/agents/a").json()["enabled"] is True
    assert client.patch("/api/agents/a", json={"enabled": False}).status_code == 200
    assert client.get("/api/agents/a").json()["enabled"] is False
    assert client.patch("/api/agents/a", json={"enabled": "no"}).status_code == 422
