"""YouTube-specific browser operations for Jarvis."""

from __future__ import annotations

import contextlib
import logging
from urllib.parse import quote_plus

from .controller import _get_page, goto

logger = logging.getLogger("browser.youtube")

_YT_BASE = "https://www.youtube.com"

# Keyboard shortcuts used by YouTube
_YT_KEYS = {
    "play": "k",
    "pause": "k",
    "toggle": "k",
    "mute": "m",
    "unmute": "m",
    "fullscreen": "f",
    "forward": "l",   # +10 s
    "backward": "j",  # -10 s
    "captions": "c",
    "next": "shift+n",
    "prev": "shift+p",
}


async def youtube_search(query: str, max_results: int = 5) -> dict:
    """Search YouTube and return video results.

    Args:
        query: Search term.
        max_results: Maximum number of results to return (1-10).
    """
    url = f"{_YT_BASE}/results?search_query={quote_plus(query)}"
    nav = await goto(url)
    if "error" in nav:
        return nav

    try:
        page = await _get_page()
    except Exception as exc:
        return {"error": str(exc)}

    with contextlib.suppress(Exception):
        await page.wait_for_selector("ytd-video-renderer, ytd-rich-item-renderer", timeout=10000)

    try:
        results: list[dict] = await page.evaluate(
            """
            (maxN) => {
                const items = [];
                const renderers = document.querySelectorAll(
                    'ytd-video-renderer, ytd-rich-item-renderer'
                );
                renderers.forEach((el, i) => {
                    if (i >= maxN) return;
                    const titleEl = el.querySelector('#video-title, a#video-title, h3 a');
                    const channelEl = el.querySelector(
                        'ytd-channel-name yt-formatted-string, .ytd-channel-name'
                    );
                    const durationEl = el.querySelector(
                        'span.ytd-thumbnail-overlay-time-status-renderer, ' +
                        'ytd-thumbnail-overlay-time-status-renderer span'
                    );
                    if (!titleEl) return;
                    items.push({
                        index: i,
                        title: (titleEl.innerText || titleEl.textContent || '').trim(),
                        url: titleEl.href || '',
                        channel: channelEl ? (channelEl.innerText || '').trim() : '',
                        duration: durationEl ? (durationEl.innerText || '').trim() : '',
                    });
                });
                return items;
            }
            """,
            min(max_results, 10),
        )
        return {"query": query, "results": results}
    except Exception as exc:
        logger.exception("youtube_search extraction failed")
        return {"query": query, "results": [], "error": f"Extraction failed: {exc}"}


async def youtube_play_video(query: str) -> dict:
    """Search YouTube for *query* and open the first result.

    Args:
        query: Video title or search term.
    """
    search_result = await youtube_search(query, max_results=5)
    results = search_result.get("results", [])
    if not results:
        return {"error": f"No YouTube results found for: {query!r}"}

    first = results[0]
    video_url = first.get("url", "")
    if not video_url:
        return {"error": "Could not get video URL from search results"}

    nav = await goto(video_url)
    if "error" in nav:
        return nav

    try:
        page = await _get_page()
    except Exception as exc:
        return {"error": str(exc)}

    # Wait for the video element to appear
    try:
        await page.wait_for_selector("video", timeout=15000)
    except Exception:
        return {"status": "navigated", "video": first, "note": "Video element not found — may still be loading."}

    return {"status": "playing", "video": first}


async def youtube_control(action: str, value: str = "") -> dict:
    """Control YouTube video playback.

    Args:
        action: One of: pause, play, resume, toggle, mute, unmute,
                fullscreen, forward, backward, volume, seek, captions.
        value: Numeric argument for 'volume' (0-100) or 'seek' (seconds).
    """
    try:
        page = await _get_page()
    except Exception as exc:
        return {"error": str(exc)}

    if "youtube.com" not in page.url and "youtu.be" not in page.url:
        return {"error": "Not on YouTube. Open a YouTube video first."}

    action = action.lower().strip()

    # Simple keyboard-shortcut actions
    if action in _YT_KEYS:
        await page.keyboard.press(_YT_KEYS[action])
        return {"status": f"action '{action}' executed"}

    if action == "volume":
        try:
            vol = max(0.0, min(1.0, float(value) / 100.0))
            await page.evaluate(
                "v => { const vid = document.querySelector('video'); if(vid) vid.volume = v; }",
                vol,
            )
            return {"status": f"volume set to {int(vol * 100)}%"}
        except Exception as exc:
            return {"error": f"Could not set volume: {exc}"}

    if action == "seek":
        try:
            secs = float(value)
            await page.evaluate(
                "t => { const vid = document.querySelector('video'); if(vid) vid.currentTime = t; }",
                secs,
            )
            return {"status": f"seeked to {secs:.0f}s"}
        except Exception as exc:
            return {"error": f"Could not seek: {exc}"}

    return {
        "error": (
            f"Unknown action '{action}'. "
            "Available: pause, play, resume, toggle, mute, unmute, "
            "fullscreen, forward, backward, volume, seek, captions."
        )
    }


async def youtube_get_current_video() -> dict:
    """Return info about the currently open YouTube video."""
    try:
        page = await _get_page()
    except Exception as exc:
        return {"error": str(exc)}

    if "youtube.com/watch" not in page.url and "youtu.be" not in page.url:
        return {"error": "Not on a YouTube video page."}

    try:
        info: dict = await page.evaluate("""
            () => {
                const vid = document.querySelector('video');
                const titleEl = document.querySelector(
                    'h1.ytd-watch-metadata yt-formatted-string, ' +
                    'h1.title.ytd-video-primary-info-renderer'
                );
                return {
                    title: titleEl ? (titleEl.innerText || '').trim() : document.title,
                    url: window.location.href,
                    is_paused: vid ? vid.paused : null,
                    current_time: vid ? Math.floor(vid.currentTime) : null,
                    duration: vid ? Math.floor(vid.duration) : null,
                    volume: vid ? Math.round(vid.volume * 100) : null,
                    muted: vid ? vid.muted : null,
                };
            }
        """)
        return info
    except Exception as exc:
        return {"error": f"Could not get video info: {exc}"}
