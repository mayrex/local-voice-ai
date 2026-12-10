"""Google Maps browser operations for Jarvis."""

from __future__ import annotations

from urllib.parse import quote_plus

from .controller import goto

_MAPS_DIR_URL = "https://www.google.com/maps/dir/?api=1"
_MAPS_SEARCH_URL = "https://www.google.com/maps/search/"

_TRAVEL_MODE_MAP = {
    "driving": "driving", "auto": "driving", "car": "driving", "drive": "driving",
    "walking": "walking", "walk": "walking", "foot": "walking", "piedi": "walking",
    "bicycling": "bicycling", "cycling": "bicycling", "bike": "bicycling",
    "bicicletta": "bicycling", "bicycle": "bicycling",
    "transit": "transit", "public": "transit", "public transit": "transit",
    "train": "transit", "bus": "transit", "metro": "transit",
    "treno": "transit", "trasporto pubblico": "transit",
}


def _resolve_travel_mode(mode: str) -> str:
    """Normalise a travel mode string to a Google Maps API value."""
    return _TRAVEL_MODE_MAP.get(mode.lower().strip(), "driving")


async def google_maps_search(query: str) -> dict:
    """Open Google Maps and search for *query*.

    Args:
        query: Place, address, restaurant, or category to search for.
    """
    url = f"{_MAPS_SEARCH_URL}{quote_plus(query)}"
    nav = await goto(url)
    if "error" in nav:
        return nav
    return {
        "status": "opened",
        "query": query,
        "url": url,
        "note": "Google Maps opened in browser. Results are displayed visually.",
    }


async def google_maps_directions(
    origin: str,
    destination: str,
    travel_mode: str = "driving",
) -> dict:
    """Open Google Maps directions from *origin* to *destination*.

    Args:
        origin: Starting location (address, place name, or coordinates).
        destination: Destination location.
        travel_mode: One of: driving, walking, bicycling, transit.
    """
    mode = _resolve_travel_mode(travel_mode)
    url = (
        f"{_MAPS_DIR_URL}"
        f"&origin={quote_plus(origin)}"
        f"&destination={quote_plus(destination)}"
        f"&travelmode={mode}"
    )
    nav = await goto(url)
    if "error" in nav:
        return nav
    return {
        "status": "opened",
        "origin": origin,
        "destination": destination,
        "travel_mode": mode,
        "url": url,
        "note": (
            "Directions opened in browser. "
            "Actual travel time and distance shown on-screen by Google Maps; "
            "Jarvis has not retrieved them programmatically."
        ),
    }


async def google_maps_open_place(place: str) -> dict:
    """Open the Google Maps page for a specific *place*.

    Args:
        place: Name or address of the place to open.
    """
    return await google_maps_search(place)
