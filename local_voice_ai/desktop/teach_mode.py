"""Teach Mode engine: cursor-following hover detection and element explanation.

Coordinates the CursorTracker, VisionEngine, and OverlayWindow to provide
real-time element identification as the user moves the mouse.
"""
from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import time
from datetime import datetime
from typing import Optional

from .application_detector import get_active_app
from .cursor_tracker import CursorTracker
from .exceptions import PrivacyBlockedError, VisionProviderError
from .models import CursorContext, TeachMode, WidgetState
from .overlay import OverlayWindow
from .vision import VisionEngine

logger = logging.getLogger("desktop.teach_mode")

_REGION_SIZE = int(os.getenv("JARVIS_TEACH_REGION_SIZE", "400"))
_CACHE_SIZE = 20          # max number of cached element analyses
_CACHE_RADIUS = 15        # px — reuse cached result if cursor is within this radius


class TeachModeEngine:
    """Manages Teach Mode: hover detection, element analysis, overlay display.

    Usage:
        engine = TeachModeEngine(vision_engine, overlay)
        await engine.enable(TeachMode.AUTO)   # or MANUAL
        await engine.disable()

        # In voice tool handler:
        result = await engine.explain_cursor_target()
    """

    def __init__(
        self,
        vision_engine: VisionEngine,
        overlay: Optional[OverlayWindow] = None,
    ) -> None:
        self._vision = vision_engine
        self._overlay = overlay
        self._mode = TeachMode.DISABLED
        self._tracker = CursorTracker()
        self._element_cache: dict[str, str] = {}  # cache_key → description
        self._cache_positions: list[tuple[int, int, str]] = []  # (x, y, key)
        self._pending_task: Optional[asyncio.Task] = None
        self._last_cursor: CursorContext = CursorContext(0, 0)
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    async def enable(self, mode: TeachMode = TeachMode.AUTO) -> None:
        if self._mode != TeachMode.DISABLED:
            await self.disable()

        self._mode = mode
        self._loop = asyncio.get_event_loop()

        # Set up cursor tracker callbacks
        if mode == TeachMode.AUTO:
            self._tracker.on_hover(self._on_hover_threadsafe)
        self._tracker.on_move(self._on_move_threadsafe)

        self._tracker.start()

        # Show overlay
        if self._overlay:
            self._overlay.show()
            self._overlay.set_state(WidgetState.IDLE)

        logger.info("Teach Mode abilitato: %s", mode.value)

    async def disable(self) -> None:
        self._mode = TeachMode.DISABLED
        self._tracker.stop()

        # Cancel any pending analysis
        if self._pending_task and not self._pending_task.done():
            self._pending_task.cancel()
            try:
                await self._pending_task
            except asyncio.CancelledError:
                pass
            self._pending_task = None

        if self._overlay:
            self._overlay.hide()

        logger.info("Teach Mode disabilitato")

    @property
    def mode(self) -> TeachMode:
        return self._mode

    @property
    def is_active(self) -> bool:
        return self._mode != TeachMode.DISABLED

    @property
    def current_cursor_context(self) -> CursorContext:
        return self._last_cursor

    async def explain_cursor_target(self) -> str:
        """Analyze the current cursor position and return an explanation.

        Always performs a fresh capture (bypasses cache) for voice requests.
        This ensures the response reflects the current state.

        Returns:
            Explanation text in Italian.
        """
        cx, cy = self._tracker.current_position

        if self._overlay:
            self._overlay.set_state(WidgetState.ANALYZING)

        try:
            app_info = await asyncio.to_thread(get_active_app)
            result = await self._vision.analyze_cursor_region(
                cx, cy, _REGION_SIZE, app_info
            )
            explanation = result.suggested_explanation

            # Update cursor context
            self._last_cursor = CursorContext(
                x=cx, y=cy,
                app_info=app_info,
                element_name=result.cursor_target,
                element_type=result.element_type,
                timestamp=datetime.now(),
                is_stable=True,
            )

            if self._overlay:
                self._overlay.set_explanation(app_info.name, explanation[:300])

            return explanation
        except PrivacyBlockedError as exc:
            msg = f"Schermata bloccata: {exc}"
            if self._overlay:
                self._overlay.set_error(msg)
            return msg
        except VisionProviderError as exc:
            msg = f"Analisi visiva non disponibile: {exc}"
            if self._overlay:
                self._overlay.set_error(msg)
            return msg
        except Exception as exc:
            msg = f"Errore nell'analisi del cursore: {exc}"
            if self._overlay:
                self._overlay.set_error(msg)
            return msg

    # ------------------------------------------------------------------
    # Callbacks from tracker thread
    # ------------------------------------------------------------------

    def _on_hover_threadsafe(self, x: int, y: int) -> None:
        """Called from the cursor tracker thread on hover dwell."""
        if self._loop and not self._loop.is_closed():
            asyncio.run_coroutine_threadsafe(
                self._on_hover(x, y), self._loop
            )

    def _on_move_threadsafe(self, x: int, y: int) -> None:
        """Called from the cursor tracker thread on cursor movement."""
        # Update overlay position (thread-safe via queue)
        if self._overlay:
            self._overlay.move_to(x, y)
        # Cancel pending analysis if cursor moved significantly
        if self._loop and not self._loop.is_closed():
            asyncio.run_coroutine_threadsafe(
                self._cancel_pending(), self._loop
            )

    async def _cancel_pending(self) -> None:
        if self._pending_task and not self._pending_task.done():
            self._pending_task.cancel()
            self._pending_task = None
            if self._overlay:
                self._overlay.set_state(WidgetState.IDLE)

    async def _on_hover(self, x: int, y: int) -> None:
        """Handle a hover-dwell event (called in event loop)."""
        if self._mode != TeachMode.AUTO:
            return

        # Check cache
        cached = self._get_cached(x, y)
        if cached:
            if self._overlay:
                self._overlay.set_explanation("Jarvis", cached[:300])
            return

        # Cancel any existing pending analysis
        if self._pending_task and not self._pending_task.done():
            self._pending_task.cancel()

        if self._overlay:
            self._overlay.set_state(WidgetState.ANALYZING)

        self._pending_task = asyncio.create_task(
            self._analyze_hover(x, y),
            name="teach-hover-analysis",
        )

    async def _analyze_hover(self, x: int, y: int) -> None:
        try:
            app_info = await asyncio.to_thread(get_active_app)
            result = await self._vision.analyze_cursor_region(
                x, y, _REGION_SIZE, app_info
            )
            explanation = result.suggested_explanation

            # Store in cache
            cache_key = self._cache_key(x, y)
            self._store_cached(x, y, cache_key, explanation)

            if self._overlay:
                title = app_info.name if app_info else "Jarvis"
                self._overlay.set_explanation(title, explanation[:300])

            self._last_cursor = CursorContext(
                x=x, y=y,
                app_info=app_info,
                element_name=result.cursor_target,
                timestamp=datetime.now(),
                is_stable=True,
            )
        except asyncio.CancelledError:
            if self._overlay:
                self._overlay.set_state(WidgetState.IDLE)
        except Exception as exc:
            logger.debug("Hover analysis error: %s", exc)
            if self._overlay:
                self._overlay.set_state(WidgetState.ERROR)

    # ------------------------------------------------------------------
    # Element cache
    # ------------------------------------------------------------------

    @staticmethod
    def _cache_key(x: int, y: int) -> str:
        # Round to nearest 20px grid for cache locality
        gx, gy = (x // 20) * 20, (y // 20) * 20
        return f"{gx}:{gy}"

    def _get_cached(self, x: int, y: int) -> Optional[str]:
        for cx, cy, key in self._cache_positions:
            if abs(cx - x) <= _CACHE_RADIUS and abs(cy - y) <= _CACHE_RADIUS:
                return self._element_cache.get(key)
        return None

    def _store_cached(self, x: int, y: int, key: str, description: str) -> None:
        self._element_cache[key] = description
        self._cache_positions.append((x, y, key))
        # Trim to max size
        if len(self._cache_positions) > _CACHE_SIZE:
            _, _, old_key = self._cache_positions.pop(0)
            self._element_cache.pop(old_key, None)
