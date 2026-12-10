"""Screen capture engine for the Jarvis desktop vision system.

Uses ``mss`` for fast cross-platform screen capture. All public methods
are synchronous and must be called via ``asyncio.to_thread`` from async code.
"""
from __future__ import annotations

import hashlib
import io
import logging
import sys
from typing import Optional

from .exceptions import ScreenCaptureError
from .models import ScreenRegion

logger = logging.getLogger("desktop.capture")

_IS_WINDOWS = sys.platform == "win32"


def _get_mss():
    try:
        import mss
        return mss
    except ImportError as e:
        raise ScreenCaptureError(
            "mss non è installato. Esegui: uv pip install mss"
        ) from e


def _get_pil():
    from PIL import Image  # already installed via livekit-agents
    return Image


def capture_full_screen(monitor_index: int = 1, quality: int = 75) -> bytes:
    """Capture a full monitor and return JPEG bytes.

    Args:
        monitor_index: 0 = all monitors combined, 1 = primary, 2+ = secondary.
        quality: JPEG quality 1-95.

    Returns:
        JPEG image bytes.

    Raises:
        ScreenCaptureError: if capture fails.
    """
    mss = _get_mss()
    Image = _get_pil()
    try:
        with mss.MSS() as sct:
            monitors = sct.monitors
            if monitor_index >= len(monitors):
                monitor_index = 1  # fall back to primary
            monitor = monitors[monitor_index]
            sct_img = sct.grab(monitor)
            img = Image.frombytes("RGB", sct_img.size, sct_img.bgra, "raw", "BGRX")
            return _to_jpeg(img, quality)
    except ScreenCaptureError:
        raise
    except Exception as exc:
        raise ScreenCaptureError(f"Cattura schermo fallita: {exc}") from exc


def capture_region(region: ScreenRegion, quality: int = 75) -> bytes:
    """Capture a specific screen region and return JPEG bytes.

    Args:
        region: The region to capture.
        quality: JPEG quality 1-95.

    Returns:
        JPEG image bytes.
    """
    mss = _get_mss()
    Image = _get_pil()
    try:
        with mss.MSS() as sct:
            bbox = {
                "left": region.x,
                "top": region.y,
                "width": region.width,
                "height": region.height,
            }
            sct_img = sct.grab(bbox)
            img = Image.frombytes("RGB", sct_img.size, sct_img.bgra, "raw", "BGRX")
            return _to_jpeg(img, quality)
    except ScreenCaptureError:
        raise
    except Exception as exc:
        raise ScreenCaptureError(f"Cattura regione fallita: {exc}") from exc


def capture_cursor_region(
    cx: int,
    cy: int,
    region_size: int = 400,
    quality: int = 75,
) -> bytes:
    """Capture the region around the cursor position.

    The region is centered on (cx, cy) and clamped to screen bounds.

    Args:
        cx, cy: Cursor position.
        region_size: Width and height of the region in pixels.
        quality: JPEG quality.

    Returns:
        JPEG image bytes.
    """
    mss = _get_mss()
    Image = _get_pil()
    try:
        with mss.MSS() as sct:
            # Get primary monitor bounds for clamping
            m = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
            half = region_size // 2
            x = max(m["left"], min(cx - half, m["left"] + m["width"] - region_size))
            y = max(m["top"], min(cy - half, m["top"] + m["height"] - region_size))
            bbox = {"left": x, "top": y, "width": region_size, "height": region_size}
            sct_img = sct.grab(bbox)
            img = Image.frombytes("RGB", sct_img.size, sct_img.bgra, "raw", "BGRX")
            return _to_jpeg(img, quality)
    except ScreenCaptureError:
        raise
    except Exception as exc:
        raise ScreenCaptureError(f"Cattura cursore fallita: {exc}") from exc


def get_monitor_info() -> list[dict]:
    """Return info about all connected monitors."""
    mss = _get_mss()
    try:
        with mss.MSS() as sct:
            return [
                {
                    "index": i,
                    "left": m["left"],
                    "top": m["top"],
                    "width": m["width"],
                    "height": m["height"],
                    "is_all": i == 0,
                }
                for i, m in enumerate(sct.monitors)
            ]
    except Exception as exc:
        raise ScreenCaptureError(f"Impossibile ottenere info monitor: {exc}") from exc


def compute_image_hash(jpeg_bytes: bytes) -> str:
    """Compute a fast perceptual hash for change detection.

    Returns a hex string. Use ``hash_distance`` to compare two hashes.
    """
    Image = _get_pil()
    try:
        img = Image.open(io.BytesIO(jpeg_bytes)).convert("L").resize((32, 32))
        pixels = list(img.getdata())
        avg = sum(pixels) / len(pixels)
        bits = "".join("1" if p > avg else "0" for p in pixels)
        # Group into 4-bit nibbles → hex
        padded = bits.ljust(1024, "0")  # 32*32 = 1024 bits
        return format(int(padded, 2), "0256x")  # 256 hex chars = 1024 bits
    except Exception:
        # Fall back to MD5 if PIL fails
        return hashlib.md5(jpeg_bytes).hexdigest()


def hash_distance(h1: str, h2: str) -> int:
    """Hamming distance between two perceptual hashes (lower = more similar)."""
    if len(h1) != len(h2):
        return 999
    try:
        b1 = bin(int(h1, 16))[2:].zfill(len(h1) * 4)
        b2 = bin(int(h2, 16))[2:].zfill(len(h2) * 4)
        return sum(c1 != c2 for c1, c2 in zip(b1, b2))
    except (ValueError, OverflowError):
        return 999


def resize_for_ai(jpeg_bytes: bytes, max_dimension: int = 1280) -> bytes:
    """Resize an image so the longest dimension is at most max_dimension.

    Returns JPEG bytes. Used to reduce API cost and latency.
    """
    Image = _get_pil()
    try:
        img = Image.open(io.BytesIO(jpeg_bytes))
        w, h = img.size
        if max(w, h) <= max_dimension:
            return jpeg_bytes  # already small enough
        scale = max_dimension / max(w, h)
        new_w, new_h = int(w * scale), int(h * scale)
        img = img.resize((new_w, new_h), Image.LANCZOS)
        return _to_jpeg(img, quality=80)
    except Exception:
        return jpeg_bytes  # return original on failure


def _to_jpeg(img, quality: int) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()
