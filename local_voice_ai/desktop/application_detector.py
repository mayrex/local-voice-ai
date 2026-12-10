"""Windows foreground application detection.

Uses ctypes + Windows API — no extra dependencies required.
Gracefully returns a generic AppInfo on non-Windows platforms.
"""
from __future__ import annotations

import logging
import os
import sys
from typing import Optional

from .models import AppInfo
from .exceptions import ApplicationDetectionError

logger = logging.getLogger("desktop.app_detector")

_IS_WINDOWS = sys.platform == "win32"

if _IS_WINDOWS:
    import ctypes
    import ctypes.wintypes as _wt

    _user32 = ctypes.windll.user32
    _kernel32 = ctypes.windll.kernel32

    _PROCESS_QUERY_LIMITED_INFORMATION = 0x1000


def get_active_app() -> AppInfo:
    """Return AppInfo for the currently active foreground window.

    Falls back to a generic AppInfo on error or non-Windows platforms.
    """
    if not _IS_WINDOWS:
        return AppInfo(
            name="Applicazione sconosciuta",
            exe_name="unknown",
            window_title="",
            pid=0,
            confidence=0.0,
            profile_key="general",
        )
    try:
        return _get_active_app_windows()
    except Exception as exc:
        logger.debug("App detection failed: %s", exc)
        return AppInfo(
            name="Applicazione sconosciuta",
            exe_name="unknown",
            window_title="",
            pid=0,
            confidence=0.5,
            profile_key="general",
        )


def _get_active_app_windows() -> AppInfo:
    hwnd = _user32.GetForegroundWindow()
    if not hwnd:
        raise ApplicationDetectionError("Nessuna finestra in primo piano")

    # Window title
    length = _user32.GetWindowTextLengthW(hwnd) + 1
    title_buf = ctypes.create_unicode_buffer(length)
    _user32.GetWindowTextW(hwnd, title_buf, length)
    window_title = title_buf.value

    # PID
    pid = _wt.DWORD()
    _user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))

    # Exe path
    exe_path = ""
    hprocess = _kernel32.OpenProcess(
        _PROCESS_QUERY_LIMITED_INFORMATION, False, pid.value
    )
    if hprocess:
        try:
            path_buf = ctypes.create_unicode_buffer(1024)
            size = _wt.DWORD(1024)
            if _kernel32.QueryFullProcessImageNameW(hprocess, 0, path_buf, ctypes.byref(size)):
                exe_path = path_buf.value
        finally:
            _kernel32.CloseHandle(hprocess)

    exe_name = os.path.basename(exe_path) if exe_path else "unknown.exe"
    name, profile_key = _resolve_app_name(exe_name, window_title)

    return AppInfo(
        name=name,
        exe_name=exe_name,
        window_title=window_title,
        pid=pid.value,
        confidence=1.0,
        profile_key=profile_key,
    )


# ---------------------------------------------------------------------------
# App name + profile resolution
# ---------------------------------------------------------------------------

# (exe_fragment_lower, window_title_fragment_lower) → (display_name, profile_key)
# Checked in order; first match wins.
_APP_PATTERNS: list[tuple[str, str, str, str]] = [
    ("fusion360",   "",             "Autodesk Fusion 360",          "fusion360"),
    ("fusion",      "fusion 360",   "Autodesk Fusion 360",          "fusion360"),
    ("ansys",       "",             "ANSYS",                        "ansys"),
    ("fluent",      "",             "ANSYS Fluent",                 "ansys"),
    ("workbench",   "ansys",        "ANSYS Workbench",              "ansys"),
    ("code",        "visual studio code", "Visual Studio Code",     "vscode"),
    ("code.exe",    "",             "Visual Studio Code",           "vscode"),
    ("chrome",      "",             "Google Chrome",                "browser"),
    ("msedge",      "",             "Microsoft Edge",               "browser"),
    ("firefox",     "",             "Mozilla Firefox",              "browser"),
    ("excel",       "",             "Microsoft Excel",              "excel"),
    ("winword",     "",             "Microsoft Word",               "word"),
    ("powerpnt",    "",             "Microsoft PowerPoint",         "general"),
    ("acrobat",     "",             "Adobe Acrobat",                "pdf"),
    ("acrord32",    "",             "Adobe Reader",                 "pdf"),
    ("sumatrapdf",  "",             "SumatraPDF",                   "pdf"),
    ("mspaint",     "",             "Microsoft Paint",              "general"),
    ("notepad",     "",             "Notepad",                      "general"),
    ("pycharm",     "",             "PyCharm",                      "vscode"),
    ("idea",        "",             "IntelliJ IDEA",                "vscode"),
    ("sublime_text","",             "Sublime Text",                 "vscode"),
    ("atom",        "",             "Atom",                         "vscode"),
    ("nvim",        "",             "Neovim",                       "vscode"),
]


def _resolve_app_name(exe_name: str, window_title: str) -> tuple[str, str]:
    exe_lower = exe_name.lower()
    title_lower = window_title.lower()
    for exe_frag, title_frag, display_name, profile_key in _APP_PATTERNS:
        if exe_frag and exe_frag not in exe_lower:
            continue
        if title_frag and title_frag not in title_lower:
            continue
        if exe_frag or title_frag:
            return display_name, profile_key
    return _make_display_name(exe_name, window_title), "general"


def _make_display_name(exe_name: str, window_title: str) -> str:
    if window_title:
        # Remove common " - App Name" suffixes to get the app part
        parts = window_title.rsplit(" - ", 1)
        return parts[-1] if len(parts) > 1 else window_title
    return exe_name.replace(".exe", "").replace(".", " ").title()
