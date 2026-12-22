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


def test_memories_search_filters_title_content_and_tags(tmp_path, monkeypatch):
    import asyncio

    monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
    from local_voice_ai.brain import memory
    from local_voice_ai.brain.database import init_database
    from local_voice_ai.brain.models import MemoryCreate

    init_database()

    async def run() -> None:
        await memory.create_memory(MemoryCreate(title="Pizza 100%", content="cena", tags=["cibo"]))
        await memory.create_memory(MemoryCreate(title="Mare", content="vacanza", tags=[]))
        for query, expected in (("PIZZA", 1), ("vacanza", 1), ("cibo", 1), ("%", 1), ("zzz", 0)):
            items, total = await memory.list_memories(search=query)
            assert (len(items), total) == (expected, expected), query

    asyncio.run(run())
