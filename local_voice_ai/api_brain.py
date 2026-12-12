"""FastAPI router for Personal Brain API.

Mounted at ``/api/brain`` by the main ``build_app()`` factory.
All routes are ``/api/brain/<resource>`` so they never clash with the
LiveKit token endpoint or the static SPA fallback.
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, UploadFile, File
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .brain import get_brain_system
from .brain import activity as _activity
from .brain import conversations as _conversations
from .brain import documents as _documents
from .brain import knowledge_graph as _graph
from .brain import memory as _memory
from .brain import projects as _projects
from .brain import search as _search
from .brain import smart_memory as _smart
from .brain.capabilities import get_all_capabilities
from .brain.database import get_db_path
from .brain.embeddings import embeddings_available
from .brain.exceptions import (
    ConversationNotFoundError,
    DocumentNotFoundError,
    MemoryNotFoundError,
    ProjectNotFoundError,
)
from .brain.models import (
    ActivityType,
    ConversationCreate,
    MemoryCreate,
    MemoryStatus,
    MemoryUpdate,
    MessageCreate,
    ProjectCreate,
    ProjectUpdate,
)

logger = logging.getLogger("api.brain")

router = APIRouter(prefix="/api/brain", tags=["brain"])


# Ensure brain is initialized on first request
def _ensure_brain() -> None:
    get_brain_system()


# ---------------------------------------------------------------------------
# Stats
# ---------------------------------------------------------------------------


def _get_stats_sync() -> dict:
    from .brain.database import get_connection  # noqa: PLC0415

    conn = get_connection()
    try:
        mem_count = conn.execute("SELECT COUNT(*) FROM memories WHERE status='active'").fetchone()[0]
        pending_count = conn.execute("SELECT COUNT(*) FROM memories WHERE status='pending_review'").fetchone()[0]
        doc_count = conn.execute("SELECT COUNT(*) FROM documents WHERE status='indexed'").fetchone()[0]
        conv_count = conn.execute("SELECT COUNT(*) FROM conversations").fetchone()[0]
        entity_count = conn.execute("SELECT COUNT(*) FROM graph_entities").fetchone()[0]
        rel_count = conn.execute("SELECT COUNT(*) FROM graph_relationships").fetchone()[0]
        proj_count = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
        activity_count = conn.execute("SELECT COUNT(*) FROM activity_log").fetchone()[0]
        chunk_count = conn.execute("SELECT COUNT(*) FROM document_chunks").fetchone()[0]
    finally:
        conn.close()
    return {
        "memory_count": mem_count,
        "pending_review_count": pending_count,
        "document_count": doc_count,
        "conversation_count": conv_count,
        "entity_count": entity_count,
        "relationship_count": rel_count,
        "project_count": proj_count,
        "activity_count": activity_count,
        "total_chunks": chunk_count,
    }


@router.get("/stats")
async def get_stats() -> JSONResponse:
    _ensure_brain()
    counts = await asyncio.to_thread(_get_stats_sync)
    return JSONResponse({
        **counts,
        "embeddings_enabled": embeddings_available(),
        "db_path": get_db_path(),
    })


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------


@router.get("/search")
async def search(
    q: str = Query(..., min_length=1),
    types: str = Query("memory,document,conversation"),
    limit: int = Query(10, ge=1, le=50),
) -> JSONResponse:
    _ensure_brain()
    type_list = [t.strip() for t in types.split(",") if t.strip()]
    results = await _search.search_all(q, limit=limit, types=type_list)
    _activity.log(
        ActivityType.SEARCH_PERFORMED,
        f"Search: {q!r}",
        metadata={"query": q, "types": type_list, "result_count": len(results)},
    )
    return JSONResponse([r.model_dump(mode="json") for r in results])


# ---------------------------------------------------------------------------
# Memories
# ---------------------------------------------------------------------------


@router.get("/memories")
async def list_memories(
    status: str = Query("active"),
    category: str | None = Query(None),
    project_id: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> JSONResponse:
    _ensure_brain()
    memories, total = await _memory.list_memories(
        status=status, category=category, project_id=project_id, limit=limit, offset=offset
    )
    return JSONResponse({
        "items": [m.model_dump(mode="json") for m in memories],
        "total": total,
        "limit": limit,
        "offset": offset,
    })


@router.post("/memories")
async def create_memory(data: MemoryCreate) -> JSONResponse:
    _ensure_brain()
    mem = await _memory.create_memory(data)
    _activity.log(
        ActivityType.MEMORY_CREATED,
        f"Memory created: {mem.title}",
        entity_type="memory",
        entity_id=mem.id,
    )
    return JSONResponse(mem.model_dump(mode="json"), status_code=201)


@router.get("/memories/pending/count")
async def get_pending_count() -> dict[str, int]:
    _ensure_brain()
    result, _ = await _memory.list_memories(status="pending_review", limit=200)
    return {"count": len(result)}


@router.get("/memories/pending")
async def list_pending_memories(limit: int = Query(50, ge=1, le=200)) -> list:
    _ensure_brain()
    result, _ = await _memory.list_memories(status="pending_review", limit=limit)
    return [m.model_dump(mode="json") for m in result]


@router.patch("/memories/{memory_id}/review")
async def review_memory(
    memory_id: str, action: Literal["approve", "reject"]
) -> JSONResponse:
    _ensure_brain()
    try:
        if action == "approve":
            mem = await _memory.update_memory(memory_id, MemoryUpdate(status=MemoryStatus.ACTIVE))
        else:
            mem = await _memory.update_memory(memory_id, MemoryUpdate(status=MemoryStatus.ARCHIVED))
    except MemoryNotFoundError:
        raise HTTPException(status_code=404, detail="Memory not found")
    return JSONResponse(mem.model_dump(mode="json"))


@router.get("/memories/{memory_id}")
async def get_memory(memory_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        mem = await _memory.get_memory(memory_id)
    except MemoryNotFoundError:
        raise HTTPException(status_code=404, detail="Memory not found")
    return JSONResponse(mem.model_dump(mode="json"))


@router.patch("/memories/{memory_id}")
async def update_memory(memory_id: str, updates: MemoryUpdate) -> JSONResponse:
    _ensure_brain()
    try:
        mem = await _memory.update_memory(memory_id, updates)
    except MemoryNotFoundError:
        raise HTTPException(status_code=404, detail="Memory not found")
    _activity.log(
        ActivityType.MEMORY_UPDATED,
        f"Memory updated: {mem.title}",
        entity_type="memory",
        entity_id=mem.id,
    )
    return JSONResponse(mem.model_dump(mode="json"))


@router.delete("/memories/{memory_id}")
async def delete_memory(memory_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        await _memory.delete_memory(memory_id)
    except MemoryNotFoundError:
        raise HTTPException(status_code=404, detail="Memory not found")
    _activity.log(ActivityType.MEMORY_DELETED, f"Memory deleted: {memory_id}")
    return JSONResponse({"deleted": True})


@router.get("/memories/{memory_id}/versions")
async def get_memory_versions(memory_id: str) -> JSONResponse:
    _ensure_brain()
    versions = await _memory.get_memory_versions(memory_id)
    return JSONResponse([v.model_dump(mode="json") for v in versions])


# Smart memory extraction
class ExtractRequest(BaseModel):
    text: str
    source: str | None = None
    conversation_id: str | None = None


@router.post("/memories/extract")
async def extract_memories(req: ExtractRequest) -> JSONResponse:
    _ensure_brain()
    proposals = await _smart.extract_memories_from_text(
        req.text, source=req.source, conversation_id=req.conversation_id
    )
    return JSONResponse({"proposals": proposals})


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------


@router.get("/projects")
async def list_projects(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> JSONResponse:
    _ensure_brain()
    projects, total = await _projects.list_projects(limit=limit, offset=offset)
    return JSONResponse({
        "items": [p.model_dump(mode="json") for p in projects],
        "total": total,
    })


@router.post("/projects")
async def create_project(data: ProjectCreate) -> JSONResponse:
    _ensure_brain()
    proj = await _projects.create_project(data)
    _activity.log(
        ActivityType.PROJECT_CREATED,
        f"Project created: {proj.name}",
        entity_type="project",
        entity_id=proj.id,
    )
    return JSONResponse(proj.model_dump(mode="json"), status_code=201)


@router.get("/projects/{project_id}")
async def get_project(project_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        proj = await _projects.get_project(project_id)
    except ProjectNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    return JSONResponse(proj.model_dump(mode="json"))


@router.patch("/projects/{project_id}")
async def update_project(project_id: str, updates: ProjectUpdate) -> JSONResponse:
    _ensure_brain()
    try:
        proj = await _projects.update_project(project_id, updates)
    except ProjectNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    return JSONResponse(proj.model_dump(mode="json"))


@router.delete("/projects/{project_id}")
async def delete_project(project_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        await _projects.delete_project(project_id)
    except ProjectNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    return JSONResponse({"deleted": True})


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


class DocumentImportRequest(BaseModel):
    file_path: str
    project_id: str | None = None
    name: str | None = None


@router.get("/documents")
async def list_documents(
    project_id: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> JSONResponse:
    _ensure_brain()
    docs, total = await _documents.list_documents(
        project_id=project_id, limit=limit, offset=offset
    )
    return JSONResponse({
        "items": [d.model_dump(mode="json") for d in docs],
        "total": total,
    })


@router.post("/documents/import")
async def import_document(req: DocumentImportRequest) -> JSONResponse:
    _ensure_brain()
    try:
        doc = await _documents.import_document(
            req.file_path, project_id=req.project_id, name=req.name
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    _activity.log(
        ActivityType.DOCUMENT_IMPORTED,
        f"Document imported: {doc.name}",
        entity_type="document",
        entity_id=doc.id,
    )
    return JSONResponse(doc.model_dump(mode="json"), status_code=201)


@router.get("/documents/{doc_id}")
async def get_document(doc_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        doc = await _documents.get_document(doc_id)
    except DocumentNotFoundError:
        raise HTTPException(status_code=404, detail="Document not found")
    return JSONResponse(doc.model_dump(mode="json"))


@router.post("/documents/{doc_id}/reindex")
async def reindex_document(doc_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        doc = await _documents.reindex_document(doc_id)
    except DocumentNotFoundError:
        raise HTTPException(status_code=404, detail="Document not found")
    return JSONResponse(doc.model_dump(mode="json"))


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        await _documents.delete_document(doc_id)
    except DocumentNotFoundError:
        raise HTTPException(status_code=404, detail="Document not found")
    return JSONResponse({"deleted": True})


@router.get("/documents/extensions/supported")
async def supported_extensions() -> JSONResponse:
    return JSONResponse({"extensions": _documents.supported_extensions()})


# ---------------------------------------------------------------------------
# Conversations
# ---------------------------------------------------------------------------


@router.get("/conversations")
async def list_conversations(
    project_id: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> JSONResponse:
    _ensure_brain()
    convs, total = await _conversations.list_conversations(
        project_id=project_id, limit=limit, offset=offset
    )
    return JSONResponse({
        "items": [c.model_dump(mode="json") for c in convs],
        "total": total,
    })


@router.post("/conversations")
async def create_conversation(data: ConversationCreate) -> JSONResponse:
    _ensure_brain()
    conv = await _conversations.create_conversation(data)
    return JSONResponse(conv.model_dump(mode="json"), status_code=201)


@router.get("/conversations/{conv_id}")
async def get_conversation(conv_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        conv = await _conversations.get_conversation(conv_id)
    except ConversationNotFoundError:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return JSONResponse(conv.model_dump(mode="json"))


@router.get("/conversations/{conv_id}/messages")
async def get_messages(conv_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        msgs = await _conversations.get_messages(conv_id)
    except ConversationNotFoundError:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return JSONResponse([m.model_dump(mode="json") for m in msgs])


@router.post("/conversations/{conv_id}/messages")
async def add_message(conv_id: str, data: MessageCreate) -> JSONResponse:
    _ensure_brain()
    try:
        msg = await _conversations.add_message(conv_id, data)
    except ConversationNotFoundError:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return JSONResponse(msg.model_dump(mode="json"), status_code=201)


class CloseConversationRequest(BaseModel):
    title: str | None = None
    summary: str | None = None


@router.post("/conversations/{conv_id}/close")
async def close_conversation(conv_id: str, req: CloseConversationRequest) -> JSONResponse:
    _ensure_brain()
    await _conversations.close_conversation(conv_id, req.title, req.summary)
    return JSONResponse({"closed": True})


@router.delete("/conversations/{conv_id}")
async def delete_conversation(conv_id: str) -> JSONResponse:
    _ensure_brain()
    try:
        await _conversations.delete_conversation(conv_id)
    except ConversationNotFoundError:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return JSONResponse({"deleted": True})


class UpdateConversationRequest(BaseModel):
    project_id: str | None = None
    title: str | None = None


@router.patch("/conversations/{conv_id}")
async def update_conversation(conv_id: str, req: UpdateConversationRequest) -> JSONResponse:
    _ensure_brain()
    try:
        conv = await _conversations.update_conversation(
            conv_id, project_id=req.project_id, title=req.title
        )
    except ConversationNotFoundError:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return JSONResponse(conv.model_dump(mode="json"))


# ---------------------------------------------------------------------------
# Knowledge Graph
# ---------------------------------------------------------------------------


@router.get("/graph")
async def get_graph(limit: int = Query(500, ge=1, le=2000)) -> JSONResponse:
    _ensure_brain()
    graph = await _graph.get_full_graph(limit=limit)
    return JSONResponse(graph)


@router.get("/graph/entities")
async def list_entities(
    type: str | None = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> JSONResponse:
    _ensure_brain()
    entities, total = await _graph.list_entities(entity_type=type, limit=limit, offset=offset)
    return JSONResponse({
        "items": [e.model_dump(mode="json") for e in entities],
        "total": total,
    })


@router.get("/graph/entities/{entity_id}/neighborhood")
async def get_neighborhood(entity_id: str, depth: int = Query(1, ge=1, le=3)) -> JSONResponse:
    _ensure_brain()
    nb = await _graph.get_neighborhood(entity_id, depth=depth)
    return JSONResponse(nb)


class AddEntityRequest(BaseModel):
    name: str
    type: str
    description: str | None = None


@router.post("/graph/entities")
async def add_entity(req: AddEntityRequest) -> JSONResponse:
    _ensure_brain()
    entity = await _graph.add_entity(req.name, req.type, req.description)
    return JSONResponse(entity.model_dump(mode="json"), status_code=201)


@router.delete("/graph/entities/{entity_id}")
async def delete_entity(entity_id: str) -> JSONResponse:
    _ensure_brain()
    await _graph.delete_entity(entity_id)
    return JSONResponse({"deleted": True})


class ExtractGraphRequest(BaseModel):
    text: str
    source_id: str | None = None


@router.post("/graph/extract")
async def extract_graph(req: ExtractGraphRequest) -> JSONResponse:
    _ensure_brain()
    result = await _graph.extract_and_store(req.text, source_id=req.source_id)
    return JSONResponse(result)


# ---------------------------------------------------------------------------
# Activity
# ---------------------------------------------------------------------------


@router.get("/activity")
async def list_activity(
    action_type: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> JSONResponse:
    _ensure_brain()
    entries, total = await _activity.list_activity(
        action_type=action_type, limit=limit, offset=offset
    )
    return JSONResponse({
        "items": [e.model_dump(mode="json") for e in entries],
        "total": total,
    })


# ---------------------------------------------------------------------------
# Capabilities
# ---------------------------------------------------------------------------


@router.get("/capabilities")
async def list_capabilities() -> JSONResponse:
    caps = get_all_capabilities()
    return JSONResponse([c.model_dump(mode="json") for c in caps])


# ---------------------------------------------------------------------------
# Brain Chat (RAG)
# ---------------------------------------------------------------------------


class BrainChatRequest(BaseModel):
    message: str
    scope: list[str] = ["memory", "document", "conversation"]
    project_id: str | None = None


@router.post("/chat")
async def brain_chat(req: BrainChatRequest) -> JSONResponse:
    """RAG-powered chat using the Personal Brain as context."""
    _ensure_brain()

    import os  # noqa: PLC0415

    api_key = os.getenv("GOOGLE_API_KEY", "")
    if not api_key:
        raise HTTPException(status_code=503, detail="GOOGLE_API_KEY not configured")

    # 1. Retrieve relevant context
    results = await _search.search_all(req.message, limit=8, types=req.scope)

    if not results:
        return JSONResponse({
            "answer": "Non ho trovato informazioni rilevanti nella memoria per rispondere a questa domanda.",
            "sources": [],
        })

    # 2. Build context string
    context_parts = []
    sources = []
    for r in results:
        context_parts.append(f"[{r.type.upper()}] {r.title}:\n{r.content}")
        sources.append({
            "type": r.type,
            "id": r.id,
            "title": r.title,
            "score": r.score,
            "metadata": r.metadata,
        })

    context_text = "\n\n---\n\n".join(context_parts)

    prompt = f"""You are Jarvis, a personal AI assistant. Answer the user's question based ONLY on the information provided below from their Personal Brain.

If the information doesn't answer the question, say so clearly. Never invent facts.
Respond in Italian.

PERSONAL BRAIN CONTEXT:
{context_text}

USER QUESTION: {req.message}

Answer concisely and accurately, citing which sources you used."""

    def _call_llm() -> str:
        try:
            import google.genai as genai  # noqa: PLC0415

            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-2.0-flash-lite",
                contents=prompt,
            )
            return response.text.strip()
        except Exception as exc:
            logger.warning("brain chat LLM call failed: %s", exc)
            return f"Errore nella generazione della risposta: {exc}"

    answer = await asyncio.to_thread(_call_llm)

    _activity.log(
        ActivityType.BRAIN_CHAT,
        f"Brain chat: {req.message[:60]}",
        metadata={"source_count": len(sources), "scope": req.scope},
    )

    return JSONResponse({"answer": answer, "sources": sources})
