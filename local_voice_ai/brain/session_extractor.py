"""Post-session memory extraction — extracts memories from voice session transcripts
and saves them to the brain. Idempotent per session_id.
"""
from __future__ import annotations

import logging

from . import memory as _brain_memory
from . import smart_memory as _smart_memory
from .models import MemoryCategory, MemoryCreate, MemoryStatus, MemoryUpdate, SourceType

logger = logging.getLogger("brain.session_extractor")

# Guard: each session_id is processed at most once per process lifetime
_processed_sessions: set[str] = set()


async def extract_and_save(transcript: str, session_id: str) -> int:
    """Extract memories from a session transcript and save to brain.

    Returns count of memories saved. Idempotent per session_id.
    """
    if session_id in _processed_sessions:
        return 0
    if not transcript.strip():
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

    _processed_sessions.add(session_id)
    return count
