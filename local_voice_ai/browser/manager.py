"""Async browser manager — lazy singleton using Playwright persistent context."""

from __future__ import annotations

import asyncio
import logging
import os
import pathlib
import shutil
import socket
import subprocess
import sys
from urllib.parse import urlparse

from playwright.async_api import Browser, BrowserContext, Page, Playwright, async_playwright

from .exceptions import BrowserTabError, DangerousURLError

logger = logging.getLogger("browser.manager")

_BLOCKED_SCHEMES = {"javascript", "data", "vbscript", "about"}


def validate_url(url: str) -> str:
    """Validate the URL scheme. Returns a cleaned URL or raises DangerousURLError."""
    if not url:
        raise DangerousURLError("URL cannot be empty")
    # Extract scheme: handles both "scheme://..." and "scheme:..." (e.g. javascript:)
    colon_idx = url.find(":")
    if colon_idx > 0:
        scheme = url[:colon_idx].strip().lower()
        if scheme in _BLOCKED_SCHEMES:
            raise DangerousURLError(f"URL scheme '{scheme}' is not allowed")
    # Add https:// if no scheme present
    if "://" not in url:
        url = "https://" + url
    return url


def _find_chrome() -> str | None:
    """Return the path to the Chrome/Chromium executable, or None if not found."""
    if sys.platform == "win32":
        candidates = [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        ]
        for c in candidates:
            if os.path.isfile(c):
                return c
        return shutil.which("chrome")
    elif sys.platform == "darwin":
        mac_path = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
        if os.path.isfile(mac_path):
            return mac_path
        return shutil.which("google-chrome") or shutil.which("chromium")
    else:
        return (
            shutil.which("google-chrome")
            or shutil.which("chromium-browser")
            or shutil.which("chromium")
        )


def _port_open(host: str, port: int) -> bool:
    """Return True if something is already listening on host:port."""
    try:
        with socket.create_connection((host, port), timeout=1):
            return True
    except OSError:
        return False


async def _ensure_chrome_running(cdp_url: str) -> None:
    """Launch Chrome with remote debugging if the CDP port is not already open.

    Does nothing if Chrome (or any other server) is already listening on the
    configured port.  If Chrome is not found on PATH or at known install paths,
    logs a warning and continues — the subsequent connect_over_cdp call will
    raise a clearer error.
    """
    parsed = urlparse(cdp_url)
    host = parsed.hostname or "127.0.0.1"
    port = parsed.port or 9222

    if _port_open(host, port):
        logger.info("Chrome already reachable on %s:%d", host, port)
        return

    chrome = _find_chrome()
    if not chrome:
        logger.warning(
            "Chrome executable not found — skipping auto-launch; "
            "connect_over_cdp may fail"
        )
        return

    # Use a dedicated user-data-dir so Chrome starts as a separate instance even
    # when the user's normal Chrome is already open (Chrome ignores --remote-
    # debugging-port if it just reuses an existing session).
    profile_dir = pathlib.Path(
        os.getenv(
            "JARVIS_BROWSER_PROFILE_DIR",
            str(pathlib.Path.home() / ".jarvis" / "chrome_cdp_profile"),
        )
    )
    profile_dir.mkdir(parents=True, exist_ok=True)

    logger.info("Auto-launching Chrome on port %d: %s", port, chrome)
    kwargs: dict = {
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
    }
    if sys.platform == "win32":
        kwargs["creationflags"] = (
            subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
        )

    subprocess.Popen(
        [
            chrome,
            f"--remote-debugging-port={port}",
            "--remote-allow-origins=*",
            f"--user-data-dir={profile_dir}",
            "--no-first-run",
            "--no-default-browser-check",
        ],
        **kwargs,
    )

    # Poll until Chrome is ready (up to 15 s)
    deadline = asyncio.get_event_loop().time() + 15
    while asyncio.get_event_loop().time() < deadline:
        if _port_open(host, port):
            logger.info("Chrome is ready on port %d", port)
            return
        await asyncio.sleep(0.3)

    logger.warning("Chrome did not become ready within 15 s — trying to connect anyway")


class BrowserManager:
    """Manages a single Playwright Chromium browser with a persistent profile.

    The browser is started lazily on first use and can be closed when Jarvis
    shuts down. Only one instance should be used per process.
    """

    def __init__(self) -> None:
        self._playwright: Playwright | None = None
        self._context: BrowserContext | None = None
        # asyncio.Lock is attached to the running loop on first await (Py 3.10+)
        self._lock: asyncio.Lock | None = None
        self._active_page_idx: int = 0
        self._cdp_mode: bool = False

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _get_lock(self) -> asyncio.Lock:
        if self._lock is None:
            self._lock = asyncio.Lock()
        return self._lock

    @staticmethod
    def _remove_stale_lock(profile: pathlib.Path) -> None:
        """Delete Chromium's SingletonLock / Default/Lock if no browser owns it."""
        lock_paths = [
            profile / "SingletonLock",
            profile / "Default" / "Lock",
        ]
        for lock in lock_paths:
            if not lock.exists():
                continue
            # On Windows the lock is a file (not a socket), just delete it
            if sys.platform == "win32":
                try:
                    lock.unlink()
                    logger.info("Removed stale browser lock: %s", lock)
                except OSError:
                    pass
            else:
                # On Unix the lock is a symlink "host-pid"; check if pid is alive
                try:
                    target = os.readlink(lock)
                    pid = int(target.split("-")[-1])
                    os.kill(pid, 0)  # raises if process is gone
                except (OSError, ValueError):
                    try:
                        lock.unlink()
                        logger.info("Removed stale browser lock: %s", lock)
                    except OSError:
                        pass

    @staticmethod
    def _profile_dir() -> pathlib.Path:
        d = pathlib.Path(
            os.getenv(
                "JARVIS_BROWSER_PROFILE_DIR",
                str(pathlib.Path.home() / ".jarvis" / "browser_profile"),
            )
        )
        d.mkdir(parents=True, exist_ok=True)
        return d

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    @property
    def is_running(self) -> bool:
        return self._context is not None

    async def start(self) -> None:
        """Start the browser.  Called automatically on first use.

        If CDP_BROWSER_URL is set (e.g. http://host.docker.internal:9222), Jarvis
        connects to an already-running Chrome on the host via the Chrome DevTools
        Protocol instead of launching its own browser.  This is the recommended
        path when running inside Docker, where no display is available.

        Windows host setup (one time):
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
              --remote-debugging-port=9222 --remote-allow-origins=*
        Then in .env.local:
          CDP_BROWSER_URL=http://host.docker.internal:9222
        """
        async with self._get_lock():
            if self._context is not None:
                return

            self._playwright = await async_playwright().start()

            cdp_url = os.getenv("CDP_BROWSER_URL", "").strip()
            if cdp_url:
                await _ensure_chrome_running(cdp_url)
                logger.info("Connecting to Chrome via CDP at %s", cdp_url)
                browser: Browser = await self._playwright.chromium.connect_over_cdp(cdp_url)
                self._context = (
                    browser.contexts[0]
                    if browser.contexts
                    else await browser.new_context()
                )
                self._cdp_mode = True
                logger.info(
                    "CDP browser connected, %d page(s) open", len(self._context.pages)
                )
            else:
                headless = os.getenv("JARVIS_BROWSER_HEADLESS", "false").lower() in {
                    "1", "true", "yes", "on",
                }
                timeout = int(os.getenv("JARVIS_BROWSER_TIMEOUT", "30000"))
                profile = self._profile_dir()
                use_persistent = os.getenv(
                    "JARVIS_BROWSER_PERSISTENT_PROFILE", "true"
                ).lower() not in {"0", "false", "no", "off"}

                # JARVIS_BROWSER_CHANNEL selects the browser executable:
                #   "chrome"    → system Google Chrome
                #   "msedge"    → system Microsoft Edge
                #   ""          → Playwright-managed Chromium (default, no install needed)
                channel = os.getenv("JARVIS_BROWSER_CHANNEL", "").strip().lower()
                use_channel = channel and channel not in {"chromium", ""}

                logger.info(
                    "Starting browser (headless=%s, persistent=%s, profile=%s, channel=%s)",
                    headless,
                    use_persistent,
                    profile if use_persistent else "temp",
                    channel or "chromium",
                )

                # Remove stale Chromium lock files so a previous crash doesn't block startup
                if use_persistent:
                    self._remove_stale_lock(profile)

                if use_persistent:
                    launch_kwargs: dict = {
                        "user_data_dir": str(profile),
                        "headless": headless,
                        "timeout": timeout,
                        "args": ["--no-first-run", "--no-default-browser-check"],
                    }
                    if use_channel:
                        launch_kwargs["channel"] = channel
                    self._context = await self._playwright.chromium.launch_persistent_context(
                        **launch_kwargs
                    )
                else:
                    launch_kwargs = {"headless": headless, "timeout": timeout}
                    if use_channel:
                        launch_kwargs["channel"] = channel
                    browser = await self._playwright.chromium.launch(**launch_kwargs)
                    self._context = await browser.new_context()

            # Always have at least one page open
            if not self._context.pages:
                await self._context.new_page()

            self._active_page_idx = 0
            logger.info("Browser ready, %d page(s) open", len(self._context.pages))

    async def _ensure_started(self) -> None:
        if self._context is None:
            await self.start()

    async def close(self) -> None:
        """Close the browser and release resources.

        In CDP mode the user's Chrome window is left open — only the Playwright
        connection is torn down.
        """
        if self._context is not None:
            if not self._cdp_mode:
                try:
                    await self._context.close()
                except Exception:
                    logger.exception("Error closing browser context")
            self._context = None
            self._cdp_mode = False
        if self._playwright is not None:
            try:
                await self._playwright.stop()
            except Exception:
                logger.exception("Error stopping playwright")
            self._playwright = None
        logger.info("Browser closed")

    # ------------------------------------------------------------------
    # Page / tab access
    # ------------------------------------------------------------------

    async def current_page(self) -> Page:
        """Return the active page, starting the browser if needed."""
        await self._ensure_started()
        pages = self._context.pages
        if not pages:
            page = await self._context.new_page()
            self._active_page_idx = 0
            return page
        self._active_page_idx = min(self._active_page_idx, len(pages) - 1)
        return pages[self._active_page_idx]

    async def new_tab(self, url: str = "") -> Page:
        """Open a new tab, optionally navigating to *url*."""
        await self._ensure_started()
        max_tabs = int(os.getenv("JARVIS_BROWSER_MAX_TABS", "10"))
        if len(self._context.pages) >= max_tabs:
            raise BrowserTabError(f"Maximum tab limit ({max_tabs}) reached. Close a tab first.")

        page = await self._context.new_page()
        self._active_page_idx = self._context.pages.index(page)

        if url:
            url = validate_url(url)
            await page.goto(url, wait_until="domcontentloaded", timeout=30000)

        return page

    async def list_tabs(self) -> list[dict]:
        """Return info about all open tabs."""
        await self._ensure_started()
        result = []
        for i, page in enumerate(self._context.pages):
            try:
                title = await page.title() if not page.is_closed() else "[closed]"
            except Exception:
                title = "[error]"
            result.append({
                "id": i,
                "title": title,
                "url": page.url,
                "is_active": i == self._active_page_idx,
            })
        return result

    async def switch_tab(self, tab_id: int) -> Page:
        """Make tab *tab_id* the active tab."""
        await self._ensure_started()
        pages = self._context.pages
        if not (0 <= tab_id < len(pages)):
            raise BrowserTabError(f"Tab {tab_id} does not exist (have {len(pages)} tabs)")
        self._active_page_idx = tab_id
        page = pages[tab_id]
        await page.bring_to_front()
        return page

    async def close_tab(self, tab_id: int) -> None:
        """Close tab *tab_id*."""
        await self._ensure_started()
        pages = self._context.pages
        if not (0 <= tab_id < len(pages)):
            raise BrowserTabError(f"Tab {tab_id} does not exist")
        await pages[tab_id].close()
        # Keep active index in bounds
        remaining = len(self._context.pages)
        if remaining > 0:
            self._active_page_idx = min(self._active_page_idx, remaining - 1)
        else:
            self._active_page_idx = 0
            # Open a blank page so the browser has at least one
            await self._context.new_page()


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

_manager: BrowserManager | None = None


def get_browser_manager() -> BrowserManager:
    """Return the process-level BrowserManager singleton."""
    global _manager
    if _manager is None:
        _manager = BrowserManager()
    return _manager
