"""Model provider abstractions for the Jarvis multi-agent ecosystem.

Each provider wraps ``openai.AsyncOpenAI`` with a provider-specific base URL
and API key, exposing a uniform ``call()`` interface.  Clients instantiate
providers directly or via the ``get_provider()`` factory.
"""

from __future__ import annotations

import abc
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from local_voice_ai.config import Config


# ---------------------------------------------------------------------------
# Fallback order used by the orchestrator when no provider is specified.
# ---------------------------------------------------------------------------
FALLBACK_CHAIN: list[str] = ["openrouter", "deepseek", "groq", "gemini", "ollama"]


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------


class ProviderUnavailableError(Exception):
    """Raised when a required API key is absent or a provider cannot be used."""


# ---------------------------------------------------------------------------
# Abstract base
# ---------------------------------------------------------------------------


class ModelProvider(abc.ABC):
    """Minimal interface every model backend must implement."""

    @abc.abstractmethod
    async def call(
        self,
        messages: list[dict],
        tools: list[dict],
        max_tokens: int,
    ) -> str:
        """Send *messages* to the model and return the reply text."""


# ---------------------------------------------------------------------------
# Concrete providers
# ---------------------------------------------------------------------------


class _OpenAICompatProvider(ModelProvider):
    """Base for providers that speak the OpenAI Chat Completions protocol."""

    _base_url: str
    _default_api_key: str = "no-key-needed"

    def __init__(self, api_key: str, model: str) -> None:
        self._api_key = api_key
        self._model = model
        self._client: object | None = None  # created lazily

    def _get_client(self):  # noqa: ANN202
        if self._client is None:
            import openai

            self._client = openai.AsyncOpenAI(
                base_url=self._base_url,
                api_key=self._api_key,
            )
        return self._client

    async def call(
        self,
        messages: list[dict],
        tools: list[dict],
        max_tokens: int,
    ) -> str:
        client = self._get_client()
        kwargs: dict = {
            "model": self._model,
            "messages": messages,
            "max_tokens": max_tokens,
        }
        if tools:
            kwargs["tools"] = tools
        response = await client.chat.completions.create(**kwargs)
        return response.choices[0].message.content


class OpenRouterProvider(_OpenAICompatProvider):
    """Routes requests through ``https://openrouter.ai/api/v1``."""

    _base_url = "https://openrouter.ai/api/v1"


class DeepSeekProvider(_OpenAICompatProvider):
    """Direct DeepSeek API at ``https://api.deepseek.com``."""

    _base_url = "https://api.deepseek.com"


class GroqProvider(_OpenAICompatProvider):
    """Groq inference API at ``https://api.groq.com/openai/v1``."""

    _base_url = "https://api.groq.com/openai/v1"


class GeminiProvider(_OpenAICompatProvider):
    """Gemini via its OpenAI-compatible surface."""

    _base_url = "https://generativelanguage.googleapis.com/v1beta/openai"


class OllamaProvider(_OpenAICompatProvider):
    """Local Ollama instance — no API key required."""

    def __init__(self, base_url: str, model: str) -> None:  # type: ignore[override]
        super().__init__(api_key="ollama", model=model)
        self._base_url = base_url  # instance attribute overrides class attr


# ---------------------------------------------------------------------------
# Factory
# ---------------------------------------------------------------------------


def get_provider(provider_name: str, model: str, cfg: "Config") -> ModelProvider:
    """Return a :class:`ModelProvider` for *provider_name*.

    Raises :class:`ProviderUnavailableError` when the required API key is
    absent from *cfg*.  Ollama has no key requirement.
    """
    name = provider_name.lower()

    if name == "openrouter":
        key = getattr(cfg, "openrouter_api_key", None)
        if not key:
            raise ProviderUnavailableError(
                "OPENROUTER_API_KEY is not set; cannot use the openrouter provider."
            )
        return OpenRouterProvider(api_key=key, model=model)

    if name == "deepseek":
        key = getattr(cfg, "deepseek_api_key", None)
        if not key:
            raise ProviderUnavailableError(
                "DEEPSEEK_API_KEY is not set; cannot use the deepseek provider."
            )
        return DeepSeekProvider(api_key=key, model=model)

    if name == "groq":
        key = getattr(cfg, "groq_api_key", None)
        if not key:
            raise ProviderUnavailableError(
                "GROQ_API_KEY is not set; cannot use the groq provider."
            )
        return GroqProvider(api_key=key, model=model)

    if name == "gemini":
        key = getattr(cfg, "google_api_key", None)
        if not key:
            raise ProviderUnavailableError(
                "GOOGLE_API_KEY is not set; cannot use the gemini provider."
            )
        return GeminiProvider(api_key=key, model=model)

    if name == "ollama":
        base_url = getattr(cfg, "jarvis_ollama_base_url", None) or "http://localhost:11434/v1"
        return OllamaProvider(base_url=base_url, model=model)

    raise ProviderUnavailableError(f"Unknown provider: {provider_name!r}")
