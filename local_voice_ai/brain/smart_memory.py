"""Smart Memory — automatic extraction of important information from conversations.

Analyzes conversation text and proposes memories for review or saves them
automatically for safe categories.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from typing import Any

from .models import MemoryCategory, MemoryCreate, SourceType

logger = logging.getLogger("brain.smart_memory")

# Categories that can be auto-saved without user confirmation (non-sensitive)
_AUTO_SAVE_CATEGORIES = {
    MemoryCategory.PROCEDURAL,
    MemoryCategory.PREFERENCE,
}

# Minimum confidence to propose a memory
_MIN_CONFIDENCE = 0.6


async def extract_memories_from_text(
    text: str,
    source: str | None = None,
    conversation_id: str | None = None,
) -> list[dict[str, Any]]:
    """Analyze text and return a list of proposed memory dicts.

    Each item:
    {
        "title": str,
        "content": str,
        "category": MemoryCategory value,
        "tags": list[str],
        "confidence": float (0-1),
        "reasoning": str,
        "auto_save": bool
    }
    Returns [] when GOOGLE_API_KEY is not set or extraction fails.
    """
    api_key = os.getenv("GOOGLE_API_KEY", "")
    if not api_key or not text.strip():
        return []

    prompt = f"""Analyze this conversation excerpt and extract memories worth preserving long-term.

Text:
{text[:3000]}

For each important piece of information return JSON only:
{{
  "memories": [
    {{
      "title": "Brief title (max 80 chars)",
      "content": "Full memory content (complete, self-contained)",
      "category": "episodic|semantic|procedural|preference|project",
      "tags": ["tag1", "tag2"],
      "confidence": 0.0-1.0,
      "reasoning": "Why this is worth remembering"
    }}
  ]
}}

Memory categories:
- episodic: a specific event, decision, problem solved, task completed
- semantic: a stable fact, concept, relationship between things
- procedural: how to do something (steps, procedures, commands)
- preference: a user preference, setting, or way they like to work
- project: information about an active project

Rules:
- Only extract information with long-term value
- Skip generic greetings, filler words, temporary information
- Skip sensitive information (passwords, tokens, personal data)
- Confidence >= 0.7 means clearly stated; 0.5-0.7 means implied
- Maximum 5 memories per call
- If nothing is worth remembering, return empty list
"""

    def _call_llm() -> list[dict[str, Any]]:
        try:
            import google.genai as genai  # noqa: PLC0415

            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-2.0-flash-lite",
                contents=prompt,
            )
            raw = response.text.strip()
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            if not match:
                return []
            data = json.loads(match.group())
            return data.get("memories", [])
        except Exception as exc:
            logger.debug("smart memory extraction failed: %s", exc)
            return []

    raw_memories = await asyncio.to_thread(_call_llm)

    results = []
    for m in raw_memories:
        try:
            confidence = float(m.get("confidence", 0))
            if confidence < _MIN_CONFIDENCE:
                continue
            cat_str = m.get("category", "semantic").lower()
            try:
                category = MemoryCategory(cat_str)
            except ValueError:
                category = MemoryCategory.SEMANTIC

            auto_save = category in _AUTO_SAVE_CATEGORIES and confidence >= 0.8

            results.append(
                {
                    "title": str(m.get("title", ""))[:80],
                    "content": str(m.get("content", "")),
                    "category": category.value,
                    "tags": [str(t) for t in m.get("tags", [])],
                    "confidence": confidence,
                    "reasoning": str(m.get("reasoning", "")),
                    "auto_save": auto_save,
                    "source": source,
                    "conversation_id": conversation_id,
                }
            )
        except Exception as exc:
            logger.debug("skipping malformed memory proposal: %s", exc)
            continue

    return results


def build_memory_create(proposal: dict[str, Any]) -> MemoryCreate:
    """Convert a proposal dict to a MemoryCreate model."""
    return MemoryCreate(
        title=proposal["title"],
        content=proposal["content"],
        category=MemoryCategory(proposal["category"]),
        tags=proposal.get("tags", []),
        source=proposal.get("source"),
        source_type=SourceType.EXTRACTED,
        reliability=proposal.get("confidence", 0.7),
        verified=False,
    )
