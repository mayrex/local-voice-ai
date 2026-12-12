"""Shared utility helpers for the Personal Brain package."""
from __future__ import annotations

from datetime import datetime, timezone


def _now_iso() -> str:
    """Return current UTC time as an ISO-8601 string."""
    return datetime.now(timezone.utc).isoformat()
