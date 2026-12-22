"""Custom exceptions for the Jarvis browser module."""


class BrowserError(Exception):
    """Base class for browser module errors."""


class DangerousURLError(BrowserError):
    """Raised when a URL with a blocked scheme is provided."""


class BrowserTabError(BrowserError):
    """Raised for invalid tab operations."""
