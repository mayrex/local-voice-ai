"""Hybrid search engine for Personal Brain.

Combines FTS5 full-text search with optional semantic (cosine) reranking.
Falls back to FTS-only when embeddings are unavailable.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime

from .database import get_connection
from .embeddings import blob_to_embedding, cosine_similarity, embed_text
from .models import SearchResult

logger = logging.getLogger("brain.search")

_FTS_LIMIT = 20   # candidates from FTS before reranking
_FINAL_LIMIT = 10  # results returned after reranking


# ---------------------------------------------------------------------------
# FTS sync helpers
# ---------------------------------------------------------------------------


def _fts_memories_sync(query: str, limit: int) -> list[dict]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT m.id, m.title, m.content, m.category, m.created_at, m.source, m.embedding,
                      bm25(memories_fts) AS score
               FROM memories_fts
               JOIN memories m ON memories_fts.id = m.id
               WHERE memories_fts MATCH ? AND m.status='active'
               ORDER BY score
               LIMIT ?""",
            (query, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    except Exception as exc:
        logger.debug("FTS memories query failed: %s", exc)
        return []
    finally:
        conn.close()


def _fts_documents_sync(query: str, limit: int) -> list[dict]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT dc.id, dc.document_id, dc.content, dc.page_number, dc.section,
                      d.name as doc_name, d.file_path, dc.embedding,
                      bm25(document_chunks_fts) AS score
               FROM document_chunks_fts
               JOIN document_chunks dc ON document_chunks_fts.id = dc.id
               JOIN documents d ON dc.document_id = d.id
               WHERE document_chunks_fts MATCH ? AND d.status='indexed'
               ORDER BY score
               LIMIT ?""",
            (query, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    except Exception as exc:
        logger.debug("FTS documents query failed: %s", exc)
        return []
    finally:
        conn.close()


def _fts_messages_sync(query: str, limit: int) -> list[dict]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT msg.id, msg.conversation_id, msg.content, msg.role, msg.timestamp,
                      c.title as conv_title,
                      bm25(messages_fts) AS score
               FROM messages_fts
               JOIN messages msg ON messages_fts.id = msg.id
               JOIN conversations c ON msg.conversation_id = c.id
               WHERE messages_fts MATCH ?
               ORDER BY score
               LIMIT ?""",
            (query, limit),
        ).fetchall()
        return [dict(r) for r in rows]
    except Exception as exc:
        logger.debug("FTS messages query failed: %s", exc)
        return []
    finally:
        conn.close()


def _escape_fts(query: str) -> str:
    """Escape special FTS5 characters in the user query."""
    # Wrap in quotes for phrase search, or use simple term matching
    safe = query.replace('"', '""')
    return f'"{safe}"'


# ---------------------------------------------------------------------------
# Public async API
# ---------------------------------------------------------------------------


async def search_all(
    query: str,
    *,
    limit: int = 10,
    types: list[str] | None = None,  # ["memory","document","conversation"]
) -> list[SearchResult]:
    """Unified search across memories, documents, and conversations."""
    if not query.strip():
        return []

    fts_query = _escape_fts(query)
    all_types = types or ["memory", "document", "conversation"]

    tasks = []
    if "memory" in all_types:
        tasks.append(asyncio.to_thread(_fts_memories_sync, fts_query, _FTS_LIMIT))
    else:
        tasks.append(asyncio.coroutine(lambda: [])())

    if "document" in all_types:
        tasks.append(asyncio.to_thread(_fts_documents_sync, fts_query, _FTS_LIMIT))
    else:
        tasks.append(asyncio.coroutine(lambda: [])())

    if "conversation" in all_types:
        tasks.append(asyncio.to_thread(_fts_messages_sync, fts_query, _FTS_LIMIT))
    else:
        tasks.append(asyncio.coroutine(lambda: [])())

    results_raw = await asyncio.gather(*tasks, return_exceptions=True)
    mem_rows = results_raw[0] if not isinstance(results_raw[0], Exception) else []
    doc_rows = results_raw[1] if not isinstance(results_raw[1], Exception) else []
    msg_rows = results_raw[2] if not isinstance(results_raw[2], Exception) else []

    # Optionally compute query embedding for semantic reranking
    query_embedding = await embed_text(query)

    results: list[SearchResult] = []

    for row in mem_rows:
        emb_blob = row.get("embedding")
        semantic_score = 0.0
        if query_embedding and emb_blob:
            emb = blob_to_embedding(emb_blob)
            semantic_score = cosine_similarity(query_embedding, emb)
        fts_score = abs(row.get("score", 0))
        combined = (semantic_score * 0.6 + min(fts_score / 10, 1.0) * 0.4) if semantic_score else min(fts_score / 10, 1.0)
        results.append(
            SearchResult(
                type="memory",
                id=row["id"],
                title=row["title"],
                content=row["content"][:300] + ("..." if len(row["content"]) > 300 else ""),
                score=combined,
                source=row.get("source"),
                created_at=datetime.fromisoformat(row["created_at"]) if row.get("created_at") else None,
                metadata={"category": row.get("category", "")},
            )
        )

    for row in doc_rows:
        emb_blob = row.get("embedding")
        semantic_score = 0.0
        if query_embedding and emb_blob:
            emb = blob_to_embedding(emb_blob)
            semantic_score = cosine_similarity(query_embedding, emb)
        fts_score = abs(row.get("score", 0))
        combined = (semantic_score * 0.6 + min(fts_score / 10, 1.0) * 0.4) if semantic_score else min(fts_score / 10, 1.0)
        page = row.get("page_number")
        results.append(
            SearchResult(
                type="document",
                id=row["document_id"],
                title=row.get("doc_name", "Document"),
                content=row["content"][:300] + ("..." if len(row["content"]) > 300 else ""),
                score=combined,
                source=row.get("file_path"),
                metadata={
                    "chunk_id": row["id"],
                    "page": page,
                    "section": row.get("section"),
                },
            )
        )

    for row in msg_rows:
        fts_score = abs(row.get("score", 0))
        combined = min(fts_score / 10, 1.0)
        results.append(
            SearchResult(
                type="conversation",
                id=row["conversation_id"],
                title=row.get("conv_title") or "Conversazione",
                content=row["content"][:300] + ("..." if len(row["content"]) > 300 else ""),
                score=combined,
                created_at=datetime.fromisoformat(row["timestamp"]) if row.get("timestamp") else None,
                metadata={"message_id": row["id"], "role": row.get("role", "")},
            )
        )

    # Sort by score descending, deduplicate by (type, id)
    seen = set()
    unique: list[SearchResult] = []
    for r in sorted(results, key=lambda x: x.score, reverse=True):
        key = (r.type, r.id)
        if key not in seen:
            seen.add(key)
            unique.append(r)

    return unique[:limit]


async def search_memories(
    query: str,
    *,
    category: str | None = None,
    project_id: str | None = None,
    limit: int = 10,
) -> list[SearchResult]:
    """Search memories only, with optional filters."""
    results = await search_all(query, limit=limit * 2, types=["memory"])

    if category:
        results = [r for r in results if r.metadata.get("category") == category]
    if project_id:
        # Secondary filter — requires another DB call; skip for now and return unfiltered
        pass

    return results[:limit]
