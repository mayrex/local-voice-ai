"""Pydantic models for the Personal Brain subsystem."""
from __future__ import annotations

import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Memories
# ---------------------------------------------------------------------------


class MemoryCategory(str, Enum):
    EPISODIC = "episodic"
    SEMANTIC = "semantic"
    PROCEDURAL = "procedural"
    PREFERENCE = "preference"
    PROJECT = "project"


class MemoryStatus(str, Enum):
    ACTIVE = "active"
    ARCHIVED = "archived"
    PENDING_REVIEW = "pending_review"


class SourceType(str, Enum):
    MANUAL = "manual"
    EXTRACTED = "extracted"
    CONVERSATION = "conversation"
    DOCUMENT = "document"
    DEDUCTION = "deduction"
    AGENT = "agent"


class Memory(BaseModel):
    id: str
    title: str
    content: str
    category: MemoryCategory
    tags: list[str] = Field(default_factory=list)
    project_id: str | None = None
    source: str | None = None
    source_type: SourceType = SourceType.MANUAL
    reliability: float = 1.0
    verified: bool = False
    status: MemoryStatus = MemoryStatus.ACTIVE
    created_at: datetime.datetime
    updated_at: datetime.datetime
    last_used_at: datetime.datetime | None = None


class MemoryCreate(BaseModel):
    title: str
    content: str
    category: MemoryCategory = MemoryCategory.SEMANTIC
    tags: list[str] = Field(default_factory=list)
    project_id: str | None = None
    source: str | None = None
    source_type: SourceType = SourceType.MANUAL
    reliability: float = 1.0
    verified: bool = False


class MemoryUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    category: MemoryCategory | None = None
    tags: list[str] | None = None
    project_id: str | None = None
    source: str | None = None
    reliability: float | None = None
    verified: bool | None = None
    status: MemoryStatus | None = None


class MemoryVersion(BaseModel):
    id: str
    memory_id: str
    title: str
    content: str
    changed_at: datetime.datetime
    change_reason: str | None = None


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------


class Project(BaseModel):
    id: str
    name: str
    description: str | None = None
    color: str = "#4F7FFF"
    created_at: datetime.datetime
    updated_at: datetime.datetime


class ProjectCreate(BaseModel):
    name: str
    description: str | None = None
    color: str = "#4F7FFF"


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    color: str | None = None


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


class DocumentStatus(str, Enum):
    PENDING = "pending"
    INDEXING = "indexing"
    INDEXED = "indexed"
    ERROR = "error"


class Document(BaseModel):
    id: str
    name: str
    file_path: str
    file_type: str
    file_size: int
    project_id: str | None = None
    import_date: datetime.datetime
    last_modified: datetime.datetime | None = None
    status: DocumentStatus = DocumentStatus.PENDING
    chunk_count: int = 0
    error_message: str | None = None


class DocumentChunk(BaseModel):
    id: str
    document_id: str
    content: str
    chunk_index: int
    page_number: int | None = None
    section: str | None = None


# ---------------------------------------------------------------------------
# Conversations
# ---------------------------------------------------------------------------


class Conversation(BaseModel):
    id: str
    session_id: str | None = None
    title: str | None = None
    summary: str | None = None
    project_id: str | None = None
    started_at: datetime.datetime
    ended_at: datetime.datetime | None = None
    message_count: int = 0


class Message(BaseModel):
    id: str
    conversation_id: str
    role: str  # "user" | "assistant"
    content: str
    timestamp: datetime.datetime
    tools_used: list[str] = Field(default_factory=list)


class ConversationCreate(BaseModel):
    session_id: str | None = None
    title: str | None = None
    project_id: str | None = None


class MessageCreate(BaseModel):
    role: str
    content: str
    timestamp: datetime.datetime | None = None
    tools_used: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Knowledge Graph
# ---------------------------------------------------------------------------


class GraphEntityType(str, Enum):
    MEMORY = "memory"
    CONCEPT = "concept"
    PERSON = "person"
    PROJECT = "project"
    DOCUMENT = "document"
    CONVERSATION = "conversation"
    DECISION = "decision"
    PROCEDURE = "procedure"
    APPLICATION = "application"
    SKILL = "skill"
    TOPIC = "topic"


class GraphEntity(BaseModel):
    id: str
    name: str
    type: GraphEntityType
    description: str | None = None
    source_id: str | None = None
    confidence: float = 1.0
    created_at: datetime.datetime


class GraphRelationType(str, Enum):
    RELATED_TO = "RELATED_TO"
    BELONGS_TO = "BELONGS_TO"
    MENTIONED_IN = "MENTIONED_IN"
    DERIVED_FROM = "DERIVED_FROM"
    DECIDED_IN = "DECIDED_IN"
    DEPENDS_ON = "DEPENDS_ON"
    USES = "USES"
    EXPLAINS = "EXPLAINS"
    SUPERSEDES = "SUPERSEDES"


class GraphRelationship(BaseModel):
    id: str
    from_entity_id: str
    to_entity_id: str
    relation_type: GraphRelationType
    confidence: float = 1.0
    source: str | None = None
    created_at: datetime.datetime


# ---------------------------------------------------------------------------
# Activity Log
# ---------------------------------------------------------------------------


class ActivityType(str, Enum):
    MEMORY_CREATED = "memory_created"
    MEMORY_UPDATED = "memory_updated"
    MEMORY_DELETED = "memory_deleted"
    DOCUMENT_IMPORTED = "document_imported"
    DOCUMENT_INDEXED = "document_indexed"
    SEARCH_PERFORMED = "search_performed"
    CONVERSATION_SAVED = "conversation_saved"
    BRAIN_CHAT = "brain_chat"
    CAPABILITY_USED = "capability_used"
    PROJECT_CREATED = "project_created"


class ActivityEntry(BaseModel):
    id: str
    action_type: ActivityType
    entity_type: str | None = None
    entity_id: str | None = None
    description: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime.datetime


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------


class SearchResult(BaseModel):
    type: str  # "memory" | "document" | "conversation" | "entity"
    id: str
    title: str
    content: str
    score: float
    source: str | None = None
    created_at: datetime.datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Stats
# ---------------------------------------------------------------------------


class BrainStats(BaseModel):
    memory_count: int = 0
    document_count: int = 0
    conversation_count: int = 0
    entity_count: int = 0
    relationship_count: int = 0
    project_count: int = 0
    activity_count: int = 0
    total_chunks: int = 0
    embeddings_enabled: bool = False
    db_path: str = ""
    pending_review_count: int = 0


# ---------------------------------------------------------------------------
# Capabilities
# ---------------------------------------------------------------------------


class CapabilityStatus(str, Enum):
    ACTIVE = "active"
    AVAILABLE = "available"
    UNAVAILABLE = "unavailable"
    ERROR = "error"


class Capability(BaseModel):
    id: str
    name: str
    description: str
    category: str
    status: CapabilityStatus = CapabilityStatus.AVAILABLE
    dependencies: list[str] = Field(default_factory=list)
    last_used: datetime.datetime | None = None
    error_message: str | None = None
    parameters: dict[str, Any] = Field(default_factory=dict)
