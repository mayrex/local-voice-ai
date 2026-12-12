# Brain↔Voice Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the loop between Jarvis's voice sessions and the Personal Brain — conversations are saved during sessions, the agent uses brain context at start, memories automatically populate the Knowledge Graph, and sessions end with auto-generated titles and summaries.

**Architecture:** Four targeted changes to existing modules: (1) `agent.py` saves conversations + messages live during the session and passes `conv_id` to end-of-session extraction; (2) `session_extractor.py` gains a Gemini-powered title/summary generator called at session close; (3) `brain/memory.py` fires a background KG-extraction task whenever a substantial memory is created; (4) `brain/context.py` enriches the session-start context string with recent conversation summaries.

**Tech Stack:** Python asyncio, LiveKit Agents, google.genai (gemini-2.0-flash-lite), SQLite via existing brain modules, pytest-asyncio.

**Spec:** Brainstorming session — direction A: "ogni sessione vocale → salva conversazione → estrae memorie automaticamente → le usa come contesto nelle prossime sessioni."

## Global Constraints

- Python `.venv/Scripts/python` on Windows; use `asyncio.to_thread()` for all SQLite calls
- Never block the LiveKit event loop — all brain writes are fire-and-forget `asyncio.create_task()` from sync callbacks
- Gemini model: `gemini-2.0-flash-lite` (same as existing smart_memory and brain_chat)
- `GOOGLE_API_KEY` may be absent; every Gemini call must degrade gracefully (return defaults, log at DEBUG)
- Existing tests must continue to pass — no breaking changes to public function signatures
- Italian copy where user-visible strings are added
- Run `pytest -q` after every task; run `pnpm --dir frontend build` only if frontend is touched (it is not in this plan)

## Review Focus

- **Empty transcript on disconnect** (0 messages): `_run_extraction` is called with an empty string; `generate_conversation_title_summary` must return `("Conversazione", "")` without calling Gemini, and `close_conversation` must still be called.
- **Missing GOOGLE_API_KEY**: title/summary generation must return defaults silently; extraction already handles this but the new code path must too.
- **conv_id = None when brain DB unavailable at session start**: `create_conversation` may throw; `conv_id` stays `None`; subsequent `_save_message` and `close_conversation` calls must be guarded with `if conv_id`.
- **Duplicate session extraction** (agent restarted while room stays open): `_processed_sessions` guard in `extract_and_save` already handles memory dedup; `close_conversation` is idempotent for `ended_at` (UPDATE WHERE id=?) — no extra guard needed, but confirm in test.
- **KG extraction failure must not fail memory creation**: `_extract_kg_if_substantial` catches all exceptions and logs at WARNING; the caller (`create_memory`) must not propagate errors from the background task.

---

## Task 1: Save voice conversations to brain during sessions

**Files:**
- Modify: `local_voice_ai/agent.py` (entrypoint function, ~lines 1620–1705)
- Test: `tests/test_brain_voice.py` (create new file)

**Interfaces:**
- Consumes:
  - `from .brain import conversations as _conversations`
  - `from .brain.models import ConversationCreate, MessageCreate` (add to agent.py imports)
  - `_conversations.create_conversation(data: ConversationCreate) -> Conversation`
  - `_conversations.add_message(conv_id: str, data: MessageCreate) -> Message`
- Produces:
  - `conv_id: str | None` — closure variable inside `entrypoint()`, consumed by Task 2

- [ ] **Step 1: Write failing tests**

```python
# tests/test_brain_voice.py
import asyncio
import pytest
from unittest.mock import patch, AsyncMock, MagicMock


@pytest.mark.asyncio
async def test_entrypoint_creates_conversation():
    """create_conversation is called once with the session's session_id."""
    fake_conv = MagicMock()
    fake_conv.id = "conv-abc"
    with (
        patch("local_voice_ai.agent._conversations") as mock_convs,
        patch("local_voice_ai.agent.build_session_context", new=AsyncMock(return_value="")),
    ):
        mock_convs.create_conversation = AsyncMock(return_value=fake_conv)
        mock_convs.add_message = AsyncMock()
        # call entrypoint indirectly via the helper that creates conv_id
        from local_voice_ai.agent import _create_session_conversation
        result = await _create_session_conversation("sid-1")
    assert result == "conv-abc"
    mock_convs.create_conversation.assert_awaited_once()
    args = mock_convs.create_conversation.call_args[0][0]
    assert args.session_id == "sid-1"


@pytest.mark.asyncio
async def test_save_message_calls_add_message():
    with patch("local_voice_ai.agent._conversations") as mock_convs:
        mock_convs.add_message = AsyncMock()
        from local_voice_ai.agent import _save_brain_message
        await _save_brain_message("conv-1", "user", "Ciao Jarvis")
    mock_convs.add_message.assert_awaited_once()
    cid, msg = mock_convs.add_message.call_args[0]
    assert cid == "conv-1"
    assert msg.role == "user"
    assert msg.content == "Ciao Jarvis"


@pytest.mark.asyncio
async def test_save_message_ignores_brain_errors():
    with patch("local_voice_ai.agent._conversations") as mock_convs:
        mock_convs.add_message = AsyncMock(side_effect=Exception("db error"))
        from local_voice_ai.agent import _save_brain_message
        # must not raise
        await _save_brain_message("conv-1", "user", "text")


@pytest.mark.asyncio
async def test_create_conversation_failure_returns_none():
    with patch("local_voice_ai.agent._conversations") as mock_convs:
        mock_convs.create_conversation = AsyncMock(side_effect=Exception("db error"))
        from local_voice_ai.agent import _create_session_conversation
        result = await _create_session_conversation("sid-fail")
    assert result is None
```

- [ ] **Step 2: Run tests to verify they fail**

```
.venv/Scripts/python -m pytest tests/test_brain_voice.py -v
```
Expected: ImportError or AttributeError (`_create_session_conversation` not defined)

- [ ] **Step 3: Add imports and two module-level helpers to `agent.py`**

Add to imports block (after existing brain imports, ~line 29):
```python
from .brain import conversations as _conversations
from .brain.models import ConversationCreate, MessageCreate
```

Add two module-level async functions (after the `Assistant` class definition, before `entrypoint`):

```python
async def _create_session_conversation(session_id: str) -> str | None:
    """Create a conversation record in the brain. Returns conv_id or None on error."""
    try:
        conv = await _conversations.create_conversation(
            ConversationCreate(session_id=session_id)
        )
        return conv.id
    except Exception:
        logger.warning("Failed to create brain conversation record")
        return None


async def _save_brain_message(conv_id: str, role: str, content: str) -> None:
    """Append a message to the brain conversation. Fire-and-forget safe."""
    try:
        await _conversations.add_message(conv_id, MessageCreate(role=role, content=content))
    except Exception:
        logger.debug("Failed to save message to brain conversation %s", conv_id)
```

- [ ] **Step 4: Wire conversation lifecycle in `entrypoint()`**

In the `entrypoint()` function, after `await session.start(...)`:

```python
conv_id: str | None = await _create_session_conversation(session_id)
```

In `_on_user_speech` callback, after `assistant._append_turn("user", text)`:
```python
if conv_id:
    asyncio.create_task(_save_brain_message(conv_id, "user", text))
```

In `_on_agent_speech` callback, after `assistant._append_turn("assistant", text)`:
```python
if conv_id:
    asyncio.create_task(_save_brain_message(conv_id, "assistant", text))
```

Pass `conv_id` to `_run_extraction`:
```python
# In _on_disconnect:
asyncio.create_task(_run_extraction(transcript, session_id, conv_id))

# _run_extraction signature becomes:
async def _run_extraction(transcript: str, sid: str, conv_id: str | None = None) -> None:
```

- [ ] **Step 5: Run tests to verify they pass**

```
.venv/Scripts/python -m pytest tests/test_brain_voice.py -v
```
Expected: 4 PASS

- [ ] **Step 6: Run full test suite to verify no regressions**

```
.venv/Scripts/python -m pytest -q
```
Expected: existing failures unchanged, no new failures

- [ ] **Step 7: Commit**

```bash
git add local_voice_ai/agent.py tests/test_brain_voice.py
git commit -m "feat(brain): save voice sessions as conversations in brain"
```

---

## Task 2: Auto-generate conversation title and summary on session end

**Files:**
- Modify: `local_voice_ai/brain/session_extractor.py`
- Modify: `local_voice_ai/agent.py` (pass `conv_id` through `_run_extraction`)
- Test: `tests/test_session_extractor.py` (extend existing file)

**Interfaces:**
- Consumes:
  - `conv_id: str | None` from Task 1 closure, forwarded by `_run_extraction`
  - `from . import conversations as _conversations` (add to session_extractor.py)
- Produces:
  - `generate_conversation_title_summary(transcript: str) -> tuple[str, str]` — public async function in `session_extractor.py`
  - `extract_and_save(transcript, session_id, conv_id=None)` — extended signature

- [ ] **Step 1: Write failing tests** (append to `tests/test_session_extractor.py`)

```python
@pytest.mark.asyncio
async def test_generate_title_summary_no_api_key(monkeypatch):
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    from local_voice_ai.brain.session_extractor import generate_conversation_title_summary
    title, summary = await generate_conversation_title_summary("USER: Ciao\nASSISTANT: Ciao!")
    assert title == "Conversazione"
    assert summary == ""


@pytest.mark.asyncio
async def test_generate_title_summary_empty_transcript():
    from local_voice_ai.brain.session_extractor import generate_conversation_title_summary
    title, summary = await generate_conversation_title_summary("")
    assert title == "Conversazione"
    assert summary == ""


@pytest.mark.asyncio
async def test_generate_title_summary_calls_gemini(monkeypatch):
    monkeypatch.setenv("GOOGLE_API_KEY", "fake")
    fake_response = type("R", (), {"text": '{"title": "Test sessione", "summary": "Breve riepilogo."}'})()
    with patch("local_voice_ai.brain.session_extractor._call_genai_sync",
               return_value='{"title": "Test sessione", "summary": "Breve riepilogo."}'):
        from local_voice_ai.brain.session_extractor import generate_conversation_title_summary
        title, summary = await generate_conversation_title_summary("USER: test")
    assert title == "Test sessione"
    assert "riepilogo" in summary


@pytest.mark.asyncio
async def test_extract_and_save_calls_close_conversation():
    fake_proposal = {
        "title": "X", "content": "Y", "category": "semantic",
        "tags": [], "confidence": 0.9, "auto_save": True,
    }
    with (
        patch("local_voice_ai.brain.session_extractor._smart_memory") as mock_sm,
        patch("local_voice_ai.brain.session_extractor._brain_memory") as mock_bm,
        patch("local_voice_ai.brain.session_extractor._conversations") as mock_convs,
        patch("local_voice_ai.brain.session_extractor.generate_conversation_title_summary",
              new=AsyncMock(return_value=("Titolo", "Riepilogo"))) as mock_gen,
    ):
        mock_sm.extract_memories_from_text = AsyncMock(return_value=[fake_proposal])
        mock_bm.create_memory = AsyncMock(return_value=type("M", (), {"id": "m1"})())
        mock_convs.close_conversation = AsyncMock()
        from local_voice_ai.brain.session_extractor import extract_and_save, _processed_sessions
        _processed_sessions.discard("sid-t2")
        await extract_and_save("USER: ciao", session_id="sid-t2", conv_id="conv-t2")
    mock_convs.close_conversation.assert_awaited_once_with(
        "conv-t2", title="Titolo", summary="Riepilogo"
    )
```

- [ ] **Step 2: Run tests to verify they fail**

```
.venv/Scripts/python -m pytest tests/test_session_extractor.py -v
```
Expected: ImportError or AttributeError for `generate_conversation_title_summary`

- [ ] **Step 3: Add `generate_conversation_title_summary` to `session_extractor.py`**

Add imports at top:
```python
from . import conversations as _conversations
```

Add module-level sync helper (called via `asyncio.to_thread`):
```python
def _call_genai_sync(prompt: str) -> str:
    """Call Gemini synchronously; returns raw text or raises."""
    import google.genai as genai  # noqa: PLC0415
    api_key = os.getenv("GOOGLE_API_KEY", "")
    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(model="gemini-2.0-flash-lite", contents=prompt)
    return response.text.strip()
```

Add public async function:
```python
async def generate_conversation_title_summary(transcript: str) -> tuple[str, str]:
    """Generate a short title and 2-3 sentence summary for a session transcript.

    Returns ("Conversazione", "") when GOOGLE_API_KEY is absent, transcript is
    empty, or Gemini fails.
    """
    if not transcript.strip() or not os.getenv("GOOGLE_API_KEY", ""):
        return ("Conversazione", "")

    prompt = f"""Leggi questa trascrizione e restituisci SOLO JSON valido:
{{"title": "<titolo breve max 60 caratteri>", "summary": "<riepilogo 2-3 frasi in italiano>"}}

TRASCRIZIONE:
{transcript[:2000]}"""

    try:
        raw = await asyncio.to_thread(_call_genai_sync, prompt)
        import json, re  # noqa: PLC0415
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return ("Conversazione", "")
        data = json.loads(match.group())
        title = str(data.get("title", "Conversazione"))[:60] or "Conversazione"
        summary = str(data.get("summary", ""))
        return (title, summary)
    except Exception:
        logger.debug("generate_conversation_title_summary failed", exc_info=True)
        return ("Conversazione", "")
```

- [ ] **Step 4: Extend `extract_and_save` signature and body**

Change signature:
```python
async def extract_and_save(transcript: str, session_id: str, conv_id: str | None = None) -> int:
```

After `_processed_sessions.add(session_id)`, add:
```python
if conv_id:
    title, summary = await generate_conversation_title_summary(transcript)
    try:
        await _conversations.close_conversation(conv_id, title=title, summary=summary)
    except Exception:
        logger.warning("Failed to close conversation %s in brain", conv_id)
```

- [ ] **Step 5: Update `_run_extraction` call in `agent.py`**

Pass `conv_id` to `extract_and_save`:
```python
n = await extract_and_save(transcript, sid, conv_id=conv_id)
```

(The `_run_extraction` signature already accepts `conv_id=None` from Task 1 Step 4.)

- [ ] **Step 6: Run tests to verify they pass**

```
.venv/Scripts/python -m pytest tests/test_session_extractor.py -v
```
Expected: all tests PASS (including the 3 existing ones)

- [ ] **Step 7: Run full suite**

```
.venv/Scripts/python -m pytest -q
```

- [ ] **Step 8: Commit**

```bash
git add local_voice_ai/brain/session_extractor.py local_voice_ai/agent.py tests/test_session_extractor.py
git commit -m "feat(brain): auto-generate conversation title and summary at session end"
```

---

## Task 3: Auto-populate Knowledge Graph when memories are created

**Files:**
- Modify: `local_voice_ai/brain/memory.py`
- Test: `tests/test_brain_voice.py` (extend)

**Interfaces:**
- Consumes: `from . import knowledge_graph as _knowledge_graph` (lazy import inside function to avoid circular imports)
- Produces: `_extract_kg_if_substantial(mem_id: str, content: str) -> None` — module-level private async coroutine

- [ ] **Step 1: Write failing tests** (append to `tests/test_brain_voice.py`)

```python
@pytest.mark.asyncio
async def test_extract_kg_if_substantial_skips_short_content():
    """Content <= 100 chars skips KG extraction entirely."""
    with patch("local_voice_ai.brain.memory._knowledge_graph") as mock_kg:
        mock_kg.extract_and_store = AsyncMock()
        from local_voice_ai.brain.memory import _extract_kg_if_substantial
        await _extract_kg_if_substantial("mem-1", "short")
    mock_kg.extract_and_store.assert_not_awaited()


@pytest.mark.asyncio
async def test_extract_kg_if_substantial_calls_extract_for_long_content():
    with patch("local_voice_ai.brain.memory._knowledge_graph") as mock_kg:
        mock_kg.extract_and_store = AsyncMock(return_value={"entities": 2, "relationships": 1})
        from local_voice_ai.brain.memory import _extract_kg_if_substantial
        await _extract_kg_if_substantial("mem-1", "b" * 150)
    mock_kg.extract_and_store.assert_awaited_once_with("b" * 150, source_id="mem-1")


@pytest.mark.asyncio
async def test_extract_kg_if_substantial_swallows_errors():
    with patch("local_voice_ai.brain.memory._knowledge_graph") as mock_kg:
        mock_kg.extract_and_store = AsyncMock(side_effect=Exception("KG error"))
        from local_voice_ai.brain.memory import _extract_kg_if_substantial
        # must not raise
        await _extract_kg_if_substantial("mem-1", "c" * 150)
```

- [ ] **Step 2: Run tests to verify they fail**

```
.venv/Scripts/python -m pytest tests/test_brain_voice.py::test_extract_kg_if_substantial_skips_short_content -v
```
Expected: ImportError (`_extract_kg_if_substantial` not defined)

- [ ] **Step 3: Add `_extract_kg_if_substantial` to `memory.py`**

Add near top of file (after existing imports), lazy-import KG inside the function:

```python
_KG_MIN_CONTENT_LEN = 100  # skip KG extraction for very short memories
```

Add module-level async function (after the existing public async functions):

```python
async def _extract_kg_if_substantial(mem_id: str, content: str) -> None:
    """Fire KG entity extraction for a new memory. Errors are swallowed."""
    if len(content) <= _KG_MIN_CONTENT_LEN:
        return
    try:
        from . import knowledge_graph as _knowledge_graph  # noqa: PLC0415
        await _knowledge_graph.extract_and_store(content, source_id=mem_id)
    except Exception:
        logger.warning("KG extraction failed for memory %s", mem_id, exc_info=True)
```

- [ ] **Step 4: Wire into `create_memory`**

At the end of `create_memory()`, after `return mem`, add before the return:

```python
asyncio.create_task(_extract_kg_if_substantial(mem.id, data.content))
return mem
```

(Replace the existing bare `return mem` with the two lines above.)

- [ ] **Step 5: Run tests to verify they pass**

```
.venv/Scripts/python -m pytest tests/test_brain_voice.py -v
```
Expected: all tests PASS (Task 1 tests + 3 new KG tests)

- [ ] **Step 6: Run full suite**

```
.venv/Scripts/python -m pytest -q
```

- [ ] **Step 7: Commit**

```bash
git add local_voice_ai/brain/memory.py tests/test_brain_voice.py
git commit -m "feat(brain): auto-extract Knowledge Graph entities on memory creation"
```

---

## Task 4: Enrich session context with recent conversation summaries

**Files:**
- Modify: `local_voice_ai/brain/context.py`
- Test: `tests/test_brain_context.py` (extend existing file)

**Interfaces:**
- Consumes:
  - `from . import conversations as _conversations`
  - `_conversations.list_conversations(limit=3) -> tuple[list[Conversation], int]`
  - `Conversation.summary: str | None`, `Conversation.title: str | None`, `Conversation.ended_at: datetime | None`
- Produces: `build_session_context(limit: int = 10) -> str` — same signature, richer output

- [ ] **Step 1: Write failing tests** (append to `tests/test_brain_context.py`)

```python
@pytest.mark.asyncio
async def test_build_session_context_includes_conversation_summaries():
    from local_voice_ai.brain.models import Memory, MemoryCategory, MemoryStatus, SourceType
    from local_voice_ai.brain.models import Conversation
    from datetime import datetime, timezone
    fake_conv = Conversation(
        id="c1", session_id="s1", title="Riunione progetto",
        summary="Abbiamo discusso le priorità del Q1.",
        started_at=datetime.now(timezone.utc), ended_at=datetime.now(timezone.utc),
        message_count=5,
    )
    with (
        patch("local_voice_ai.brain.context._brain_memory") as mock_mem,
        patch("local_voice_ai.brain.context._conversations") as mock_convs,
    ):
        mock_mem.list_memories = AsyncMock(return_value=([], 0))
        mock_convs.list_conversations = AsyncMock(return_value=([fake_conv], 1))
        from local_voice_ai.brain.context import build_session_context
        result = await build_session_context()
    assert "Riunione progetto" in result
    assert "priorità del Q1" in result


@pytest.mark.asyncio
async def test_build_session_context_skips_conversations_without_summary():
    from local_voice_ai.brain.models import Conversation
    from datetime import datetime, timezone
    no_summary_conv = Conversation(
        id="c2", session_id="s2", title="Conversazione",
        summary=None,
        started_at=datetime.now(timezone.utc), ended_at=datetime.now(timezone.utc),
        message_count=2,
    )
    with (
        patch("local_voice_ai.brain.context._brain_memory") as mock_mem,
        patch("local_voice_ai.brain.context._conversations") as mock_convs,
    ):
        mock_mem.list_memories = AsyncMock(return_value=([], 0))
        mock_convs.list_conversations = AsyncMock(return_value=([no_summary_conv], 1))
        from local_voice_ai.brain.context import build_session_context
        result = await build_session_context()
    assert result == ""


@pytest.mark.asyncio
async def test_build_session_context_conversations_error_is_swallowed():
    """Conversation fetch failure does not break context building."""
    from local_voice_ai.brain.models import Memory, MemoryCategory, MemoryStatus, SourceType
    from datetime import datetime, timezone
    fake_mem = Memory(
        id="1", title="Prova", content="Contenuto",
        category=MemoryCategory.SEMANTIC, status=MemoryStatus.ACTIVE,
        source_type=SourceType.MANUAL, reliability=1.0, verified=True,
        created_at=datetime.now(timezone.utc), updated_at=datetime.now(timezone.utc),
    )
    with (
        patch("local_voice_ai.brain.context._brain_memory") as mock_mem,
        patch("local_voice_ai.brain.context._conversations") as mock_convs,
    ):
        mock_mem.list_memories = AsyncMock(return_value=([fake_mem], 1))
        mock_convs.list_conversations = AsyncMock(side_effect=Exception("db error"))
        from local_voice_ai.brain.context import build_session_context
        result = await build_session_context()
    assert "Prova" in result  # memories still returned
```

- [ ] **Step 2: Run tests to verify they fail**

```
.venv/Scripts/python -m pytest tests/test_brain_context.py -v
```
Expected: 3 new tests FAIL (ImportError or mock not called)

- [ ] **Step 3: Rewrite `context.py`**

Replace the entire file contents:

```python
"""Brain context injection — builds a formatted string of recent active memories
and conversation summaries for injection into Jarvis's system instructions at
session start.
"""
from __future__ import annotations

from . import conversations as _conversations
from . import memory as _brain_memory


async def build_session_context(limit: int = 10) -> str:
    """Return recent memories + conversation summaries as a formatted string.

    Errors from either source are swallowed so agent startup is never blocked.
    """
    parts: list[str] = []

    # --- Recent active memories ---
    try:
        memories, _ = await _brain_memory.list_memories(status="active", limit=limit)
        if memories:
            lines = [f"- [{m.category}] {m.title}: {m.content}" for m in memories]
            parts.append("Ricordi rilevanti dall'utente:\n" + "\n".join(lines))
    except Exception:
        pass

    # --- Recent conversation summaries (closed sessions with a summary) ---
    try:
        convs, _ = await _conversations.list_conversations(limit=10)
        summarised = [c for c in convs if c.summary and c.ended_at][:3]
        if summarised:
            lines = [
                f"- {c.title or 'Conversazione'}: {c.summary}"
                for c in summarised
            ]
            parts.append("Conversazioni recenti:\n" + "\n".join(lines))
    except Exception:
        pass

    return "\n\n".join(parts)
```

- [ ] **Step 4: Run tests to verify they pass**

```
.venv/Scripts/python -m pytest tests/test_brain_context.py -v
```
Expected: all 5 tests (2 existing + 3 new) PASS

- [ ] **Step 5: Run full suite**

```
.venv/Scripts/python -m pytest -q
```

- [ ] **Step 6: Commit**

```bash
git add local_voice_ai/brain/context.py tests/test_brain_context.py
git commit -m "feat(brain): enrich session context with recent conversation summaries"
```
