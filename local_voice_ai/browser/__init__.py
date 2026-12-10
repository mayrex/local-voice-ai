"""Jarvis browser automation module.

Provides lazy-start Playwright browser management, web search,
YouTube control, and Google Maps integration.
"""

from .manager import BrowserManager, get_browser_manager

__all__ = ["BrowserManager", "get_browser_manager"]
