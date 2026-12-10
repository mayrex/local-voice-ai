"""Web search providers for the Jarvis browser module.

Provider priority:
1. Brave Search API — if BRAVE_SEARCH_API_KEY is set.
2. Browser fallback — opens DuckDuckGo in the managed browser.
"""

from __future__ import annotations

import contextlib
import logging
import os
from urllib.parse import quote_plus

import httpx

from .controller import goto

logger = logging.getLogger("browser.search")

_BRAVE_API_URL = "https://api.search.brave.com/res/v1/web/search"


# ---------------------------------------------------------------------------
# Brave Search API
# ---------------------------------------------------------------------------


async def _brave_search(
    query: str,
    count: int = 5,
    country: str = "IT",
    language: str = "it",
) -> list[dict]:
    """Call the Brave Search API and return raw result dicts."""
    api_key = os.getenv("BRAVE_SEARCH_API_KEY", "")
    if not api_key:
        return []

    headers = {
        "Accept": "application/json",
        "Accept-Encoding": "gzip",
        "X-Subscription-Token": api_key,
    }
    params = {
        "q": query,
        "count": min(count, 20),
        "country": country.lower(),
        "search_lang": language.lower(),
        "ui_lang": language.lower(),
    }

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(_BRAVE_API_URL, headers=headers, params=params)
        resp.raise_for_status()

    data = resp.json()
    results = []
    for item in data.get("web", {}).get("results", []):
        results.append({
            "title": item.get("title", ""),
            "url": item.get("url", ""),
            "snippet": item.get("description", ""),
            "source": "brave_api",
        })
    return results


# ---------------------------------------------------------------------------
# Browser fallback (DuckDuckGo)
# ---------------------------------------------------------------------------


async def _browser_duckduckgo_search(query: str, count: int = 5) -> dict:
    """Open DuckDuckGo in the browser and extract search results."""
    from .manager import get_browser_manager

    url = f"https://duckduckgo.com/?q={quote_plus(query)}&ia=web"
    await goto(url)

    manager = get_browser_manager()
    page = await manager.current_page()

    with contextlib.suppress(Exception):
        await page.wait_for_selector("[data-testid='result']", timeout=10000)

    try:
        results: list[dict] = await page.evaluate(
            """
            (maxN) => {
                const items = [];
                const resultEls = document.querySelectorAll('[data-testid="result"]');
                resultEls.forEach((el, i) => {
                    if (i >= maxN) return;
                    const a = el.querySelector('[data-testid="result-title-a"]') ||
                              el.querySelector('h2 a') ||
                              el.querySelector('a[data-testid]');
                    const snip = el.querySelector('[data-testid="result-snippet"]') ||
                                 el.querySelector('.result__snippet');
                    if (!a) return;
                    items.push({
                        title: (a.innerText || a.textContent || '').trim(),
                        url: a.href || '',
                        snippet: snip ? (snip.innerText || snip.textContent || '').trim() : '',
                        source: 'duckduckgo_browser',
                    });
                });
                return items;
            }
            """,
            count,
        )
    except Exception as exc:
        logger.exception("DuckDuckGo extraction failed")
        return {"query": query, "results": [], "error": f"Extraction failed: {exc}"}

    return {
        "query": query,
        "results": results,
        "source": "duckduckgo_browser",
        "note": "Results extracted from DuckDuckGo opened in browser.",
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


async def web_search(
    query: str,
    count: int = 5,
    country: str = "IT",
    language: str = "it",
) -> dict:
    """Search the web using Brave API (preferred) or DuckDuckGo browser fallback."""
    if os.getenv("BRAVE_SEARCH_API_KEY"):
        try:
            results = await _brave_search(query, count=count, country=country, language=language)
            if results:
                return {"query": query, "results": results, "source": "brave_api"}
            logger.warning("Brave API returned no results; falling back to browser")
        except Exception:
            logger.exception("Brave search failed; falling back to browser")

    return await _browser_duckduckgo_search(query, count=count)
