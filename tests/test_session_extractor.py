"""Tests for local_voice_ai/brain/session_extractor.py."""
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
        mock_bm.create_memory = AsyncMock(return_value=type("M", (), {"id": "x"})())
        from local_voice_ai.brain.session_extractor import extract_and_save, _processed_sessions
        _processed_sessions.clear()
        await extract_and_save("testo", session_id="dup-1")
        count2 = await extract_and_save("testo", session_id="dup-1")
    assert count2 == 0  # second call is a no-op
