"""Tests for local_voice_ai/brain/session_extractor.py."""
from unittest.mock import AsyncMock, patch

import pytest


@pytest.fixture
def isolated_brain(tmp_path, monkeypatch):
    """A fresh brain DB per test: extract_and_save records each session id and skips it on
    later runs, so the real ~/.jarvis/brain.db made these tests pass only once."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.brain.database import init_database
    init_database()


@pytest.mark.asyncio
async def test_extract_and_save_empty_transcript():
    from local_voice_ai.brain.session_extractor import extract_and_save
    count = await extract_and_save("", session_id="test-empty")
    assert count == 0


@pytest.mark.asyncio
async def test_extract_and_save_calls_extractor(isolated_brain):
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
async def test_extract_and_save_idempotent(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.brain.database import init_database
    init_database()
    fake_proposal = {"title": "X", "content": "Y", "category": "semantic",
                     "tags": [], "confidence": 0.9, "auto_save": True}
    with (
        patch("local_voice_ai.brain.session_extractor._smart_memory") as mock_sm,
        patch("local_voice_ai.brain.session_extractor._brain_memory") as mock_bm,
    ):
        mock_sm.extract_memories_from_text = AsyncMock(return_value=[fake_proposal])
        mock_bm.create_memory = AsyncMock(return_value=type("M", (), {"id": "x"})())
        from local_voice_ai.brain.session_extractor import extract_and_save
        await extract_and_save("testo", session_id="dup-1")
        count2 = await extract_and_save("testo", session_id="dup-1")
    assert count2 == 0  # second call is a no-op


# ---------------------------------------------------------------------------
# Task 2: Auto-generate conversation title and summary
# ---------------------------------------------------------------------------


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
    with patch(
        "local_voice_ai.brain.session_extractor._call_genai_sync",
        return_value='{"title": "Test sessione", "summary": "Breve riepilogo."}',
    ):
        from local_voice_ai.brain.session_extractor import generate_conversation_title_summary
        title, summary = await generate_conversation_title_summary("USER: test")
    assert title == "Test sessione"
    assert "riepilogo" in summary


@pytest.mark.asyncio
async def test_extract_and_save_calls_close_conversation(isolated_brain):
    fake_proposal = {
        "title": "X", "content": "Y", "category": "semantic",
        "tags": [], "confidence": 0.9, "auto_save": True,
    }
    with (
        patch("local_voice_ai.brain.session_extractor._smart_memory") as mock_sm,
        patch("local_voice_ai.brain.session_extractor._brain_memory") as mock_bm,
        patch("local_voice_ai.brain.session_extractor._conversations") as mock_convs,
        patch(
            "local_voice_ai.brain.session_extractor.generate_conversation_title_summary",
            new=AsyncMock(return_value=("Titolo", "Riepilogo")),
        ),
    ):
        mock_sm.extract_memories_from_text = AsyncMock(return_value=[fake_proposal])
        mock_bm.create_memory = AsyncMock(return_value=type("M", (), {"id": "m1"})())
        mock_convs.close_conversation = AsyncMock()
        from local_voice_ai.brain.session_extractor import extract_and_save
        await extract_and_save("USER: ciao", session_id="sid-t2", conv_id="conv-t2")
    mock_convs.close_conversation.assert_awaited_once_with(
        "conv-t2", title="Titolo", summary="Riepilogo"
    )
