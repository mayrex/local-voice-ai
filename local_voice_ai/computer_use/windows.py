"""Windows window management via ctypes (Windows API).

All functions are synchronous and should be called via asyncio.to_thread().
"""
from __future__ import annotations

import ctypes
import ctypes.wintypes
import logging

from .models import WindowInfo

logger = logging.getLogger(__name__)

user32 = ctypes.windll.user32  # type: ignore[attr-defined]

SW_MINIMIZE = 6
SW_MAXIMIZE = 3
SW_RESTORE = 9
SW_SHOW = 5
WM_CLOSE = 0x0010


def _get_window_info(hwnd: int) -> WindowInfo | None:
    """Build a WindowInfo from a window handle. Returns None if window is invalid."""
    if not user32.IsWindow(hwnd):
        return None

    # Title
    length = user32.GetWindowTextLengthW(hwnd) + 1
    buf = ctypes.create_unicode_buffer(length)
    user32.GetWindowTextW(hwnd, buf, length)
    title = buf.value

    # PID
    pid = ctypes.wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))

    # Process name
    process_name = ""
    try:
        import psutil

        try:
            proc = psutil.Process(pid.value)
            process_name = proc.name()
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            pass
    except ImportError:
        pass

    is_visible = bool(user32.IsWindowVisible(hwnd))
    placement = ctypes.create_string_buffer(44)  # WINDOWPLACEMENT size
    user32.GetWindowPlacement(hwnd, placement)
    # showCmd is at offset 8, UINT (4 bytes)
    show_cmd = int.from_bytes(placement.raw[8:12], "little")
    is_minimized = show_cmd == SW_MINIMIZE

    return WindowInfo(
        hwnd=hwnd,
        title=title,
        process_name=process_name,
        pid=pid.value,
        is_visible=is_visible,
        is_minimized=is_minimized,
    )


def list_windows() -> list[WindowInfo]:
    """Return a list of all visible top-level windows."""
    results: list[WindowInfo] = []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.wintypes.HWND, ctypes.wintypes.LPARAM)
    def _callback(hwnd, _lparam):
        if user32.IsWindowVisible(hwnd):
            length = user32.GetWindowTextLengthW(hwnd)
            if length > 0:
                info = _get_window_info(hwnd)
                if info:
                    results.append(info)
        return True

    user32.EnumWindows(_callback, 0)
    return results


def get_active_window() -> WindowInfo | None:
    """Return the currently focused foreground window."""
    hwnd = user32.GetForegroundWindow()
    if not hwnd:
        return None
    return _get_window_info(hwnd)


def find_window(title_fragment: str) -> WindowInfo | None:
    """Find the first visible window whose title contains title_fragment (case-insensitive)."""
    fragment_lower = title_fragment.lower()
    for win in list_windows():
        if fragment_lower in win.title.lower():
            return win
    return None


def focus_window(hwnd: int) -> None:
    """Bring a window to the foreground and give it focus."""
    # Restore if minimized first
    user32.ShowWindow(hwnd, SW_RESTORE)
    user32.SetForegroundWindow(hwnd)
    logger.debug("focused window hwnd=%d", hwnd)


def minimize_window(hwnd: int) -> None:
    """Minimize a window."""
    user32.ShowWindow(hwnd, SW_MINIMIZE)
    logger.debug("minimized window hwnd=%d", hwnd)


def maximize_window(hwnd: int) -> None:
    """Maximize a window."""
    user32.ShowWindow(hwnd, SW_MAXIMIZE)
    logger.debug("maximized window hwnd=%d", hwnd)


def restore_window(hwnd: int) -> None:
    """Restore a window to its previous size/position."""
    user32.ShowWindow(hwnd, SW_RESTORE)
    logger.debug("restored window hwnd=%d", hwnd)


def close_window(hwnd: int) -> None:
    """Gracefully close a window via WM_CLOSE."""
    user32.PostMessageW(hwnd, WM_CLOSE, 0, 0)
    logger.debug("sent WM_CLOSE to hwnd=%d", hwnd)


def move_resize_window(hwnd: int, x: int, y: int, width: int, height: int) -> None:
    """Move and resize a window."""
    swp_noactivate = 0x0010
    user32.SetWindowPos(hwnd, 0, x, y, width, height, swp_noactivate)
    logger.debug("moved/resized hwnd=%d to (%d,%d) %dx%d", hwnd, x, y, width, height)
