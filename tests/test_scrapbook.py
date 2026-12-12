"""Tests for Scrapbook backend: schema, CRUD, photo, admin auth."""

from __future__ import annotations

import importlib
import sys

import pytest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _reload_scrapbook():
    """Force re-import of api_scrapbook so env changes take effect."""
    mod_name = "local_voice_ai.api_scrapbook"
    if mod_name in sys.modules:
        del sys.modules[mod_name]
    return importlib.import_module(mod_name)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


def test_init_scrapbook_schema_idempotent(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.api_scrapbook import init_scrapbook_schema

    init_scrapbook_schema()
    init_scrapbook_schema()  # second call must not raise


def test_scrapbook_crud(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "testkey")
    mod = _reload_scrapbook()
    create_entry = mod.create_entry
    list_entries = mod.list_entries
    delete_entry = mod.delete_entry

    entry = create_entry(title="Test", body="Ciao", date="2024-06-01", weight=3)
    assert entry.title == "Test"
    assert entry.body == "Ciao"
    assert entry.date == "2024-06-01"
    assert entry.weight == 3
    assert entry.has_photo is False

    entries = list_entries()
    assert len(entries) == 1
    assert entries[0].id == entry.id

    delete_entry(entry.id)
    assert list_entries() == []


def test_admin_auth_required(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "secret")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    # No key → 403
    r = client.post("/api/scrapbook", json={"title": "T", "body": "", "date": None, "weight": 3})
    assert r.status_code == 403


def test_admin_auth_wrong_key(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "correct")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.post(
        "/api/scrapbook",
        json={"title": "T", "body": "", "date": None, "weight": 3},
        headers={"X-Admin-Key": "wrong"},
    )
    assert r.status_code == 403


def test_admin_auth_correct_key(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "mykey")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.post(
        "/api/scrapbook",
        json={"title": "Hello", "body": "World", "date": "2024-01-01", "weight": 5},
        headers={"X-Admin-Key": "mykey"},
    )
    assert r.status_code == 200
    data = r.json()
    assert data["title"] == "Hello"
    assert data["has_photo"] is False


def test_admin_no_env_var_rejects(tmp_path, monkeypatch):
    """When SCRAPBOOK_ADMIN_KEY is not set, all admin ops must 403."""
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.delenv("SCRAPBOOK_ADMIN_KEY", raising=False)
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.post(
        "/api/scrapbook",
        json={"title": "T", "body": "", "date": None, "weight": 3},
        headers={"X-Admin-Key": "anything"},
    )
    assert r.status_code == 403


def test_list_entries_empty(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.get("/api/scrapbook")
    assert r.status_code == 200
    assert r.json() == []


def test_get_entry_not_found(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.get("/api/scrapbook/nonexistent-id")
    assert r.status_code == 404


def test_get_photo_no_photo(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "k")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    # Create entry
    r = client.post(
        "/api/scrapbook",
        json={"title": "NoPic", "body": "", "date": None, "weight": 3},
        headers={"X-Admin-Key": "k"},
    )
    assert r.status_code == 200
    entry_id = r.json()["id"]

    # Photo endpoint → 404
    r = client.get(f"/api/scrapbook/{entry_id}/photo")
    assert r.status_code == 404


def test_delete_entry(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "k")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    # Create
    r = client.post(
        "/api/scrapbook",
        json={"title": "ToDelete", "body": "", "date": None, "weight": 3},
        headers={"X-Admin-Key": "k"},
    )
    entry_id = r.json()["id"]

    # Delete
    r = client.delete(f"/api/scrapbook/{entry_id}", headers={"X-Admin-Key": "k"})
    assert r.status_code == 204

    # Confirm gone
    r = client.get(f"/api/scrapbook/{entry_id}")
    assert r.status_code == 404


def test_delete_nonexistent(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "k")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.delete("/api/scrapbook/no-such-id", headers={"X-Admin-Key": "k"})
    assert r.status_code == 404


def test_list_includes_created_entries(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "k")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    client.post(
        "/api/scrapbook",
        json={"title": "One", "body": "", "date": None, "weight": 3},
        headers={"X-Admin-Key": "k"},
    )
    client.post(
        "/api/scrapbook",
        json={"title": "Two", "body": "", "date": None, "weight": 4},
        headers={"X-Admin-Key": "k"},
    )

    r = client.get("/api/scrapbook")
    assert r.status_code == 200
    items = r.json()
    assert len(items) == 2
    # List items do NOT include body
    assert "body" not in items[0]
    titles = {i["title"] for i in items}
    assert titles == {"One", "Two"}


def test_get_full_entry_includes_body(tmp_path, monkeypatch):
    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "k")
    mod = _reload_scrapbook()

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(mod.scrapbook_router)
    client = TestClient(app)

    r = client.post(
        "/api/scrapbook",
        json={"title": "Full", "body": "My full body", "date": "2024-05-01", "weight": 2},
        headers={"X-Admin-Key": "k"},
    )
    entry_id = r.json()["id"]

    r = client.get(f"/api/scrapbook/{entry_id}")
    assert r.status_code == 200
    data = r.json()
    assert data["body"] == "My full body"
    assert data["date"] == "2024-05-01"
    assert data["weight"] == 2
