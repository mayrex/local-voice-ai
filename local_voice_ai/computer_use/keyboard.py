"""Keyboard control via pyautogui.

All functions are synchronous and should be called via asyncio.to_thread().
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

# Mapping from natural/Italian key names to pyautogui key names.
KEY_MAP: dict[str, str] = {
    # English aliases
    "enter": "enter",
    "return": "enter",
    "escape": "escape",
    "esc": "escape",
    "tab": "tab",
    "space": "space",
    "backspace": "backspace",
    "delete": "delete",
    "del": "delete",
    "home": "home",
    "end": "end",
    "pageup": "pageup",
    "pagedown": "pagedown",
    "up": "up",
    "down": "down",
    "left": "left",
    "right": "right",
    "insert": "insert",
    "printscreen": "printscreen",
    "win": "win",
    "ctrl": "ctrl",
    "alt": "alt",
    "shift": "shift",
    # Function keys
    "f1": "f1", "f2": "f2", "f3": "f3", "f4": "f4",
    "f5": "f5", "f6": "f6", "f7": "f7", "f8": "f8",
    "f9": "f9", "f10": "f10", "f11": "f11", "f12": "f12",
    # Italian aliases
    "invio": "enter",
    "cancella": "delete",
    "indietro": "backspace",
    "inizio": "home",
    "fine": "end",
    "paginasu": "pageup",
    "paginagiu": "pagedown",
    "frecciasu": "up",
    "frecciagiu": "down",
    "frecciasinistra": "left",
    "frecciodestra": "right",
}


def _get_pyautogui():
    import pyautogui

    pyautogui.FAILSAFE = True
    pyautogui.PAUSE = 0.05
    return pyautogui


def _resolve_key(key: str) -> str:
    """Resolve a natural/Italian key name to a pyautogui key name."""
    normalized = key.lower().replace(" ", "").replace("_", "").replace("-", "")
    return KEY_MAP.get(normalized, key)


def type_text(text: str, interval: float = 0.02) -> None:
    """Type a string of text using pyautogui.

    Args:
        text: Text to type.
        interval: Delay between keystrokes in seconds.
    """
    pag = _get_pyautogui()
    pag.write(text, interval=interval)
    logger.debug("typed text (%d chars)", len(text))


def press_key(key: str) -> None:
    """Press a single keyboard key.

    Args:
        key: Key name (e.g. 'enter', 'escape', 'f5', 'invio').
    """
    pag = _get_pyautogui()
    resolved = _resolve_key(key)
    pag.press(resolved)
    logger.debug("pressed key: %s (resolved: %s)", key, resolved)


def press_hotkey(*keys: str) -> None:
    """Press a keyboard shortcut (key combination).

    Args:
        *keys: Keys to press simultaneously (e.g. 'ctrl', 'c').
    """
    pag = _get_pyautogui()
    resolved = [_resolve_key(k) for k in keys]
    pag.hotkey(*resolved)
    logger.debug("hotkey: %s", "+".join(resolved))
