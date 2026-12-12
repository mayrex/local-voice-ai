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
