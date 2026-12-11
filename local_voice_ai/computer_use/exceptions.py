"""Exceptions for the computer_use module."""


class ComputerUseError(Exception):
    """Base exception for all computer use errors."""


class ComputerUseDisabledError(ComputerUseError):
    """Raised when JARVIS_COMPUTER_USE_ENABLED is not set to true."""


class ActionBlockedError(ComputerUseError):
    """Raised when a high-risk action requires explicit confirmation."""


class ApplicationNotFoundError(ComputerUseError):
    """Raised when a requested application cannot be found or launched."""


class CommandExecutionError(ComputerUseError):
    """Raised when a shell command fails to execute."""


class RecordingError(ComputerUseError):
    """Raised when screen recording fails (e.g. ffmpeg not found)."""
