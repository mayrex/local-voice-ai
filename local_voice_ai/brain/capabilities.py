"""Capability Registry — central register of all Jarvis @function_tools.

Auto-discovered from agent.py at startup; enriched with category metadata.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from .models import Capability, CapabilityStatus

logger = logging.getLogger("brain.capabilities")

# ---------------------------------------------------------------------------
# Static capability catalog
# Keeps name, description, category, and dependencies.
# Status is set dynamically at runtime.
# ---------------------------------------------------------------------------

_CATALOG: list[dict[str, Any]] = [
    # Voice
    {"id": "voice.realtime", "name": "Gemini Live Voice", "description": "Realtime voice conversation via Gemini Live API", "category": "Voice", "dependencies": ["GOOGLE_API_KEY"]},

    # Web / Search
    {"id": "web.search_serper", "name": "Web Search (Serper)", "description": "Google search results via Serper API", "category": "Research", "dependencies": ["SERPER_API_KEY"]},
    {"id": "web.search_browser", "name": "Web Search (Browser)", "description": "Web search via Brave API or DuckDuckGo in the browser", "category": "Research", "dependencies": []},

    # Browser
    {"id": "browser.navigate", "name": "Browser Navigation", "description": "Open URLs, navigate pages, read content", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.click", "name": "Browser Click", "description": "Click elements on web pages", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.type", "name": "Browser Type", "description": "Type text into form fields", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.tabs", "name": "Browser Tabs", "description": "Open, close, and switch between browser tabs", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.screenshot", "name": "Browser Screenshot", "description": "Capture screenshots of web pages", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.select", "name": "Browser Select", "description": "Select options from dropdown menus", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.maps", "name": "Google Maps", "description": "Search places and get directions via Google Maps", "category": "Browser", "dependencies": ["playwright"]},
    {"id": "browser.youtube", "name": "YouTube Control", "description": "Search, play, and control YouTube videos", "category": "Browser", "dependencies": ["playwright"]},

    # Desktop Control
    {"id": "desktop.mouse_click", "name": "Mouse Click", "description": "Click at screen coordinates", "category": "Desktop Control", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "pyautogui"]},
    {"id": "desktop.mouse_move", "name": "Mouse Move", "description": "Move the mouse cursor", "category": "Desktop Control", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "pyautogui"]},
    {"id": "desktop.keyboard", "name": "Keyboard Input", "description": "Type text and press keyboard shortcuts", "category": "Desktop Control", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "pyautogui"]},
    {"id": "desktop.windows", "name": "Window Management", "description": "List, focus, minimize, maximize, and close windows", "category": "Desktop Control", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED"]},
    {"id": "desktop.launch", "name": "Launch Applications", "description": "Open applications by name", "category": "Applications", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED"]},
    {"id": "desktop.processes", "name": "Process Management", "description": "List and manage running processes", "category": "System Monitoring", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "psutil"]},
    {"id": "desktop.filesystem", "name": "File System Access", "description": "Read files and list directories", "category": "File System", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED"]},
    {"id": "desktop.terminal", "name": "Terminal Commands", "description": "Run PowerShell and system commands", "category": "Terminal", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED"]},
    {"id": "desktop.hardware", "name": "Hardware Monitoring", "description": "CPU, memory, disk, and volume information", "category": "System Monitoring", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "psutil"]},
    {"id": "desktop.recording", "name": "Screen Recording", "description": "Record the screen to MP4", "category": "Recording", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "mss", "ffmpeg"]},
    {"id": "desktop.screenshot", "name": "Desktop Screenshot", "description": "Capture a screenshot of the desktop", "category": "Desktop Control", "dependencies": ["JARVIS_COMPUTER_USE_ENABLED", "mss"]},

    # Desktop Vision
    {"id": "vision.screen_capture", "name": "Desktop Vision (Live)", "description": "Continuous live screen capture shared with Gemini", "category": "Computer Vision", "dependencies": ["GOOGLE_API_KEY", "mss"]},
    {"id": "vision.analyze_screen", "name": "Screen Analysis", "description": "Analyze current screen content with AI", "category": "Computer Vision", "dependencies": ["GOOGLE_API_KEY", "mss"]},
    {"id": "vision.cursor_tracking", "name": "Cursor Tracking", "description": "Track mouse cursor position and context", "category": "Computer Vision", "dependencies": []},
    {"id": "vision.watch_mode", "name": "Watch Mode", "description": "Background screen change detection and analysis", "category": "Computer Vision", "dependencies": ["GOOGLE_API_KEY", "mss"]},
    {"id": "vision.teach_mode", "name": "Teach Mode", "description": "Hover-triggered UI element analysis", "category": "Computer Vision", "dependencies": ["GOOGLE_API_KEY", "mss"]},
    {"id": "vision.overlay", "name": "Screen Overlay", "description": "Transparent floating widget on the desktop", "category": "Computer Vision", "dependencies": []},

    # Personal Brain
    {"id": "brain.search", "name": "Brain Search", "description": "Search across all memories, documents, and conversations", "category": "Memory", "dependencies": []},
    {"id": "brain.save_memory", "name": "Save Memory", "description": "Store a new memory in the Personal Brain", "category": "Memory", "dependencies": []},
    {"id": "brain.retrieve", "name": "Retrieve Memory", "description": "Retrieve a specific memory by ID or query", "category": "Memory", "dependencies": []},
    {"id": "brain.update_memory", "name": "Update Memory", "description": "Update or correct an existing memory", "category": "Memory", "dependencies": []},
    {"id": "brain.forget", "name": "Forget Memory", "description": "Delete a memory from the Personal Brain", "category": "Memory", "dependencies": []},
    {"id": "brain.search_docs", "name": "Search Documents", "description": "Search indexed documents with RAG", "category": "Document Intelligence", "dependencies": []},
    {"id": "brain.search_conversations", "name": "Search Conversations", "description": "Search archived conversation history", "category": "Memory", "dependencies": []},
    {"id": "brain.stats", "name": "Brain Statistics", "description": "Get statistics about the Personal Brain", "category": "Memory", "dependencies": []},
    {"id": "brain.capabilities", "name": "List Capabilities", "description": "List all available Jarvis capabilities", "category": "Automation", "dependencies": []},

    # Automation
    {"id": "util.multiply", "name": "Multiply Numbers", "description": "Multiply two numbers", "category": "Automation", "dependencies": []},
]

# Runtime status cache
_status_cache: dict[str, CapabilityStatus] = {}
_last_used_cache: dict[str, datetime] = {}


def _check_dependency(dep: str) -> bool:
    """Check if a dependency is satisfied."""
    import os  # noqa: PLC0415

    # Environment variable dependencies
    if dep.upper() == dep and not dep.startswith("pip"):
        return bool(os.getenv(dep, ""))
    # Python package dependencies
    dep_to_package = {
        "playwright": "playwright",
        "pyautogui": "pyautogui",
        "psutil": "psutil",
        "mss": "mss",
        "ffmpeg": None,  # checked via subprocess
    }
    if dep in dep_to_package:
        pkg = dep_to_package[dep]
        if pkg is None:
            return False
        try:
            __import__(pkg)
            return True
        except ImportError:
            return False
    return True


def get_all_capabilities() -> list[Capability]:
    """Return all capabilities with current status."""
    import os  # noqa: PLC0415

    cu_enabled = os.getenv("JARVIS_COMPUTER_USE_ENABLED", "").lower() in {"1", "true", "yes"}

    result = []
    for item in _CATALOG:
        cap_id = item["id"]
        deps = item.get("dependencies", [])

        # Check if satisfied
        satisfied = True
        for dep in deps:
            if dep == "JARVIS_COMPUTER_USE_ENABLED" and not cu_enabled:
                satisfied = False
                break
            if not _check_dependency(dep):
                satisfied = False
                break

        status = _status_cache.get(cap_id, CapabilityStatus.AVAILABLE if satisfied else CapabilityStatus.UNAVAILABLE)

        result.append(
            Capability(
                id=cap_id,
                name=item["name"],
                description=item["description"],
                category=item["category"],
                status=status,
                dependencies=deps,
                last_used=_last_used_cache.get(cap_id),
                parameters={},
            )
        )
    return result


def mark_used(capability_id: str) -> None:
    _last_used_cache[capability_id] = datetime.now(timezone.utc)
    _status_cache[capability_id] = CapabilityStatus.ACTIVE


def set_status(capability_id: str, status: CapabilityStatus) -> None:
    _status_cache[capability_id] = status
