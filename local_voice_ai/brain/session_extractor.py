"""Post-session memory extraction — extracts memories from voice session transcripts
and saves them to the brain. Idempotent per session_id.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import sqlite3

from . import conversations as _conversations
from . import memory as _brain_memory
from . import smart_memory as _smart_memory
from .database import get_db_path
from .models import MemoryCategory, MemoryCreate, MemoryStatus, MemoryUpdate, SourceType

logger = logging.getLogger("brain.session_extractor")


def _is_session_extracted(session_id: str) -> bool:
    conn = sqlite3.connect(get_db_path())
    try:
        row = conn.execute(
            "SELECT id FROM extracted_sessions WHERE id = ?", (session_id,)
        ).fetchone()
        return row is not None
    except sqlite3.OperationalError:
        return False  # table not yet created; safe to re-run
    finally:
        conn.close()


def _mark_session_extracted(session_id: str) -> None:
    conn = sqlite3.connect(get_db_path())
    try:
        conn.execute(
            "INSERT OR IGNORE INTO extracted_sessions (id) VALUES (?)", (session_id,)
        )
        conn.commit()
    except sqlite3.OperationalError:
        logger.debug("extracted_sessions table missing; idempotency guard skipped")
    finally:
        conn.close()


def _call_genai_sync(prompt: str) -> str:
    """Call Gemini synchronously; returns raw text or raises."""
    import google.genai as genai  # noqa: PLC0415

    api_key = os.getenv("GOOGLE_API_KEY", "")
    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(model="gemini-2.0-flash-lite", contents=prompt)
    return response.text.strip()


async def generate_conversation_title_summary(transcript: str) -> tuple[str, str]:
    """Generate a short title and 2-3 sentence summary for a session transcript.

    Returns ("Conversazione", "") when GOOGLE_API_KEY is absent, transcript is
    empty, or Gemini fails.
    """
    if not transcript.strip() or not os.getenv("GOOGLE_API_KEY", ""):
        return ("Conversazione", "")

    prompt = f"""Leggi questa trascrizione e restituisci SOLO JSON valido:
{{"title": "<titolo breve max 60 caratteri>", "summary": "<riepilogo 2-3 frasi in italiano>"}}

TRASCRIZIONE:
{transcript[:2000]}"""

    try:
        raw = await asyncio.to_thread(_call_genai_sync, prompt)
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if not match:
            return ("Conversazione", "")
        data = json.loads(match.group())
        title = str(data.get("title", "Conversazione"))[:60] or "Conversazione"
        summary = str(data.get("summary", ""))
        return (title, summary)
    except Exception:
        logger.debug("generate_conversation_title_summary failed", exc_info=True)
        return ("Conversazione", "")


async def extract_and_save(
    transcript: str, session_id: str, conv_id: str | None = None
) -> int:
    """Extract memories from a session transcript and save to brain.

    Returns count of memories saved. Idempotent per session_id.
    If conv_id is provided, closes the conversation with an auto-generated title/summary.
    """
    if await asyncio.to_thread(_is_session_extracted, session_id):
        return 0
    if not transcript.strip():
        # Still close the conversation even if there's nothing to extract
        if conv_id:
            try:
                await _conversations.close_conversation(conv_id, title="Conversazione", summary="")
            except Exception:
                logger.warning("Failed to close conversation %s in brain", conv_id)
        return 0

    proposals = await _smart_memory.extract_memories_from_text(
        transcript, source="voice_session", conversation_id=session_id
    )

    count = 0
    for proposal in proposals:
        try:
            category_val = proposal.get("category", "semantic")
            try:
                category = MemoryCategory(category_val)
            except ValueError:
                category = MemoryCategory.SEMANTIC

            auto_save = proposal.get("auto_save", False)

            mc = MemoryCreate(
                title=proposal["title"],
                content=proposal["content"],
                category=category,
                tags=proposal.get("tags", []),
                source=session_id,
                source_type=SourceType.CONVERSATION,
                reliability=float(proposal.get("confidence", 0.8)),
            )
            mem = await _brain_memory.create_memory(mc)

            if not auto_save:
                # create_memory always sets ACTIVE; update to pending for review
                await _brain_memory.update_memory(
                    mem.id, MemoryUpdate(status=MemoryStatus.PENDING_REVIEW)
                )

            count += 1
        except Exception:
            logger.exception(
                "Failed to save extracted memory proposal: %s", proposal.get("title")
            )

    await asyncio.to_thread(_mark_session_extracted, session_id)

    if conv_id:
        title, summary = await generate_conversation_title_summary(transcript)
        try:
            await _conversations.close_conversation(conv_id, title=title, summary=summary)
        except Exception:
            logger.warning("Failed to close conversation %s in brain", conv_id)

    return count
