"""Vision provider abstraction and Google Gemini implementation.

The VisionProvider interface allows swapping AI backends without touching
the rest of the vision system. The default implementation uses google.genai
(already installed as a dependency of livekit-agents[google]).
"""
from __future__ import annotations

import logging
import os
from abc import ABC, abstractmethod
from typing import Optional

from .exceptions import VisionProviderError

logger = logging.getLogger("desktop.vision_provider")

# Default model — gemini-2.0-flash supports vision and is fast.
# Override with JARVIS_VISION_MODEL env var.
_DEFAULT_MODEL = "gemini-3.5-flash"


class VisionProvider(ABC):
    """Abstract vision provider interface."""

    @abstractmethod
    async def analyze_image(
        self,
        jpeg_bytes: bytes,
        prompt: str,
        timeout: float = 20.0,
    ) -> str:
        """Send an image + prompt to the AI and return the text response.

        Args:
            jpeg_bytes: JPEG image data.
            prompt: The analysis prompt.
            timeout: Maximum seconds to wait for a response.

        Returns:
            Text response from the vision model.

        Raises:
            VisionProviderError: on API error or timeout.
        """
        ...

    @abstractmethod
    def is_available(self) -> bool:
        """Return True if the provider is properly configured and ready."""
        ...


class GeminiVisionProvider(VisionProvider):
    """Vision provider using Google Gemini via the google.genai SDK.

    Uses the same GOOGLE_API_KEY that powers the realtime voice model,
    so no additional credentials are required.
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
    ) -> None:
        self._api_key = api_key if api_key is not None else os.getenv("GOOGLE_API_KEY", "")
        self._model = model or os.getenv("JARVIS_VISION_MODEL", _DEFAULT_MODEL)
        self._client = None

    def _get_client(self):
        if self._client is None:
            try:
                import google.genai as genai
                self._client = genai.Client(api_key=self._api_key)
            except ImportError as e:
                raise VisionProviderError("google-genai non è disponibile") from e
        return self._client

    def is_available(self) -> bool:
        if not self._api_key:
            return False
        try:
            import google.genai  # noqa: F401
            return True
        except ImportError:
            return False

    async def analyze_image(
        self,
        jpeg_bytes: bytes,
        prompt: str,
        timeout: float = 20.0,
    ) -> str:
        if not self._api_key:
            raise VisionProviderError(
                "GOOGLE_API_KEY non è impostata. Aggiungi la chiave in .env.local"
            )

        import asyncio

        try:
            import google.genai as genai
            from google.genai import types as gtypes
        except ImportError as e:
            raise VisionProviderError("google-genai non è disponibile") from e

        client = self._get_client()

        try:
            response = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=self._model,
                    contents=[
                        gtypes.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"),
                        gtypes.Part.from_text(text=prompt),
                    ],
                ),
                timeout=timeout,
            )
            return response.text or ""
        except asyncio.TimeoutError as exc:
            raise VisionProviderError(
                f"Timeout ({timeout}s) nell'analisi visiva"
            ) from exc
        except Exception as exc:
            raise VisionProviderError(f"Errore provider visivo: {exc}") from exc


class MockVisionProvider(VisionProvider):
    """Mock provider for testing — returns a predefined response."""

    def __init__(self, response: str = "Schermata analizzata con successo.") -> None:
        self._response = response

    def is_available(self) -> bool:
        return True

    async def analyze_image(
        self,
        jpeg_bytes: bytes,
        prompt: str,
        timeout: float = 20.0,
    ) -> str:
        return self._response


def create_default_provider() -> VisionProvider:
    """Create the default vision provider based on environment configuration."""
    provider_name = os.getenv("JARVIS_VISION_PROVIDER", "gemini").lower()
    if provider_name == "mock":
        return MockVisionProvider()
    return GeminiVisionProvider()
