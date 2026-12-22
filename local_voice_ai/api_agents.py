"""FastAPI routers for Jarvis multi-agent ecosystem and Google Calendar.

Provides:
- ``agents_router``: REST + WebSocket endpoints for agents, runs, messages, artifacts.
- ``calendar_router``: CRUD endpoints for Google Calendar events.
"""
from __future__ import annotations

import asyncio
import dataclasses
import json
import logging
from typing import Any

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# WebSocket broadcast
# ---------------------------------------------------------------------------

_ws_clients: set[WebSocket] = set()


async def broadcast(event: dict[str, Any]) -> None:
    """Send *event* as JSON to all connected WebSocket clients (best-effort)."""
    dead: set[WebSocket] = set()
    for ws in list(_ws_clients):
        try:
            await ws.send_json(event)
        except Exception:
            dead.add(ws)
    _ws_clients.difference_update(dead)


# ---------------------------------------------------------------------------
# DB helpers (synchronous, called via asyncio.to_thread)
# ---------------------------------------------------------------------------


def _list_runs_sync() -> list[dict[str, Any]]:
    from local_voice_ai.brain.database import get_connection

    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        rows = conn.execute(
            "SELECT id, title, description, status, team_template, "
            "created_at, completed_at, final_output, "
            "(SELECT group_concat(DISTINCT agent_id) FROM run_tasks t WHERE t.run_id = r.id) "
            "AS agent_ids FROM agent_runs r ORDER BY created_at DESC"
        ).fetchall()
    finally:
        conn.close()

    return [
        {
            "id": row["id"],
            "title": row["title"],
            "description": row["description"],
            "status": row["status"],
            "team_template": row["team_template"],
            "created_at": row["created_at"],
            "completed_at": row["completed_at"],
            "final_output": row["final_output"],
            "agent_ids": row["agent_ids"].split(",") if row["agent_ids"] else [],
        }
        for row in rows
    ]


def _get_run_with_tasks_sync(run_id: str) -> dict[str, Any] | None:
    from local_voice_ai.brain.database import get_connection

    conn = get_connection()
    conn.execute("PRAGMA foreign_keys=OFF")
    try:
        run_row = conn.execute(
            "SELECT id, title, description, status, team_template, "
            "created_at, completed_at, final_output FROM agent_runs WHERE id = ?",
            (run_id,),
        ).fetchone()
        if run_row is None:
            return None
        task_rows = conn.execute(
            "SELECT id, run_id, title, description, agent_id, priority, status, "
            "input_data, expected_output, acceptance_criteria, depends_on, "
            "created_at, completed_at, error, output FROM run_tasks WHERE run_id = ? ORDER BY priority DESC, created_at",
            (run_id,),
        ).fetchall()
    finally:
        conn.close()

    tasks = []
    for t in task_rows:
        try:
            input_data = json.loads(t["input_data"]) if t["input_data"] else {}
        except (ValueError, TypeError):
            input_data = {}
        try:
            depends_on = json.loads(t["depends_on"]) if t["depends_on"] else []
        except (ValueError, TypeError):
            depends_on = []
        tasks.append(
            {
                "id": t["id"],
                "run_id": t["run_id"],
                "title": t["title"],
                "description": t["description"],
                "agent_id": t["agent_id"],
                "priority": t["priority"],
                "status": t["status"],
                "input_data": input_data,
                "expected_output": t["expected_output"],
                "acceptance_criteria": t["acceptance_criteria"],
                "depends_on": depends_on,
                "created_at": t["created_at"],
                "completed_at": t["completed_at"],
                "error": t["error"],
                "output": t["output"],
            }
        )

    return {
        "id": run_row["id"],
        "title": run_row["title"],
        "description": run_row["description"],
        "status": run_row["status"],
        "team_template": run_row["team_template"],
        "created_at": run_row["created_at"],
        "completed_at": run_row["completed_at"],
        "final_output": run_row["final_output"],
        "tasks": tasks,
    }


# ---------------------------------------------------------------------------
# Agents router
# ---------------------------------------------------------------------------

agents_router = APIRouter(prefix="/api")


@agents_router.get("/agents")
async def list_agents() -> JSONResponse:
    """Return all registered AgentDef objects."""
    from local_voice_ai.agents.registry import get_registry

    registry = get_registry()
    agents = registry.list_all()
    return JSONResponse([dataclasses.asdict(a) for a in agents])


@agents_router.post("/agents")
async def create_agent(request: Request) -> JSONResponse:
    """Create a custom agent and persist it to brain.db."""
    from local_voice_ai.agents.models import AgentDef
    from local_voice_ai.agents.registry import get_registry
    from local_voice_ai.agents.database import init_agents_schema

    await asyncio.to_thread(init_agents_schema)

    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from exc

    required = {"id", "name", "role", "description", "system_prompt", "provider", "model"}
    missing = required - body.keys()
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing fields: {sorted(missing)}")

    agent = AgentDef(
        id=body["id"],
        name=body["name"],
        role=body["role"],
        description=body["description"],
        system_prompt=body["system_prompt"],
        provider=body["provider"],
        model=body["model"],
        tool_names=body.get("tool_names", []),
        max_tokens=body.get("max_tokens", 4096),
    )

    registry = get_registry()
    registry.register(agent)
    await registry.save_to_db(agent)

    await broadcast({"event": "agent_created", "agent_id": agent.id})
    return JSONResponse(dataclasses.asdict(agent), status_code=201)


@agents_router.get("/agents/{agent_id}")
async def get_agent(agent_id: str) -> JSONResponse:
    """Return a single AgentDef by id."""
    from local_voice_ai.agents.registry import get_registry

    registry = get_registry()
    try:
        agent = registry.get(agent_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found")
    return JSONResponse(dataclasses.asdict(agent))


@agents_router.patch("/agents/{agent_id}")
async def patch_agent(agent_id: str, request: Request) -> JSONResponse:
    """Update agent fields in-memory (no DB write)."""
    from local_voice_ai.agents.registry import get_registry

    registry = get_registry()
    try:
        agent = registry.get(agent_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found")

    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from exc

    # Apply allowed field updates
    allowed = {"name", "role", "description", "system_prompt", "provider", "model", "tool_names", "max_tokens", "enabled"}
    if "enabled" in body and not isinstance(body["enabled"], bool):
        raise HTTPException(status_code=422, detail="enabled must be true or false")
    for field, value in body.items():
        if field in allowed:
            object.__setattr__(agent, field, value)

    return JSONResponse(dataclasses.asdict(agent))


# ---------------------------------------------------------------------------
# Runs endpoints
# ---------------------------------------------------------------------------


@agents_router.get("/runs")
async def list_runs() -> JSONResponse:
    """List all agent runs from brain.db."""
    from local_voice_ai.agents.database import init_agents_schema

    await asyncio.to_thread(init_agents_schema)
    runs = await asyncio.to_thread(_list_runs_sync)
    return JSONResponse(runs)


@agents_router.post("/runs")
async def create_run(request: Request) -> JSONResponse:
    """Start a new agent run. Returns {run_id} immediately; execution is async."""
    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from exc

    title = body.get("title", "Untitled Run")
    # user_request is the explicit instruction for the planner; fall back to description
    user_request = body.get("user_request", "")
    description = user_request or body.get("description", "")
    team_template = body.get("team_template")

    # We need a Config to build the manager — read it from app state if available,
    # otherwise create a minimal one.
    cfg = getattr(request.app.state, "cfg", None)
    if cfg is None:
        # Build a minimal config that satisfies JarvisManager needs
        from local_voice_ai.config import Config

        cfg = Config.__new__(Config)
        cfg.openrouter_api_key = ""
        cfg.jarvis_max_agents = 2

    from local_voice_ai.agents.orchestrator import get_manager

    manager = get_manager(cfg)
    run_id = await manager.start_run(title, description, team_template)

    # Non-blocking background execution
    manager._launch_run(run_id)

    await broadcast({"event": "run_started", "run_id": run_id, "title": title})
    return JSONResponse({"run_id": run_id}, status_code=201)


@agents_router.get("/runs/{run_id}")
async def get_run(run_id: str) -> JSONResponse:
    """Return a run record combined with its tasks."""
    from local_voice_ai.agents.database import init_agents_schema

    await asyncio.to_thread(init_agents_schema)
    result = await asyncio.to_thread(_get_run_with_tasks_sync, run_id)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found")
    return JSONResponse(result)


@agents_router.delete("/runs/{run_id}")
async def cancel_run(run_id: str, request: Request) -> JSONResponse:
    """Cancel an agent run."""
    cfg = getattr(request.app.state, "cfg", None)
    if cfg is None:
        from local_voice_ai.config import Config

        cfg = Config.__new__(Config)
        cfg.openrouter_api_key = ""
        cfg.jarvis_max_agents = 2

    from local_voice_ai.agents.orchestrator import get_manager

    manager = get_manager(cfg)
    await manager.cancel_run(run_id)
    await broadcast({"event": "run_cancelled", "run_id": run_id})
    return JSONResponse({"status": "cancelled", "run_id": run_id})


@agents_router.get("/runs/{run_id}/messages")
async def list_run_messages(run_id: str) -> JSONResponse:
    """Return all messages for a run."""
    from local_voice_ai.agents.messaging import MessageBus

    bus = MessageBus(run_id=run_id)
    messages = await bus.get_history(run_id)
    return JSONResponse([dataclasses.asdict(m) for m in messages])


@agents_router.get("/runs/{run_id}/artifacts")
async def list_run_artifacts(run_id: str) -> JSONResponse:
    """Return all artifacts for a run."""
    from pathlib import Path
    from local_voice_ai.agents.workspace import SharedWorkspace

    workspace_dir = Path.home() / ".jarvis" / "workspaces" / run_id
    workspace = SharedWorkspace(run_id=run_id, base_dir=workspace_dir)
    artifacts = await workspace.list_artifacts()
    return JSONResponse([dataclasses.asdict(a) for a in artifacts])


# ---------------------------------------------------------------------------
# WebSocket endpoint (separate router — no prefix so it mounts at /ws/agents)
# ---------------------------------------------------------------------------

ws_router = APIRouter()


@ws_router.websocket("/ws/agents")
async def ws_agents(websocket: WebSocket) -> None:
    """WebSocket endpoint for real-time agent run/task status events."""
    await websocket.accept()
    _ws_clients.add(websocket)
    try:
        while True:
            # Keep the connection alive; clients can send pings if needed
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        _ws_clients.discard(websocket)


# ---------------------------------------------------------------------------
# Calendar router
# ---------------------------------------------------------------------------

calendar_router = APIRouter(prefix="/api/calendar")


def _flat_event(event: dict[str, Any]) -> dict[str, Any]:
    """Google event resource -> the shape the calendar page reads (start/end as strings)."""

    def when(key: str) -> str:
        value = event.get(key) or {}
        return value.get("dateTime") or value.get("date") or ""

    return {
        "id": event.get("id", ""),
        "summary": event.get("summary") or "(Senza titolo)",
        "description": event.get("description", ""),
        "location": event.get("location", ""),
        "start": when("start"),
        "end": when("end"),
    }


@calendar_router.get("/auth")
async def calendar_auth() -> JSONResponse:
    """Check calendar auth status. Returns {status: 'ok'} or {status: 'pending'}."""
    from local_voice_ai.agents.calendar import get_calendar_service, CalendarError

    try:
        await asyncio.to_thread(get_calendar_service)
        return JSONResponse({"status": "ok"})
    except CalendarError as exc:
        return JSONResponse({"status": "pending", "detail": str(exc)})
    except Exception as exc:
        return JSONResponse({"status": "pending", "detail": str(exc)})


@calendar_router.get("/events")
async def list_calendar_events(
    time_min: str | None = None,
    time_max: str | None = None,
    max_results: int = 10,
) -> JSONResponse:
    """List calendar events."""
    from local_voice_ai.agents.calendar import list_events, CalendarError

    try:
        events = await list_events(
            time_min=time_min,
            time_max=time_max,
            max_results=max_results,
        )
        return JSONResponse([_flat_event(e) for e in events])
    except CalendarError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@calendar_router.post("/events")
async def create_calendar_event(request: Request) -> JSONResponse:
    """Create a calendar event."""
    from local_voice_ai.agents.calendar import create_event, CalendarError

    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from exc

    required = {"summary", "start", "end"}
    missing = required - body.keys()
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing fields: {sorted(missing)}")

    try:
        event = await create_event(
            summary=body["summary"],
            start=body["start"],
            end=body["end"],
            description=body.get("description", ""),
            location=body.get("location", ""),
            attendees=body.get("attendees"),
            calendar_id=body.get("calendar_id", "primary"),
        )
        return JSONResponse(event, status_code=201)
    except CalendarError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@calendar_router.patch("/events/{event_id}")
async def update_calendar_event(event_id: str, request: Request) -> JSONResponse:
    """Patch a calendar event."""
    from local_voice_ai.agents.calendar import update_event, CalendarError

    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from exc

    calendar_id = body.pop("calendar_id", "primary")

    try:
        event = await update_event(event_id=event_id, calendar_id=calendar_id, **body)
        return JSONResponse(event)
    except CalendarError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@calendar_router.delete("/events/{event_id}")
async def delete_calendar_event(event_id: str, calendar_id: str = "primary") -> JSONResponse:
    """Delete a calendar event."""
    from local_voice_ai.agents.calendar import delete_event, CalendarError

    try:
        await delete_event(event_id=event_id, calendar_id=calendar_id)
        return JSONResponse({"status": "deleted", "event_id": event_id})
    except CalendarError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
