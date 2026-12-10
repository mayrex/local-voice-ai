"""Custom exceptions for the Jarvis desktop vision system."""


class DesktopVisionError(Exception):
    """Base class for all desktop vision errors."""


class ScreenCaptureError(DesktopVisionError):
    """Raised when screen capture fails (locked screen, unavailable display, etc.)."""


class ApplicationDetectionError(DesktopVisionError):
    """Raised when foreground application detection fails."""


class VisionProviderError(DesktopVisionError):
    """Raised when the AI vision provider returns an error or times out."""


class OverlayError(DesktopVisionError):
    """Raised when the floating overlay widget encounters an error."""


class PrivacyBlockedError(DesktopVisionError):
    """Raised when capture is blocked by privacy rules (e.g. screen is locked)."""
