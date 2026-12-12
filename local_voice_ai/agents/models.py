"""Data models for the Jarvis multi-agent ecosystem."""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any


class TaskStatus(str, Enum):
    PENDING = "PENDING"
    PLANNING = "PLANNING"
    READY = "READY"
    RUNNING = "RUNNING"
    BLOCKED = "BLOCKED"
    WAITING_APPROVAL = "WAITING_APPROVAL"
    REVIEW = "REVIEW"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class MessageType(str, Enum):
    TASK_ASSIGNMENT = "TASK_ASSIGNMENT"
    TASK_UPDATE = "TASK_UPDATE"
    INFO_REQUEST = "INFO_REQUEST"
    INFO_RESPONSE = "INFO_RESPONSE"
    RESULT_SUBMISSION = "RESULT_SUBMISSION"
    REVIEW_REQUEST = "REVIEW_REQUEST"
    REVIEW_FEEDBACK = "REVIEW_FEEDBACK"
    BLOCKER = "BLOCKER"
    HANDOFF = "HANDOFF"
    COMPLETION = "COMPLETION"


@dataclass
class AgentDef:
    id: str
    name: str
    role: str
    description: str
    system_prompt: str
    provider: str
    model: str
    tool_names: list[str] = field(default_factory=list)
    max_tokens: int = 4096


@dataclass
class TaskSpec:
    id: str
    run_id: str
    title: str
    description: str
    agent_id: str
    priority: int
    status: TaskStatus
    input_data: dict[str, Any]
    expected_output: str | None
    acceptance_criteria: str | None
    depends_on: list[str] = field(default_factory=list)
    created_at: str = ""
    completed_at: str | None = None
    error: str | None = None
    output: str | None = None


@dataclass
class RunRecord:
    id: str
    title: str
    description: str | None
    status: TaskStatus
    team_template: str | None
    created_at: str
    completed_at: str | None
    final_output: str | None


@dataclass
class RunArtifact:
    id: str
    run_id: str
    task_id: str | None
    agent_id: str | None
    name: str
    file_path: str
    mime_type: str | None
    created_at: str


@dataclass
class AgentMessage:
    id: str
    run_id: str
    task_id: str | None
    sender_id: str
    recipient_id: str | None
    msg_type: MessageType
    content: str
    artifact_ids: list[str] = field(default_factory=list)
    timestamp: str = ""
