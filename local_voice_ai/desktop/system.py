"""DesktopVisionSystem: main coordinator for all desktop vision features.

This is the single entry point used by the agent tools in agent.py.
It lazily initializes all subsystems on first use.
"""
from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime
from typing import Optional

from .application_detector import get_active_app
from .context_manager import ContextManager
from .exceptions import DesktopVisionError, PrivacyBlockedError, VisionProviderError
from .models import AppInfo, TeachMode, WatchMode, WidgetState
from .overlay import OverlayWindow
from .teach_mode import TeachModeEngine
from .vision import VisionEngine
from .vision_provider import create_default_provider
from .watcher import ScreenWatcher

logger = logging.getLogger("desktop.system")

# Env flags
_WATCH_DEFAULT_ENABLED = os.getenv("JARVIS_WATCH_ENABLED", "0") in {"1", "true", "yes", "on"}
_TEACH_DEFAULT_ENABLED = os.getenv("JARVIS_TEACH_ENABLED", "0") in {"1", "true", "yes", "on"}
_OVERLAY_ENABLED = os.getenv("JARVIS_OVERLAY_ENABLED", "1") in {"1", "true", "yes", "on"}


class DesktopVisionSystem:
    """Singleton coordinator for desktop vision features.

    Manages the lifecycle of VisionEngine, ScreenWatcher, TeachModeEngine,
    and OverlayWindow. All public methods are async and safe to call from
    the agent's event loop.
    """

    def __init__(self) -> None:
        self._provider = create_default_provider()
        self._engine = VisionEngine(self._provider)
        self._context = ContextManager()
        self._watcher: Optional[ScreenWatcher] = None
        self._teach_engine: Optional[TeachModeEngine] = None
        self._overlay: Optional[OverlayWindow] = None
        self._initialized = False
        self._proactive_callback = None  # type: ignore[assignment]

    def _ensure_initialized(self) -> None:
        if self._initialized:
            return
        self._initialized = True

        # Overlay (Windows only, optional)
        if _OVERLAY_ENABLED:
            try:
                import sys
                if sys.platform == "win32":
                    self._overlay = OverlayWindow()
                    self._overlay.start()
                    self._overlay.wait_until_ready(timeout=3.0)
                    logger.info("Overlay avviato")
            except Exception as exc:
                logger.warning("Impossibile avviare overlay: %s", exc)
                self._overlay = None

        # Watcher
        self._watcher = ScreenWatcher(
            engine=self._engine,
            context_manager=self._context,
            mode=WatchMode.DISABLED,
        )

        # Teach engine
        self._teach_engine = TeachModeEngine(
            vision_engine=self._engine,
            overlay=self._overlay,
        )

        # Auto-start if env flags are set
        if _WATCH_DEFAULT_ENABLED:
            self._watcher.mode = WatchMode.PASSIVE
            self._watcher.start()
        if _TEACH_DEFAULT_ENABLED:
            asyncio.create_task(self._teach_engine.enable(TeachMode.AUTO))

    # ------------------------------------------------------------------
    # Screen analysis
    # ------------------------------------------------------------------

    async def analyze_screen(self) -> dict:
        """Capture and analyze the current screen.

        Returns a dict suitable for returning from a @function_tool.
        """
        self._ensure_initialized()
        try:
            app_info = await asyncio.to_thread(get_active_app)
            result = await self._engine.analyze_screen(app_info)
            await self._context.update(app_info, result)
            return {
                "app": result.app_name,
                "window": result.window_title,
                "description": result.description,
                "profile": app_info.profile_key,
                "confidence": result.confidence,
            }
        except PrivacyBlockedError as exc:
            return {"error": f"Cattura bloccata: {exc}"}
        except VisionProviderError as exc:
            return {"error": f"Provider visivo non disponibile: {exc}"}
        except Exception as exc:
            logger.exception("analyze_screen failed")
            return {"error": str(exc)}

    async def get_screen_context(self) -> dict:
        """Return the cached screen context (fast, no AI call if cache is valid)."""
        self._ensure_initialized()
        ctx = await self._context.get_current()
        if ctx and ctx.vision_result:
            return {
                "app": ctx.vision_result.app_name,
                "window": ctx.vision_result.window_title,
                "description": ctx.vision_result.description,
                "age_seconds": (datetime.now() - ctx.timestamp).total_seconds(),
                "from_cache": True,
            }
        # No valid cache — do a live analysis
        return await self.analyze_screen()

    async def explain_cursor_target(self) -> dict:
        """Analyze the element under the cursor."""
        self._ensure_initialized()
        if self._teach_engine is None:
            return {"error": "Teach engine non inizializzato"}
        explanation = await self._teach_engine.explain_cursor_target()
        return {"explanation": explanation}

    async def get_active_application(self) -> dict:
        """Return information about the currently active application."""
        self._ensure_initialized()
        try:
            app_info = await asyncio.to_thread(get_active_app)
            return {
                "name": app_info.name,
                "exe": app_info.exe_name,
                "window_title": app_info.window_title,
                "profile": app_info.profile_key,
                "confidence": app_info.confidence,
            }
        except Exception as exc:
            return {"error": str(exc)}

    async def get_cursor_context(self) -> dict:
        """Return the last known cursor position and element context."""
        self._ensure_initialized()
        if self._teach_engine is None:
            return {"x": 0, "y": 0, "element": None}
        ctx = self._teach_engine.current_cursor_context
        return {
            "x": ctx.x,
            "y": ctx.y,
            "element_name": ctx.element_name,
            "element_type": ctx.element_type,
            "is_stable": ctx.is_stable,
            "app": ctx.app_info.name if ctx.app_info else None,
        }

    # ------------------------------------------------------------------
    # Watch mode
    # ------------------------------------------------------------------

    async def enable_watch(self, proactive: bool = False) -> dict:
        """Start continuous screen watching."""
        self._ensure_initialized()
        if self._watcher is None:
            return {"error": "Watcher non inizializzato"}
        mode = WatchMode.ACTIVE if proactive else WatchMode.PASSIVE
        self._watcher.mode = mode
        if not self._watcher.is_running:
            self._watcher.start()
        else:
            self._watcher.resume()
        return {"watch_mode": mode.value, "status": "attivo"}

    async def disable_watch(self) -> dict:
        """Stop screen watching."""
        self._ensure_initialized()
        if self._watcher is None:
            return {"error": "Watcher non inizializzato"}
        await self._watcher.stop()
        return {"watch_mode": "disabled", "status": "fermato"}

    async def pause_watch(self) -> dict:
        """Pause screen watching without stopping."""
        self._ensure_initialized()
        if self._watcher:
            self._watcher.pause()
        return {"watch_mode": "paused"}

    # ------------------------------------------------------------------
    # Teach mode
    # ------------------------------------------------------------------

    async def enable_teach(self, auto: bool = True) -> dict:
        """Start Teach Mode (cursor-following overlay)."""
        self._ensure_initialized()
        if self._teach_engine is None:
            return {"error": "Teach engine non inizializzato"}
        mode = TeachMode.AUTO if auto else TeachMode.MANUAL
        await self._teach_engine.enable(mode)
        return {"teach_mode": mode.value, "status": "attivo"}

    async def disable_teach(self) -> dict:
        """Stop Teach Mode and hide the overlay."""
        self._ensure_initialized()
        if self._teach_engine is None:
            return {"error": "Teach engine non inizializzato"}
        await self._teach_engine.disable()
        return {"teach_mode": "disabled", "status": "fermato"}

    # ------------------------------------------------------------------
    # Status
    # ------------------------------------------------------------------

    async def get_status(self) -> dict:
        """Return the full status of the visual system."""
        self._ensure_initialized()
        watch_running = self._watcher.is_running if self._watcher else False
        watch_paused = self._watcher.is_paused if self._watcher else False
        teach_active = self._teach_engine.is_active if self._teach_engine else False
        ctx = await self._context.get_current()

        return {
            "provider_available": self._engine.is_available(),
            "watch_mode": self._watcher.mode.value if self._watcher else "disabled",
            "watch_running": watch_running,
            "watch_paused": watch_paused,
            "teach_mode": self._teach_engine.mode.value if self._teach_engine else "disabled",
            "teach_active": teach_active,
            "overlay_active": self._overlay is not None,
            "context_valid": self._context.has_valid_context,
            "last_app": ctx.vision_result.app_name if ctx and ctx.vision_result else None,
        }

    async def shutdown(self) -> None:
        """Clean shutdown of all subsystems."""
        if self._watcher and self._watcher.is_running:
            await self._watcher.stop()
        if self._teach_engine and self._teach_engine.is_active:
            await self._teach_engine.disable()
        if self._overlay:
            self._overlay.destroy()
        logger.info("DesktopVisionSystem fermato")


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

_system: Optional[DesktopVisionSystem] = None


def get_desktop_system() -> DesktopVisionSystem:
    """Return the module-level DesktopVisionSystem singleton."""
    global _system
    if _system is None:
        _system = DesktopVisionSystem()
    return _system
