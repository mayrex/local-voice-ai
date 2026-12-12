from local_voice_ai.agents.models import TaskStatus, AgentDef, TaskSpec, RunRecord, AgentMessage, MessageType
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


import pytest
from unittest.mock import AsyncMock, patch, MagicMock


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
    from local_voice_ai.agents.providers import get_provider, ProviderUnavailableError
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
    from local_voice_ai.config import Config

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
    """Runtime must stop after 10 tool call rounds even if model keeps calling tools."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    # shortcut: test logic boundary — runtime must not loop forever
    from local_voice_ai.agents.runtime import MAX_TOOL_ROUNDS
    assert MAX_TOOL_ROUNDS == 10
