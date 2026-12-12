"""Scrapbook backend — SQLite schema, CRUD API, photo upload, admin auth.

Endpoints (all prefixed /api/scrapbook):
  GET  /api/scrapbook              → list (id, title, date, weight, has_photo)
  GET  /api/scrapbook/{id}         → full ScrapbookEntry
  GET  /api/scrapbook/{id}/photo   → FileResponse JPEG
  POST /api/scrapbook              → create entry (admin only)
  DELETE /api/scrapbook/{id}       → 204 (admin only)
  POST /api/scrapbook/{id}/photo   → upload/replace photo (admin only)

Admin auth: X-Admin-Key header vs SCRAPBOOK_ADMIN_KEY env var.
"""

from __future__ import annotations

import os
import secrets
import sqlite3
import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response

# ---------------------------------------------------------------------------
# DB helpers (reads env fresh each call — safe for tests using monkeypatch)
# ---------------------------------------------------------------------------


def _get_brain_dir() -> Path:
    brain_dir = os.getenv("JARVIS_BRAIN_DIR", str(Path.home() / ".jarvis"))
    path = Path(brain_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _get_db_path() -> str:
    return str(_get_brain_dir() / "brain.db")


def _get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(_get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


# ---------------------------------------------------------------------------
# Photo storage
# ---------------------------------------------------------------------------


def _photo_dir() -> Path:
    d = Path.home() / ".jarvis" / "scrapbook"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _photo_path(entry_id: str) -> Path:
    return _photo_dir() / f"{entry_id}.jpg"


# ---------------------------------------------------------------------------
# Schema init
# ---------------------------------------------------------------------------

_SCRAPBOOK_SCHEMA = """
CREATE TABLE IF NOT EXISTS scrapbook_memories (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT DEFAULT '',
  photo_path TEXT,
  date       TEXT,
  weight     INTEGER DEFAULT 3,
  created_at TEXT NOT NULL
);
"""


def init_scrapbook_schema() -> None:
    """Create scrapbook table in brain.db. Safe to call multiple times."""
    conn = _get_connection()
    try:
        conn.executescript(_SCRAPBOOK_SCHEMA)
        conn.commit()
    finally:
        conn.close()


# Run at module import time so the table exists before the first request.
init_scrapbook_schema()


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------


@dataclass
class ScrapbookEntry:
    id: str
    title: str
    body: str
    photo_path: str | None
    date: str | None
    weight: int
    created_at: str
    has_photo: bool


def _row_to_entry(row: sqlite3.Row) -> ScrapbookEntry:
    return ScrapbookEntry(
        id=row["id"],
        title=row["title"],
        body=row["body"] or "",
        photo_path=row["photo_path"],
        date=row["date"],
        weight=row["weight"],
        created_at=row["created_at"],
        has_photo=row["photo_path"] is not None,
    )


# ---------------------------------------------------------------------------
# Admin auth
# ---------------------------------------------------------------------------


def _require_admin(x_admin_key: str | None) -> None:
    """Raise HTTP 403 if admin key is missing or wrong."""
    expected = os.getenv("SCRAPBOOK_ADMIN_KEY", "")
    if not expected:
        # No key configured — reject all admin requests
        raise HTTPException(status_code=403, detail="Admin not configured")
    if x_admin_key is None or not secrets.compare_digest(x_admin_key, expected):
        raise HTTPException(status_code=403, detail="Invalid admin key")


# ---------------------------------------------------------------------------
# CRUD helpers (sync, called directly from tests too)
# ---------------------------------------------------------------------------


def create_entry(
    title: str,
    body: str = "",
    date: str | None = None,
    weight: int = 3,
) -> ScrapbookEntry:
    entry_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        conn.execute(
            "INSERT INTO scrapbook_memories (id, title, body, photo_path, date, weight, created_at)"
            " VALUES (?, ?, ?, NULL, ?, ?, ?)",
            (entry_id, title, body, date, weight, created_at),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM scrapbook_memories WHERE id=?", (entry_id,)
        ).fetchone()
        return _row_to_entry(row)
    finally:
        conn.close()


def list_entries() -> list[ScrapbookEntry]:
    conn = _get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM scrapbook_memories ORDER BY created_at DESC"
        ).fetchall()
        return [_row_to_entry(r) for r in rows]
    finally:
        conn.close()


def get_entry(entry_id: str) -> ScrapbookEntry | None:
    conn = _get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM scrapbook_memories WHERE id=?", (entry_id,)
        ).fetchone()
        return _row_to_entry(row) if row else None
    finally:
        conn.close()


def delete_entry(entry_id: str) -> bool:
    conn = _get_connection()
    try:
        cur = conn.execute(
            "DELETE FROM scrapbook_memories WHERE id=?", (entry_id,)
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def set_photo_path(entry_id: str, path: str) -> None:
    conn = _get_connection()
    try:
        conn.execute(
            "UPDATE scrapbook_memories SET photo_path=? WHERE id=?", (path, entry_id)
        )
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# FastAPI router
# ---------------------------------------------------------------------------

scrapbook_router = APIRouter(prefix="/api/scrapbook", tags=["scrapbook"])


def _entry_to_list_dict(e: ScrapbookEntry) -> dict[str, Any]:
    """Lightweight dict for the list endpoint (no body for performance)."""
    return {
        "id": e.id,
        "title": e.title,
        "date": e.date,
        "weight": e.weight,
        "has_photo": e.has_photo,
    }


@scrapbook_router.get("")
def api_list_entries() -> list[dict[str, Any]]:
    return [_entry_to_list_dict(e) for e in list_entries()]


@scrapbook_router.get("/{entry_id}/photo")
def api_get_photo(entry_id: str) -> FileResponse:
    entry = get_entry(entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")
    path = _photo_path(entry_id)
    if entry.photo_path is None or not path.exists():
        raise HTTPException(status_code=404, detail="No photo")
    return FileResponse(str(path), media_type="image/jpeg")


@scrapbook_router.get("/{entry_id}")
def api_get_entry(entry_id: str) -> dict[str, Any]:
    entry = get_entry(entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")
    return asdict(entry)


@scrapbook_router.post("")
def api_create_entry(
    payload: dict[str, Any],
    x_admin_key: str | None = Header(default=None),
) -> dict[str, Any]:
    _require_admin(x_admin_key)
    title = payload.get("title", "")
    if not title:
        raise HTTPException(status_code=422, detail="title is required")
    entry = create_entry(
        title=title,
        body=payload.get("body", ""),
        date=payload.get("date"),
        weight=int(payload.get("weight", 3)),
    )
    return asdict(entry)


@scrapbook_router.delete("/{entry_id}", status_code=204)
def api_delete_entry(
    entry_id: str,
    x_admin_key: str | None = Header(default=None),
) -> Response:
    _require_admin(x_admin_key)
    deleted = delete_entry(entry_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Entry not found")
    # Also remove photo file if it exists
    p = _photo_path(entry_id)
    if p.exists():
        p.unlink()
    return Response(status_code=204)


@scrapbook_router.post("/{entry_id}/photo")
async def api_upload_photo(
    entry_id: str,
    file: UploadFile,
    x_admin_key: str | None = Header(default=None),
) -> dict[str, Any]:
    _require_admin(x_admin_key)
    entry = get_entry(entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")
    if not (file.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are accepted")

    _MAX_PHOTO_BYTES = 20 * 1024 * 1024  # 20 MB
    data = await file.read(_MAX_PHOTO_BYTES + 1)
    if len(data) > _MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 20 MB)")
    try:
        from PIL import Image  # type: ignore

        img = Image.open(BytesIO(data))
        img.thumbnail((1920, 1920))
        path = _photo_path(entry_id)
        img.save(str(path), "JPEG", quality=85)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Image processing failed: {exc}") from exc

    set_photo_path(entry_id, str(path))
    return {"ok": True, "photo_path": str(path)}
