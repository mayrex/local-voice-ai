"""Cursor tracker: polls mouse position and detects hover dwell events.

Uses the Windows API (ctypes) for position polling — no extra dependencies.
On non-Windows platforms, the tracker is a no-op stub.
"""
from __future__ import annotations

import logging
import os
import sys
import threading
import time
from typing import Callable, Optional

logger = logging.getLogger("desktop.cursor_tracker")

_IS_WINDOWS = sys.platform == "win32"

_POLL_INTERVAL_MS = int(os.getenv("JARVIS_CURSOR_POLL_MS", "50"))
_DWELL_MS = int(os.getenv("JARVIS_TEACH_DWELL_MS", "800"))
_DWELL_RADIUS = 8  # pixels — cursor must stay within this radius for dwell to trigger


class CursorTracker(threading.Thread):
    """Background thread that polls cursor position and fires hover callbacks.

    Hover fires when the cursor stays within DWELL_RADIUS pixels for
    at least DWELL_MS milliseconds without moving.

    Usage:
        tracker = CursorTracker()
        tracker.on_hover(callback)   # callback(x, y) on dwell
        tracker.on_move(callback)    # callback(x, y) on movement
        tracker.start()
        ...
        tracker.stop()
    """

    def __init__(
        self,
        dwell_ms: int = _DWELL_MS,
        poll_ms: int = _POLL_INTERVAL_MS,
        dwell_radius: int = _DWELL_RADIUS,
    ) -> None:
        super().__init__(daemon=True, name="cursor-tracker")
        self._dwell_ms = dwell_ms
        self._poll_ms = poll_ms
        self._dwell_radius = dwell_radius

        self._running = False
        self._last_x: int = 0
        self._last_y: int = 0
        self._stable_since: Optional[float] = None
        self._hover_fired: bool = False
        self._lock = threading.Lock()

        self._hover_callbacks: list[Callable[[int, int], None]] = []
        self._move_callbacks: list[Callable[[int, int], None]] = []

        if _IS_WINDOWS:
            import ctypes
            import ctypes.wintypes
            self._ctypes = ctypes
            self._POINT = ctypes.wintypes.POINT
        else:
            self._ctypes = None
            self._POINT = None

    def on_hover(self, callback: Callable[[int, int], None]) -> None:
        """Register a callback for hover-dwell events."""
        self._hover_callbacks.append(callback)

    def on_move(self, callback: Callable[[int, int], None]) -> None:
        """Register a callback for cursor movement."""
        self._move_callbacks.append(callback)

    def stop(self) -> None:
        self._running = False

    @property
    def current_position(self) -> tuple[int, int]:
        with self._lock:
            return self._last_x, self._last_y

    @property
    def is_stable(self) -> bool:
        """True if the cursor has been stable long enough to trigger a hover."""
        with self._lock:
            if self._stable_since is None:
                return False
            return (time.monotonic() - self._stable_since) * 1000 >= self._dwell_ms

    def run(self) -> None:
        self._running = True

        if not _IS_WINDOWS:
            logger.debug("CursorTracker: non su Windows, stub attivo")
            while self._running:
                time.sleep(1)
            return

        ctypes = self._ctypes
        POINT = self._POINT

        with self._lock:
            self._stable_since = time.monotonic()

        while self._running:
            pt = POINT()
            ctypes.windll.user32.GetCursorPos(ctypes.byref(pt))
            x, y = pt.x, pt.y

            with self._lock:
                dx = x - self._last_x
                dy = y - self._last_y
                dist = (dx * dx + dy * dy) ** 0.5

                if dist > self._dwell_radius:
                    # Cursor moved — reset dwell timer
                    prev_x, prev_y = self._last_x, self._last_y
                    self._last_x = x
                    self._last_y = y
                    self._stable_since = time.monotonic()
                    self._hover_fired = False
                    fire_move = (prev_x, prev_y) != (x, y)
                else:
                    fire_move = False
                    # Check dwell
                    if (
                        not self._hover_fired
                        and self._stable_since is not None
                        and (time.monotonic() - self._stable_since) * 1000 >= self._dwell_ms
                    ):
                        self._hover_fired = True
                        fire_hover = (x, y)
                    else:
                        fire_hover = None

            if fire_move:
                for cb in self._move_callbacks:
                    _safe_call(cb, x, y)

            if "fire_hover" in dir() and fire_hover:
                for cb in self._hover_callbacks:
                    _safe_call(cb, *fire_hover)
                fire_hover = None  # type: ignore[assignment]

            time.sleep(self._poll_ms / 1000)

    def reset_dwell(self) -> None:
        """Reset the dwell timer (call when a hover was consumed)."""
        with self._lock:
            self._hover_fired = False
            self._stable_since = time.monotonic()


def _safe_call(fn: Callable, *args) -> None:
    try:
        fn(*args)
    except Exception as exc:
        logger.debug("Cursor callback error: %s", exc)
