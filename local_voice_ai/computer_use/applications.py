"""Application launching for Windows.

All functions are synchronous and should be called via asyncio.to_thread().
"""
from __future__ import annotations

import logging
import os
import shutil
import subprocess
import sys

try:
    import winreg as _winreg
    _HAS_WINREG = True
except ImportError:
    _HAS_WINREG = False

from .exceptions import ApplicationNotFoundError

logger = logging.getLogger(__name__)

# Common application aliases
_APP_ALIASES: dict[str, str] = {
    "blocco note": "notepad",
    "blocco notes": "notepad",
    "notepad": "notepad",
    "calcolatrice": "calc",
    "calculator": "calc",
    "paint": "mspaint",
    "esplora file": "explorer",
    "file explorer": "explorer",
    "explorer": "explorer",
    "terminale": "wt",
    "terminal": "wt",
    "windows terminal": "wt",
    "powershell": "powershell",
    "cmd": "cmd",
    "prompt dei comandi": "cmd",
    "task manager": "taskmgr",
    "gestione attività": "taskmgr",
    "pannello di controllo": "control",
    "control panel": "control",
    "impostazioni": "ms-settings:",
    "settings": "ms-settings:",
    "word": "winword",
    "excel": "excel",
    "powerpoint": "powerpnt",
    "outlook": "outlook",
    "teams": "teams",
    "zoom": "zoom",
    "chrome": "chrome",
    "firefox": "firefox",
    "edge": "msedge",
    "brave": "brave",
    "vlc": "vlc",
    "spotify": "spotify",
    "discord": "discord",
    "vscode": "code",
    "visual studio code": "code",
    "vs code": "code",
}


def _lookup_app_paths(exe_name: str) -> str | None:
    """Look up an executable in Windows Registry App Paths.

    Checks HKLM then HKCU under:
      SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\<exe>.exe
    """
    if not _HAS_WINREG:
        return None
    if not exe_name.lower().endswith(".exe"):
        exe_name += ".exe"
    key_path = r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\\" + exe_name
    for root in (_winreg.HKEY_LOCAL_MACHINE, _winreg.HKEY_CURRENT_USER):
        try:
            with _winreg.OpenKey(root, key_path) as key:
                path, _ = _winreg.QueryValueEx(key, "")
                if isinstance(path, str) and os.path.isfile(path):
                    return path
        except OSError:
            continue
    return None


def _resolve_executable(name: str) -> str | None:
    """Try to resolve an application name to a full executable path.

    Checks in order:
    1. Direct path (if name contains a path separator or .exe)
    2. Alias map
    3. PATH via shutil.which
    4. Registry App Paths (HKLM/HKCU)
    5. Common Program Files / AppData directories (up to depth 4)
    """
    # 1. Direct path or .exe file
    if os.sep in name or "/" in name or name.endswith(".exe"):
        if os.path.isfile(name):
            return name
        return None

    # 2. Alias resolution
    alias = _APP_ALIASES.get(name.lower(), name)

    # 3. shutil.which (searches PATH)
    resolved = shutil.which(alias)
    if resolved:
        return resolved

    # 4. Registry App Paths — fast lookup for installed apps (Chrome, etc.)
    reg_path = _lookup_app_paths(alias)
    if reg_path:
        return reg_path

    # 5. Common install directories (depth 4 to reach Fusion360-style paths)
    search_dirs = [
        os.environ.get("PROGRAMFILES", r"C:\Program Files"),
        os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"),
        os.environ.get("LOCALAPPDATA", ""),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs"),
        os.environ.get("APPDATA", ""),  # Roaming AppData (Spotify, etc.)
    ]

    for base in search_dirs:
        if not base:
            continue
        for root, _dirs, files in os.walk(base):
            for f in files:
                if f.lower() == alias.lower() + ".exe":
                    return os.path.join(root, f)
            if root.count(os.sep) - base.count(os.sep) >= 4:
                _dirs.clear()

    return None


def launch_application(name_or_path: str) -> dict:
    """Launch an application by name or path.

    Uses subprocess.Popen without shell=True for security.
    Supports ms-settings: and other URI schemes via os.startfile.

    Args:
        name_or_path: Application name, alias, or full path.

    Returns:
        dict with 'status', 'exe', and 'pid' on success.

    Raises:
        ApplicationNotFoundError: If the application cannot be found.
    """
    # Handle URI schemes (ms-settings:, ms-store:, etc.)
    if ":" in name_or_path and os.sep not in name_or_path:
        try:
            os.startfile(name_or_path)
            logger.info("launched URI: %s", name_or_path)
            return {"status": "launched", "exe": name_or_path, "pid": None}
        except OSError as e:
            raise ApplicationNotFoundError(f"Could not open URI '{name_or_path}': {e}") from e

    exe = _resolve_executable(name_or_path)
    if not exe:
        raise ApplicationNotFoundError(
            f"Application '{name_or_path}' not found. "
            "Try the full path or install the application."
        )

    try:
        proc = subprocess.Popen(
            [exe],
            creationflags=subprocess.DETACHED_PROCESS if sys.platform == "win32" else 0,
            close_fds=True,
        )
        logger.info("launched application: %s (pid=%d)", exe, proc.pid)
        return {"status": "launched", "exe": exe, "pid": proc.pid}
    except OSError as e:
        raise ApplicationNotFoundError(f"Failed to launch '{exe}': {e}") from e


def open_file_default(path: str) -> dict:
    """Open a file with its default application.

    Args:
        path: Path to the file to open.

    Returns:
        dict with 'status' and 'path'.

    Raises:
        ApplicationNotFoundError: If the file doesn't exist or can't be opened.
    """
    if not os.path.exists(path):
        raise ApplicationNotFoundError(f"File not found: {path}")

    try:
        os.startfile(path)
        logger.info("opened file with default app: %s", path)
        return {"status": "opened", "path": path}
    except OSError as e:
        raise ApplicationNotFoundError(f"Could not open '{path}': {e}") from e
