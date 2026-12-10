"""Privacy utilities for the Jarvis desktop vision system.

Limitations (documented per requirement §10):
- Password field redaction is best-effort: relies on UI Automation PasswordEdit type.
  Native apps using custom rendering bypass this check.
- Secure Desktop / UAC prompts are detected via desktop name, not image analysis.
  A malicious app could mimic the appearance without triggering the check.
- Cloud transmission: when a vision provider is used, screenshots are sent to
  Google's API. Users must be informed of this.
"""
from __future__ import annotations

import logging
import sys

logger = logging.getLogger("desktop.privacy")

_IS_WINDOWS = sys.platform == "win32"


def is_screen_locked() -> bool:
    """Return True if the Windows workstation is locked or on the logon screen.

    Returns False on non-Windows platforms.
    """
    if not _IS_WINDOWS:
        return False
    try:
        import ctypes
        # OpenInputDesktop returns None when the current thread cannot access the
        # input desktop (i.e. the workstation is locked / on the logon screen).
        hdesk = ctypes.windll.user32.OpenInputDesktop(0, False, 0x0100)  # DESKTOP_READOBJECTS
        if hdesk:
            ctypes.windll.user32.CloseDesktop(hdesk)
            return False
        return True
    except Exception:
        return False


def is_secure_desktop() -> bool:
    """Return True if running in a UAC or Windows Security desktop context.

    These desktops handle credentials and must never be captured.
    Returns False on non-Windows platforms.
    """
    if not _IS_WINDOWS:
        return False
    try:
        import ctypes

        SIZE = 256
        buf = ctypes.create_unicode_buffer(SIZE)
        hthread = ctypes.windll.kernel32.GetCurrentThread()
        hdesk = ctypes.windll.user32.GetThreadDesktop(hthread)
        ctypes.windll.user32.GetUserObjectInformationW(hdesk, 2, buf, SIZE * 2, None)
        name = buf.value.lower()
        # "winlogon" = logon/locked screen, "default" = normal desktop
        return name not in ("default", "")
    except Exception:
        return False


def capture_allowed() -> tuple[bool, str]:
    """Return (allowed, reason) indicating whether screen capture is permitted.

    Checks for locked screens and secure desktops.
    """
    if is_secure_desktop():
        return False, "Secure Desktop attivo (UAC o schermata di blocco)"
    if is_screen_locked():
        return False, "Schermo bloccato"
    return True, ""


def sanitize_log_message(msg: str) -> str:
    """Remove any base64 image data from log messages to prevent accidental logging."""
    if len(msg) > 500 and any(c in msg for c in ("+", "/", "=")):
        return msg[:200] + " ...[immagine rimossa dai log]..."
    return msg
