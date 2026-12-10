"""Custom exceptions for the Jarvis browser module."""


class BrowserError(Exception):
    """Base class for browser module errors."""


class BrowserNotStartedError(BrowserError):
    """Raised when a browser operation is attempted before the browser is started."""


class NavigationError(BrowserError):
    """Raised when navigation to a URL fails."""


class ElementNotFoundError(BrowserError):
    """Raised when a requested element cannot be found on the page."""


class DangerousURLError(BrowserError):
    """Raised when a URL with a blocked scheme is provided."""


class BrowserTabError(BrowserError):
    """Raised for invalid tab operations."""
