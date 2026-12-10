"""Jarvis desktop vision system.

Provides Watch Mode (continuous screen awareness) and Teach Mode
(cursor-following element explanation) integrated with the voice agent.
"""

from .system import DesktopVisionSystem, get_desktop_system
from .models import WatchMode, TeachMode, WidgetState

__all__ = [
    "DesktopVisionSystem",
    "get_desktop_system",
    "WatchMode",
    "TeachMode",
    "WidgetState",
]
