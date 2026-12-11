"""Document import and processing pipeline for Personal Brain.

Supported formats:
  - PDF     (requires pymupdf: pip install pymupdf)
  - DOCX    (requires python-docx: pip install python-docx)
  - XLSX    (requires openpyxl: pip install openpyxl)
  - PPTX    (requires python-pptx: pip install python-pptx)
  - TXT / MD / HTML / CSV / JSON / code files (stdlib only)

Install the brain extra for all document parsers:
  uv sync --extra brain
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

from .database import get_connection
from .embeddings import embed_text, embedding_to_blob
from .exceptions import DocumentNotFoundError, DocumentParseError
from .models import Document, DocumentChunk, DocumentStatus

logger = logging.getLogger("brain.documents")

_CHUNK_SIZE = 800   # characters per chunk
_CHUNK_OVERLAP = 100  # character overlap between chunks


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------------------
# Text extractors
# ---------------------------------------------------------------------------


def _extract_txt(path: Path) -> list[tuple[str, int | None, str | None]]:
    """Return list of (content, page_number, section) tuples."""
    text = path.read_text(encoding="utf-8", errors="replace")
    return [(text, None, None)]


def _extract_pdf(path: Path) -> list[tuple[str, int | None, str | None]]:
    try:
        import fitz  # noqa: PLC0415 (pymupdf)
    except ImportError as exc:
        raise DocumentParseError(
            "pymupdf not installed; run: uv pip install pymupdf"
        ) from exc
    doc = fitz.open(str(path))
    pages = []
    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text")
        if text.strip():
            pages.append((text, page_num, None))
    return pages


def _extract_docx(path: Path) -> list[tuple[str, int | None, str | None]]:
    try:
        from docx import Document as DocxDoc  # noqa: PLC0415

        doc = DocxDoc(str(path))
        full_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        return [(full_text, None, None)]
    except ImportError as exc:
        raise DocumentParseError(
            "python-docx not installed; run: uv pip install python-docx"
        ) from exc


def _extract_xlsx(path: Path) -> list[tuple[str, int | None, str | None]]:
    try:
        import openpyxl  # noqa: PLC0415

        wb = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
        pages = []
        for sheet in wb.worksheets:
            rows = []
            for row in sheet.iter_rows(values_only=True):
                cells = [str(c) if c is not None else "" for c in row]
                if any(c.strip() for c in cells):
                    rows.append("\t".join(cells))
            if rows:
                pages.append(("\n".join(rows), None, sheet.title))
        return pages
    except ImportError as exc:
        raise DocumentParseError(
            "openpyxl not installed; run: uv pip install openpyxl"
        ) from exc


def _extract_pptx(path: Path) -> list[tuple[str, int | None, str | None]]:
    try:
        from pptx import Presentation  # noqa: PLC0415

        prs = Presentation(str(path))
        slides = []
        for i, slide in enumerate(prs.slides, start=1):
            texts = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    texts.append(shape.text_frame.text)
            combined = "\n".join(t for t in texts if t.strip())
            if combined.strip():
                slides.append((combined, i, None))
        return slides
    except ImportError as exc:
        raise DocumentParseError(
            "python-pptx not installed; run: uv pip install python-pptx"
        ) from exc


def _extract_csv(path: Path) -> list[tuple[str, int | None, str | None]]:
    import csv  # noqa: PLC0415

    with path.open(encoding="utf-8", errors="replace") as f:
        reader = csv.reader(f)
        rows = ["\t".join(row) for row in reader if any(c.strip() for c in row)]
    return [("\n".join(rows), None, None)]


_EXTRACTORS = {
    ".pdf": _extract_pdf,
    ".docx": _extract_docx,
    ".doc": _extract_docx,
    ".xlsx": _extract_xlsx,
    ".xls": _extract_xlsx,
    ".pptx": _extract_pptx,
    ".csv": _extract_csv,
    ".txt": _extract_txt,
    ".md": _extract_txt,
    ".markdown": _extract_txt,
    ".html": _extract_txt,
    ".htm": _extract_txt,
    ".json": _extract_txt,
    ".py": _extract_txt,
    ".js": _extract_txt,
    ".ts": _extract_txt,
    ".tsx": _extract_txt,
    ".jsx": _extract_txt,
    ".java": _extract_txt,
    ".c": _extract_txt,
    ".cpp": _extract_txt,
    ".cs": _extract_txt,
    ".go": _extract_txt,
    ".rs": _extract_txt,
    ".toml": _extract_txt,
    ".yaml": _extract_txt,
    ".yml": _extract_txt,
    ".cfg": _extract_txt,
    ".ini": _extract_txt,
    ".xml": _extract_txt,
}


def _chunk_text(text: str, chunk_size: int = _CHUNK_SIZE, overlap: int = _CHUNK_OVERLAP) -> list[str]:
    """Split text into overlapping chunks."""
    if not text.strip():
        return []
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end]
        if chunk.strip():
            chunks.append(chunk.strip())
        if end >= len(text):
            break
        start = end - overlap
    return chunks


# ---------------------------------------------------------------------------
# Sync DB helpers
# ---------------------------------------------------------------------------


def _register_document_sync(
    file_path: str,
    name: str,
    project_id: str | None,
) -> Document:
    path = Path(file_path)
    doc_id = str(uuid.uuid4())
    file_type = path.suffix.lower().lstrip(".")
    file_size = path.stat().st_size if path.exists() else 0
    now = _now_iso()
    last_mod = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).isoformat() if path.exists() else None

    conn = get_connection()
    try:
        conn.execute(
            """INSERT INTO documents
               (id, name, file_path, file_type, file_size, project_id, import_date, last_modified, status)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (doc_id, name, file_path, file_type, file_size, project_id, now, last_mod, DocumentStatus.PENDING.value),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone()
        return _doc_row_to_model(row)
    finally:
        conn.close()


def _save_chunks_sync(
    doc_id: str,
    chunks: list[tuple[str, int | None, str | None, list[float] | None]],
) -> None:
    """Save (content, page, section, embedding) tuples."""
    conn = get_connection()
    try:
        conn.execute("DELETE FROM document_chunks WHERE document_id=?", (doc_id,))
        for idx, (content, page, section, emb) in enumerate(chunks):
            chunk_id = str(uuid.uuid4())
            blob = embedding_to_blob(emb) if emb else None
            conn.execute(
                "INSERT INTO document_chunks (id, document_id, content, chunk_index, page_number, section, embedding) VALUES (?,?,?,?,?,?,?)",
                (chunk_id, doc_id, content, idx, page, section, blob),
            )
            conn.execute(
                "INSERT INTO document_chunks_fts(id, document_id, content) VALUES (?,?,?)",
                (chunk_id, doc_id, content),
            )
        conn.execute(
            "UPDATE documents SET status=?, chunk_count=?, error_message=NULL WHERE id=?",
            (DocumentStatus.INDEXED.value, len(chunks), doc_id),
        )
        conn.commit()
    finally:
        conn.close()


def _set_doc_error_sync(doc_id: str, error: str) -> None:
    conn = get_connection()
    try:
        conn.execute(
            "UPDATE documents SET status=?, error_message=? WHERE id=?",
            (DocumentStatus.ERROR.value, error, doc_id),
        )
        conn.commit()
    finally:
        conn.close()


def _set_doc_indexing_sync(doc_id: str) -> None:
    conn = get_connection()
    try:
        conn.execute(
            "UPDATE documents SET status=? WHERE id=?",
            (DocumentStatus.INDEXING.value, doc_id),
        )
        conn.commit()
    finally:
        conn.close()


def _list_documents_sync(
    *,
    project_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Document], int]:
    conn = get_connection()
    try:
        conditions = []
        params: list = []
        if project_id:
            conditions.append("project_id=?")
            params.append(project_id)
        where = "WHERE " + " AND ".join(conditions) if conditions else ""
        total = conn.execute(f"SELECT COUNT(*) FROM documents {where}", params).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM documents {where} ORDER BY import_date DESC LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return [_doc_row_to_model(r) for r in rows], total
    finally:
        conn.close()


def _get_document_sync(doc_id: str) -> Document:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone()
        if row is None:
            raise DocumentNotFoundError(doc_id)
        return _doc_row_to_model(row)
    finally:
        conn.close()


def _delete_document_sync(doc_id: str) -> None:
    conn = get_connection()
    try:
        if not conn.execute("SELECT id FROM documents WHERE id=?", (doc_id,)).fetchone():
            raise DocumentNotFoundError(doc_id)
        conn.execute("DELETE FROM documents WHERE id=?", (doc_id,))
        conn.commit()
    finally:
        conn.close()


def _doc_row_to_model(row) -> Document:
    return Document(
        id=row["id"],
        name=row["name"],
        file_path=row["file_path"],
        file_type=row["file_type"],
        file_size=row["file_size"],
        project_id=row["project_id"],
        import_date=datetime.fromisoformat(row["import_date"]),
        last_modified=datetime.fromisoformat(row["last_modified"]) if row["last_modified"] else None,
        status=row["status"],
        chunk_count=row["chunk_count"],
        error_message=row["error_message"],
    )


# ---------------------------------------------------------------------------
# Async pipeline
# ---------------------------------------------------------------------------


async def import_document(
    file_path: str,
    *,
    project_id: str | None = None,
    name: str | None = None,
) -> Document:
    """Register a document and kick off background indexing."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")
    display_name = name or path.name

    doc = await asyncio.to_thread(_register_document_sync, file_path, display_name, project_id)
    # Index in background — don't await
    asyncio.create_task(_index_document_bg(doc.id, file_path))
    return doc


async def _index_document_bg(doc_id: str, file_path: str) -> None:
    """Background task: extract text, chunk, embed, store."""
    await asyncio.to_thread(_set_doc_indexing_sync, doc_id)
    try:
        path = Path(file_path)
        ext = path.suffix.lower()
        extractor = _EXTRACTORS.get(ext, _extract_txt)

        pages = await asyncio.to_thread(extractor, path)
        all_chunks: list[tuple[str, int | None, str | None, list[float] | None]] = []

        for page_text, page_num, section in pages:
            text_chunks = _chunk_text(page_text)
            for chunk_text in text_chunks:
                embedding = await embed_text(chunk_text)
                all_chunks.append((chunk_text, page_num, section, embedding))

        await asyncio.to_thread(_save_chunks_sync, doc_id, all_chunks)
        logger.info("document %s indexed: %d chunks", doc_id, len(all_chunks))
    except Exception as exc:
        logger.warning("document indexing failed for %s: %s", doc_id, exc)
        await asyncio.to_thread(_set_doc_error_sync, doc_id, str(exc))


async def reindex_document(doc_id: str) -> Document:
    doc = await asyncio.to_thread(_get_document_sync, doc_id)
    asyncio.create_task(_index_document_bg(doc_id, doc.file_path))
    return doc


async def list_documents(
    *,
    project_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Document], int]:
    return await asyncio.to_thread(
        _list_documents_sync, project_id=project_id, limit=limit, offset=offset
    )


async def get_document(doc_id: str) -> Document:
    return await asyncio.to_thread(_get_document_sync, doc_id)


async def delete_document(doc_id: str) -> None:
    await asyncio.to_thread(_delete_document_sync, doc_id)


def supported_extensions() -> list[str]:
    return sorted(_EXTRACTORS.keys())
