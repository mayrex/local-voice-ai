"""Project CRUD operations for Personal Brain."""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timezone

from .database import get_connection
from .exceptions import ProjectNotFoundError
from .models import Project, ProjectCreate, ProjectUpdate

logger = logging.getLogger("brain.projects")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_project(row) -> Project:
    return Project(
        id=row["id"],
        name=row["name"],
        description=row["description"],
        color=row["color"],
        created_at=datetime.fromisoformat(row["created_at"]),
        updated_at=datetime.fromisoformat(row["updated_at"]),
    )


def _create_project_sync(data: ProjectCreate) -> Project:
    proj_id = str(uuid.uuid4())
    now = _now_iso()
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO projects (id, name, description, color, created_at, updated_at) VALUES (?,?,?,?,?,?)",
            (proj_id, data.name, data.description, data.color, now, now),
        )
        conn.commit()
        return _row_to_project(conn.execute("SELECT * FROM projects WHERE id=?", (proj_id,)).fetchone())
    finally:
        conn.close()


def _list_projects_sync(limit: int = 100, offset: int = 0) -> tuple[list[Project], int]:
    conn = get_connection()
    try:
        total = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
        rows = conn.execute(
            "SELECT * FROM projects ORDER BY name ASC LIMIT ? OFFSET ?", (limit, offset)
        ).fetchall()
        return [_row_to_project(r) for r in rows], total
    finally:
        conn.close()


def _get_project_sync(project_id: str) -> Project:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone()
        if row is None:
            raise ProjectNotFoundError(project_id)
        return _row_to_project(row)
    finally:
        conn.close()


def _update_project_sync(project_id: str, updates: ProjectUpdate) -> Project:
    conn = get_connection()
    try:
        if not conn.execute("SELECT id FROM projects WHERE id=?", (project_id,)).fetchone():
            raise ProjectNotFoundError(project_id)
        fields = []
        vals: list = []
        if updates.name is not None:
            fields.append("name=?")
            vals.append(updates.name)
        if updates.description is not None:
            fields.append("description=?")
            vals.append(updates.description)
        if updates.color is not None:
            fields.append("color=?")
            vals.append(updates.color)
        if fields:
            fields.append("updated_at=?")
            vals.append(_now_iso())
            vals.append(project_id)
            conn.execute(f"UPDATE projects SET {', '.join(fields)} WHERE id=?", vals)
            conn.commit()
        return _row_to_project(conn.execute("SELECT * FROM projects WHERE id=?", (project_id,)).fetchone())
    finally:
        conn.close()


def _delete_project_sync(project_id: str) -> None:
    conn = get_connection()
    try:
        if not conn.execute("SELECT id FROM projects WHERE id=?", (project_id,)).fetchone():
            raise ProjectNotFoundError(project_id)
        conn.execute("DELETE FROM projects WHERE id=?", (project_id,))
        conn.commit()
    finally:
        conn.close()


async def create_project(data: ProjectCreate) -> Project:
    return await asyncio.to_thread(_create_project_sync, data)


async def list_projects(limit: int = 100, offset: int = 0) -> tuple[list[Project], int]:
    return await asyncio.to_thread(_list_projects_sync, limit, offset)


async def get_project(project_id: str) -> Project:
    return await asyncio.to_thread(_get_project_sync, project_id)


async def update_project(project_id: str, updates: ProjectUpdate) -> Project:
    return await asyncio.to_thread(_update_project_sync, project_id, updates)


async def delete_project(project_id: str) -> None:
    await asyncio.to_thread(_delete_project_sync, project_id)
