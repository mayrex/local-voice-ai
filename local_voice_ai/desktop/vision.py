"""Vision engine: combines capture, app detection, profiles and AI analysis.

All public async methods are safe to call from the agent's event loop.
CPU/image work is offloaded via asyncio.to_thread per project convention.
"""
from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime
from typing import Optional

from .application_detector import get_active_app
from .capture import (
    capture_cursor_region,
    capture_full_screen,
    compute_image_hash,
    resize_for_ai,
)
from .exceptions import ScreenCaptureError, VisionProviderError, PrivacyBlockedError
from .models import AppInfo, VisionResult
from .privacy import capture_allowed
from .profiles import AppProfile, get_profile
from .vision_provider import VisionProvider, create_default_provider

logger = logging.getLogger("desktop.vision")

_IMAGE_QUALITY = int(os.getenv("JARVIS_SCREEN_IMAGE_QUALITY", "75"))
_VISION_TIMEOUT = float(os.getenv("JARVIS_VISION_TIMEOUT", "40"))
_MAX_DIMENSION = 1280


# ---------------------------------------------------------------------------
# Prompt templates
# ---------------------------------------------------------------------------

_FULL_SCREEN_TEMPLATE = """\
{screen_context}

Rispondi in italiano in modo chiaro e conciso.
Fornisci:
1. Nome dell'applicazione in primo piano
2. Descrizione delle aree principali visibili
3. Contesto di lavoro corrente (cosa sta facendo l'utente)
4. Eventuali messaggi di errore o avvisi visibili
5. Elementi notevoli dell'interfaccia

Non inventare elementi non visibili. Se qualcosa non è chiaro, dillo esplicitamente.
Rispondi SOLO con il testo della descrizione, senza intestazioni o liste numerate.
"""

_CURSOR_ELEMENT_TEMPLATE = """\
{element_context}

Il cursore del mouse si trova in questa zona dello schermo.
Identifica l'elemento su cui si trova il cursore e spiegane la funzione.

Rispondi in italiano in modo conciso (1-3 frasi).
Se l'elemento non è identificabile con certezza, dillo esplicitamente.
Non inventare funzioni che non puoi vedere.
"""

_ERROR_ANALYSIS_TEMPLATE = """\
{screen_context}

Analizza questa schermata cercando messaggi di errore, warning o problemi.
Identifica:
1. Il testo esatto dell'errore/warning
2. L'applicazione che lo mostra
3. La possibile causa
4. Come procedere per risolverlo

Rispondi in italiano in modo chiaro e diretto.
"""

_CODE_ANALYSIS_TEMPLATE = """\
{screen_context}

Analizza il codice visibile in questa schermata.
Identifica:
1. Il linguaggio di programmazione
2. Eventuali errori di sintassi o logici visibili
3. Possibili problemi o code smells
4. Il contesto generale del codice

Rispondi in italiano in modo tecnico ma comprensibile.
"""


class VisionEngine:
    """Main vision analysis engine.

    Coordinates app detection, screen capture, and AI analysis.
    Use DesktopVisionSystem (system.py) for the full integrated system.
    """

    def __init__(self, provider: Optional[VisionProvider] = None) -> None:
        self._provider = provider or create_default_provider()

    @property
    def provider(self) -> VisionProvider:
        return self._provider

    def is_available(self) -> bool:
        return self._provider.is_available()

    async def analyze_screen(self, app_info: Optional[AppInfo] = None) -> VisionResult:
        """Capture and analyze the full screen.

        Args:
            app_info: Pre-detected app info (detected if not provided).

        Returns:
            VisionResult with the analysis.

        Raises:
            PrivacyBlockedError: if screen capture is blocked.
            ScreenCaptureError: if capture fails.
            VisionProviderError: if AI analysis fails.
        """
        allowed, reason = capture_allowed()
        if not allowed:
            raise PrivacyBlockedError(reason)

        if app_info is None:
            app_info = await asyncio.to_thread(get_active_app)

        profile = get_profile(app_info.profile_key)
        jpeg_bytes = await asyncio.to_thread(capture_full_screen, 1, _IMAGE_QUALITY)
        jpeg_bytes = await asyncio.to_thread(resize_for_ai, jpeg_bytes, _MAX_DIMENSION)

        prompt = _build_full_screen_prompt(profile, app_info)
        raw_text = await self._provider.analyze_image(jpeg_bytes, prompt, _VISION_TIMEOUT)

        return _build_vision_result(raw_text, app_info, "full_screen")

    async def analyze_cursor_region(
        self,
        cx: int,
        cy: int,
        region_size: int = 400,
        app_info: Optional[AppInfo] = None,
    ) -> VisionResult:
        """Capture the region around the cursor and analyze the element.

        Args:
            cx, cy: Cursor position.
            region_size: Region width/height in pixels.
            app_info: Pre-detected app info.

        Returns:
            VisionResult focused on the cursor target.
        """
        allowed, reason = capture_allowed()
        if not allowed:
            raise PrivacyBlockedError(reason)

        if app_info is None:
            app_info = await asyncio.to_thread(get_active_app)

        profile = get_profile(app_info.profile_key)
        jpeg_bytes = await asyncio.to_thread(
            capture_cursor_region, cx, cy, region_size, _IMAGE_QUALITY
        )
        jpeg_bytes = await asyncio.to_thread(resize_for_ai, jpeg_bytes, 800)

        # Choose the right prompt based on domain
        if profile.domain in ("IDE",) or "code" in app_info.exe_name.lower():
            prompt = _build_code_prompt(profile, app_info)
        else:
            prompt = _build_cursor_element_prompt(profile, app_info)

        raw_text = await self._provider.analyze_image(jpeg_bytes, prompt, _VISION_TIMEOUT)
        result = _build_vision_result(raw_text, app_info, "cursor_target")
        result.cursor_target = raw_text.strip()[:200]
        return result

    async def analyze_for_errors(self, app_info: Optional[AppInfo] = None) -> VisionResult:
        """Capture the full screen and look specifically for error messages."""
        allowed, reason = capture_allowed()
        if not allowed:
            raise PrivacyBlockedError(reason)

        if app_info is None:
            app_info = await asyncio.to_thread(get_active_app)

        profile = get_profile(app_info.profile_key)
        jpeg_bytes = await asyncio.to_thread(capture_full_screen, 1, _IMAGE_QUALITY)
        jpeg_bytes = await asyncio.to_thread(resize_for_ai, jpeg_bytes, _MAX_DIMENSION)

        prompt = _build_error_prompt(profile, app_info)
        raw_text = await self._provider.analyze_image(jpeg_bytes, prompt, _VISION_TIMEOUT)

        return _build_vision_result(raw_text, app_info, "full_screen")

    async def capture_hash(self) -> tuple[bytes, str]:
        """Capture the screen and return (jpeg_bytes, hash) for change detection."""
        allowed, _ = capture_allowed()
        if not allowed:
            return b"", ""
        try:
            jpeg_bytes = await asyncio.to_thread(capture_full_screen, 1, 50)  # low quality for hashing
            img_hash = await asyncio.to_thread(compute_image_hash, jpeg_bytes)
            return jpeg_bytes, img_hash
        except ScreenCaptureError:
            return b"", ""


# ---------------------------------------------------------------------------
# Prompt builders
# ---------------------------------------------------------------------------

def _build_full_screen_prompt(profile: AppProfile, app_info: AppInfo) -> str:
    app_hint = f"L'applicazione in primo piano sembra essere: {app_info.name}." if app_info.name != "Applicazione sconosciuta" else ""
    return _FULL_SCREEN_TEMPLATE.format(
        screen_context=f"{app_hint}\n{profile.screen_context}"
    )


def _build_cursor_element_prompt(profile: AppProfile, app_info: AppInfo) -> str:
    app_hint = f"Applicazione: {app_info.name}."
    return _CURSOR_ELEMENT_TEMPLATE.format(
        element_context=f"{app_hint}\n{profile.element_context}"
    )


def _build_code_prompt(profile: AppProfile, app_info: AppInfo) -> str:
    return _CODE_ANALYSIS_TEMPLATE.format(
        screen_context=f"Applicazione: {app_info.name}.\n{profile.screen_context}"
    )


def _build_error_prompt(profile: AppProfile, app_info: AppInfo) -> str:
    return _ERROR_ANALYSIS_TEMPLATE.format(
        screen_context=f"Applicazione: {app_info.name}.\n{profile.screen_context}"
    )


def _build_vision_result(
    raw_text: str,
    app_info: AppInfo,
    analysis_type: str,
) -> VisionResult:
    return VisionResult(
        app_name=app_info.name,
        window_title=app_info.window_title,
        description=raw_text.strip(),
        visible_elements=[],
        detected_text="",
        error_messages=[],
        cursor_target=None,
        element_type=None,
        element_function=None,
        relevant_context=app_info.profile_key,
        suggested_explanation=raw_text.strip(),
        confidence=0.85,
        uncertainties=[],
        timestamp=datetime.now(),
        analysis_type=analysis_type,
    )
