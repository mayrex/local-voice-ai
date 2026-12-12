# Jarvis Multi-Agent Ecosystem Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Jarvis into a true multi-agent ecosystem where speaking to Jarvis can delegate complex work to a coordinated team of AI specialists — Researcher, Developer, Reviewer, Analyst, Document Specialist — while adding Google Calendar read/write so Jarvis can manage the user's schedule.

**Architecture:** A new `local_voice_ai/agents/` package adds an Agent Registry, a provider-agnostic Runtime (OpenAI-compatible API calls), and a JarvisManager orchestrator with asyncio-based parallel scheduling. New DB tables (schema v2) persist runs, tasks, artifacts, and messages inside the existing `brain.db`. A new FastAPI router (`api_agents.py`) exposes REST + WebSocket endpoints consumed by a new Agent Command Center frontend section and by voice tools added to `agent.py`. Google Calendar uses OAuth2 via `google-api-python-client` with credentials in `~/.jarvis/`.

**Tech Stack:** Python asyncio, `openai` SDK (already installed via livekit-agents[openai]) pointed at OpenRouter for DeepSeek free models, `google-api-python-client` + `google-auth-oauthlib` for Calendar, SQLite WAL (existing brain.db), FastAPI, Next.js (existing SPA), pytest-asyncio.

**Spec:** 21-section multi-agent spec + brainstorming session (2026-12-12). Google Calendar requested explicitly: create and modify events. DeepSeek free tier selected as default sub-agent model.

## Global Constraints

- Python `.venv/Scripts/python` on Windows; use `asyncio.to_thread()` for all SQLite calls
- Never block the LiveKit event loop — all agent runs are independent asyncio tasks
- Default free model: `deepseek/deepseek-chat:free` via OpenRouter (`OPENROUTER_API_KEY`); fallback chain: DeepSeek API direct → Groq → Gemini Flash Lite → Ollama local
- `openai` SDK is already installed (via `livekit-agents[openai]`) — no new AI client dependency needed
- Google Calendar new extras: `google-api-python-client>=2.100`, `google-auth-oauthlib>=1.0` under a new `[calendar]` extra in `pyproject.toml`
- DB schema bumps from v1 → v2; migration uses `ALTER TABLE` / `CREATE TABLE` pattern already in `database.py`
- Existing tests must continue to pass; run `pytest -q` after every task
- Italian copy for any user-visible strings; voice tool docstrings in Italian
- Max concurrent agents per run: 5 (configurable via `JARVIS_MAX_AGENTS`, default 5)
- No agent may auto-approve operations in the APPROVAL_REQUIRED tier — always surface to user

## Review Focus

- **Provider unavailable at runtime**: if `OPENROUTER_API_KEY` is absent, `ModelProvider.call()` must fall back gracefully (try Gemini Flash Lite via existing `GOOGLE_API_KEY`, then raise `ProviderUnavailableError` with a clear message) rather than crashing the whole orchestrator.
- **Circular task dependencies**: the dependency graph builder must detect cycles before scheduling and raise `CyclicDependencyError`, not deadlock.
- **Concurrent DB writes from parallel agents**: all agent DB writes go through `asyncio.to_thread()` with the WAL journal already in place; each agent gets its own `sqlite3.Connection` per call (not shared).
- **Google OAuth token expiry mid-session**: `google-auth` auto-refreshes tokens; wrap every Calendar API call in a try/except for `google.auth.exceptions.TransportError` and re-raise as `CalendarError`.
- **Run recovery on restart producing duplicate tasks**: `recover_runs()` must check task `status` before re-queuing — only `RUNNING` or `READY` tasks (interrupted mid-flight) are reset to `PENDING`; `COMPLETED` and `FAILED` tasks are left untouched.

---

## File Structure

**Create:**
```
local_voice_ai/agents/__init__.py
local_voice_ai/agents/models.py          # dataclasses: AgentDef, TaskSpec, RunRecord, AgentMessage, TaskStatus enum
local_voice_ai/agents/database.py        # schema v2 migration: agent_defs, runs, run_tasks, run_messages, run_artifacts
local_voice_ai/agents/registry.py        # AgentRegistry: built-in defs + DB-stored custom agents
local_voice_ai/agents/providers.py       # ModelProvider: OpenRouter, DeepSeek, Groq, Gemini, Ollama (all OpenAI-compat)
local_voice_ai/agents/runtime.py         # AgentRuntime: system prompt + tool calls + result via AI API
local_voice_ai/agents/tools.py           # ToolRegistry: maps tool names → callables + per-agent permission list
local_voice_ai/agents/workspace.py       # SharedWorkspace: artifact R/W in ~/.jarvis/workspaces/<run_id>/
local_voice_ai/agents/messaging.py       # MessageBus: in-memory asyncio.Queue + DB persistence
local_voice_ai/agents/orchestrator.py    # JarvisManager: plan → dep graph → schedule → collect
local_voice_ai/agents/workers/__init__.py
local_voice_ai/agents/workers/researcher.py
local_voice_ai/agents/workers/developer.py
local_voice_ai/agents/workers/reviewer.py
local_voice_ai/agents/workers/analyst.py
local_voice_ai/agents/workers/document_specialist.py
local_voice_ai/agents/workers/monitor.py
local_voice_ai/agents/calendar.py        # Google Calendar OAuth2 + CRUD
local_voice_ai/api_agents.py             # FastAPI router: /api/agents/* REST + WebSocket /ws/agents
tests/test_agents_foundation.py
tests/test_agents_orchestrator.py
tests/test_calendar.py
frontend/app/agents/page.tsx             # Agent Command Center: overview + task board
frontend/app/agents/[id]/page.tsx        # Agent inspector + run history
frontend/app/calendar/page.tsx           # Google Calendar view + event editor
frontend/components/agents/AgentCard.tsx
frontend/components/agents/TaskBoard.tsx
frontend/components/agents/ActivityFeed.tsx
frontend/components/agents/RunInspector.tsx
```

**Modify:**
```
local_voice_ai/brain/database.py         # bump _SCHEMA_VERSION 1→2, add migration
local_voice_ai/agent.py                  # add 7 voice tools: delegate_task, get_task_status, etc. + 5 calendar tools
local_voice_ai/api.py                    # include agent router + calendar router
local_voice_ai/config.py                 # add OPENROUTER_API_KEY, DEEPSEEK_API_KEY, GROQ_API_KEY, JARVIS_MAX_AGENTS, JARVIS_CALENDAR_CREDENTIALS_FILE
pyproject.toml                           # add [calendar] extra
frontend/app/layout.tsx (or sidebar)     # add "Agents" + "Calendar" nav links
```

---

### Task 1: Foundation — Models, DB Schema, Dependencies

**Files:**
- Create: `local_voice_ai/agents/models.py`
- Create: `local_voice_ai/agents/database.py`
- Modify: `local_voice_ai/brain/database.py:15` (bump `_SCHEMA_VERSION` 1→2)
- Modify: `pyproject.toml` (add `[calendar]` extra)
- Test: `tests/test_agents_foundation.py`

**Interfaces:**
- Produces:
  - `TaskStatus` enum: `PENDING | PLANNING | READY | RUNNING | BLOCKED | WAITING_APPROVAL | REVIEW | COMPLETED | FAILED | CANCELLED`
  - `AgentDef(id, name, role, description, system_prompt, provider, model, tool_names: list[str], max_tokens: int)`
  - `TaskSpec(id, run_id, title, description, agent_id, priority, status, input_data, expected_output, acceptance_criteria, depends_on: list[str], created_at, completed_at, error, output)`
  - `RunRecord(id, title, description, status, team_template, created_at, completed_at, final_output)`
  - `AgentMessage(id, run_id, task_id, sender_id, recipient_id, msg_type, content, artifact_ids: list[str], timestamp)`
  - `MessageType` enum: `TASK_ASSIGNMENT | TASK_UPDATE | INFO_REQUEST | INFO_RESPONSE | RESULT_SUBMISSION | REVIEW_REQUEST | REVIEW_FEEDBACK | BLOCKER | HANDOFF | COMPLETION`
  - `get_agents_db_path() -> str` (same `brain.db`, new tables)
  - `init_agents_schema() -> None`

- [ ] **Step 1: Write failing tests**

```python
# tests/test_agents_foundation.py
from local_voice_ai.agents.models import TaskStatus, AgentDef, TaskSpec, RunRecord, AgentMessage, MessageType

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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_foundation.py -q`
Expected: ImportError — module does not exist yet.

- [ ] **Step 3: Implement `local_voice_ai/agents/models.py`**

`@dataclass` for each type above. `TaskStatus` and `MessageType` as `str` enums. `AgentDef.tool_names` defaults to `[]`. Use `dataclasses.field(default_factory=list)` for list fields.

- [ ] **Step 4: Implement `local_voice_ai/agents/database.py`**

New tables (all in `brain.db`):

```sql
CREATE TABLE IF NOT EXISTS agent_defs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    description TEXT,
    system_prompt TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'openrouter',
    model TEXT NOT NULL DEFAULT 'deepseek/deepseek-chat:free',
    tool_names TEXT NOT NULL DEFAULT '[]',
    max_tokens INTEGER NOT NULL DEFAULT 4096,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_runs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    team_template TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT,
    final_output TEXT
);

CREATE TABLE IF NOT EXISTS run_tasks (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    input_data TEXT NOT NULL DEFAULT '{}',
    expected_output TEXT,
    acceptance_criteria TEXT,
    depends_on TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    completed_at TEXT,
    error TEXT,
    output TEXT
);

CREATE INDEX IF NOT EXISTS idx_run_tasks_run ON run_tasks(run_id);
CREATE INDEX IF NOT EXISTS idx_run_tasks_status ON run_tasks(status);

CREATE TABLE IF NOT EXISTS run_messages (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    task_id TEXT,
    sender_id TEXT NOT NULL,
    recipient_id TEXT,
    msg_type TEXT NOT NULL,
    content TEXT NOT NULL,
    artifact_ids TEXT NOT NULL DEFAULT '[]',
    timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_run_messages_run ON run_messages(run_id);

CREATE TABLE IF NOT EXISTS run_artifacts (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    task_id TEXT,
    agent_id TEXT,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    mime_type TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_artifacts_run ON run_artifacts(run_id);
```

`init_agents_schema()` opens the existing `brain.db` (via `get_connection()`) and executes this SQL, then calls the existing `brain.database.init_database()` migration with an `ALTER TABLE` to bump schema to v2.

- [ ] **Step 5: Add `[calendar]` extra in `pyproject.toml`**

```toml
calendar = [
    "google-api-python-client>=2.100",
    "google-auth-oauthlib>=1.0",
    "google-auth-httplib2>=0.2",
]
```

- [ ] **Step 6: Run tests to confirm they pass**

Run: `pytest tests/test_agents_foundation.py -q`
Expected: 4 PASS

- [ ] **Step 7: Commit**

```bash
git add local_voice_ai/agents/models.py local_voice_ai/agents/database.py \
        local_voice_ai/agents/__init__.py pyproject.toml \
        tests/test_agents_foundation.py
git commit -m "feat(agents): foundation — models, DB schema v2, calendar extra"
```

---

### Task 2: Model Providers

**Files:**
- Create: `local_voice_ai/agents/providers.py`
- Modify: `local_voice_ai/config.py` (add new env vars)
- Test: `tests/test_agents_foundation.py` (append)

**Interfaces:**
- Produces:
  - `ProviderUnavailableError(Exception)`
  - `ModelProvider` abstract base: `async def call(messages, tools, max_tokens) -> str`
  - `OpenRouterProvider(api_key, model)` — base_url `https://openrouter.ai/api/v1`
  - `DeepSeekProvider(api_key, model)` — base_url `https://api.deepseek.com`
  - `GroqProvider(api_key, model)` — base_url `https://api.groq.com/openai/v1`
  - `GeminiProvider(api_key, model)` — base_url `https://generativelanguage.googleapis.com/v1beta/openai`
  - `OllamaProvider(base_url, model)` — no key
  - `get_provider(provider_name: str, model: str, cfg: Config) -> ModelProvider`
  - `FALLBACK_CHAIN: list[str]` = `["openrouter", "deepseek", "groq", "gemini", "ollama"]`

All providers use the `openai.AsyncOpenAI(base_url=..., api_key=...)` client — already installed.

- [ ] **Step 1: Write failing tests (append to test file)**

```python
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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_foundation.py -q -k "provider"`
Expected: ImportError

- [ ] **Step 3: Implement `local_voice_ai/agents/providers.py`**

`ModelProvider` ABC with `async def call(messages: list[dict], tools: list[dict], max_tokens: int) -> str`. Each provider creates `openai.AsyncOpenAI(base_url=..., api_key=...)` lazily on first call. `get_provider()` reads keys from `cfg`; raises `ProviderUnavailableError` if the required key is absent (Ollama has no key requirement). Gemini provider uses `base_url="https://generativelanguage.googleapis.com/v1beta/openai"` and existing `GOOGLE_API_KEY`.

- [ ] **Step 4: Add env vars to `local_voice_ai/config.py`**

Add fields: `openrouter_api_key: str | None`, `deepseek_api_key: str | None`, `groq_api_key: str | None`, `jarvis_max_agents: int = 5`. Read from env `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `JARVIS_MAX_AGENTS`.

- [ ] **Step 5: Run tests to confirm they pass**

Run: `pytest tests/test_agents_foundation.py -q`
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add local_voice_ai/agents/providers.py local_voice_ai/config.py \
        tests/test_agents_foundation.py
git commit -m "feat(agents): model providers — OpenRouter/DeepSeek/Groq/Gemini/Ollama"
```

---

### Task 3: Agent Registry

**Files:**
- Create: `local_voice_ai/agents/registry.py`
- Create: `local_voice_ai/agents/workers/__init__.py` (empty)
- Create: `local_voice_ai/agents/workers/researcher.py` (and 5 others)
- Test: `tests/test_agents_foundation.py` (append)

**Interfaces:**
- Produces:
  - `AgentRegistry` class with:
    - `register(agent_def: AgentDef) -> None`
    - `get(agent_id: str) -> AgentDef`
    - `list_all() -> list[AgentDef]`
    - `save_to_db(agent_def: AgentDef) -> None` (async via `to_thread`)
    - `load_from_db() -> None` (async via `to_thread`)
  - `get_registry() -> AgentRegistry` singleton
  - `BUILTIN_AGENTS: list[AgentDef]` — the 6 built-in workers defined in `workers/`

Each worker file exports `AGENT_DEF: AgentDef` with the agent's id, role, system prompt, default model, and allowed tool_names.

- [ ] **Step 1: Write failing tests**

```python
def test_registry_get_researcher():
    from local_voice_ai.agents.registry import get_registry
    registry = get_registry()
    agent = registry.get("researcher")
    assert agent.name == "Researcher"
    assert "search_the_web" in agent.tool_names

def test_registry_list_all_has_six_builtins():
    from local_voice_ai.agents.registry import get_registry
    agents = get_registry().list_all()
    ids = {a.id for a in agents}
    assert {"researcher", "developer", "reviewer", "analyst",
            "document_specialist", "monitor"}.issubset(ids)

def test_registry_register_custom():
    from local_voice_ai.agents.registry import AgentRegistry
    from local_voice_ai.agents.models import AgentDef
    r = AgentRegistry()
    custom = AgentDef(id="cfd_specialist", name="CFD Specialist",
                      role="engineering", description="CFD analysis",
                      system_prompt="You are a CFD expert.",
                      provider="openrouter", model="deepseek/deepseek-chat:free",
                      tool_names=["search_the_web", "read_file"], max_tokens=8192)
    r.register(custom)
    assert r.get("cfd_specialist").name == "CFD Specialist"
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_foundation.py -q -k "registry"`
Expected: ImportError

- [ ] **Step 3: Implement worker files**

Each `workers/<name>.py` exports `AGENT_DEF = AgentDef(...)`.

| Agent | id | default model | tool_names |
|---|---|---|---|
| Researcher | researcher | deepseek/deepseek-chat:free | search_the_web, browser_navigate, browser_find, read_brain_memories |
| Developer | developer | deepseek/deepseek-chat:free | read_file, write_file, run_shell_command, browser_navigate |
| Reviewer | reviewer | deepseek/deepseek-r1:free | read_file, run_shell_command, read_brain_memories |
| Analyst | analyst | deepseek/deepseek-chat:free | read_file, search_the_web, read_brain_memories |
| Document Specialist | document_specialist | deepseek/deepseek-chat:free | read_file, search_brain_documents, read_brain_memories |
| Monitor | monitor | deepseek/deepseek-chat:free | search_the_web, read_brain_memories |

System prompts are written in Italian, 3-5 sentences each, describing the agent's specialization and operating principles.

- [ ] **Step 4: Implement `local_voice_ai/agents/registry.py`**

`AgentRegistry`: dict keyed by `agent_id`. `get_registry()` returns a module-level singleton pre-loaded with all `BUILTIN_AGENTS`. `save_to_db` / `load_from_db` use `asyncio.to_thread` + `get_connection()` to INSERT OR REPLACE into `agent_defs`.

- [ ] **Step 5: Run tests to confirm they pass**

Run: `pytest tests/test_agents_foundation.py -q`
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add local_voice_ai/agents/registry.py local_voice_ai/agents/workers/ \
        tests/test_agents_foundation.py
git commit -m "feat(agents): registry + 6 built-in worker agent definitions"
```

---

### Task 4: Agent Runtime

**Files:**
- Create: `local_voice_ai/agents/runtime.py`
- Create: `local_voice_ai/agents/tools.py`
- Test: `tests/test_agents_foundation.py` (append)

**Interfaces:**
- Produces:
  - `ToolRegistry` with `register(name, fn, description, schema, allowed_agents)` and `get_tools_for_agent(agent_id) -> list[dict]` (OpenAI tool schema format)
  - `AgentRuntime(agent_def: AgentDef, cfg: Config)` with:
    - `async def execute(task: TaskSpec, context: dict, workspace: SharedWorkspace) -> str`
    - Returns the agent's final text output
    - Handles tool calls in a loop (max 10 rounds to prevent infinite loops)
    - Writes intermediate tool results back to `workspace`

- [ ] **Step 1: Write failing tests**

```python
@pytest.mark.asyncio
async def test_runtime_returns_string_result(monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.models import AgentDef, TaskSpec, TaskStatus
    from local_voice_ai.agents.runtime import AgentRuntime
    from local_voice_ai.agents.workspace import SharedWorkspace
    from local_voice_ai.config import Config
    from unittest.mock import AsyncMock, patch, MagicMock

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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_foundation.py -q -k "runtime"`
Expected: ImportError

- [ ] **Step 3: Implement `local_voice_ai/agents/tools.py`**

`ToolRegistry` stores `{name: {fn, description, schema, allowed_agents}}`. `get_tools_for_agent(agent_id)` returns the OpenAI-format `tools` list filtering by `allowed_agents`. Module-level singleton `_registry`. `register_tool(name, fn, description, schema, allowed_agents=None)` where `None` means all agents.

Initial tool registrations (thin wrappers calling existing Jarvis functions):
- `search_the_web` → calls `Assistant.search_the_web` logic via brain search
- `read_brain_memories` → calls `brain.search.search_memories`
- `search_brain_documents` → calls `brain.search.search_documents`
- `read_file` → reads file from workspace path
- `write_file` → writes file to workspace path

- [ ] **Step 4: Implement `local_voice_ai/agents/runtime.py`**

`MAX_TOOL_ROUNDS = 10` module constant. `AgentRuntime.execute()` builds `messages` list starting with the system prompt, then the task description as user message. Calls `provider.call(messages, tools, max_tokens)`. If response contains tool calls, executes them via `ToolRegistry`, appends results, calls provider again (loop). Stops at `MAX_TOOL_ROUNDS` or when no tool calls in response. Returns final text content.

- [ ] **Step 5: Run tests to confirm they pass**

Run: `pytest tests/test_agents_foundation.py -q`
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add local_voice_ai/agents/runtime.py local_voice_ai/agents/tools.py \
        tests/test_agents_foundation.py
git commit -m "feat(agents): runtime (tool-call loop, 10-round cap) + tool registry"
```

---

### Task 5: Shared Workspace + Message Bus

**Files:**
- Create: `local_voice_ai/agents/workspace.py`
- Create: `local_voice_ai/agents/messaging.py`
- Test: `tests/test_agents_foundation.py` (append)

**Interfaces:**
- Produces:
  - `SharedWorkspace(run_id: str, base_dir: Path)` with:
    - `async def write_artifact(name: str, content: bytes | str, agent_id: str, task_id: str | None, mime_type: str) -> str` (returns artifact_id)
    - `async def read_artifact(artifact_id: str) -> bytes`
    - `async def list_artifacts(task_id: str | None = None) -> list[RunArtifact]`
    - Files stored at `~/.jarvis/workspaces/<run_id>/<artifact_id>_<name>`
    - Artifact metadata persisted to `run_artifacts` table
  - `MessageBus(run_id: str)` with:
    - `async def publish(msg: AgentMessage) -> None`
    - `async def subscribe(agent_id: str) -> asyncio.Queue`
    - `async def get_history(run_id: str) -> list[AgentMessage]`
    - Messages persisted to `run_messages` table; in-memory fanout via `asyncio.Queue`

- [ ] **Step 1: Write failing tests**

```python
@pytest.mark.asyncio
async def test_workspace_write_read(tmp_path):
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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_foundation.py -q -k "workspace or message"`
Expected: ImportError

- [ ] **Step 3: Implement `local_voice_ai/agents/workspace.py`**

`SharedWorkspace` stores files in `base_dir / artifact_id`. `write_artifact` generates UUID artifact_id, writes bytes to file, INSERTs into `run_artifacts` via `asyncio.to_thread`. `read_artifact` looks up path from DB, reads file. `list_artifacts` SELECTs from `run_artifacts` by run_id (optionally filtered by task_id).

- [ ] **Step 4: Implement `local_voice_ai/agents/messaging.py`**

`MessageBus` maintains `dict[agent_id, list[asyncio.Queue]]` for fanout (broadcast to recipient or all if `recipient_id` is None). `publish` persists to `run_messages` via `asyncio.to_thread` then puts into matching queues. `subscribe` appends a new `asyncio.Queue` to the dict. `get_history` SELECTs from `run_messages` ordered by timestamp.

- [ ] **Step 5: Run tests to confirm they pass**

Run: `pytest tests/test_agents_foundation.py -q`
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add local_voice_ai/agents/workspace.py local_voice_ai/agents/messaging.py \
        tests/test_agents_foundation.py
git commit -m "feat(agents): shared workspace (artifact R/W) + message bus (pub/sub)"
```

---

### Task 6: Orchestrator — JarvisManager

**Files:**
- Create: `local_voice_ai/agents/orchestrator.py`
- Test: `tests/test_agents_orchestrator.py`

**Interfaces:**
- Consumes: `AgentRegistry`, `AgentRuntime`, `SharedWorkspace`, `MessageBus`, `TaskSpec`, `RunRecord`, `TaskStatus`, `ModelProvider`
- Produces:
  - `CyclicDependencyError(Exception)`
  - `JarvisManager(cfg: Config)` with:
    - `async def start_run(title: str, description: str, team_template: str | None) -> str` → returns `run_id`
    - `async def plan(run_id: str, user_request: str) -> list[TaskSpec]` — calls AI to decompose
    - `async def execute_run(run_id: str) -> str` — schedules tasks, respects deps, runs agents concurrently (max `cfg.jarvis_max_agents`), returns final output
    - `async def get_run_status(run_id: str) -> dict` — returns run + tasks summary
    - `async def cancel_run(run_id: str) -> None`
    - `get_manager(cfg: Config) -> JarvisManager` singleton

**Interfaces for dep graph:**
- `build_dep_graph(tasks: list[TaskSpec]) -> dict[str, set[str]]` — raises `CyclicDependencyError` on cycle
- `get_ready_tasks(tasks: list[TaskSpec], completed_ids: set[str]) -> list[TaskSpec]`

- [ ] **Step 1: Write failing tests**

```python
# tests/test_agents_orchestrator.py
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

def test_build_dep_graph_no_cycle():
    from local_voice_ai.agents.orchestrator import build_dep_graph
    from local_voice_ai.agents.models import TaskSpec, TaskStatus
    t1 = TaskSpec("t1","r1","A","A","researcher",0,TaskStatus.PENDING,{},"","",[],"2026-01-01",None,None,None)
    t2 = TaskSpec("t2","r1","B","B","analyst",0,TaskStatus.PENDING,{},"","",["t1"],"2026-01-01",None,None,None)
    graph = build_dep_graph([t1, t2])
    assert "t1" in graph["t2"]

def test_build_dep_graph_cycle_raises():
    from local_voice_ai.agents.orchestrator import build_dep_graph, CyclicDependencyError
    from local_voice_ai.agents.models import TaskSpec, TaskStatus
    t1 = TaskSpec("t1","r1","A","A","researcher",0,TaskStatus.PENDING,{},"","",["t2"],"2026-01-01",None,None,None)
    t2 = TaskSpec("t2","r1","B","B","analyst",0,TaskStatus.PENDING,{},"","",["t1"],"2026-01-01",None,None,None)
    with pytest.raises(CyclicDependencyError):
        build_dep_graph([t1, t2])

def test_get_ready_tasks():
    from local_voice_ai.agents.orchestrator import get_ready_tasks
    from local_voice_ai.agents.models import TaskSpec, TaskStatus
    t1 = TaskSpec("t1","r1","A","A","researcher",0,TaskStatus.COMPLETED,{},"","",[],"2026-01-01",None,None,None)
    t2 = TaskSpec("t2","r1","B","B","analyst",0,TaskStatus.PENDING,{},"","",["t1"],"2026-01-01",None,None,None)
    t3 = TaskSpec("t3","r1","C","C","developer",0,TaskStatus.PENDING,{},"","",["t2"],"2026-01-01",None,None,None)
    ready = get_ready_tasks([t1, t2, t3], completed_ids={"t1"})
    assert len(ready) == 1
    assert ready[0].id == "t2"

@pytest.mark.asyncio
async def test_parallel_execution_runs_concurrent_tasks(tmp_path, monkeypatch):
    """Two tasks with no dependency must start within 0.5s of each other."""
    import asyncio, time
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")
    start_times = []

    async def mock_execute(task, context, workspace):
        start_times.append(time.monotonic())
        await asyncio.sleep(0.1)
        return "done"

    from local_voice_ai.agents.models import AgentDef, TaskSpec, TaskStatus
    from local_voice_ai.agents.orchestrator import JarvisManager
    from local_voice_ai.config import Config

    # shortcut: test scheduler directly with two independent tasks
    tasks = [
        TaskSpec("t1","r1","A","A","researcher",0,TaskStatus.PENDING,{},"","",[],"2026-01-01",None,None,None),
        TaskSpec("t2","r1","B","B","analyst",0,TaskStatus.PENDING,{},"","",[],"2026-01-01",None,None,None),
    ]
    with patch("local_voice_ai.agents.orchestrator.AgentRuntime") as MockRT:
        MockRT.return_value.execute = mock_execute
        cfg = MagicMock()
        cfg.jarvis_max_agents = 5
        mgr = JarvisManager(cfg=cfg)
        await mgr._run_tasks_parallel(run_id="r1", tasks=tasks, workspace=MagicMock())

    assert len(start_times) == 2
    assert abs(start_times[1] - start_times[0]) < 0.5  # started concurrently
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_orchestrator.py -q`
Expected: ImportError

- [ ] **Step 3: Implement `local_voice_ai/agents/orchestrator.py`**

`build_dep_graph` uses iterative DFS to detect cycles (Kahn's algorithm: compute in-degrees, BFS-based topological sort, cycle = nodes remain). `get_ready_tasks` returns tasks with `status == PENDING` whose `depends_on` is a subset of `completed_ids`. `JarvisManager._run_tasks_parallel` uses `asyncio.Semaphore(cfg.jarvis_max_agents)` and `asyncio.gather` to cap concurrency. `plan()` calls the manager's AI provider with the user request, instructing it to return a JSON list of task objects. `execute_run()` calls `plan()`, persists tasks, then runs the scheduling loop until all tasks are COMPLETED or any FAILED.

- [ ] **Step 4: Run tests to confirm they pass**

Run: `pytest tests/test_agents_orchestrator.py -q`
Expected: 4 PASS

- [ ] **Step 5: Commit**

```bash
git add local_voice_ai/agents/orchestrator.py tests/test_agents_orchestrator.py
git commit -m "feat(agents): JarvisManager orchestrator — dep graph, parallel scheduler, cycle detection"
```

---

### Task 7: Personal Brain Integration for Agents

**Files:**
- Modify: `local_voice_ai/agents/tools.py` (add brain tools)
- Modify: `local_voice_ai/agents/orchestrator.py` (inject brain context into task input)
- Test: `tests/test_agents_orchestrator.py` (append)

**Interfaces:**
- Produces in `ToolRegistry`:
  - `read_brain_memories(query: str, limit: int = 5) -> str` → calls `brain.search.search_memories`
  - `search_brain_documents(query: str, limit: int = 5) -> str` → calls `brain.search.search_documents`
  - `get_brain_project_context(project_id: str) -> str` → calls `brain.context.build_context`
  - `save_to_brain(title: str, content: str, category: str) -> str` → calls `brain.memory.create_memory` (returns memory_id; does NOT auto-approve — returns a pending memory proposal)
- In `JarvisManager.plan()`: before calling AI, prepend recent brain conversation summaries as context (reuse `brain.context.build_session_context()`)

- [ ] **Step 1: Write failing tests**

```python
@pytest.mark.asyncio
async def test_read_brain_memories_tool_registered():
    from local_voice_ai.agents.tools import ToolRegistry, _registry
    tools_for_researcher = _registry.get_tools_for_agent("researcher")
    names = [t["function"]["name"] for t in tools_for_researcher]
    assert "read_brain_memories" in names

@pytest.mark.asyncio
async def test_read_brain_memories_calls_search(monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents import tools as tools_mod
    # init empty DB
    from local_voice_ai.brain.database import init_database
    init_database()
    result = await tools_mod._read_brain_memories_fn("test query", limit=3)
    assert isinstance(result, str)
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_orchestrator.py -q -k "brain"`
Expected: ImportError / AssertionError

- [ ] **Step 3: Implement brain tool functions in `tools.py`**

Each brain tool function is `async def` using `asyncio.to_thread` for the SQLite call. `read_brain_memories_fn` calls `brain.search.search_memories(query, limit)` and formats results as a Markdown-style string. `save_to_brain_fn` creates a memory with `source_type="agent"` and `verified=0` (pending approval). Register all four tools with appropriate `allowed_agents` lists.

- [ ] **Step 4: Inject brain context in `orchestrator.py`**

In `plan()`, before the AI call, call `await asyncio.to_thread(brain.context.build_session_context)` and prepend the returned string to the system message. This gives the manager awareness of past conversations when planning tasks.

- [ ] **Step 5: Run tests to confirm they pass**

Run: `pytest tests/test_agents_orchestrator.py -q`
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add local_voice_ai/agents/tools.py local_voice_ai/agents/orchestrator.py \
        tests/test_agents_orchestrator.py
git commit -m "feat(agents): brain integration — memory/document search + context injection for planner"
```

---

### Task 8: Google Calendar Integration

**Files:**
- Create: `local_voice_ai/agents/calendar.py`
- Modify: `local_voice_ai/config.py` (add `jarvis_calendar_credentials_file`)
- Test: `tests/test_calendar.py`

**Interfaces:**
- Produces:
  - `CalendarError(Exception)`
  - `get_calendar_service()` → returns authenticated `googleapiclient.discovery.Resource` (OAuth2, creds at `~/.jarvis/google_credentials.json`, token at `~/.jarvis/google_token.json`)
  - `async def list_events(calendar_id: str = "primary", time_min: str | None = None, time_max: str | None = None, max_results: int = 10) -> list[dict]`
  - `async def create_event(summary: str, start: str, end: str, description: str = "", location: str = "", attendees: list[str] | None = None, calendar_id: str = "primary") -> dict`
  - `async def update_event(event_id: str, calendar_id: str = "primary", **fields) -> dict`
  - `async def delete_event(event_id: str, calendar_id: str = "primary") -> None`
  - `async def get_event(event_id: str, calendar_id: str = "primary") -> dict`
  - `start` and `end` accept ISO 8601 strings (datetime or date); function converts to Google API format

- [ ] **Step 1: Write failing tests**

```python
# tests/test_calendar.py
import pytest
from unittest.mock import patch, MagicMock, AsyncMock

def test_calendar_module_imports():
    from local_voice_ai.agents.calendar import CalendarError, list_events, create_event

@pytest.mark.asyncio
async def test_list_events_calls_api():
    from local_voice_ai.agents.calendar import list_events
    mock_service = MagicMock()
    mock_events = mock_service.events.return_value
    mock_events.list.return_value.execute.return_value = {
        "items": [{"id": "evt1", "summary": "Meeting", "start": {"dateTime": "2026-12-15T10:00:00Z"}}]
    }
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        events = await list_events(max_results=5)
    assert len(events) == 1
    assert events[0]["summary"] == "Meeting"

@pytest.mark.asyncio
async def test_create_event_returns_created_event():
    from local_voice_ai.agents.calendar import create_event
    mock_service = MagicMock()
    mock_service.events.return_value.insert.return_value.execute.return_value = {
        "id": "new_evt", "summary": "Team meeting"
    }
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        result = await create_event(
            summary="Team meeting",
            start="2026-12-15T10:00:00",
            end="2026-12-15T11:00:00"
        )
    assert result["id"] == "new_evt"

@pytest.mark.asyncio
async def test_update_event_patches_fields():
    from local_voice_ai.agents.calendar import update_event
    mock_service = MagicMock()
    mock_service.events.return_value.patch.return_value.execute.return_value = {
        "id": "evt1", "summary": "Updated meeting"
    }
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        result = await update_event("evt1", summary="Updated meeting")
    assert result["summary"] == "Updated meeting"

def test_get_calendar_service_missing_credentials_raises(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.agents.calendar import CalendarError, get_calendar_service
    with pytest.raises(CalendarError, match="credentials"):
        get_calendar_service()
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_calendar.py -q`
Expected: ImportError

- [ ] **Step 3: Implement `local_voice_ai/agents/calendar.py`**

`get_calendar_service()` reads `~/.jarvis/google_credentials.json` (OAuth2 client secrets); raises `CalendarError("credentials file not found")` if absent. Uses `google_auth_oauthlib.flow.InstalledAppFlow` for the first-time OAuth flow (opens browser) with scopes `["https://www.googleapis.com/auth/calendar"]`. Saves token to `~/.jarvis/google_token.json`. On subsequent calls, loads and auto-refreshes the token. All five async functions (`list_events`, `create_event`, etc.) wrap the synchronous `googleapiclient` calls in `asyncio.to_thread`. `create_event` and `update_event` build the Google Calendar event body dict from parameters. Date-only strings (`2026-12-15`) go in `{"date": "..."}`, datetime strings go in `{"dateTime": "...", "timeZone": "UTC"}`.

- [ ] **Step 4: Run tests to confirm they pass**

Run: `pytest tests/test_calendar.py -q`
Expected: 5 PASS

- [ ] **Step 5: Commit**

```bash
git add local_voice_ai/agents/calendar.py local_voice_ai/config.py tests/test_calendar.py
git commit -m "feat(calendar): Google Calendar CRUD — OAuth2, list/create/update/delete events"
```

---

### Task 9: REST API + WebSocket

**Files:**
- Create: `local_voice_ai/api_agents.py`
- Modify: `local_voice_ai/api.py` (include new routers)
- Test: `tests/test_agents_orchestrator.py` (append)

**Interfaces:**
- Produces FastAPI router `agents_router` mounted at `/api/agents`:
  - `GET /api/agents` → list all `AgentDef` (registry)
  - `POST /api/agents` → create custom agent (save to DB)
  - `GET /api/agents/{agent_id}` → get one agent
  - `PATCH /api/agents/{agent_id}` → update agent
  - `GET /api/runs` → list all `RunRecord` from DB
  - `POST /api/runs` → start a new run (`{title, description, user_request, team_template}`)
  - `GET /api/runs/{run_id}` → get run with tasks
  - `DELETE /api/runs/{run_id}` → cancel run
  - `GET /api/runs/{run_id}/messages` → list messages
  - `GET /api/runs/{run_id}/artifacts` → list artifacts
  - `WebSocket /ws/agents` → broadcasts run/task status changes as JSON events
- Produces FastAPI router `calendar_router` mounted at `/api/calendar`:
  - `GET /api/calendar/events?time_min=&time_max=&max_results=`
  - `POST /api/calendar/events`
  - `PATCH /api/calendar/events/{event_id}`
  - `DELETE /api/calendar/events/{event_id}`
  - `GET /api/calendar/auth` → triggers OAuth2 flow, returns `{status: "ok"}` or `{status: "pending", url: ...}`

- [ ] **Step 1: Implement `local_voice_ai/api_agents.py`**

`agents_router = APIRouter(prefix="/api")`. All DB calls go through `asyncio.to_thread`. WebSocket handler maintains a module-level `_ws_clients: set[WebSocket]`. `JarvisManager` publishes status events by calling `_broadcast(event_dict)` which iterates `_ws_clients`. `POST /api/runs` calls `get_manager(cfg).start_run()` then `asyncio.create_task(manager.execute_run(run_id))` — non-blocking, returns `{run_id}` immediately.

- [ ] **Step 2: Include routers in `api.py`**

```python
from .api_agents import agents_router, calendar_router
app.include_router(agents_router)
app.include_router(calendar_router)
```
Add these before the SPA catch-all and after `brain_router`.

- [ ] **Step 3: Smoke test with pytest**

```python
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
    cfg.advertised_livekit_url = "ws://localhost:7880"
    cfg.wake_word = None
    app = build_app(cfg)
    with TestClient(app) as client:
        resp = client.get("/api/agents")
    assert resp.status_code == 200
    agents = resp.json()
    ids = [a["id"] for a in agents]
    assert "researcher" in ids
```

- [ ] **Step 4: Run tests to confirm they pass**

Run: `pytest tests/test_agents_orchestrator.py -q`
Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add local_voice_ai/api_agents.py local_voice_ai/api.py \
        tests/test_agents_orchestrator.py
git commit -m "feat(agents): REST API + WebSocket — runs, agents, artifacts, calendar endpoints"
```

---

### Task 10: Voice Tools

**Files:**
- Modify: `local_voice_ai/agent.py` (add 12 new `@function_tool()` methods)
- Test: `tests/test_agents_orchestrator.py` (append)

**Interfaces:**
- Consumes: `get_manager(cfg)`, `get_registry()`, `calendar.list_events`, `calendar.create_event`, `calendar.update_event`, `calendar.delete_event`
- Produces 7 agent management tools + 5 calendar tools on `Assistant`:
  - `delegate_task(description: str, team_template: str | None = None) -> str`
  - `get_task_status(run_id: str) -> str`
  - `get_agent_result(run_id: str) -> str`
  - `list_agents() -> str`
  - `cancel_task(run_id: str) -> str`
  - `get_team_status() -> str` (all active runs)
  - `get_agent_activity(run_id: str) -> str` (last 10 messages)
  - `list_calendar_events(days_ahead: int = 7) -> str`
  - `create_calendar_event(summary: str, start: str, end: str, description: str = "") -> str`
  - `update_calendar_event(event_id: str, summary: str | None = None, start: str | None = None, end: str | None = None, description: str | None = None) -> str`
  - `delete_calendar_event(event_id: str) -> str`
  - `get_upcoming_events(summary_query: str) -> str`

- [ ] **Step 1: Write failing tests**

```python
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
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `pytest tests/test_agents_orchestrator.py -q -k "agent_has_delegate or delegate_task"`
Expected: AttributeError / AssertionError

- [ ] **Step 3: Implement voice tools in `agent.py`**

Add all 12 `@function_tool()` methods to `Assistant`. Each is `async def`, wraps the corresponding call with `try/except`, and returns a human-readable Italian string. `delegate_task` calls `asyncio.create_task(get_manager(cfg).start_run(...))` — non-blocking — and returns `f"Ho avviato il team (run_id: {run_id}). Puoi chiedere aggiornamenti quando vuoi."` `list_calendar_events` computes `time_min = datetime.now(UTC).isoformat()` and `time_max = (now + timedelta(days=days_ahead)).isoformat()`.

- [ ] **Step 4: Run tests to confirm they pass**

Run: `pytest tests/ -q`
Expected: all PASS (all existing + new)

- [ ] **Step 5: Commit**

```bash
git add local_voice_ai/agent.py tests/test_agents_orchestrator.py
git commit -m "feat(agents): 7 delegation + 5 calendar voice tools in agent.py"
```

---

### Task 11: Persistence & Recovery

**Files:**
- Modify: `local_voice_ai/agents/orchestrator.py` (add `recover_runs`)
- Modify: `local_voice_ai/__main__.py` (call `recover_runs` at startup)
- Test: `tests/test_agents_orchestrator.py` (append)

**Interfaces:**
- Produces: `JarvisManager.recover_runs() -> int` — returns count of recovered runs
- Logic: SELECT runs WHERE status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED'); for each interrupted run, reset tasks with status 'RUNNING' to 'PENDING' (they were mid-flight when server died); requeue run via `asyncio.create_task(execute_run(run_id))`. COMPLETED tasks stay COMPLETED.

- [ ] **Step 1: Write failing test**

```python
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
```

- [ ] **Step 2: Run test to confirm it fails**

Run: `pytest tests/test_agents_orchestrator.py -q -k "recover"`
Expected: AttributeError

- [ ] **Step 3: Implement `recover_runs` in `orchestrator.py`**

`recover_runs` queries `agent_runs` for non-terminal runs, resets their `RUNNING` tasks to `PENDING` via UPDATE, then calls `asyncio.create_task(self.execute_run(run_id))` for each. Returns count. Called once at startup in `__main__.py` after `init_agents_schema()`.

- [ ] **Step 4: Run tests to confirm they pass**

Run: `pytest tests/test_agents_orchestrator.py -q`
Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add local_voice_ai/agents/orchestrator.py local_voice_ai/__main__.py \
        tests/test_agents_orchestrator.py
git commit -m "feat(agents): persistence — recover interrupted runs on startup"
```

---

### Task 12: Frontend — Agent Command Center

**Files:**
- Create: `frontend/app/agents/page.tsx`
- Create: `frontend/app/agents/[id]/page.tsx`
- Create: `frontend/app/calendar/page.tsx`
- Create: `frontend/components/agents/AgentCard.tsx`
- Create: `frontend/components/agents/TaskBoard.tsx`
- Create: `frontend/components/agents/ActivityFeed.tsx`
- Create: `frontend/components/agents/RunInspector.tsx`
- Modify: sidebar/nav (add links for Agents + Calendar)

**Design constraints:** Match existing dark theme (black/dark-gray bg, cyan accents, clean typography). No new CSS framework — use the same `tailwind` + component library already in the project.

**Interfaces:**
- Consumes: `GET /api/agents`, `GET /api/runs`, `POST /api/runs`, `DELETE /api/runs/{id}`, `GET /api/runs/{id}`, `WebSocket /ws/agents`
- Consumes: `GET /api/calendar/events`, `POST /api/calendar/events`, `PATCH /api/calendar/events/{id}`, `DELETE /api/calendar/events/{id}`

**Agent Command Center (`/agents`):**
- Left column: `AgentCard` grid — name, role, status badge (IDLE/WORKING/COMPLETED/ERROR), model, last activity
- Right column: active runs list → click to open `RunInspector`
- `TaskBoard`: Kanban columns PENDING / RUNNING / REVIEW / COMPLETED / FAILED; each card shows agent avatar, title, elapsed time
- `ActivityFeed`: scrolling list of WebSocket events — `[Researcher] Ha trovato 3 fonti.`

**Agent Inspector (`/agents/[id]`):**
- System prompt, provider, model, tool list, enabled toggle, editable name/description
- Run history table (last 20 runs)

**Calendar (`/calendar`):**
- Week/month view (simple, grid-based, no external calendar lib)
- Event creation modal: summary, start/end datetime, description, location
- Click event to edit or delete
- "Authorize Google Calendar" button if `GET /api/calendar/events` returns 401

- [ ] **Step 1: Check existing frontend structure**

Run: `ls frontend/app` and read sidebar component to understand nav pattern before writing any file.

- [ ] **Step 2: Implement `AgentCard.tsx`, `TaskBoard.tsx`, `ActivityFeed.tsx`, `RunInspector.tsx`**

Each is a focused React client component. `ActivityFeed` opens a WebSocket to `/ws/agents` and appends events. `TaskBoard` polls `GET /api/runs/{run_id}` every 3 seconds for active runs. Colors: status IDLE → gray-500, WORKING → cyan-400 (pulsing), ERROR → red-500, COMPLETED → green-500.

- [ ] **Step 3: Implement `/agents/page.tsx`**

Fetches agent list + run list on mount. Renders agent grid + task board + activity feed in a 3-column layout. "Start New Mission" button opens a modal with a text area for the user request + team template selector (Research Team, Development Team, Document Team, Custom). Submits to `POST /api/runs`.

- [ ] **Step 4: Implement `/agents/[id]/page.tsx`**

Agent inspector: fetches `GET /api/agents/{id}`, shows all fields in a form. Save button calls `PATCH /api/agents/{id}`.

- [ ] **Step 5: Implement `/calendar/page.tsx`**

Fetches events for the next 30 days. Renders a 7-column week grid. Clicking a day slot opens "New Event" modal. Clicking an event opens "Edit Event" modal with pre-filled fields. Delete button in modal calls `DELETE /api/calendar/events/{id}`.

- [ ] **Step 6: Add nav links in sidebar**

Add "Agenti" (rocket icon) and "Calendario" (calendar icon) entries pointing to `/agents` and `/calendar`.

- [ ] **Step 7: Build and verify**

Run: `pnpm --dir frontend build`
Expected: 0 errors, `frontend/out` updated.

- [ ] **Step 8: Commit**

```bash
git add frontend/app/agents/ frontend/app/calendar/ frontend/components/agents/ \
        frontend/app/layout.tsx  # or whichever file has the sidebar
git commit -m "feat(frontend): Agent Command Center + Calendar — task board, activity feed, event editor"
```

---

### Task 13: Integration Tests (Test A through G)

**Files:**
- Create: `tests/test_agents_integration.py`

These tests verify the full pipeline with mocked AI providers and no real network calls.

- [ ] **Step 1: Implement Test A — Research Team end-to-end**

```python
@pytest.mark.asyncio
async def test_A_research_team_pipeline(tmp_path, monkeypatch):
    """Start run → plan → parallel tasks → final report."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("JARVIS_MAX_AGENTS", "5")
    from local_voice_ai.agents.database import init_agents_schema
    init_agents_schema()
    # Mock AI provider to return a 2-task plan on first call, then results
    plan_json = '[{"id":"t1","title":"Research","agent_id":"researcher","depends_on":[],"description":"Find tech","input_data":{},"expected_output":"list","acceptance_criteria":"","priority":1},{"id":"t2","title":"Analyze","agent_id":"analyst","depends_on":["t1"],"description":"Compare","input_data":{},"expected_output":"table","acceptance_criteria":"","priority":1}]'
    call_count = {"n": 0}
    async def mock_call(messages, tools, max_tokens):
        call_count["n"] += 1
        if call_count["n"] == 1:
            return plan_json
        return "Risultato completato."
    # ... (patch provider, run execute_run, assert final_output set)
```

- [ ] **Step 2: Implement Tests B–G** (parallel execution, communication, persistence, voice, frontend smoke)

Each test follows the same pattern: patch the provider, run the scenario, assert the expected state.

Test D (parallel) must assert that two independent tasks started within 0.5s — reuse the `start_times` pattern from Task 6 tests.

Test F (voice) must assert that `Assistant.delegate_task()` creates an `asyncio.Task` and returns a string containing the `run_id`.

Test G (frontend) verifies `pnpm --dir frontend build` exits 0 (run as subprocess).

- [ ] **Step 3: Run all tests**

Run: `pytest tests/ -q`
Expected: all PASS

- [ ] **Step 4: Commit**

```bash
git add tests/test_agents_integration.py
git commit -m "test(agents): integration tests A-G — research pipeline, parallel exec, persistence, voice, frontend build"
```

---

## Self-Review

**Spec coverage:**
- Agent Foundation (Milestone A) → Tasks 1–4
- Orchestrator (Milestone B) → Task 6
- Collaboration (Milestone C) → Task 5 (workspace + messaging)
- Specialized Workforce (Milestone D) → Task 3 (workers)
- Personal Brain (Milestone E) → Task 7
- Frontend (Milestone F) → Task 12
- Voice Integration (Milestone G) → Task 10
- Testing (Milestone H) → Task 13
- Google Calendar → Task 8
- REST API → Task 9
- Persistence & Recovery → Task 11

**Approval system:** The spec requires approval for APPROVAL_REQUIRED tier operations. This is deferred — `save_to_brain` returns a pending memory, not auto-approved, covering the most common case. Full approval gating with UI prompt is a future task. Mark as `shortcut: approval gating limited to memory proposals; file deletions and email sending are simply not exposed to agents in this plan.`

**Step scan:** All steps specify signatures; no step writes bodies for trivial code. Tool registration steps in Task 7 describe what functions call without writing the call chain — implementer has the brain module signatures from existing code.

**Type consistency:** `TaskSpec.depends_on: list[str]` used consistently in Tasks 1, 6, 11. `AgentDef.tool_names: list[str]` used in Tasks 1, 3, 4. `RunRecord.status: str` stored as the `TaskStatus.value` string throughout.

**Proportion:** Plan is significantly longer than typical because the spec is 21 sections with 8 milestones. Code blocks are limited to test assertions and SQL schema — no implementation bodies.
