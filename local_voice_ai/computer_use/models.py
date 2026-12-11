"""Data models for the computer_use module."""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class ActionRisk(Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


@dataclass
class CommandResult:
    stdout: str
    stderr: str
    exit_code: int
    timed_out: bool = False


@dataclass
class WindowInfo:
    hwnd: int
    title: str
    process_name: str
    pid: int
    is_visible: bool = True
    is_minimized: bool = False


@dataclass
class ProcessInfo:
    pid: int
    name: str
    exe: str
    cpu_percent: float
    memory_mb: float
    status: str


@dataclass
class RecordingStatus:
    is_recording: bool
    is_paused: bool
    duration_seconds: float
    output_path: str
    fps: int
    frame_count: int = field(default=0)
