"""Tests for pending memory review API endpoints."""
import pytest
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    with patch("local_voice_ai.api_brain.get_brain_system"):
        from local_voice_ai.api_brain import router
        from fastapi import FastAPI
        app = FastAPI()
        app.include_router(router)
        return TestClient(app)


def test_pending_count_empty(client):
    with patch("local_voice_ai.api_brain._memory") as m:
        m.list_memories = AsyncMock(return_value=([], 0))
        resp = client.get("/api/brain/memories/pending/count")
    assert resp.status_code == 200
    assert resp.json() == {"count": 0}


def test_pending_list_empty(client):
    with patch("local_voice_ai.api_brain._memory") as m:
        m.list_memories = AsyncMock(return_value=([], 0))
        resp = client.get("/api/brain/memories/pending")
    assert resp.status_code == 200
    assert resp.json() == []
