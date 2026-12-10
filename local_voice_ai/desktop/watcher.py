"""Watch mode engine: continuous screen awareness with intelligent change detection.

The ScreenWatcher runs as an asyncio background task and periodically checks
whether the screen has changed significantly. AI analysis is triggered only
when the change exceeds the configured threshold, preventing wasteful API calls.
"""
from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime
from typing import Callable, Optional

from .application_detector import get_active_app
from .capture import compute_image_hash, hash_distance
from .context_manager import ContextManager
from .exceptions import PrivacyBlockedError, ScreenCaptureError, VisionProviderError
from .models import AppInfo, WatchMode
from .privacy import capture_allowed
from .vision import VisionEngine

logger = logging.getLogger("desktop.watcher")

# Configuration via environment
_WATCH_INTERVAL = float(os.getenv("JARVIS_WATCH_INTERVAL", "3.0"))       # seconds between captures
_CHANGE_THRESHOLD = int(os.getenv("JARVIS_WATCH_CHANGE_THRESHOLD", "50"))  # Hamming distance (0-1024)
_ANALYSIS_COOLDOWN = float(os.getenv("JARVIS_WATCH_ANALYSIS_COOLDOWN", "10.0"))  # min seconds between AI calls


class ScreenWatcher:
    """Watches the screen for significant changes and updates the context.

    Usage:
        watcher = ScreenWatcher(engine, context_manager)
        watcher.start()           # begin background watching
        watcher.pause()           # pause without stopping
        watcher.resume()
        await watcher.stop()      # clean shutdown
    """

    def __init__(
        self,
        engine: VisionEngine,
        context_manager: ContextManager,
        mode: WatchMode = WatchMode.PASSIVE,
        change_callback: Optional[Callable[[str], None]] = None,
    ) -> None:
        self._engine = engine
        self._ctx = context_manager
        self._mode = mode
        self._change_callback = change_callback  # called with description when proactive alert fires
        self._task: Optional[asyncio.Task] = None
        self._paused = False
        self._last_hash: Optional[str] = None
        self._last_analysis_time: float = 0.0
        self._running = False

    @property
    def mode(self) -> WatchMode:
        return self._mode

    @mode.setter
    def mode(self, value: WatchMode) -> None:
        self._mode = value
        logger.info("Watch mode: %s", value.value)

    def start(self) -> None:
        if self._task and not self._task.done():
            return
        self._running = True
        self._paused = False
        self._task = asyncio.create_task(self._watch_loop(), name="screen-watcher")
        logger.info("Screen watcher avviato (mode=%s)", self._mode.value)

    def pause(self) -> None:
        self._paused = True
        logger.info("Screen watcher in pausa")

    def resume(self) -> None:
        self._paused = False
        logger.info("Screen watcher ripreso")

    async def stop(self) -> None:
        self._running = False
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        logger.info("Screen watcher fermato")

    @property
    def is_running(self) -> bool:
        return self._task is not None and not self._task.done()

    @property
    def is_paused(self) -> bool:
        return self._paused

    async def _watch_loop(self) -> None:
        interval = float(os.getenv("JARVIS_WATCH_INTERVAL", str(_WATCH_INTERVAL)))
        threshold = int(os.getenv("JARVIS_WATCH_CHANGE_THRESHOLD", str(_CHANGE_THRESHOLD)))
        cooldown = float(os.getenv("JARVIS_WATCH_ANALYSIS_COOLDOWN", str(_ANALYSIS_COOLDOWN)))

        while self._running:
            try:
                await asyncio.sleep(interval)

                if self._paused or self._mode == WatchMode.DISABLED:
                    continue

                allowed, _ = capture_allowed()
                if not allowed:
                    continue

                # Capture and hash
                try:
                    jpeg_bytes, new_hash = await self._engine.capture_hash()
                except Exception:
                    continue

                if not new_hash:
                    continue

                if self._last_hash is None:
                    self._last_hash = new_hash
                    # First capture: do a full analysis to initialize context
                    await self._run_analysis(cooldown)
                    continue

                dist = hash_distance(self._last_hash, new_hash)
                if dist < threshold:
                    continue  # No significant change

                logger.debug("Screen change detected (distance=%d)", dist)
                self._last_hash = new_hash

                # Update app info
                try:
                    app_info = await asyncio.to_thread(get_active_app)
                except Exception:
                    app_info = None

                # Check if app changed — always update context on app switch
                prev_app = self._ctx.get_last_app_info()
                app_changed = (
                    prev_app is None
                    or (app_info and app_info.exe_name != prev_app.exe_name)
                )

                import time
                now = time.monotonic()
                enough_time_passed = (now - self._last_analysis_time) >= cooldown

                if app_changed or enough_time_passed:
                    await self._run_analysis(cooldown)

            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.debug("Watch loop error: %s", exc)

    async def _run_analysis(self, cooldown: float) -> None:
        import time
        self._last_analysis_time = time.monotonic()
        try:
            app_info = await asyncio.to_thread(get_active_app)
            result = await self._engine.analyze_screen(app_info)
            await self._ctx.update(app_info, result, self._last_hash)

            if self._mode == WatchMode.ACTIVE and self._change_callback:
                # Only notify for significant events (errors/app changes)
                if result.error_messages or _is_significant_change(result.description):
                    self._change_callback(result.description)

            logger.debug("Watch context updated: %s", app_info.name)
        except (PrivacyBlockedError, ScreenCaptureError):
            pass
        except VisionProviderError as exc:
            logger.debug("Vision provider error in watcher: %s", exc)
        except Exception as exc:
            logger.debug("Analysis error in watcher: %s", exc)


def _is_significant_change(description: str) -> bool:
    """Heuristic: return True if the description mentions important events."""
    keywords = [
        "errore", "error", "warning", "avviso", "crash", "failed",
        "finestra di dialogo", "dialog", "popup", "messaggio",
    ]
    desc_lower = description.lower()
    return any(kw in desc_lower for kw in keywords)
