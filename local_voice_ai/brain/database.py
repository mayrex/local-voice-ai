"""SQLite database management for Personal Brain.

Schema is versioned; migrations are applied automatically on first use.
Database location: JARVIS_BRAIN_DIR/brain.db (default: ~/.jarvis/brain.db).
"""
from __future__ import annotations

import logging
import os
import sqlite3
from pathlib import Path

logger = logging.getLogger("brain.database")

_SCHEMA_VERSION = 2

_SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    color TEXT NOT NULL DEFAULT '#4F7FFF',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    source TEXT,
    source_type TEXT NOT NULL DEFAULT 'manual',
    reliability REAL NOT NULL DEFAULT 1.0,
    verified INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    embedding BLOB,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(category);
CREATE INDEX IF NOT EXISTS idx_memories_status ON memories(status);
CREATE INDEX IF NOT EXISTS idx_memories_project ON memories(project_id);
CREATE INDEX IF NOT EXISTS idx_memories_created ON memories(created_at DESC);

CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
    id UNINDEXED,
    title,
    content,
    tags,
    content=memories,
    content_rowid=rowid
);

CREATE TABLE IF NOT EXISTS memory_versions (
    id TEXT PRIMARY KEY,
    memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    changed_at TEXT NOT NULL,
    change_reason TEXT
);

CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    import_date TEXT NOT NULL,
    last_modified TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    chunk_count INTEGER NOT NULL DEFAULT 0,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_import ON documents(import_date DESC);

CREATE TABLE IF NOT EXISTS document_chunks (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    page_number INTEGER,
    section TEXT,
    embedding BLOB
);

CREATE INDEX IF NOT EXISTS idx_chunks_document ON document_chunks(document_id);

CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
    id UNINDEXED,
    document_id UNINDEXED,
    content,
    content=document_chunks,
    content_rowid=rowid
);

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    title TEXT,
    summary TEXT,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    message_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_conversations_started ON conversations(started_at DESC);

CREATE TABLE IF NOT EXISTS extracted_sessions (
    id TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    tools_used TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp DESC);

CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
    id UNINDEXED,
    conversation_id UNINDEXED,
    content,
    content=messages,
    content_rowid=rowid
);

CREATE TABLE IF NOT EXISTS graph_entities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT,
    source_id TEXT,
    confidence REAL NOT NULL DEFAULT 1.0,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entities_name ON graph_entities(name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_entities_type ON graph_entities(type);

CREATE TABLE IF NOT EXISTS graph_relationships (
    id TEXT PRIMARY KEY,
    from_entity_id TEXT NOT NULL REFERENCES graph_entities(id) ON DELETE CASCADE,
    to_entity_id TEXT NOT NULL REFERENCES graph_entities(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 1.0,
    source TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rel_from ON graph_relationships(from_entity_id);
CREATE INDEX IF NOT EXISTS idx_rel_to ON graph_relationships(to_entity_id);

CREATE TABLE IF NOT EXISTS activity_log (
    id TEXT PRIMARY KEY,
    action_type TEXT NOT NULL,
    entity_type TEXT,
    entity_id TEXT,
    description TEXT NOT NULL,
    metadata TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at DESC);
"""


# The FTS tables hold no text of their own: they point at the real rows by rowid. Triggers keep the
# two in step on every insert, edit and delete, cascades included.
_FTS_TABLES = {
    "memories": ("id", "title", "content", "tags"),
    "document_chunks": ("id", "document_id", "content"),
    "messages": ("id", "conversation_id", "content"),
}


def _fts_triggers_sql() -> str:
    sql = []
    for table, cols in _FTS_TABLES.items():
        fts, names = f"{table}_fts", ", ".join(cols)
        new, old = (", ".join(f"{row}.{c}" for c in cols) for row in ("new", "old"))
        add = f"INSERT INTO {fts}(rowid, {names}) VALUES (new.rowid, {new});"
        drop = f"INSERT INTO {fts}({fts}, rowid, {names}) VALUES ('delete', old.rowid, {old});"
        on = f"CREATE TRIGGER IF NOT EXISTS {fts}"
        sql += [
            f"{on}_insert AFTER INSERT ON {table} BEGIN {add} END;",
            f"{on}_delete AFTER DELETE ON {table} BEGIN {drop} END;",
            f"{on}_update AFTER UPDATE OF {names} ON {table} BEGIN {drop} {add} END;",
        ]
    return "\n".join(sql)


def _get_brain_dir() -> Path:
    brain_dir = os.getenv("JARVIS_BRAIN_DIR", str(Path.home() / ".jarvis"))
    path = Path(brain_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def get_db_path() -> str:
    return str(_get_brain_dir() / "brain.db")


def get_connection() -> sqlite3.Connection:
    """Return a SQLite connection with row factory and WAL mode."""
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def _needs_init(conn: sqlite3.Connection) -> bool:
    cur = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_version'"
    )
    return cur.fetchone() is None


def init_database() -> None:
    """Create schema and run migrations. Safe to call multiple times."""
    conn = get_connection()
    try:
        if _needs_init(conn):
            logger.info("initializing Personal Brain database at %s", get_db_path())
            conn.executescript(_SCHEMA_SQL + _fts_triggers_sql())
            conn.execute("INSERT INTO schema_version VALUES (?)", (_SCHEMA_VERSION,))
            conn.commit()
            logger.info("Personal Brain database initialized (schema v%d)", _SCHEMA_VERSION)
        else:
            row = conn.execute("SELECT version FROM schema_version").fetchone()
            current = row["version"] if row else 0
            if current < _SCHEMA_VERSION:
                logger.info("migrating brain db v%d → v%d", current, _SCHEMA_VERSION)
                # ADD ALTER TABLE / CREATE TABLE statements here before bumping _SCHEMA_VERSION
                if current < 2:
                    # v1 wrote the search index with rowids of its own, so results pointed at the
                    # wrong rows after an edit or a delete: rebuild it from the real rows.
                    conn.executescript(
                        _fts_triggers_sql()
                        + "".join(
                            f"INSERT INTO {t}_fts({t}_fts) VALUES ('rebuild');" for t in _FTS_TABLES
                        )
                    )
                conn.execute("UPDATE schema_version SET version=?", (_SCHEMA_VERSION,))
                conn.commit()
        # Prune old activity log entries to keep the DB size bounded (shortcut: 90-day window, adjust if needed)
        conn.execute("DELETE FROM activity_log WHERE created_at < date('now', '-90 days')")
        conn.commit()
    finally:
        conn.close()
