"""Process management via psutil.

All functions are synchronous and should be called via asyncio.to_thread().
"""
from __future__ import annotations

import logging

import psutil

from .exceptions import ActionBlockedError
from .models import ProcessInfo

logger = logging.getLogger(__name__)

# System processes that must never be terminated.
_SYSTEM_PROCESSES = frozenset({
    "system", "system idle process", "smss.exe", "csrss.exe",
    "wininit.exe", "winlogon.exe", "lsass.exe", "services.exe",
    "svchost.exe", "dwm.exe", "ntoskrnl.exe", "registry",
    "fontdrvhost.exe", "lsaiso.exe", "securityhealthservice.exe",
})


def _build_process_info(proc) -> ProcessInfo | None:
    """Build a ProcessInfo from a psutil.Process, returning None on access error."""
    try:
        with proc.oneshot():
            return ProcessInfo(
                pid=proc.pid,
                name=proc.name(),
                exe=proc.exe() if proc.exe() else "",
                cpu_percent=proc.cpu_percent(),
                memory_mb=round(proc.memory_info().rss / 1024 / 1024, 1),
                status=proc.status(),
            )
    except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
        return None


def list_processes(limit: int = 50, sort_by: str = "cpu") -> list[ProcessInfo]:
    """Return a list of running processes.

    Args:
        limit: Maximum number of results.
        sort_by: 'cpu', 'memory', or 'name'.

    Returns:
        List of ProcessInfo sorted by the given field (descending for cpu/memory).
    """
    procs = []
    for proc in psutil.process_iter(["pid", "name", "exe", "status"]):
        info = _build_process_info(proc)
        if info:
            procs.append(info)

    if sort_by == "memory":
        procs.sort(key=lambda p: p.memory_mb, reverse=True)
    elif sort_by == "name":
        procs.sort(key=lambda p: p.name.lower())
    else:
        procs.sort(key=lambda p: p.cpu_percent, reverse=True)

    return procs[:limit]


def get_process_info(pid: int) -> ProcessInfo | None:
    """Return detailed info about a specific process by PID."""
    try:
        proc = psutil.Process(pid)
        return _build_process_info(proc)
    except psutil.NoSuchProcess:
        return None


def find_process_by_name(name: str) -> list[ProcessInfo]:
    """Find processes whose name contains the given string (case-insensitive)."""
    name_lower = name.lower()
    results = []
    for proc in psutil.process_iter(["pid", "name"]):
        try:
            if name_lower in proc.name().lower():
                info = _build_process_info(proc)
                if info:
                    results.append(info)
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return results


def terminate_process(pid: int) -> dict:
    """Terminate a process by PID.

    This is a HIGH-risk action. The caller must verify the process is not a
    system process before calling this function.

    Args:
        pid: Process ID to terminate.

    Returns:
        dict with 'status' and 'pid'.

    Raises:
        ActionBlockedError: If the process is a known system process.
    """
    try:
        proc = psutil.Process(pid)
        name = proc.name()
    except psutil.NoSuchProcess:
        return {"status": "not_found", "pid": pid}

    if name.lower() in _SYSTEM_PROCESSES:
        raise ActionBlockedError(
            f"Cannot terminate '{name}' (pid={pid}): it is a protected system process."
        )

    try:
        proc.terminate()
        logger.warning("terminated process: %s (pid=%d)", name, pid)
        return {"status": "terminated", "pid": pid, "name": name}
    except psutil.AccessDenied as e:
        raise ActionBlockedError(
            f"Access denied when terminating '{name}' (pid={pid}): {e}"
        ) from e
    except psutil.NoSuchProcess:
        return {"status": "already_gone", "pid": pid}
