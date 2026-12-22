import pytest
from unittest.mock import patch, MagicMock


def test_calendar_module_imports():
    pass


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
    # Point JARVIS_CALENDAR_CREDENTIALS_FILE at a non-existent path so the test
    # is deterministic regardless of whether ~/.jarvis/google_credentials.json exists.
    monkeypatch.setenv("JARVIS_CALENDAR_CREDENTIALS_FILE", str(tmp_path / "nonexistent.json"))
    from local_voice_ai.agents.calendar import CalendarError, get_calendar_service
    with pytest.raises(CalendarError, match="credenziali"):
        get_calendar_service()


@pytest.mark.asyncio
async def test_delete_event_calls_api():
    from local_voice_ai.agents.calendar import delete_event
    mock_service = MagicMock()
    mock_service.events.return_value.delete.return_value.execute.return_value = None
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        await delete_event("evt1")
    mock_service.events.return_value.delete.assert_called_once_with(
        calendarId="primary", eventId="evt1"
    )


@pytest.mark.asyncio
async def test_get_event_returns_event():
    from local_voice_ai.agents.calendar import get_event
    mock_service = MagicMock()
    mock_service.events.return_value.get.return_value.execute.return_value = {
        "id": "evt1", "summary": "Standup"
    }
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        result = await get_event("evt1")
    assert result["id"] == "evt1"
    assert result["summary"] == "Standup"


def test_naive_datetime_is_local_time_not_utc():
    import datetime

    from local_voice_ai.agents.calendar import _to_google_datetime

    naive = "2026-12-15T10:00:00"
    sent = datetime.datetime.fromisoformat(_to_google_datetime(naive)["dateTime"])
    assert sent == datetime.datetime.fromisoformat(naive).astimezone()
    assert _to_google_datetime("2026-12-15T10:00:00Z")["dateTime"] == "2026-12-15T10:00:00+00:00"
    assert _to_google_datetime("2026-12-15") == {"date": "2026-12-15"}


@pytest.mark.asyncio
async def test_update_event_converts_start_and_end():
    from local_voice_ai.agents.calendar import update_event

    mock_service = MagicMock()
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        await update_event("evt1", start="2026-12-15", end="2026-12-16")
    body = mock_service.events.return_value.patch.call_args.kwargs["body"]
    assert body["start"] == {"date": "2026-12-15", "dateTime": None}
    assert body["end"] == {"date": "2026-12-16", "dateTime": None}


def test_events_endpoint_flattens_google_events():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from local_voice_ai.api_agents import calendar_router

    mock_service = MagicMock()
    mock_service.events.return_value.list.return_value.execute.return_value = {
        "items": [
            {"id": "a", "summary": "Cena", "start": {"dateTime": "2026-12-15T20:00:00+01:00"},
             "end": {"dateTime": "2026-12-15T22:00:00+01:00"}},
            {"id": "b", "start": {"date": "2026-12-16"}, "end": {"date": "2026-12-18"}},
        ]
    }
    app = FastAPI()
    app.include_router(calendar_router)
    with patch("local_voice_ai.agents.calendar.get_calendar_service", return_value=mock_service):
        events = TestClient(app).get(
            "/api/calendar/events",
            params={"time_min": "2026-12-14T00:00:00Z", "max_results": 250},
        ).json()
    assert events[0]["start"] == "2026-12-15T20:00:00+01:00"
    assert (events[1]["summary"], events[1]["start"], events[1]["end"]) == (
        "(Senza titolo)", "2026-12-16", "2026-12-18")
    assert mock_service.events.return_value.list.call_args.kwargs["timeMin"] == "2026-12-14T00:00:00Z"
