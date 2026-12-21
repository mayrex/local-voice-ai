"""Tests for Brain↔Voice integration: conversation saving and KG extraction."""
import asyncio
import pytest
from unittest.mock import patch, AsyncMock, MagicMock


# ---------------------------------------------------------------------------
# Task 1: Save voice conversations to brain
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_entrypoint_creates_conversation():
    """create_conversation is called once with the session's session_id."""
    fake_conv = MagicMock()
    fake_conv.id = "conv-abc"
    with patch("local_voice_ai.agent._conversations") as mock_convs:
        mock_convs.create_conversation = AsyncMock(return_value=fake_conv)
        mock_convs.add_message = AsyncMock()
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


# ---------------------------------------------------------------------------
# Task 3: KG extraction on memory creation
# ---------------------------------------------------------------------------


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


# ---------------------------------------------------------------------------
# Auto-started /voice sessions must not leave empty conversations behind
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_session_without_user_turn_creates_no_conversation():
    with patch("local_voice_ai.agent._conversations") as mock_convs:
        mock_convs.create_conversation = AsyncMock()
        from local_voice_ai.agent import _SessionConversation

        conv = _SessionConversation("sid-greeting-only")
        assert conv.record("assistant", "Ciao Annalisa!") is None
        assert await conv.conv_id() is None
    mock_convs.create_conversation.assert_not_awaited()


@pytest.mark.asyncio
async def test_first_user_turn_creates_once_and_flushes_buffered_greeting():
    fake_conv = MagicMock()
    fake_conv.id = "conv-lazy"
    with patch("local_voice_ai.agent._conversations") as mock_convs:
        mock_convs.create_conversation = AsyncMock(return_value=fake_conv)
        mock_convs.add_message = AsyncMock()
        from local_voice_ai.agent import _SessionConversation

        conv = _SessionConversation("sid-lazy")
        conv.record("assistant", "Ciao Annalisa!")
        t1 = conv.record("user", "Ciao Jarvis")
        t2 = conv.record("assistant", "Come posso aiutarti?")
        await asyncio.gather(t1, t2)
        assert await conv.conv_id() == "conv-lazy"

    mock_convs.create_conversation.assert_awaited_once()
    saved = [(c.args[0], c.args[1].role, c.args[1].content) for c in mock_convs.add_message.await_args_list]
    assert saved == [
        ("conv-lazy", "assistant", "Ciao Annalisa!"),
        ("conv-lazy", "user", "Ciao Jarvis"),
        ("conv-lazy", "assistant", "Come posso aiutarti?"),
    ]
