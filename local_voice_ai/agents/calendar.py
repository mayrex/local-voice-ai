"""Google Calendar CRUD integration for Jarvis.

Provides async wrappers around the Google Calendar API v3.
Authentication uses OAuth2 (InstalledAppFlow). Credentials are read from
``~/.jarvis/google_credentials.json``; the OAuth token is cached to
``~/.jarvis/google_token.json``.

The ``JARVIS_CALENDAR_CREDENTIALS_FILE`` env var overrides the default
credentials path.
"""

from __future__ import annotations

import asyncio
import datetime
import os
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# Error type
# ---------------------------------------------------------------------------


class CalendarError(Exception):
    """Raised when a Google Calendar operation fails."""


# ---------------------------------------------------------------------------
# Credentials / service helpers
# ---------------------------------------------------------------------------

_SCOPES = ["https://www.googleapis.com/auth/calendar"]


def _default_credentials_path() -> Path:
    """Return the default path to the OAuth2 client-secrets JSON file."""
    override = os.getenv("JARVIS_CALENDAR_CREDENTIALS_FILE", "")
    if override:
        return Path(override)
    return Path.home() / ".jarvis" / "google_credentials.json"


def _token_path() -> Path:
    return Path.home() / ".jarvis" / "google_token.json"


def get_calendar_service() -> Any:
    """Return an authenticated Google Calendar ``Resource``.

    Raises ``CalendarError`` when the credentials file is absent.
    On the first call opens the browser for the OAuth2 consent flow and
    saves the resulting token to ``~/.jarvis/google_token.json``.
    Subsequent calls load and auto-refresh the saved token.
    """
    try:
        from google.auth.transport.requests import Request
        from google.oauth2.credentials import Credentials
        from google_auth_oauthlib.flow import InstalledAppFlow
        from googleapiclient.discovery import build
    except ImportError as exc:
        raise CalendarError(
            "google-api-python-client / google-auth-oauthlib not installed"
        ) from exc

    creds_path = _default_credentials_path()
    token_path = _token_path()

    if not creds_path.exists():
        raise CalendarError(
            f"Manca il file delle credenziali: {creds_path}. "
            "Si scarica da Google Cloud Console e va messo in quella posizione "
            "(oppure indicalo con JARVIS_CALENDAR_CREDENTIALS_FILE)."
        )

    creds: Credentials | None = None

    # Load cached token if it exists.
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), _SCOPES)

    # Refresh or run first-time flow.
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(str(creds_path), _SCOPES)
            creds = flow.run_local_server(port=0)

        # Persist the token for future runs.
        token_path.parent.mkdir(parents=True, exist_ok=True)
        token_path.write_text(creds.to_json())

    return build("calendar", "v3", credentials=creds)


# ---------------------------------------------------------------------------
# Date/datetime conversion helpers
# ---------------------------------------------------------------------------


def _to_google_datetime(value: str) -> dict[str, str]:
    """Convert an ISO 8601 string to the Google Calendar date/dateTime dict.

    A datetime without an offset means this computer's local time: labelling it UTC saved
    every event one or two hours late.
    """
    if "T" not in value:
        return {"date": value}
    parsed = datetime.datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        parsed = parsed.astimezone()
    return {"dateTime": parsed.isoformat(), "timeZone": "UTC"}


# ---------------------------------------------------------------------------
# Async CRUD functions
# ---------------------------------------------------------------------------


async def list_events(
    calendar_id: str = "primary",
    time_min: str | None = None,
    time_max: str | None = None,
    max_results: int = 10,
) -> list[dict[str, Any]]:
    """Return up to *max_results* upcoming events from the calendar.

    Args:
        calendar_id: Calendar identifier (default ``"primary"``).
        time_min: Lower bound (ISO 8601) for event start times. Optional.
        time_max: Upper bound (ISO 8601) for event end times. Optional.
        max_results: Maximum number of events to return (default 10).

    Returns:
        List of event resource dicts as returned by the Google API.
    """

    def _run() -> list[dict[str, Any]]:
        service = get_calendar_service()
        kwargs: dict[str, Any] = {
            "calendarId": calendar_id,
            "maxResults": max_results,
            "singleEvents": True,
            "orderBy": "startTime",
        }
        if time_min:
            kwargs["timeMin"] = time_min
        if time_max:
            kwargs["timeMax"] = time_max
        result = service.events().list(**kwargs).execute()
        return result.get("items", [])

    return await asyncio.to_thread(_run)


async def create_event(
    summary: str,
    start: str,
    end: str,
    description: str = "",
    location: str = "",
    attendees: list[str] | None = None,
    calendar_id: str = "primary",
) -> dict[str, Any]:
    """Create a new event and return the created event resource.

    Args:
        summary: Event title.
        start: ISO 8601 start datetime or date string.
        end: ISO 8601 end datetime or date string.
        description: Optional event description.
        location: Optional event location.
        attendees: Optional list of attendee email addresses.
        calendar_id: Calendar identifier (default ``"primary"``).

    Returns:
        The created event resource dict.
    """

    def _run() -> dict[str, Any]:
        service = get_calendar_service()
        body: dict[str, Any] = {
            "summary": summary,
            "start": _to_google_datetime(start),
            "end": _to_google_datetime(end),
        }
        if description:
            body["description"] = description
        if location:
            body["location"] = location
        if attendees:
            body["attendees"] = [{"email": addr} for addr in attendees]
        return service.events().insert(calendarId=calendar_id, body=body).execute()

    return await asyncio.to_thread(_run)


async def update_event(
    event_id: str,
    calendar_id: str = "primary",
    **fields: Any,
) -> dict[str, Any]:
    """Patch an existing event with the provided fields.

    Uses ``events().patch()`` so only the supplied fields are updated.

    Args:
        event_id: The event ID to update.
        calendar_id: Calendar identifier (default ``"primary"``).
        **fields: Arbitrary event fields to update (e.g. ``summary="New title"``).

    Returns:
        The updated event resource dict.
    """

    for key in ("start", "end"):
        if isinstance(fields.get(key), str):
            # The unused one of date/dateTime must be cleared, or an all-day event stays all-day.
            fields[key] = {"date": None, "dateTime": None, **_to_google_datetime(fields[key])}

    def _run() -> dict[str, Any]:
        service = get_calendar_service()
        return (
            service.events()
            .patch(calendarId=calendar_id, eventId=event_id, body=fields)
            .execute()
        )

    return await asyncio.to_thread(_run)


async def delete_event(
    event_id: str,
    calendar_id: str = "primary",
) -> None:
    """Delete a calendar event.

    Args:
        event_id: The event ID to delete.
        calendar_id: Calendar identifier (default ``"primary"``).
    """

    def _run() -> None:
        service = get_calendar_service()
        service.events().delete(calendarId=calendar_id, eventId=event_id).execute()

    await asyncio.to_thread(_run)


async def get_event(
    event_id: str,
    calendar_id: str = "primary",
) -> dict[str, Any]:
    """Fetch a single event by ID.

    Args:
        event_id: The event ID to fetch.
        calendar_id: Calendar identifier (default ``"primary"``).

    Returns:
        The event resource dict.
    """

    def _run() -> dict[str, Any]:
        service = get_calendar_service()
        return service.events().get(calendarId=calendar_id, eventId=event_id).execute()

    return await asyncio.to_thread(_run)
