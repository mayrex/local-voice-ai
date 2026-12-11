"""Mouse control via pyautogui.

All functions are synchronous and should be called via asyncio.to_thread().
pyautogui.FAILSAFE is left True (default): move mouse to top-left corner to abort.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

# Cached scale factor (computed once per process)
_DPI_SCALE: float | None = None


def _get_dpi_scale() -> float:
    """Return the DPI scale factor by comparing mss (physical) vs pyautogui (logical) screen width.

    This approach works regardless of the process DPI-awareness setting, because:
    - mss always captures physical pixels (via BitBlt)
    - pyautogui.size() returns logical pixels (what the OS presents to non-DPI-aware apps)
    The ratio is the true scale factor (e.g. 1.5 at 150% DPI).
    """
    global _DPI_SCALE
    if _DPI_SCALE is not None:
        return _DPI_SCALE
    try:
        import mss as _mss
        pag = _get_pyautogui()
        with _mss.MSS() as sct:
            phys_w = sct.monitors[1]["width"]
        log_w = pag.size().width
        if log_w > 0 and phys_w > 0:
            _DPI_SCALE = phys_w / log_w
            logger.debug("DPI scale detected: %.3f (physical %d / logical %d)", _DPI_SCALE, phys_w, log_w)
            return _DPI_SCALE
    except Exception:
        logger.debug("DPI scale detection failed, defaulting to 1.0", exc_info=True)
    _DPI_SCALE = 1.0
    return _DPI_SCALE


def _to_logical(x: int, y: int) -> tuple[int, int]:
    """Convert physical pixel coordinates (mss) to logical pixels (pyautogui)."""
    scale = _get_dpi_scale()
    if scale == 1.0:
        return x, y
    return round(x / scale), round(y / scale)


def _get_pyautogui():
    """Lazy import with FAILSAFE=True enforced."""
    import pyautogui

    pyautogui.FAILSAFE = True
    pyautogui.PAUSE = 0.05
    return pyautogui


def get_mouse_position() -> tuple[int, int]:
    """Return the current mouse cursor position as (x, y)."""
    pag = _get_pyautogui()
    pos = pag.position()
    return (pos.x, pos.y)


def move_to(x: int, y: int, duration: float = 0.2) -> None:
    """Move the mouse cursor to (x, y) in logical pixels."""
    pag = _get_pyautogui()
    pag.moveTo(x, y, duration=duration)
    logger.debug("mouse moved to (%d, %d)", x, y)


def click(x: int, y: int, button: str = "left") -> None:
    """Click at (x, y) in logical pixels with the given button ('left', 'right', 'middle').

    Moves to position first, waits for the cursor to settle, then clicks.
    This is more reliable than a combined moveTo+click for small targets.
    """
    import time
    pag = _get_pyautogui()
    pag.moveTo(x, y, duration=0.15)
    time.sleep(0.05)  # settle
    pag.click(button=button)
    logger.debug("mouse click (%s) at (%d, %d)", button, x, y)


def double_click(x: int, y: int) -> None:
    """Double-click at (x, y) in logical pixels."""
    import time
    pag = _get_pyautogui()
    pag.moveTo(x, y, duration=0.15)
    time.sleep(0.05)
    pag.doubleClick()
    logger.debug("double click at (%d, %d)", x, y)


def right_click(x: int, y: int) -> None:
    """Right-click at (x, y)."""
    click(x, y, button="right")


def drag(x1: int, y1: int, x2: int, y2: int, duration: float = 0.3) -> None:
    """Drag from (x1, y1) to (x2, y2) in logical pixels."""
    pag = _get_pyautogui()
    pag.moveTo(x1, y1, duration=0.1)
    pag.dragTo(x2, y2, duration=duration, button="left")
    logger.debug("drag from (%d,%d) to (%d,%d)", x1, y1, x2, y2)


def scroll(x: int, y: int, clicks: int, direction: str = "vertical") -> None:
    """Scroll at position (x, y) in logical pixels.

    Args:
        x: Horizontal position.
        y: Vertical position.
        clicks: Positive = scroll up/right; negative = scroll down/left.
        direction: 'vertical' or 'horizontal'.
    """
    pag = _get_pyautogui()
    pag.moveTo(x, y, duration=0.1)
    if direction == "horizontal":
        pag.hscroll(clicks)
    else:
        pag.scroll(clicks)
    logger.debug("scroll %s %d at (%d, %d)", direction, clicks, x, y)
