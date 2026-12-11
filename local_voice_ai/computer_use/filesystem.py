"""File system operations (read-only + create directory).

No destructive operations (delete/overwrite) are exposed as tools.
All functions are synchronous and should be called via asyncio.to_thread().
"""
from __future__ import annotations

import logging
import os
from pathlib import Path

from .applications import open_file_default

logger = logging.getLogger(__name__)


def list_directory(path: str, pattern: str = "*", limit: int = 100) -> dict:
    """List the contents of a directory.

    Args:
        path: Absolute or relative directory path. '~' is expanded.
        pattern: Glob pattern to filter entries (e.g. '*.py').
        limit: Maximum number of entries to return.

    Returns:
        dict with 'path', 'entries' (list of dicts), and 'total'.
    """
    p = Path(path).expanduser().resolve()
    if not p.exists():
        return {"error": f"Path not found: {path}"}
    if not p.is_dir():
        return {"error": f"Not a directory: {path}"}

    try:
        entries = []
        for item in sorted(p.glob(pattern)):
            entries.append({
                "name": item.name,
                "type": "dir" if item.is_dir() else "file",
                "size_bytes": item.stat().st_size if item.is_file() else None,
            })
        total = len(entries)
        return {
            "path": str(p),
            "entries": entries[:limit],
            "total": total,
            "truncated": total > limit,
        }
    except PermissionError as e:
        return {"error": f"Permission denied: {e}"}


def search_files(
    query: str,
    search_dirs: list[str] | None = None,
    extensions: list[str] | None = None,
    limit: int = 50,
) -> dict:
    """Search for files matching a query in common directories.

    Args:
        query: Filename fragment to search for (case-insensitive).
        search_dirs: List of directories to search. Defaults to user home + Desktop.
        extensions: File extensions to filter (e.g. ['.py', '.txt']). None = all.
        limit: Maximum number of results.

    Returns:
        dict with 'query', 'results' (list of paths), and 'total'.
    """
    if search_dirs is None:
        home = Path.home()
        search_dirs = [
            str(home),
            str(home / "Desktop"),
            str(home / "Documents"),
            str(home / "Downloads"),
        ]

    query_lower = query.lower()
    results = []

    for search_dir in search_dirs:
        base = Path(search_dir).expanduser()
        if not base.is_dir():
            continue
        for root, dirs, files in os.walk(base):
            # Skip hidden and system directories
            dirs[:] = [d for d in dirs if not d.startswith(".") and d not in {
                "__pycache__", "node_modules", ".git", "venv", ".venv",
            }]
            for f in files:
                if query_lower in f.lower() and (
                    extensions is None or any(
                        f.lower().endswith(ext.lower()) for ext in extensions
                    )
                ):
                        results.append(os.path.join(root, f))
                        if len(results) >= limit:
                            return {
                                "query": query,
                                "results": results,
                                "total": len(results),
                                "truncated": True,
                            }

    return {
        "query": query,
        "results": results,
        "total": len(results),
        "truncated": False,
    }


def create_directory(path: str) -> dict:
    """Create a directory (and any missing parent directories).

    Args:
        path: Path of the directory to create.

    Returns:
        dict with 'status' and 'path'.
    """
    p = Path(path).expanduser().resolve()
    if p.exists():
        return {"status": "already_exists", "path": str(p)}
    try:
        p.mkdir(parents=True, exist_ok=True)
        logger.info("created directory: %s", p)
        return {"status": "created", "path": str(p)}
    except PermissionError as e:
        return {"error": f"Permission denied: {e}"}
    except OSError as e:
        return {"error": f"Failed to create directory: {e}"}


def open_file(path: str) -> dict:
    """Open a file with its default application.

    Args:
        path: Path to the file.

    Returns:
        dict with 'status' and 'path', or 'error'.
    """
    try:
        return open_file_default(path)
    except Exception as e:
        return {"error": str(e)}
