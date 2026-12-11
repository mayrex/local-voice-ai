"""ComputerUseSystem — coordinator singleton for the computer_use module."""
from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from pathlib import Path

from .exceptions import ComputerUseDisabledError

logger = logging.getLogger(__name__)


def _is_enabled() -> bool:
    return os.getenv("JARVIS_COMPUTER_USE_ENABLED", "").lower() in {
        "1", "true", "yes", "on",
    }


def _action_log_path() -> Path | None:
    raw = os.getenv("JARVIS_DESKTOP_ACTION_LOG", "")
    if not raw:
        return None
    return Path(raw).expanduser()


def _log_action(action: str, params: dict, result: dict) -> None:
    log_path = _action_log_path()
    if not log_path:
        return
    try:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        entry = {
            "ts": time.time(),
            "action": action,
            "params": params,
            "result_keys": list(result.keys()),
        }
        with log_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(entry) + "\n")
    except Exception:
        logger.debug("failed to write action log", exc_info=True)


class ComputerUseSystem:
    """Async facade over all computer_use sub-modules.

    All public methods are async wrappers around synchronous functions that
    run via asyncio.to_thread() to avoid blocking the event loop.
    """

    def _require_enabled(self) -> None:
        if not _is_enabled():
            raise ComputerUseDisabledError(
                "Computer Use is disabled. Set JARVIS_COMPUTER_USE_ENABLED=true in .env.local."
            )

    # ------------------------------------------------------------------
    # Desktop state
    # ------------------------------------------------------------------

    async def get_desktop_state(self) -> dict:
        """Return the current desktop state: active window, cursor, monitor info."""
        self._require_enabled()

        def _work():
            import mss

            from . import mouse as _mouse
            from . import windows as _win

            active = _win.get_active_window()
            cursor = _mouse.get_mouse_position()  # logical pixels (pyautogui)
            # Report monitor dimensions in logical pixels using ctypes so they
            # match the coordinate space Gemini receives (resized frame).
            import ctypes
            log_w = ctypes.windll.user32.GetSystemMetrics(0)
            log_h = ctypes.windll.user32.GetSystemMetrics(1)
            monitors = [{"index": 1, "width": log_w, "height": log_h, "left": 0, "top": 0}]
            return {
                "active_window": {
                    "hwnd": active.hwnd,
                    "title": active.title,
                    "process": active.process_name,
                    "pid": active.pid,
                } if active else None,
                "cursor": {"x": cursor[0], "y": cursor[1]},
                "monitors": monitors,
            }

        result = await asyncio.to_thread(_work)
        _log_action("get_desktop_state", {}, result)
        return result

    async def get_open_windows(self) -> dict:
        """Return a list of currently open visible windows."""
        self._require_enabled()

        def _work():
            from . import windows as _win

            wins = _win.list_windows()
            return {
                "windows": [
                    {
                        "hwnd": w.hwnd,
                        "title": w.title,
                        "process": w.process_name,
                        "pid": w.pid,
                        "minimized": w.is_minimized,
                    }
                    for w in wins
                ]
            }

        return await asyncio.to_thread(_work)

    # ------------------------------------------------------------------
    # Mouse
    # ------------------------------------------------------------------

    async def move_mouse(self, x: int, y: int) -> dict:
        self._require_enabled()

        def _work():
            from . import mouse as _m

            _m.move_to(x, y)
            return {"status": "moved", "x": x, "y": y}

        result = await asyncio.to_thread(_work)
        _log_action("move_mouse", {"x": x, "y": y}, result)
        return result

    async def click_at(self, x: int, y: int, button: str = "left") -> dict:
        self._require_enabled()

        def _work():
            from . import mouse as _m

            _m.click(x, y, button=button)
            return {"status": "clicked", "x": x, "y": y, "button": button}

        result = await asyncio.to_thread(_work)
        _log_action("click_at", {"x": x, "y": y, "button": button}, result)
        return result

    async def double_click_at(self, x: int, y: int) -> dict:
        self._require_enabled()

        def _work():
            from . import mouse as _m

            _m.double_click(x, y)
            return {"status": "double_clicked", "x": x, "y": y}

        result = await asyncio.to_thread(_work)
        _log_action("double_click_at", {"x": x, "y": y}, result)
        return result

    async def right_click_at(self, x: int, y: int) -> dict:
        self._require_enabled()

        def _work():
            from . import mouse as _m

            _m.right_click(x, y)
            return {"status": "right_clicked", "x": x, "y": y}

        result = await asyncio.to_thread(_work)
        _log_action("right_click_at", {"x": x, "y": y}, result)
        return result

    async def drag_and_drop(self, x1: int, y1: int, x2: int, y2: int) -> dict:
        self._require_enabled()

        def _work():
            from . import mouse as _m

            _m.drag(x1, y1, x2, y2)
            return {"status": "dragged", "from": [x1, y1], "to": [x2, y2]}

        result = await asyncio.to_thread(_work)
        _log_action("drag_and_drop", {"x1": x1, "y1": y1, "x2": x2, "y2": y2}, result)
        return result

    async def desktop_scroll(
        self, x: int, y: int, direction: str = "down", amount: int = 3
    ) -> dict:
        self._require_enabled()

        def _work():
            from . import mouse as _m

            # Convert direction to clicks sign
            clicks = -amount if direction in {"down", "right"} else amount
            vert_dir = "horizontal" if direction in {"left", "right"} else "vertical"
            _m.scroll(x, y, clicks, direction=vert_dir)
            return {"status": "scrolled", "direction": direction, "amount": amount}

        result = await asyncio.to_thread(_work)
        _log_action("desktop_scroll", {"x": x, "y": y, "direction": direction, "amount": amount}, result)
        return result

    # ------------------------------------------------------------------
    # Keyboard
    # ------------------------------------------------------------------

    async def desktop_type_text(self, text: str) -> dict:
        self._require_enabled()

        def _work():
            from . import keyboard as _kb

            _kb.type_text(text)
            return {"status": "typed", "length": len(text)}

        result = await asyncio.to_thread(_work)
        _log_action("desktop_type_text", {"length": len(text)}, result)
        return result

    async def desktop_press_key(self, key: str) -> dict:
        self._require_enabled()

        def _work():
            from . import keyboard as _kb

            _kb.press_key(key)
            return {"status": "key_pressed", "key": key}

        result = await asyncio.to_thread(_work)
        _log_action("desktop_press_key", {"key": key}, result)
        return result

    async def desktop_press_hotkey(self, keys: str) -> dict:
        """Press a keyboard hotkey.

        Args:
            keys: Plus-separated key combination, e.g. 'ctrl+c' or 'ctrl+shift+t'.
        """
        self._require_enabled()

        key_list = [k.strip() for k in keys.split("+")]

        def _work():
            from . import keyboard as _kb

            _kb.press_hotkey(*key_list)
            return {"status": "hotkey_pressed", "keys": key_list}

        result = await asyncio.to_thread(_work)
        _log_action("desktop_press_hotkey", {"keys": key_list}, result)
        return result

    # ------------------------------------------------------------------
    # Window management
    # ------------------------------------------------------------------

    async def _find_window_or_error(self, title_fragment: str) -> dict | None:
        """Find a window, returning an error dict if not found."""
        from . import windows as _win

        win = await asyncio.to_thread(_win.find_window, title_fragment)
        if not win:
            return {"error": f"No window found matching '{title_fragment}'"}
        return None

    async def focus_app_window(self, title_fragment: str) -> dict:
        self._require_enabled()

        def _work():
            from . import windows as _win

            win = _win.find_window(title_fragment)
            if not win:
                return {"error": f"No window found matching '{title_fragment}'"}
            _win.focus_window(win.hwnd)
            return {"status": "focused", "title": win.title, "hwnd": win.hwnd}

        result = await asyncio.to_thread(_work)
        _log_action("focus_app_window", {"title_fragment": title_fragment}, result)
        return result

    async def close_app_window(self, title_fragment: str) -> dict:
        self._require_enabled()

        def _work():
            from . import windows as _win

            win = _win.find_window(title_fragment)
            if not win:
                return {"error": f"No window found matching '{title_fragment}'"}
            _win.close_window(win.hwnd)
            return {"status": "close_sent", "title": win.title, "hwnd": win.hwnd}

        result = await asyncio.to_thread(_work)
        _log_action("close_app_window", {"title_fragment": title_fragment}, result)
        return result

    async def minimize_app_window(self, title_fragment: str) -> dict:
        self._require_enabled()

        def _work():
            from . import windows as _win

            win = _win.find_window(title_fragment)
            if not win:
                return {"error": f"No window found matching '{title_fragment}'"}
            _win.minimize_window(win.hwnd)
            return {"status": "minimized", "title": win.title}

        return await asyncio.to_thread(_work)

    async def maximize_app_window(self, title_fragment: str) -> dict:
        self._require_enabled()

        def _work():
            from . import windows as _win

            win = _win.find_window(title_fragment)
            if not win:
                return {"error": f"No window found matching '{title_fragment}'"}
            _win.maximize_window(win.hwnd)
            return {"status": "maximized", "title": win.title}

        return await asyncio.to_thread(_work)

    async def switch_to_window(self, title_fragment: str) -> dict:
        """Focus a window and restore it if minimized."""
        return await self.focus_app_window(title_fragment)

    # ------------------------------------------------------------------
    # Applications
    # ------------------------------------------------------------------

    async def launch_app(self, name_or_path: str) -> dict:
        self._require_enabled()

        def _work():
            from . import applications as _apps

            return _apps.launch_application(name_or_path)

        try:
            result = await asyncio.to_thread(_work)
            _log_action("launch_app", {"name": name_or_path}, result)
            return result
        except Exception as e:
            return {"error": str(e)}

    async def open_file_with_default_app(self, path: str) -> dict:
        self._require_enabled()

        def _work():
            from . import applications as _apps

            return _apps.open_file_default(path)

        try:
            result = await asyncio.to_thread(_work)
            _log_action("open_file_with_default_app", {"path": path}, result)
            return result
        except Exception as e:
            return {"error": str(e)}

    # ------------------------------------------------------------------
    # Processes
    # ------------------------------------------------------------------

    async def list_running_processes(self, limit: int = 50, sort_by: str = "cpu") -> dict:
        self._require_enabled()

        def _work():
            from . import processes as _procs

            procs = _procs.list_processes(limit=limit, sort_by=sort_by)
            return {
                "processes": [
                    {
                        "pid": p.pid,
                        "name": p.name,
                        "cpu": p.cpu_percent,
                        "memory_mb": p.memory_mb,
                        "status": p.status,
                    }
                    for p in procs
                ]
            }

        return await asyncio.to_thread(_work)

    async def get_process_info(self, name_or_pid: str) -> dict:
        self._require_enabled()

        def _work():
            from . import processes as _procs

            # Try pid first
            try:
                pid = int(name_or_pid)
                info = _procs.get_process_info(pid)
                if info:
                    return {"pid": info.pid, "name": info.name, "exe": info.exe,
                            "cpu": info.cpu_percent, "memory_mb": info.memory_mb,
                            "status": info.status}
                return {"error": f"No process with pid {pid}"}
            except ValueError:
                pass
            # Search by name
            results = _procs.find_process_by_name(name_or_pid)
            if not results:
                return {"error": f"No process matching '{name_or_pid}'"}
            return {
                "matches": [
                    {"pid": p.pid, "name": p.name, "cpu": p.cpu_percent,
                     "memory_mb": p.memory_mb, "status": p.status}
                    for p in results[:10]
                ]
            }

        return await asyncio.to_thread(_work)

    async def kill_process(self, pid: int, confirmed: bool = False) -> dict:
        """Terminate a process by PID. Requires confirmed=True."""
        self._require_enabled()
        if not confirmed:
            return {
                "error": "confirm_required",
                "message": (
                    "terminate_process è un'azione ad alto rischio. "
                    "Chiamala con confirmed=True solo dopo conferma vocale esplicita dell'utente."
                ),
            }

        def _work():
            from . import processes as _procs

            return _procs.terminate_process(pid)

        try:
            result = await asyncio.to_thread(_work)
            _log_action("kill_process", {"pid": pid}, result)
            return result
        except Exception as e:
            return {"error": str(e)}

    # ------------------------------------------------------------------
    # File system
    # ------------------------------------------------------------------

    async def list_dir(self, path: str, pattern: str = "*") -> dict:
        self._require_enabled()

        def _work():
            from . import filesystem as _fs

            return _fs.list_directory(path, pattern=pattern)

        return await asyncio.to_thread(_work)

    async def search_fs_files(
        self,
        query: str,
        extensions: list[str] | None = None,
        search_dirs: list[str] | None = None,
    ) -> dict:
        self._require_enabled()

        def _work():
            from . import filesystem as _fs

            return _fs.search_files(query, search_dirs=search_dirs, extensions=extensions)

        return await asyncio.to_thread(_work)

    async def create_dir(self, path: str) -> dict:
        self._require_enabled()

        def _work():
            from . import filesystem as _fs

            return _fs.create_directory(path)

        return await asyncio.to_thread(_work)

    async def open_fs_file(self, path: str) -> dict:
        self._require_enabled()

        def _work():
            from . import filesystem as _fs

            return _fs.open_file(path)

        return await asyncio.to_thread(_work)

    # ------------------------------------------------------------------
    # Commands
    # ------------------------------------------------------------------

    async def run_shell_command(
        self, command: str, working_dir: str = "", shell: str = "powershell"
    ) -> dict:
        self._require_enabled()

        def _work():
            from . import commands as _cmds

            result = _cmds.run_command(command, working_dir=working_dir, shell=shell)
            return {
                "stdout": result.stdout,
                "stderr": result.stderr,
                "exit_code": result.exit_code,
                "timed_out": result.timed_out,
            }

        try:
            result = await asyncio.to_thread(_work)
            _log_action("run_shell_command", {"command": command[:100]}, result)
            return result
        except Exception as e:
            return {"error": str(e)}

    # ------------------------------------------------------------------
    # Screenshot & recording
    # ------------------------------------------------------------------

    async def capture_desktop_screenshot(
        self, monitor: int = 1, save_path: str = ""
    ) -> dict:
        self._require_enabled()

        def _work():
            import time
            from pathlib import Path

            import mss
            from PIL import Image

            if save_path:
                out = Path(save_path).expanduser()
            else:
                screenshots_dir = Path.home() / "Pictures" / "Jarvis"
                screenshots_dir.mkdir(parents=True, exist_ok=True)
                ts = time.strftime("%Y%m%d_%H%M%S")
                out = screenshots_dir / f"screenshot_{ts}.png"

            with mss.MSS() as sct:
                mon = sct.monitors[monitor]
                shot = sct.grab(mon)
                img = Image.frombytes("RGBA", (shot.width, shot.height), bytes(shot.bgra))
                img.save(str(out))

            return {
                "status": "captured",
                "path": str(out),
                "width": shot.width,
                "height": shot.height,
            }

        try:
            result = await asyncio.to_thread(_work)
            _log_action("capture_desktop_screenshot", {"monitor": monitor}, result)
            return result
        except Exception as e:
            return {"error": str(e)}

    async def start_recording(self, monitor: int = 1, fps: int = 30) -> dict:
        self._require_enabled()

        def _work():
            from . import recording as _rec

            out_dir = os.getenv("JARVIS_SCREEN_RECORDING_DIR", "")
            fps_env = int(os.getenv("JARVIS_SCREEN_RECORDING_FPS", str(fps)))
            return _rec.get_recorder().start(monitor=monitor, fps=fps_env, output_dir=out_dir or None)

        try:
            result = await asyncio.to_thread(_work)
            _log_action("start_recording", {"monitor": monitor, "fps": fps}, result)
            return result
        except Exception as e:
            return {"error": str(e)}

    async def stop_recording(self) -> dict:
        self._require_enabled()

        def _work():
            from . import recording as _rec

            return _rec.get_recorder().stop()

        result = await asyncio.to_thread(_work)
        _log_action("stop_recording", {}, result)
        return result

    # ------------------------------------------------------------------
    # Hardware
    # ------------------------------------------------------------------

    async def get_system_stats(self) -> dict:
        self._require_enabled()

        def _work():
            from . import hardware as _hw

            return _hw.get_system_stats()

        return await asyncio.to_thread(_work)

    async def set_volume(self, level: int) -> dict:
        self._require_enabled()

        def _work():
            from . import hardware as _hw

            return _hw.set_system_volume(level)

        result = await asyncio.to_thread(_work)
        _log_action("set_volume", {"level": level}, result)
        return result


# Module-level singleton
_system: ComputerUseSystem | None = None


def get_computer_use_system() -> ComputerUseSystem:
    """Return the module-level ComputerUseSystem singleton."""
    global _system
    if _system is None:
        _system = ComputerUseSystem()
    return _system
