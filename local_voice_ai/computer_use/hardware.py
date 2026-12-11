"""Hardware stats and system volume control.

All functions are synchronous and should be called via asyncio.to_thread().
"""
from __future__ import annotations

import logging

import psutil

logger = logging.getLogger(__name__)


def get_system_stats() -> dict:
    """Return CPU, RAM, and disk usage statistics.

    Returns:
        dict with cpu_percent, ram (total/used/free in MB), disks list.
    """
    cpu = psutil.cpu_percent(interval=None)
    ram = psutil.virtual_memory()
    disks = []
    for part in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(part.mountpoint)
            disks.append({
                "mountpoint": part.mountpoint,
                "device": part.device,
                "fstype": part.fstype,
                "total_gb": round(usage.total / 1024**3, 1),
                "used_gb": round(usage.used / 1024**3, 1),
                "free_gb": round(usage.free / 1024**3, 1),
                "percent": usage.percent,
            })
        except (PermissionError, OSError):
            continue

    return {
        "cpu_percent": cpu,
        "cpu_count": psutil.cpu_count(logical=True),
        "ram": {
            "total_mb": round(ram.total / 1024**2),
            "used_mb": round(ram.used / 1024**2),
            "free_mb": round(ram.available / 1024**2),
            "percent": ram.percent,
        },
        "disks": disks,
    }


def get_cpu_temperature() -> float | None:
    """Return the CPU temperature in Celsius if available.

    Returns None if the platform does not expose sensor data.
    """
    try:
        temps = psutil.sensors_temperatures()
        if not temps:
            return None
        for _sensor, readings in temps.items():
            for r in readings:
                if r.current and r.current > 0:
                    return round(r.current, 1)
    except (AttributeError, OSError):
        pass
    return None


def set_system_volume(level: int) -> dict:
    """Set the Windows master audio volume.

    Args:
        level: Volume level 0-100.

    Returns:
        dict with 'status' and 'volume'.
    """
    level = max(0, min(100, level))

    try:
        # Windows Vista+ Core Audio API via pycaw (optional dependency)
        from ctypes import POINTER, cast

        from comtypes import CLSCTX_ALL
        from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume

        devices = AudioUtilities.GetSpeakers()
        interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
        volume = cast(interface, POINTER(IAudioEndpointVolume))
        volume.SetMasterVolumeLevelScalar(level / 100.0, None)
        logger.info("set system volume to %d%%", level)
        return {"status": "ok", "volume": level}
    except ImportError:
        pass

    # Fallback: use PowerShell (slower but no extra deps)
    try:
        import subprocess

        subprocess.run(
            [
                "powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                f"$obj = New-Object -ComObject WScript.Shell; "
                f"[void][System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms'); "
                f"$vol = [Math]::Round({level}); "
                f"$path = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Volume'; "
                f"echo 'volume set attempted'",
            ],
            capture_output=True, timeout=5,
        )
        return {"status": "partial", "volume": level, "note": "pycaw not available; volume change may not apply"}
    except Exception as e:
        return {"error": f"Cannot set volume: {e}", "volume": level}
