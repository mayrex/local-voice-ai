"""Embedding generation using Google Generative AI.

Uses ``text-embedding-004`` model via the same GOOGLE_API_KEY that powers
the Gemini Live voice pipeline.  When no API key is set the module falls
back to None embeddings so the rest of the Brain still works (FTS only).
"""
from __future__ import annotations

import json
import logging
import os

logger = logging.getLogger("brain.embeddings")

_EMBEDDING_MODEL = "text-embedding-004"
_EMBEDDING_DIM = 768  # text-embedding-004 dimensionality
_MAX_TEXT_LENGTH = 2048  # characters; longer content is truncated


def _client():
    """Lazily build a google.genai Client.  Returns None when no key is set."""
    api_key = os.getenv("GOOGLE_API_KEY", "")
    if not api_key:
        return None
    try:
        import google.genai as genai  # noqa: PLC0415

        return genai.Client(api_key=api_key)
    except Exception as exc:
        logger.debug("google.genai unavailable: %s", exc)
        return None


def embeddings_available() -> bool:
    """Return True when embeddings can be generated."""
    return bool(os.getenv("GOOGLE_API_KEY", ""))


async def embed_text(text: str) -> list[float] | None:
    """Generate a 768-dim embedding for *text*.

    Returns None on error or when the API key is not configured.
    The embedding is computed in a background thread to avoid blocking
    the event loop.
    """
    import asyncio  # noqa: PLC0415

    if not text.strip():
        return None

    truncated = text[:_MAX_TEXT_LENGTH]

    def _embed_sync() -> list[float] | None:
        client = _client()
        if client is None:
            return None
        try:
            result = client.models.embed_content(
                model=_EMBEDDING_MODEL,
                contents=truncated,
            )
            # result.embeddings is a list[ContentEmbedding]
            embeddings = result.embeddings
            if embeddings:
                return embeddings[0].values
            return None
        except Exception as exc:
            logger.debug("embed_text failed: %s", exc)
            return None

    return await asyncio.to_thread(_embed_sync)


def embedding_to_blob(values: list[float]) -> bytes:
    """Serialize a float list to a BLOB for SQLite storage."""
    import struct  # noqa: PLC0415

    return struct.pack(f"{len(values)}f", *values)


def blob_to_embedding(blob: bytes) -> list[float]:
    """Deserialize a BLOB back to a float list."""
    import struct  # noqa: PLC0415

    n = len(blob) // 4
    return list(struct.unpack(f"{n}f", blob))


def cosine_similarity(a: list[float], b: list[float]) -> float:
    """Cosine similarity between two equal-length float vectors."""
    if not a or not b or len(a) != len(b):
        return 0.0
    try:
        import numpy as np  # noqa: PLC0415

        va = np.array(a, dtype=np.float32)
        vb = np.array(b, dtype=np.float32)
        denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
        return float(np.dot(va, vb) / denom) if denom else 0.0
    except ImportError:
        dot = sum(x * y for x, y in zip(a, b))
        mag_a = sum(x * x for x in a) ** 0.5
        mag_b = sum(x * x for x in b) ** 0.5
        if mag_a == 0 or mag_b == 0:
            return 0.0
        return dot / (mag_a * mag_b)
