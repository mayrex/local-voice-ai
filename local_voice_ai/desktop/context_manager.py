"""Screen context cache with TTL-based validity.

The ContextManager stores the latest ScreenContext so the agent can
answer follow-up questions quickly without re-capturing the screen.
"""
from __future__ import annotations

import asyncio
import logging
import os
import time
from datetime import datetime
from typing import Optional

from .models import AppInfo, ScreenContext, VisionResult

logger = logging.getLogger("desktop.context_manager")

# How long a cached context is considered valid (seconds)
_DEFAULT_TTL = float(os.getenv("JARVIS_CONTEXT_TTL", "30"))


class ContextManager:
    """Thread-safe screen context cache."""

    def __init__(self, ttl_seconds: float = _DEFAULT_TTL) -> None:
        self._ttl = ttl_seconds
        self._context: Optional[ScreenContext] = None
        self._lock = asyncio.Lock()

    async def update(
        self,
        app_info: Optional[AppInfo],
        vision_result: Optional[VisionResult],
        screenshot_hash: Optional[str] = None,
    ) -> ScreenContext:
        """Store a new screen context."""
        ctx = ScreenContext(
            app_info=app_info,
            vision_result=vision_result,
            timestamp=datetime.now(),
            screenshot_hash=screenshot_hash,
            is_valid=True,
        )
        async with self._lock:
            self._context = ctx
        return ctx

    async def get_current(self) -> Optional[ScreenContext]:
        """Return the current context if it's still valid (within TTL)."""
        async with self._lock:
            ctx = self._context
        if ctx is None:
            return None
        age = (datetime.now() - ctx.timestamp).total_seconds()
        if age > self._ttl:
            return None  # expired
        return ctx

    async def invalidate(self) -> None:
        """Mark the current context as invalid (forces fresh capture on next request)."""
        async with self._lock:
            if self._context:
                self._context.is_valid = False

    async def get_or_none(self) -> Optional[ScreenContext]:
        """Return the context even if expired — useful for background tasks."""
        async with self._lock:
            return self._context

    @property
    def has_valid_context(self) -> bool:
        if self._context is None:
            return False
        age = (datetime.now() - self._context.timestamp).total_seconds()
        return age <= self._ttl and self._context.is_valid

    def get_last_app_info(self) -> Optional[AppInfo]:
        if self._context:
            return self._context.app_info
        return None

    def get_last_description(self) -> str:
        if self._context and self._context.vision_result:
            return self._context.vision_result.description
        return ""
