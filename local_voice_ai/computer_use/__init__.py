"""computer_use — full desktop control module for Jarvis.

Provides mouse, keyboard, window management, application launching,
process management, file system operations, shell commands,
screen recording, and hardware stats.
"""
from .system import ComputerUseSystem, get_computer_use_system

__all__ = ["ComputerUseSystem", "get_computer_use_system"]
