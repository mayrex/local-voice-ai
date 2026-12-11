# Jarvis Deep Memory — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Jarvis accumulate knowledge automatically — every voice session is transcribed, memories are extracted by Gemini post-session, and relevant past context is injected at session start so Jarvis genuinely remembers across conversations.

**Architecture:** Three-layer: (1) accumulate turns in-process during a session, (2) on disconnect extract memories using the existing `smart_memory.extract_memories_from_text()`, (3) on connect query the brain for relevant recent context and inject it into Jarvis's initial instructions. A pending-review API + UI badge surfaces auto-extracted memories for human approval.

**Tech Stack:** Python 3.13, livekit-agents, google-genai (already installed), FastAPI, SQLite brain (already built), Next.js frontend

**Spec:** `docs/superpowers/specs/2026-12-11-jarvis-redesign-design.md`

## Global Constraints

- Never block the event loop: all SQLite and Gemini calls use `asyncio.to_thread()`
- `GOOGLE_API_KEY` must be set; extraction silently returns `[]` when missing (existing behavior in smart_memory.py)
- Auto-save categories: `PROCEDURAL`, `PREFERENCE` (defined in smart_memory.py as `_AUTO_SAVE_CATEGORIES`)
- All other extracted memories get `status=MemoryStatus.PENDING_REVIEW`
- Python path on Windows: `.venv/Scripts/python`
- Run tests with: `.venv/Scripts/python -m pytest tests/ -q`

## Review Focus

- Empty transcript: `extract_and_save("")` must return 0 and not crash (smart_memory returns [] for empty text)
- Duplicate extraction: if `extract_and_save` is called twice for the same session_id (network glitch), memories should not be duplicated; guard with a session-level flag
- Context injection with no memories: `build_session_context()` when brain is empty must return `""` and not raise
- Transcript accumulation for Gemini Live: Gemini Live does not expose per-turn text in the same way as standard LLM; transcript must be built from `session.on("user_speech_committed")` events if available, with graceful fallback to empty string
- Pending review API with no pending: `GET /api/brain/memories/pending` must return `[]`, not 404

---

### Task 1: Transcript Accumulator

**Files:**
- Modify: `local_voice_ai/agent.py`

**Interfaces:**
- Produces: `Assistant._transcript_buffer: list[dict[str, str]]` initialized to `[]` in `__init__`; `Assistant._session_id: str | None = None`; method `Assistant._append_turn(role: str, content: str) -> None`

- [ ] **Step 1: Write failing test**

  In `tests/test_agent.py`, add:

  ```python
  def test_transcript_buffer_initialized():
    from local_voice_ai.agent import Assistant
    a = Assistant()
    assert a._transcript_buffer == []
    assert a._session_id is None

  def test_append_turn():
    from local_voice_ai.agent import Assistant
    a = Assistant()
    a._append_turn("user", "ciao")
    a._append_turn("assistant", "buongiorno")
    assert len(a._transcript_buffer) == 2
    assert a._transcript_buffer[0] == {"role": "user", "content": "ciao"}
  ```

- [ ] **Step 2: Run test to verify it fails**

  Run: `.venv/Scripts/python -m pytest tests/test_agent.py::test_transcript_buffer_initialized tests/test_agent.py::test_append_turn -v`
  Expected: FAIL (AttributeError)

- [ ] **Step 3: Add buffer to Assistant**

  In `Assistant.__init__` (add one if it does not exist, otherwise extend it):
  - `self._transcript_buffer: list[dict[str, str]] = []`
  - `self._session_id: str | None = None`
  - `self._extraction_done: bool = False`

  Add method:
  ```python
  def _append_turn(self, role: str, content: str) -> None:
      self._transcript_buffer.append({"role": role, "content": content})
  ```

- [ ] **Step 4: Run tests to verify passing**

  Run: `.venv/Scripts/python -m pytest tests/test_agent.py::test_transcript_buffer_initialized tests/test_agent.py::test_append_turn -v`
  Expected: PASS

- [ ] **Step 5: Commit**

  ```bash
  git add local_voice_ai/agent.py tests/test_agent.py
  git commit -m "feat: deep-memory — transcript accumulator on Assistant"
  ```

---

### Task 2: Brain Context Injector

**Files:**
- Create: `local_voice_ai/brain/context.py`
- Test: `tests/test_brain_context.py`

**Interfaces:**
- Produces: `async def build_session_context(limit: int = 10) -> str` — returns a formatted string of recent active memories for injection into Jarvis's instructions; returns `""` when brain has no memories or brain is unavailable

- [ ] **Step 1: Write failing test**

  Create `tests/test_brain_context.py`:

  ```python
  import pytest
  from unittest.mock import patch, AsyncMock

  @pytest.mark.asyncio
  async def test_build_session_context_empty_brain():
      with patch("local_voice_ai.brain.context._brain_memory") as mock_mem:
          mock_mem.list_memories = AsyncMock(return_value=[])
          from local_voice_ai.brain.context import build_session_context
          result = await build_session_context()
      assert result == ""

  @pytest.mark.asyncio
  async def test_build_session_context_formats_memories():
      from local_voice_ai.brain.models import Memory, MemoryCategory, MemoryStatus, SourceType
      from datetime import datetime, timezone
      fake_mem = Memory(
          id="1", title="Preferenza test", content="Risponde in breve la mattina",
          category=MemoryCategory.PREFERENCE, status=MemoryStatus.ACTIVE,
          source_type=SourceType.MANUAL, reliability=1.0, verified=True,
          created_at=datetime.now(timezone.utc), updated_at=datetime.now(timezone.utc),
      )
      with patch("local_voice_ai.brain.context._brain_memory") as mock_mem:
          mock_mem.list_memories = AsyncMock(return_value=[fake_mem])
          from local_voice_ai.brain.context import build_session_context
          result = await build_session_context()
      assert "Preferenza test" in result
      assert "Risponde in breve la mattina" in result
  ```

- [ ] **Step 2: Run test to verify it fails**

  Run: `.venv/Scripts/python -m pytest tests/test_brain_context.py -v`
  Expected: FAIL (ModuleNotFoundError)

- [ ] **Step 3: Implement build_session_context**

  Create `local_voice_ai/brain/context.py`:

  ```python
  # Signature
  async def build_session_context(limit: int = 10) -> str:
      """Return recent active memories as a formatted string for session injection."""
  ```

  Implementation: import `memory as _brain_memory` from `.`. Call `await _brain_memory.list_memories(limit=limit, status_filter="active")`. If the list is empty or the call raises, return `""`. Format each memory as `"- [{category}] {title}: {content}"`, join with newlines, prepend with `"Ricordi rilevanti dall'utente:\n"`.

- [ ] **Step 4: Run tests to verify passing**

  Run: `.venv/Scripts/python -m pytest tests/test_brain_context.py -v`
  Expected: PASS

- [ ] **Step 5: Inject context at session start in agent.py**

  In `my_agent()` in `agent.py`, after `session = AgentSession(...)` and before `session.start(...)`, add:

  ```python
  from .brain.context import build_session_context
  from .brain import get_brain_system
  try:
      get_brain_system()
      brain_ctx = await build_session_context(limit=10)
  except Exception:
      brain_ctx = ""
  ```

  Then pass `brain_ctx` to `Assistant()`:
  ```python
  assistant = Assistant(brain_context=brain_ctx)
  await session.start(agent=assistant, room=ctx.room)
  ```

  Add `brain_context: str = ""` parameter to `Assistant.__init__`. If non-empty, append it to the system instructions string as a final paragraph after the existing Italian instructions.

- [ ] **Step 6: Run tests**

  Run: `.venv/Scripts/python -m pytest tests/ -q`
  Expected: all pass

- [ ] **Step 7: Commit**

  ```bash
  git add local_voice_ai/brain/context.py tests/test_brain_context.py local_voice_ai/agent.py
  git commit -m "feat: deep-memory — brain context injection at session start"
  ```

---

### Task 3: Post-Session Memory Extractor

**Files:**
- Create: `local_voice_ai/brain/session_extractor.py`
- Modify: `local_voice_ai/agent.py`
- Test: `tests/test_session_extractor.py`

**Interfaces:**
- Consumes: `smart_memory.extract_memories_from_text(text, source, conversation_id)` (already exists); `memory.create_memory(MemoryCreate(...))` (already exists)
- Produces: `async def extract_and_save(transcript: str, session_id: str) -> int` — returns count of memories saved; idempotent (skips if `session_id` already processed)

- [ ] **Step 1: Write failing test**

  Create `tests/test_session_extractor.py`:

  ```python
  import pytest
  from unittest.mock import patch, AsyncMock

  @pytest.mark.asyncio
  async def test_extract_and_save_empty_transcript():
      from local_voice_ai.brain.session_extractor import extract_and_save
      count = await extract_and_save("", session_id="test-empty")
      assert count == 0

  @pytest.mark.asyncio
  async def test_extract_and_save_calls_extractor():
      fake_proposal = {
          "title": "Preferisce dark mode",
          "content": "L'utente preferisce sempre dark mode",
          "category": "preference",
          "tags": ["ui"],
          "confidence": 0.9,
          "auto_save": True,
      }
      with (
          patch("local_voice_ai.brain.session_extractor._smart_memory") as mock_sm,
          patch("local_voice_ai.brain.session_extractor._brain_memory") as mock_bm,
      ):
          mock_sm.extract_memories_from_text = AsyncMock(return_value=[fake_proposal])
          mock_bm.create_memory = AsyncMock()
          mock_bm.create_memory.return_value = type("M", (), {"id": "abc"})()
          from local_voice_ai.brain.session_extractor import extract_and_save
          count = await extract_and_save("testo sessione", session_id="test-1")
      assert count == 1
      mock_bm.create_memory.assert_called_once()

  @pytest.mark.asyncio
  async def test_extract_and_save_idempotent():
      fake_proposal = {"title": "X", "content": "Y", "category": "semantic",
                       "tags": [], "confidence": 0.9, "auto_save": True}
      with (
          patch("local_voice_ai.brain.session_extractor._smart_memory") as mock_sm,
          patch("local_voice_ai.brain.session_extractor._brain_memory") as mock_bm,
      ):
          mock_sm.extract_memories_from_text = AsyncMock(return_value=[fake_proposal])
          mock_bm.create_memory = AsyncMock(return_value=type("M",(),{"id":"x"})())
          from local_voice_ai.brain.session_extractor import extract_and_save, _processed_sessions
          _processed_sessions.clear()
          await extract_and_save("testo", session_id="dup-1")
          count2 = await extract_and_save("testo", session_id="dup-1")
      assert count2 == 0  # second call is a no-op
  ```

- [ ] **Step 2: Run test to verify it fails**

  Run: `.venv/Scripts/python -m pytest tests/test_session_extractor.py -v`
  Expected: FAIL (ModuleNotFoundError)

- [ ] **Step 3: Implement extract_and_save**

  Create `local_voice_ai/brain/session_extractor.py`:

  ```python
  # Module-level guard
  _processed_sessions: set[str] = set()

  # Signature
  async def extract_and_save(transcript: str, session_id: str) -> int:
      """Extract memories from a session transcript and save to brain.
      Returns count of memories saved. Idempotent per session_id.
      """
  ```

  Implementation:
  - If `session_id in _processed_sessions`, return 0
  - If `not transcript.strip()`, return 0
  - `proposals = await _smart_memory.extract_memories_from_text(transcript, source="voice_session", conversation_id=session_id)`
  - For each proposal: if `proposal["auto_save"]` is True → `MemoryStatus.ACTIVE`; else → `MemoryStatus.PENDING_REVIEW`. Build `MemoryCreate` with `source_type=SourceType.CONVERSATION`. Call `await _brain_memory.create_memory(mc)`.
  - `_processed_sessions.add(session_id)`, return count
  - Import `_smart_memory` from `.smart_memory` and `_brain_memory` from `.memory` at top of file

- [ ] **Step 4: Run tests to verify passing**

  Run: `.venv/Scripts/python -m pytest tests/test_session_extractor.py -v`
  Expected: PASS

- [ ] **Step 5: Hook into session disconnect in agent.py**

  In `my_agent()`, after `await ctx.connect()`, add an event listener for room disconnect. The LiveKit pattern is:

  ```python
  import uuid
  session_id = str(uuid.uuid4())
  assistant._session_id = session_id

  @ctx.room.on("disconnected")
  def _on_disconnect(*_):
      transcript = "\n".join(
          f"{t['role'].upper()}: {t['content']}"
          for t in assistant._transcript_buffer
      )
      asyncio.create_task(_run_extraction(transcript, session_id))

  async def _run_extraction(transcript: str, sid: str) -> None:
      from .brain.session_extractor import extract_and_save
      try:
          n = await extract_and_save(transcript, sid)
          logger.info("Extracted %d memories from session %s", n, sid)
      except Exception:
          logger.exception("Post-session extraction failed")
  ```

- [ ] **Step 6: Wire user speech to transcript buffer**

  In `my_agent()`, after `session.start(...)`, add:

  ```python
  @session.on("user_speech_committed")
  def _on_user_speech(ev):
      text = getattr(ev, "transcript", "") or getattr(ev, "text", "")
      if text:
          assistant._append_turn("user", text)

  @session.on("agent_speech_committed")
  def _on_agent_speech(ev):
      text = getattr(ev, "transcript", "") or getattr(ev, "text", "")
      if text:
          assistant._append_turn("assistant", text)
  ```

  Use `getattr(..., "", "")` defensively — event attribute names may differ across livekit-agents versions.

- [ ] **Step 7: Run all tests**

  Run: `.venv/Scripts/python -m pytest tests/ -q`
  Expected: all pass

- [ ] **Step 8: Commit**

  ```bash
  git add local_voice_ai/brain/session_extractor.py tests/test_session_extractor.py local_voice_ai/agent.py
  git commit -m "feat: deep-memory — post-session extraction + transcript accumulation from LiveKit events"
  ```

---

### Task 4: Pending Review API + Sidebar Badge

**Files:**
- Modify: `local_voice_ai/api_brain.py`
- Modify: `frontend/components/layout/sidebar.tsx`
- Test: `tests/test_api_brain_pending.py`

**Interfaces:**
- Produces: `GET /api/brain/memories/pending` → `list[Memory]`; `PATCH /api/brain/memories/{id}/review` → `Memory`; `GET /api/brain/memories/pending/count` → `{"count": int}`
- Consumes: `MemoryStatus.PENDING_REVIEW` from brain models; `memory.list_memories(status_filter="pending_review")` from brain.memory

- [ ] **Step 1: Write failing API test**

  Create `tests/test_api_brain_pending.py`:

  ```python
  import pytest
  from unittest.mock import patch, AsyncMock
  from fastapi.testclient import TestClient

  @pytest.fixture
  def client():
      with patch("local_voice_ai.api_brain.get_brain_system"):
          from local_voice_ai.api_brain import router
          from fastapi import FastAPI
          app = FastAPI()
          app.include_router(router)
          return TestClient(app)

  def test_pending_count_empty(client):
      with patch("local_voice_ai.api_brain._brain_memory") as m:
          m.list_memories = AsyncMock(return_value=[])
          resp = client.get("/memories/pending/count")
      assert resp.status_code == 200
      assert resp.json() == {"count": 0}

  def test_pending_list_empty(client):
      with patch("local_voice_ai.api_brain._brain_memory") as m:
          m.list_memories = AsyncMock(return_value=[])
          resp = client.get("/memories/pending")
      assert resp.status_code == 200
      assert resp.json() == []
  ```

- [ ] **Step 2: Run test to verify it fails**

  Run: `.venv/Scripts/python -m pytest tests/test_api_brain_pending.py -v`
  Expected: FAIL (routes not found)

- [ ] **Step 3: Add pending endpoints to api_brain.py**

  In `local_voice_ai/api_brain.py`, add after existing memory endpoints:

  ```python
  # Signatures
  @router.get("/memories/pending/count")
  async def get_pending_count() -> dict[str, int]: ...

  @router.get("/memories/pending")
  async def list_pending_memories(limit: int = 50) -> list[Memory]: ...

  @router.patch("/memories/{memory_id}/review")
  async def review_memory(memory_id: str, action: Literal["approve", "reject"]) -> Memory: ...
  ```

  `get_pending_count`: call `await _brain_memory.list_memories(status_filter="pending_review", limit=200)`, return `{"count": len(result)}`.
  `list_pending_memories`: call `await _brain_memory.list_memories(status_filter="pending_review", limit=limit)`, return list.
  `review_memory`: if `action == "approve"` → `update_memory(id, MemoryUpdate(status=MemoryStatus.ACTIVE))`; if `"reject"` → `update_memory(id, MemoryUpdate(status=MemoryStatus.ARCHIVED))`. Return updated memory.

- [ ] **Step 4: Run tests to verify passing**

  Run: `.venv/Scripts/python -m pytest tests/test_api_brain_pending.py -v`
  Expected: PASS

- [ ] **Step 5: Add sidebar badge (frontend)**

  In `frontend/components/layout/sidebar.tsx`:
  - Add a `usePendingCount()` hook at the top of the file: `useEffect` polling `GET /api/brain/memories/pending/count` every 30s, storing `count: number`.
  - On the Brain icon nav item, render an orange dot overlay when `count > 0`:

    ```tsx
    <div className="relative">
      <Brain size={18} weight={active ? 'fill' : 'regular'} />
      {pendingCount > 0 && (
        <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[var(--brain-warning)]" />
      )}
    </div>
    ```

- [ ] **Step 6: Build + test**

  Run: `pnpm --dir frontend build`
  Run: `.venv/Scripts/python -m pytest tests/ -q`
  Expected: both pass

- [ ] **Step 7: Commit**

  ```bash
  git add local_voice_ai/api_brain.py tests/test_api_brain_pending.py \
    frontend/components/layout/sidebar.tsx
  git commit -m "feat: deep-memory — pending review API + sidebar badge"
  ```

---

## Post-Plan Self-Review

**Spec coverage:** ✓ Transcript accumulation (T1), context injection (T2), post-session extraction (T3), pending review API (T4), sidebar badge (T4). `smart_memory.extract_memories_from_text` already exists — no reimplementation needed.

**Step scan:** Each step has one action. T3-Step5 (event wiring) is the most ambiguous — the defensive `getattr` pattern covers attribute name variations across livekit-agents versions.

**Type consistency:** `extract_and_save(transcript: str, session_id: str) -> int` referenced in T3 steps 3 and 5. `build_session_context(limit: int = 10) -> str` referenced in T2 steps 3 and 5.

**Review Focus items:** Empty-transcript test in T3-Step1. Idempotency test in T3-Step1. Empty-brain context test in T2-Step1. Pending-empty-list test in T4-Step1. Speech-event attribute fallback covered in T3-Step6 notes.
