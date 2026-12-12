"""Tests for brain context injection at session start."""
import pytest
from datetime import datetime, timezone
from unittest.mock import patch, AsyncMock


@pytest.mark.asyncio
async def test_build_session_context_empty_brain():
    with patch("local_voice_ai.brain.context._brain_memory") as mock_mem:
        mock_mem.list_memories = AsyncMock(return_value=([], 0))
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
        mock_mem.list_memories = AsyncMock(return_value=([fake_mem], 1))
        from local_voice_ai.brain.context import build_session_context
        result = await build_session_context()
    assert "Preferenza test" in result
    assert "Risponde in breve la mattina" in result


# ---------------------------------------------------------------------------
# Task 4: Richer session context with conversation summaries
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_build_session_context_includes_conversation_summaries():
    from local_voice_ai.brain.models import Conversation
    fake_conv = Conversation(
        id="c1", session_id="s1", title="Riunione progetto",
        summary="Abbiamo discusso le priorità del Q1.",
        started_at=datetime.now(timezone.utc),
        ended_at=datetime.now(timezone.utc),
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
    no_summary_conv = Conversation(
        id="c2", session_id="s2", title="Conversazione",
        summary=None,
        started_at=datetime.now(timezone.utc),
        ended_at=datetime.now(timezone.utc),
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
