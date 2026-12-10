"""Data models for the Jarvis desktop vision system."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Optional


class WidgetState(Enum):
    IDLE = "idle"
    DETECTING = "detecting"
    ANALYZING = "analyzing"
    EXPLAINING = "explaining"
    ERROR = "error"


class WatchMode(Enum):
    DISABLED = "disabled"
    PASSIVE = "passive"    # captures + detects changes, never notifies proactively
    ACTIVE = "active"      # notifies proactively on significant changes


class TeachMode(Enum):
    DISABLED = "disabled"
    AUTO = "auto"          # auto-explains on hover dwell
    MANUAL = "manual"      # follows cursor, explains only on voice request


@dataclass
class ScreenRegion:
    x: int
    y: int
    width: int
    height: int
    monitor_index: int = 0


@dataclass
class AppInfo:
    name: str           # human-readable, e.g. "Autodesk Fusion 360"
    exe_name: str       # e.g. "Fusion360.exe"
    window_title: str
    pid: int
    confidence: float = 1.0
    profile_key: str = "general"


@dataclass
class VisionResult:
    app_name: str
    window_title: str
    description: str
    visible_elements: list[str]
    detected_text: str
    error_messages: list[str]
    cursor_target: Optional[str]
    element_type: Optional[str]
    element_function: Optional[str]
    relevant_context: str
    suggested_explanation: str
    confidence: float
    uncertainties: list[str]
    timestamp: datetime
    analysis_type: str  # "full_screen" | "region" | "cursor_target"


@dataclass
class ScreenContext:
    app_info: Optional[AppInfo]
    vision_result: Optional[VisionResult]
    timestamp: datetime
    screenshot_hash: Optional[str] = None
    is_valid: bool = True


@dataclass
class CursorContext:
    x: int
    y: int
    app_info: Optional[AppInfo] = None
    element_name: Optional[str] = None
    element_type: Optional[str] = None
    region: Optional[ScreenRegion] = None
    timestamp: datetime = field(default_factory=datetime.now)
    is_stable: bool = False


@dataclass
class OverlayCommand:
    command: str   # "move" | "set_state" | "set_text" | "show" | "hide" | "destroy"
    x: int = 0
    y: int = 0
    state: WidgetState = WidgetState.IDLE
    text: str = ""
    title: str = ""
