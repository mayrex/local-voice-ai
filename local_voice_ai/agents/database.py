"""Database schema and initialization for the Jarvis multi-agent ecosystem.

Creates agent tables in the existing brain.db file without modifying the
brain schema version tracking.
"""
from __future__ import annotations

from local_voice_ai.brain.database import get_connection, get_db_path

_AGENTS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS agent_defs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    description TEXT,
    system_prompt TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'openrouter',
    model TEXT NOT NULL DEFAULT 'deepseek/deepseek-chat:free',
    tool_names TEXT NOT NULL DEFAULT '[]',
    max_tokens INTEGER NOT NULL DEFAULT 4096,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_runs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    team_template TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT,
    final_output TEXT
);

CREATE TABLE IF NOT EXISTS run_tasks (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    input_data TEXT NOT NULL DEFAULT '{}',
    expected_output TEXT,
    acceptance_criteria TEXT,
    depends_on TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    completed_at TEXT,
    error TEXT,
    output TEXT
);

CREATE INDEX IF NOT EXISTS idx_run_tasks_run ON run_tasks(run_id);
CREATE INDEX IF NOT EXISTS idx_run_tasks_status ON run_tasks(status);

CREATE TABLE IF NOT EXISTS run_messages (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    task_id TEXT,
    sender_id TEXT NOT NULL,
    recipient_id TEXT,
    msg_type TEXT NOT NULL,
    content TEXT NOT NULL,
    artifact_ids TEXT NOT NULL DEFAULT '[]',
    timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_run_messages_run ON run_messages(run_id);

CREATE TABLE IF NOT EXISTS run_artifacts (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    task_id TEXT,
    agent_id TEXT,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    mime_type TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_artifacts_run ON run_artifacts(run_id);
"""


def get_agents_db_path() -> str:
    """Return the path to the shared brain.db used by agents."""
    return get_db_path()


def init_agents_schema() -> None:
    """Create agent tables in brain.db. Safe to call multiple times (idempotent)."""
    conn = get_connection()
    try:
        conn.executescript(_AGENTS_SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()
