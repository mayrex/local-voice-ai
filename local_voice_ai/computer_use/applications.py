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
    "fusion": "FusionLauncher",
    "fusion 360": "FusionLauncher",
    "autodesk fusion": "FusionLauncher",
    "autodesk fusion 360": "FusionLauncher",
    "photoshop": "photoshop",
    "illustrator": "illustrator",
    "premiere": "premiere pro",
    "after effects": "afterfx",
    "autocad": "acad",
    "blender": "blender",
    "gimp": "gimp-2.10",
    "obs": "obs64",
    "obs studio": "obs64",
    "steam": "steam",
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


def _lookup_uninstall_registry(name: str) -> str | None:
    """Search the Uninstall registry for an app matching name.

    Checks HKLM (64-bit), HKLM WOW6432Node (32-bit), and HKCU.
    Returns the first .exe found via DisplayIcon or InstallLocation.
    """
    if not _HAS_WINREG:
        return None

    name_lower = name.lower()
    keys_to_check = [
        (_winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (_winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (_winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]

    for root, uninstall_path in keys_to_check:
        try:
            with _winreg.OpenKey(root, uninstall_path) as parent:
                count = _winreg.QueryInfoKey(parent)[0]
                for i in range(count):
                    try:
                        subkey_name = _winreg.EnumKey(parent, i)
                        with _winreg.OpenKey(parent, subkey_name) as subkey:
                            try:
                                display_name, _ = _winreg.QueryValueEx(subkey, "DisplayName")
                            except OSError:
                                continue
                            if not isinstance(display_name, str):
                                continue
                            if name_lower not in display_name.lower():
                                continue
                            # Match found — try DisplayIcon first
                            try:
                                icon_val, _ = _winreg.QueryValueEx(subkey, "DisplayIcon")
                                if isinstance(icon_val, str):
                                    # Strip trailing ,0 ,1 etc.
                                    exe_path = icon_val.split(",")[0].strip().strip('"')
                                    if exe_path.lower().endswith(".exe") and os.path.isfile(exe_path):
                                        return exe_path
                            except OSError:
                                pass
                            # Try InstallLocation
                            try:
                                install_loc, _ = _winreg.QueryValueEx(subkey, "InstallLocation")
                                if isinstance(install_loc, str) and install_loc:
                                    for root_dir, _dirs, files in os.walk(install_loc):
                                        for f in files:
                                            if f.lower().endswith(".exe") and name_lower in f.lower():
                                                return os.path.join(root_dir, f)
                                        if root_dir.count(os.sep) - install_loc.count(os.sep) >= 3:
                                            _dirs.clear()
                            except OSError:
                                pass
                    except OSError:
                        continue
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

    # 5. Registry Uninstall — covers apps like Fusion 360 installed via web deploy
    uninstall_path = _lookup_uninstall_registry(alias)
    if uninstall_path:
        return uninstall_path

    # 6. Common install directories
    # LOCALAPPDATA uses depth 6 (Fusion 360 is at depth 5 under webdeploy/production/<hash>/)
    localappdata = os.environ.get("LOCALAPPDATA", "")
    search_dirs_depth = [
        (os.environ.get("PROGRAMFILES", r"C:\Program Files"), 4),
        (os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"), 4),
        (localappdata, 6),
        (os.path.join(localappdata, "Programs"), 4),
        (os.environ.get("APPDATA", ""), 4),  # Roaming AppData (Spotify, etc.)
    ]

    for base, max_depth in search_dirs_depth:
        if not base:
            continue
        for root, _dirs, files in os.walk(base):
            for f in files:
                if f.lower() == alias.lower() + ".exe":
                    return os.path.join(root, f)
            if root.count(os.sep) - base.count(os.sep) >= max_depth:
                _dirs.clear()

    return None


def _launch_via_start_search(name: str) -> dict:
    """Fallback: open the Windows Start menu, type the app name, and press Enter.

    Used when no executable can be resolved through normal methods.
    Returns immediately after pressing Enter — there is no way to confirm
    whether a matching result appeared in the Start menu.
    """
    import time

    import pyautogui

    pyautogui.FAILSAFE = True
    # Open Start menu
    pyautogui.press("win")
    time.sleep(0.7)
    # Type the search term character by character
    pyautogui.write(name, interval=0.06)
    time.sleep(1.5)
    pyautogui.press("enter")
    logger.info("launched via Start search fallback: %s", name)
    return {
        "status": "launched_via_start_search",
        "exe": name,
        "pid": None,
        "note": "App not found locally; opened via Windows Start search — verify it launched correctly.",
    }


def launch_application(name_or_path: str) -> dict:
    """Launch an application by name or path.

    Uses subprocess.Popen without shell=True for security.
    Supports ms-settings: and other URI schemes via os.startfile.
    If no executable is found, falls back to Windows Start menu search.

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
        logger.info(
            "app '%s' not resolved — falling back to Start menu search", name_or_path
        )
        return _launch_via_start_search(name_or_path)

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
