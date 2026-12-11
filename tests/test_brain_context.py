"""Tests for brain context injection at session start."""
import pytest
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
