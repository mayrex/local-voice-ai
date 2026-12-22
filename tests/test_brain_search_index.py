"""The full-text index must follow every insert, edit and delete of the rows it points at."""

import pytest

from local_voice_ai.brain import database
from local_voice_ai.brain.search import _fts_memories_sync, _fts_messages_sync


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    database.init_database()
    conn = database.get_connection()
    yield conn
    conn.close()


def _add(conn, mem_id, title, content="testo"):
    conn.execute(
        "INSERT INTO memories(id,title,content,category,created_at,updated_at)"
        " VALUES (?,?,?,'semantic','2026','2026')",
        (mem_id, title, content),
    )
    conn.commit()


def _found(query):
    return {r["id"] for r in _fts_memories_sync(query, 10)}


def test_index_follows_edits_and_deletes(db):
    for i, word in enumerate(["mare", "montagna", "lago"]):
        _add(db, f"m{i}", word)
    db.execute("DELETE FROM memories WHERE id='m0'")
    db.execute("UPDATE memories SET title='collina' WHERE id='m1'")
    db.commit()
    _add(db, "m3", "fiume")

    assert _found("mare") == set()
    assert _found("montagna") == set()
    assert _found("collina") == {"m1"}
    assert _found("lago") == {"m2"}
    assert _found("fiume") == {"m3"}
    db.execute("INSERT INTO memories_fts(memories_fts, rank) VALUES ('integrity-check', 1)")


def test_deleting_a_conversation_clears_its_messages(db):
    db.execute("INSERT INTO conversations(id, started_at) VALUES ('c', '2026')")
    db.execute(
        "INSERT INTO messages(id,conversation_id,role,content,timestamp)"
        " VALUES ('x','c','user','ciao zanzibar','2026')"
    )
    db.commit()
    assert [r["id"] for r in _fts_messages_sync("zanzibar", 5)] == ["x"]
    db.execute("DELETE FROM conversations WHERE id='c'")
    db.commit()
    assert _fts_messages_sync("zanzibar", 5) == []
    db.execute("INSERT INTO messages_fts(messages_fts, rank) VALUES ('integrity-check', 1)")


def test_v1_database_is_repaired_once(db):
    # Back to how v1 left things: no triggers, index rows numbered on their own.
    for table in database._FTS_TABLES:
        for event in ("insert", "delete", "update"):
            db.execute(f"DROP TRIGGER {table}_fts_{event}")
    db.execute("UPDATE schema_version SET version=1")
    _add(db, "a", "mare")
    _add(db, "b", "montagna")
    db.execute("DELETE FROM memories WHERE id='a'")
    db.execute("INSERT INTO memories_fts(id,title,content,tags) VALUES ('b','montagna','','[]')")
    db.commit()
    assert _found("montagna") != {"b"}

    database.init_database()
    assert _found("montagna") == {"b"}
    assert _found("mare") == set()
    assert db.execute("SELECT version FROM schema_version").fetchone()[0] == 2
    _add(db, "c", "deserto")
    assert _found("deserto") == {"c"}
