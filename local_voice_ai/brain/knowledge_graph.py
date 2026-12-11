"""Knowledge Graph — entity extraction and graph operations.

Entities and relationships are stored in SQLite.
Entity extraction uses Gemini (async, same GOOGLE_API_KEY).
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Any

from .database import get_connection
from .exceptions import BrainError
from .models import GraphEntity, GraphEntityType, GraphRelationship, GraphRelationType

logger = logging.getLogger("brain.knowledge_graph")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------------------
# Sync DB helpers
# ---------------------------------------------------------------------------


def _row_to_entity(row) -> GraphEntity:
    return GraphEntity(
        id=row["id"],
        name=row["name"],
        type=row["type"],
        description=row["description"],
        source_id=row["source_id"],
        confidence=row["confidence"],
        created_at=datetime.fromisoformat(row["created_at"]),
    )


def _row_to_rel(row) -> GraphRelationship:
    return GraphRelationship(
        id=row["id"],
        from_entity_id=row["from_entity_id"],
        to_entity_id=row["to_entity_id"],
        relation_type=row["relation_type"],
        confidence=row["confidence"],
        source=row["source"],
        created_at=datetime.fromisoformat(row["created_at"]),
    )


def _upsert_entity_sync(
    name: str,
    entity_type: str,
    description: str | None,
    source_id: str | None,
    confidence: float,
) -> GraphEntity:
    conn = get_connection()
    try:
        # Find by name (case-insensitive)
        row = conn.execute(
            "SELECT * FROM graph_entities WHERE name=? COLLATE NOCASE AND type=?",
            (name, entity_type),
        ).fetchone()
        if row:
            if description and not row["description"]:
                conn.execute(
                    "UPDATE graph_entities SET description=? WHERE id=?",
                    (description, row["id"]),
                )
                conn.commit()
            return _row_to_entity(conn.execute("SELECT * FROM graph_entities WHERE id=?", (row["id"],)).fetchone())
        entity_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO graph_entities (id, name, type, description, source_id, confidence, created_at) VALUES (?,?,?,?,?,?,?)",
            (entity_id, name, entity_type, description, source_id, confidence, _now_iso()),
        )
        conn.commit()
        return _row_to_entity(conn.execute("SELECT * FROM graph_entities WHERE id=?", (entity_id,)).fetchone())
    finally:
        conn.close()


def _add_relationship_sync(
    from_id: str,
    to_id: str,
    relation_type: str,
    confidence: float,
    source: str | None,
) -> GraphRelationship:
    conn = get_connection()
    try:
        # Avoid duplicate relationships
        existing = conn.execute(
            "SELECT * FROM graph_relationships WHERE from_entity_id=? AND to_entity_id=? AND relation_type=?",
            (from_id, to_id, relation_type),
        ).fetchone()
        if existing:
            return _row_to_rel(existing)
        rel_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO graph_relationships (id, from_entity_id, to_entity_id, relation_type, confidence, source, created_at) VALUES (?,?,?,?,?,?,?)",
            (rel_id, from_id, to_id, relation_type, confidence, source, _now_iso()),
        )
        conn.commit()
        return _row_to_rel(
            conn.execute("SELECT * FROM graph_relationships WHERE id=?", (rel_id,)).fetchone()
        )
    finally:
        conn.close()


def _list_entities_sync(
    *,
    entity_type: str | None = None,
    limit: int = 200,
    offset: int = 0,
) -> tuple[list[GraphEntity], int]:
    conn = get_connection()
    try:
        conditions = []
        params: list = []
        if entity_type:
            conditions.append("type=?")
            params.append(entity_type)
        where = "WHERE " + " AND ".join(conditions) if conditions else ""
        total = conn.execute(f"SELECT COUNT(*) FROM graph_entities {where}", params).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM graph_entities {where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return [_row_to_entity(r) for r in rows], total
    finally:
        conn.close()


def _list_relationships_sync(
    entity_id: str | None = None,
) -> list[GraphRelationship]:
    conn = get_connection()
    try:
        if entity_id:
            rows = conn.execute(
                "SELECT * FROM graph_relationships WHERE from_entity_id=? OR to_entity_id=?",
                (entity_id, entity_id),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM graph_relationships").fetchall()
        return [_row_to_rel(r) for r in rows]
    finally:
        conn.close()


def _get_neighborhood_sync(entity_id: str, depth: int = 1) -> dict[str, Any]:
    """Return the entity and its direct neighbors."""
    conn = get_connection()
    try:
        center = conn.execute("SELECT * FROM graph_entities WHERE id=?", (entity_id,)).fetchone()
        if center is None:
            return {"nodes": [], "edges": []}

        visited_ids = {entity_id}
        nodes = [dict(center)]
        edges = []
        queue = [(entity_id, 0)]

        while queue:
            eid, d = queue.pop(0)
            if d >= depth:
                continue
            rels = conn.execute(
                "SELECT * FROM graph_relationships WHERE from_entity_id=? OR to_entity_id=?",
                (eid, eid),
            ).fetchall()
            for rel in rels:
                rel_dict = dict(rel)
                edges.append(rel_dict)
                for neighbor_id in (rel["from_entity_id"], rel["to_entity_id"]):
                    if neighbor_id not in visited_ids:
                        visited_ids.add(neighbor_id)
                        nb = conn.execute(
                            "SELECT * FROM graph_entities WHERE id=?", (neighbor_id,)
                        ).fetchone()
                        if nb:
                            nodes.append(dict(nb))
                            queue.append((neighbor_id, d + 1))

        return {"nodes": nodes, "edges": edges}
    finally:
        conn.close()


def _delete_entity_sync(entity_id: str) -> None:
    conn = get_connection()
    try:
        conn.execute("DELETE FROM graph_entities WHERE id=?", (entity_id,))
        conn.commit()
    finally:
        conn.close()


def _get_full_graph_sync(limit: int = 500) -> dict[str, Any]:
    conn = get_connection()
    try:
        nodes = [dict(r) for r in conn.execute(
            "SELECT * FROM graph_entities ORDER BY created_at DESC LIMIT ?", (limit,)
        ).fetchall()]
        node_ids = {n["id"] for n in nodes}
        edges = [
            dict(r)
            for r in conn.execute("SELECT * FROM graph_relationships").fetchall()
            if r["from_entity_id"] in node_ids and r["to_entity_id"] in node_ids
        ]
        return {"nodes": nodes, "edges": edges}
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Entity extraction via Gemini
# ---------------------------------------------------------------------------


async def _extract_entities_llm(text: str, source_id: str | None) -> list[dict[str, Any]]:
    """Ask Gemini to extract entities and relationships from text."""
    api_key = os.getenv("GOOGLE_API_KEY", "")
    if not api_key:
        return []

    prompt = f"""Extract entities and relationships from this text. Return JSON only.

Text: {text[:2000]}

Return:
{{
  "entities": [
    {{"name": "...", "type": "concept|person|project|decision|procedure|application|topic", "description": "..."}}
  ],
  "relationships": [
    {{"from": "entity_name", "to": "entity_name", "type": "RELATED_TO|BELONGS_TO|USES|DEPENDS_ON|EXPLAINS|SUPERSEDES|DERIVED_FROM"}}
  ]
}}

Rules:
- Only extract entities clearly present in the text
- Do not invent relationships
- Maximum 10 entities, 15 relationships
- Skip generic words like "this", "that", "it"
"""
    def _call_llm() -> list[dict[str, Any]]:
        try:
            import google.genai as genai  # noqa: PLC0415
            import re  # noqa: PLC0415

            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-2.0-flash-lite",
                contents=prompt,
            )
            raw = response.text.strip()
            # Extract JSON block
            match = re.search(r"\{.*\}", raw, re.DOTALL)
            if not match:
                return []
            data = json.loads(match.group())
            return data.get("entities", []), data.get("relationships", [])
        except Exception as exc:
            logger.debug("entity extraction LLM call failed: %s", exc)
            return [], []

    result = await asyncio.to_thread(_call_llm)
    return result if isinstance(result, tuple) else ([], [])


# ---------------------------------------------------------------------------
# Public async API
# ---------------------------------------------------------------------------


async def extract_and_store(text: str, source_id: str | None = None) -> dict[str, int]:
    """Extract entities from text and store them in the graph."""
    entities_data, rels_data = await _extract_entities_llm(text, source_id)
    if not entities_data:
        return {"entities": 0, "relationships": 0}

    # Upsert entities and collect name→id mapping
    name_to_id: dict[str, str] = {}
    entity_count = 0
    for e in entities_data:
        name = e.get("name", "").strip()
        if not name:
            continue
        entity_type = e.get("type", "concept").lower()
        # Validate type
        valid_types = {t.value for t in GraphEntityType}
        if entity_type not in valid_types:
            entity_type = "concept"
        entity = await asyncio.to_thread(
            _upsert_entity_sync,
            name,
            entity_type,
            e.get("description"),
            source_id,
            0.8,
        )
        name_to_id[name.lower()] = entity.id
        entity_count += 1

    rel_count = 0
    for r in rels_data:
        from_name = r.get("from", "").strip().lower()
        to_name = r.get("to", "").strip().lower()
        rel_type = r.get("type", "RELATED_TO").upper()
        valid_rels = {t.value for t in GraphRelationType}
        if rel_type not in valid_rels:
            rel_type = "RELATED_TO"
        from_id = name_to_id.get(from_name)
        to_id = name_to_id.get(to_name)
        if from_id and to_id and from_id != to_id:
            await asyncio.to_thread(_add_relationship_sync, from_id, to_id, rel_type, 0.7, source_id)
            rel_count += 1

    return {"entities": entity_count, "relationships": rel_count}


async def list_entities(
    *,
    entity_type: str | None = None,
    limit: int = 200,
    offset: int = 0,
) -> tuple[list[GraphEntity], int]:
    return await asyncio.to_thread(
        _list_entities_sync, entity_type=entity_type, limit=limit, offset=offset
    )


async def get_neighborhood(entity_id: str, depth: int = 1) -> dict[str, Any]:
    return await asyncio.to_thread(_get_neighborhood_sync, entity_id, depth)


async def get_full_graph(limit: int = 500) -> dict[str, Any]:
    return await asyncio.to_thread(_get_full_graph_sync, limit)


async def delete_entity(entity_id: str) -> None:
    await asyncio.to_thread(_delete_entity_sync, entity_id)


async def list_relationships(entity_id: str | None = None) -> list[GraphRelationship]:
    return await asyncio.to_thread(_list_relationships_sync, entity_id)


async def add_entity(
    name: str,
    entity_type: str,
    description: str | None = None,
    source_id: str | None = None,
) -> GraphEntity:
    return await asyncio.to_thread(_upsert_entity_sync, name, entity_type, description, source_id, 1.0)


async def add_relationship(
    from_entity_id: str,
    to_entity_id: str,
    relation_type: str,
    source: str | None = None,
) -> GraphRelationship:
    return await asyncio.to_thread(
        _add_relationship_sync, from_entity_id, to_entity_id, relation_type, 1.0, source
    )
