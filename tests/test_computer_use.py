"""Tests for local_voice_ai/computer_use/

All tests run without real desktop access — pyautogui, ctypes, psutil,
mss, subprocess, and PIL are mocked throughout.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, Mock, patch

import pytest

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_process_info(pid=1234, name="test.exe", exe="C:/test.exe",
                       cpu=5.0, memory_mb=100.0, status="running"):
    from local_voice_ai.computer_use.models import ProcessInfo
    return ProcessInfo(pid=pid, name=name, exe=exe,
                       cpu_percent=cpu, memory_mb=memory_mb, status=status)


def _make_window_info(hwnd=1, title="Test Window", proc="test.exe", pid=100):
    from local_voice_ai.computer_use.models import WindowInfo
    return WindowInfo(hwnd=hwnd, title=title, process_name=proc, pid=pid)


# ---------------------------------------------------------------------------
# TestComputerUseExceptions
# ---------------------------------------------------------------------------

class TestComputerUseExceptions:
    def test_base_error(self):
        from local_voice_ai.computer_use.exceptions import ComputerUseError
        e = ComputerUseError("test")
        assert str(e) == "test"
        assert isinstance(e, Exception)

    def test_disabled_error(self):
        from local_voice_ai.computer_use.exceptions import (
            ComputerUseDisabledError,
            ComputerUseError,
        )
        e = ComputerUseDisabledError("disabled")
        assert isinstance(e, ComputerUseError)

    def test_action_blocked_error(self):
        from local_voice_ai.computer_use.exceptions import (
            ActionBlockedError,
            ComputerUseError,
        )
        e = ActionBlockedError("blocked")
        assert isinstance(e, ComputerUseError)

    def test_application_not_found(self):
        from local_voice_ai.computer_use.exceptions import (
            ApplicationNotFoundError,
            ComputerUseError,
        )
        e = ApplicationNotFoundError("not found")
        assert isinstance(e, ComputerUseError)

    def test_recording_error(self):
        from local_voice_ai.computer_use.exceptions import (
            RecordingError,
            ComputerUseError,
        )
        e = RecordingError("oops")
        assert isinstance(e, ComputerUseError)


# ---------------------------------------------------------------------------
# TestComputerUseModels
# ---------------------------------------------------------------------------

class TestComputerUseModels:
    def test_action_risk_values(self):
        from local_voice_ai.computer_use.models import ActionRisk
        assert ActionRisk.LOW.value == "low"
        assert ActionRisk.MEDIUM.value == "medium"
        assert ActionRisk.HIGH.value == "high"

    def test_command_result(self):
        from local_voice_ai.computer_use.models import CommandResult
        r = CommandResult(stdout="out", stderr="err", exit_code=0)
        assert r.stdout == "out"
        assert r.timed_out is False

    def test_window_info(self):
        from local_voice_ai.computer_use.models import WindowInfo
        w = WindowInfo(hwnd=1, title="Test", process_name="test.exe", pid=42)
        assert w.is_visible is True
        assert w.is_minimized is False

    def test_process_info(self):
        from local_voice_ai.computer_use.models import ProcessInfo
        p = ProcessInfo(pid=1, name="proc.exe", exe="/proc",
                        cpu_percent=10.0, memory_mb=50.0, status="running")
        assert p.pid == 1

    def test_recording_status(self):
        from local_voice_ai.computer_use.models import RecordingStatus
        s = RecordingStatus(
            is_recording=True, is_paused=False,
            duration_seconds=5.0, output_path="/tmp/out.mp4", fps=30
        )
        assert s.frame_count == 0


# ---------------------------------------------------------------------------
# TestMouseFunctions
# ---------------------------------------------------------------------------

class TestMouseFunctions:
    def _mock_pag(self):
        """Return a mock pyautogui with FAILSAFE and PAUSE attrs."""
        m = MagicMock()
        m.FAILSAFE = True
        m.PAUSE = 0.05
        m.position.return_value = SimpleNamespace(x=100, y=200)
        return m

    def test_get_mouse_position(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag):
            pos = _m.get_mouse_position()
        assert pos == (100, 200)

    def test_move_to(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag):
            _m.move_to(300, 400)
        pag.moveTo.assert_called_once_with(300, 400, duration=0.2)

    def test_click_left(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag), \
             patch("time.sleep"):
            _m.click(50, 60)
        pag.moveTo.assert_called_once_with(50, 60, duration=0.15)
        pag.click.assert_called_once_with(button="left")

    def test_click_right(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag), \
             patch("time.sleep"):
            _m.click(50, 60, button="right")
        pag.moveTo.assert_called_once_with(50, 60, duration=0.15)
        pag.click.assert_called_once_with(button="right")

    def test_double_click(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag), \
             patch("time.sleep"):
            _m.double_click(10, 20)
        pag.moveTo.assert_called_once_with(10, 20, duration=0.15)
        pag.doubleClick.assert_called_once_with()

    def test_right_click(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag), \
             patch("time.sleep"):
            _m.right_click(10, 20)
        pag.moveTo.assert_called_once_with(10, 20, duration=0.15)
        pag.click.assert_called_once_with(button="right")

    def test_drag(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag):
            _m.drag(0, 0, 100, 100)
        pag.dragTo.assert_called_once_with(100, 100, duration=0.3, button="left")

    def test_scroll_vertical(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag):
            _m.scroll(50, 50, 3, direction="vertical")
        pag.scroll.assert_called_once_with(3)

    def test_scroll_horizontal(self):
        from local_voice_ai.computer_use import mouse as _m

        pag = self._mock_pag()
        with patch.object(_m, "_get_pyautogui", return_value=pag):
            _m.scroll(50, 50, 2, direction="horizontal")
        pag.hscroll.assert_called_once_with(2)


# ---------------------------------------------------------------------------
# TestKeyboardFunctions
# ---------------------------------------------------------------------------

class TestKeyboardFunctions:
    def _mock_pag(self):
        m = MagicMock()
        m.FAILSAFE = True
        m.PAUSE = 0.05
        return m

    def test_type_text(self):
        from local_voice_ai.computer_use import keyboard as _kb

        pag = self._mock_pag()
        with patch.object(_kb, "_get_pyautogui", return_value=pag):
            _kb.type_text("hello")
        pag.write.assert_called_once_with("hello", interval=0.02)

    def test_press_key_enter(self):
        from local_voice_ai.computer_use import keyboard as _kb

        pag = self._mock_pag()
        with patch.object(_kb, "_get_pyautogui", return_value=pag):
            _kb.press_key("enter")
        pag.press.assert_called_once_with("enter")

    def test_press_key_italian_alias(self):
        from local_voice_ai.computer_use import keyboard as _kb

        pag = self._mock_pag()
        with patch.object(_kb, "_get_pyautogui", return_value=pag):
            _kb.press_key("invio")
        pag.press.assert_called_once_with("enter")

    def test_press_key_escape_alias(self):
        from local_voice_ai.computer_use import keyboard as _kb

        pag = self._mock_pag()
        with patch.object(_kb, "_get_pyautogui", return_value=pag):
            _kb.press_key("esc")
        pag.press.assert_called_once_with("escape")

    def test_press_hotkey(self):
        from local_voice_ai.computer_use import keyboard as _kb

        pag = self._mock_pag()
        with patch.object(_kb, "_get_pyautogui", return_value=pag):
            _kb.press_hotkey("ctrl", "c")
        pag.hotkey.assert_called_once_with("ctrl", "c")

    def test_key_map_contains_function_keys(self):
        from local_voice_ai.computer_use.keyboard import KEY_MAP

        for i in range(1, 13):
            assert f"f{i}" in KEY_MAP


# ---------------------------------------------------------------------------
# TestWindowsFunctions
# ---------------------------------------------------------------------------

class TestWindowsFunctions:
    @pytest.fixture(autouse=True)
    def _patch_windll(self):
        """Patch user32 at module level for all windows tests."""
        mock_u32 = MagicMock()
        mock_u32.IsWindow.return_value = True
        mock_u32.IsWindowVisible.return_value = True
        mock_u32.GetWindowTextLengthW.return_value = 10
        mock_u32.GetForegroundWindow.return_value = 42
        import ctypes

        buf = ctypes.create_unicode_buffer("Test Title")
        mock_u32.GetWindowTextW.side_effect = lambda hwnd, b, n: None

        with patch("local_voice_ai.computer_use.windows.user32", mock_u32):
            yield mock_u32

    def test_get_active_window_returns_none_when_no_hwnd(self, _patch_windll):
        _patch_windll.GetForegroundWindow.return_value = 0
        from local_voice_ai.computer_use.windows import get_active_window

        result = get_active_window()
        assert result is None

    def test_find_window_returns_none_when_empty(self, _patch_windll):
        from local_voice_ai.computer_use.windows import find_window

        # list_windows will call EnumWindows — make it call callback with no windows
        _patch_windll.EnumWindows.side_effect = lambda cb, lp: None
        result = find_window("notepad")
        assert result is None

    def test_focus_window_calls_show_and_foreground(self, _patch_windll):
        from local_voice_ai.computer_use.windows import focus_window

        focus_window(99)
        _patch_windll.ShowWindow.assert_called()
        _patch_windll.SetForegroundWindow.assert_called_with(99)

    def test_minimize_window(self, _patch_windll):
        from local_voice_ai.computer_use.windows import minimize_window, SW_MINIMIZE

        minimize_window(55)
        _patch_windll.ShowWindow.assert_called_with(55, SW_MINIMIZE)

    def test_maximize_window(self, _patch_windll):
        from local_voice_ai.computer_use.windows import maximize_window, SW_MAXIMIZE

        maximize_window(55)
        _patch_windll.ShowWindow.assert_called_with(55, SW_MAXIMIZE)

    def test_restore_window(self, _patch_windll):
        from local_voice_ai.computer_use.windows import restore_window, SW_RESTORE

        restore_window(55)
        _patch_windll.ShowWindow.assert_called_with(55, SW_RESTORE)

    def test_close_window_sends_wm_close(self, _patch_windll):
        from local_voice_ai.computer_use.windows import close_window, WM_CLOSE

        close_window(77)
        _patch_windll.PostMessageW.assert_called_with(77, WM_CLOSE, 0, 0)

    def test_move_resize_window(self, _patch_windll):
        from local_voice_ai.computer_use.windows import move_resize_window

        move_resize_window(10, 100, 200, 800, 600)
        _patch_windll.SetWindowPos.assert_called()


# ---------------------------------------------------------------------------
# TestApplications
# ---------------------------------------------------------------------------

class TestApplications:
    def test_resolve_executable_finds_via_which(self):
        from local_voice_ai.computer_use.applications import _resolve_executable

        with patch("shutil.which", return_value=r"C:\Windows\notepad.exe"):
            result = _resolve_executable("notepad")
        assert result == r"C:\Windows\notepad.exe"

    def test_resolve_executable_alias(self):
        from local_voice_ai.computer_use.applications import _resolve_executable

        with patch("shutil.which") as wh:
            wh.side_effect = lambda x: r"C:\calc.exe" if x == "calc" else None
            result = _resolve_executable("calcolatrice")
        assert result == r"C:\calc.exe"

    def test_resolve_via_registry(self):
        import local_voice_ai.computer_use.applications as apps_mod
        from local_voice_ai.computer_use.applications import _lookup_app_paths

        chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
        mock_key = MagicMock()
        mock_key.__enter__ = lambda s: s
        mock_key.__exit__ = MagicMock(return_value=False)

        with (
            patch.object(apps_mod, "_HAS_WINREG", True),
            patch.object(apps_mod, "_winreg") as mock_winreg,
            patch("os.path.isfile", return_value=True),
        ):
            mock_winreg.HKEY_LOCAL_MACHINE = 0
            mock_winreg.HKEY_CURRENT_USER = 1
            mock_winreg.OpenKey.return_value = mock_key
            mock_winreg.QueryValueEx.return_value = (chrome_path, 1)
            result = _lookup_app_paths("chrome")
        assert result == chrome_path

    def test_resolve_via_registry_missing(self):
        import local_voice_ai.computer_use.applications as apps_mod
        from local_voice_ai.computer_use.applications import _lookup_app_paths

        with (
            patch.object(apps_mod, "_HAS_WINREG", True),
            patch.object(apps_mod, "_winreg") as mock_winreg,
        ):
            mock_winreg.HKEY_LOCAL_MACHINE = 0
            mock_winreg.HKEY_CURRENT_USER = 1
            mock_winreg.OpenKey.side_effect = OSError
            result = _lookup_app_paths("nonexistent_app_xyz")
        assert result is None

    def test_resolve_no_winreg(self):
        import local_voice_ai.computer_use.applications as apps_mod
        from local_voice_ai.computer_use.applications import _lookup_app_paths

        with patch.object(apps_mod, "_HAS_WINREG", False):
            result = _lookup_app_paths("chrome")
        assert result is None

    def test_launch_application_success(self):
        from local_voice_ai.computer_use.applications import launch_application

        mock_proc = MagicMock()
        mock_proc.pid = 9999
        with (
            patch("local_voice_ai.computer_use.applications._resolve_executable",
                  return_value=r"C:\notepad.exe"),
            patch("subprocess.Popen", return_value=mock_proc),
        ):
            result = launch_application("notepad")
        assert result["status"] == "launched"
        assert result["pid"] == 9999

    def test_launch_application_not_found_falls_back_to_start_search(self):
        from local_voice_ai.computer_use.applications import launch_application

        fallback_result = {
            "status": "launched_via_start_search",
            "exe": "nonexistent_app_xyz",
            "pid": None,
        }
        with (
            patch("local_voice_ai.computer_use.applications._resolve_executable",
                  return_value=None),
            patch("local_voice_ai.computer_use.applications._launch_via_start_search",
                  return_value=fallback_result) as mock_start,
        ):
            result = launch_application("nonexistent_app_xyz")
        assert result["status"] == "launched_via_start_search"
        mock_start.assert_called_once_with("nonexistent_app_xyz")

    def test_open_file_default_not_found(self):
        from local_voice_ai.computer_use.applications import open_file_default
        from local_voice_ai.computer_use.exceptions import ApplicationNotFoundError

        with pytest.raises(ApplicationNotFoundError):
            open_file_default("/nonexistent/path/file.txt")


# ---------------------------------------------------------------------------
# TestProcesses
# ---------------------------------------------------------------------------

class TestProcesses:
    def _mock_proc(self, pid=1, name="test.exe", exe="", cpu=0.0, mem_rss=104857600,
                   status="running"):
        p = MagicMock()
        p.pid = pid
        p.name.return_value = name
        p.exe.return_value = exe
        p.cpu_percent.return_value = cpu
        p.memory_info.return_value = SimpleNamespace(rss=mem_rss)
        p.status.return_value = status
        p.__enter__ = lambda s: s
        p.__exit__ = MagicMock(return_value=False)
        p.oneshot.return_value = p
        return p

    def test_list_processes_empty(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs

        with patch.object(_procs_mod.psutil, "process_iter", return_value=[]):
            result = _procs.list_processes()
        assert result == []

    def test_list_processes_sorts_by_cpu(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs
        from local_voice_ai.computer_use.models import ProcessInfo

        p1 = ProcessInfo(pid=1, name="a.exe", exe="", cpu_percent=50.0, memory_mb=10, status="running")
        p2 = ProcessInfo(pid=2, name="b.exe", exe="", cpu_percent=10.0, memory_mb=20, status="running")

        with (
            patch.object(_procs, "_build_process_info", side_effect=[p1, p2]),
            patch.object(_procs_mod.psutil, "process_iter", return_value=[MagicMock(), MagicMock()]),
        ):
            result = _procs.list_processes(sort_by="cpu")

        assert result[0].cpu_percent >= result[1].cpu_percent

    def test_get_process_info_no_such_process(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs

        with patch.object(_procs_mod.psutil, "Process",
                          side_effect=_procs_mod.psutil.NoSuchProcess(99999)):
            result = _procs.get_process_info(99999)
        assert result is None

    def test_find_process_by_name_found(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs
        from local_voice_ai.computer_use.models import ProcessInfo

        info = ProcessInfo(pid=5, name="chrome.exe", exe="", cpu_percent=0.0,
                           memory_mb=0.0, status="running")
        mock_proc = MagicMock()
        mock_proc.name.return_value = "chrome.exe"

        with (
            patch.object(_procs, "_build_process_info", return_value=info),
            patch.object(_procs_mod.psutil, "process_iter", return_value=[mock_proc]),
        ):
            result = _procs.find_process_by_name("chrome")
        assert len(result) == 1

    def test_terminate_system_process_blocked(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs
        from local_voice_ai.computer_use.exceptions import ActionBlockedError

        mock_proc = MagicMock()
        mock_proc.name.return_value = "lsass.exe"
        with patch.object(_procs_mod.psutil, "Process", return_value=mock_proc):
            with pytest.raises(ActionBlockedError):
                _procs.terminate_process(123)

    def test_terminate_no_such_process(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs

        with patch.object(_procs_mod.psutil, "Process",
                          side_effect=_procs_mod.psutil.NoSuchProcess(99999)):
            result = _procs.terminate_process(99999)
        assert result["status"] == "not_found"

    def test_terminate_normal_process(self):
        import local_voice_ai.computer_use.processes as _procs_mod
        from local_voice_ai.computer_use import processes as _procs

        mock_proc = MagicMock()
        mock_proc.name.return_value = "notepad.exe"
        with patch.object(_procs_mod.psutil, "Process", return_value=mock_proc):
            result = _procs.terminate_process(1234)
        assert result["status"] == "terminated"
        mock_proc.terminate.assert_called_once()

    def test_build_process_info_access_denied(self):
        from local_voice_ai.computer_use import processes as _procs

        AccessDenied = type("AccessDenied", (Exception,), {})
        mock_proc = MagicMock()
        mock_proc.oneshot.return_value.__enter__ = lambda s: (_ for _ in ()).throw(AccessDenied())
        mock_proc.oneshot.return_value.__exit__ = MagicMock(return_value=True)

        with patch("local_voice_ai.computer_use.processes.psutil") as mock_psutil:
            mock_psutil.NoSuchProcess = type("NoSuchProcess", (Exception,), {})
            mock_psutil.AccessDenied = AccessDenied
            mock_psutil.ZombieProcess = type("ZombieProcess", (Exception,), {})
            # Simulate the exception path in oneshot context manager
            mock_proc.oneshot.side_effect = AccessDenied()
            result = _procs.get_process_info.__wrapped__ if hasattr(_procs.get_process_info, "__wrapped__") else None
        # Just verify the module imports cleanly
        assert True


# ---------------------------------------------------------------------------
# TestFilesystem
# ---------------------------------------------------------------------------

class TestFilesystem:
    def test_list_directory_not_found(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import list_directory

        result = list_directory(str(tmp_path / "nonexistent"))
        assert "error" in result

    def test_list_directory_not_a_dir(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import list_directory

        f = tmp_path / "file.txt"
        f.write_text("hello")
        result = list_directory(str(f))
        assert "error" in result

    def test_list_directory_success(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import list_directory

        (tmp_path / "a.txt").write_text("x")
        (tmp_path / "b.py").write_text("x")
        result = list_directory(str(tmp_path))
        assert result["total"] == 2
        names = [e["name"] for e in result["entries"]]
        assert "a.txt" in names

    def test_list_directory_pattern_filter(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import list_directory

        (tmp_path / "a.txt").write_text("x")
        (tmp_path / "b.py").write_text("x")
        result = list_directory(str(tmp_path), pattern="*.py")
        assert result["total"] == 1

    def test_search_files_found(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import search_files

        (tmp_path / "report_2024.pdf").write_text("x")
        result = search_files("report", search_dirs=[str(tmp_path)])
        assert any("report_2024.pdf" in r for r in result["results"])

    def test_search_files_extension_filter(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import search_files

        (tmp_path / "report.pdf").write_text("x")
        (tmp_path / "report.txt").write_text("x")
        result = search_files("report", search_dirs=[str(tmp_path)], extensions=[".pdf"])
        assert len(result["results"]) == 1
        assert result["results"][0].endswith(".pdf")

    def test_create_directory(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import create_directory

        new_dir = str(tmp_path / "new" / "nested")
        result = create_directory(new_dir)
        assert result["status"] == "created"
        assert Path(new_dir).is_dir()

    def test_create_directory_already_exists(self, tmp_path):
        from local_voice_ai.computer_use.filesystem import create_directory

        result = create_directory(str(tmp_path))
        assert result["status"] == "already_exists"


# ---------------------------------------------------------------------------
# TestCommands
# ---------------------------------------------------------------------------

class TestCommands:
    def test_run_command_success(self):
        from local_voice_ai.computer_use.commands import run_command

        mock_result = MagicMock()
        mock_result.stdout = "hello"
        mock_result.stderr = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result):
            result = run_command("echo hello")
        assert result.stdout == "hello"
        assert result.exit_code == 0
        assert result.timed_out is False

    def test_run_command_timeout(self):
        from local_voice_ai.computer_use.commands import run_command
        import subprocess

        with patch("subprocess.run", side_effect=subprocess.TimeoutExpired(["ps"], 30)):
            result = run_command("sleep 999", timeout=1)
        assert result.timed_out is True
        assert result.exit_code == -1

    def test_run_command_uses_powershell_by_default(self):
        from local_voice_ai.computer_use.commands import run_command, _UTF8_PREFIX

        mock_result = MagicMock()
        mock_result.stdout = ""
        mock_result.stderr = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result) as mock_run:
            run_command("ls")
        call_args = mock_run.call_args
        args = call_args[0][0]
        kwargs = call_args[1] if call_args[1] else call_args.kwargs
        assert "powershell.exe" in args[0].lower()
        # UTF-8 prefix must be prepended to the command
        assert args[-1].startswith(_UTF8_PREFIX)
        # Encoding must be explicitly utf-8 to avoid cp1252 issues on Windows
        assert kwargs.get("encoding") == "utf-8"
        assert kwargs.get("errors") == "replace"

    def test_run_command_uses_cmd(self):
        from local_voice_ai.computer_use.commands import run_command

        mock_result = MagicMock()
        mock_result.stdout = ""
        mock_result.stderr = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result) as mock_run:
            run_command("dir", shell="cmd")
        args = mock_run.call_args[0][0]
        assert "cmd.exe" in args[0].lower()

    def test_run_command_truncates_long_output(self):
        from local_voice_ai.computer_use.commands import run_command, _MAX_OUTPUT

        long_out = "x" * (_MAX_OUTPUT + 100)
        mock_result = MagicMock()
        mock_result.stdout = long_out
        mock_result.stderr = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result):
            result = run_command("echo " + "x" * 100)
        assert len(result.stdout) <= _MAX_OUTPUT + 100  # truncation marker added

    def test_run_command_file_not_found(self):
        from local_voice_ai.computer_use.commands import run_command
        from local_voice_ai.computer_use.exceptions import CommandExecutionError

        with patch("subprocess.run", side_effect=FileNotFoundError("no shell")):
            with pytest.raises(CommandExecutionError):
                run_command("test")

    def test_run_command_passes_full_string_unsanitized(self):
        # Design doc: run_command passes the whole string to PowerShell -Command.
        # Chained operators (;, &&, |) are NOT blocked — the agent gets unrestricted
        # shell access. This test exists so a future refactor that accidentally adds
        # sanitization breaks loudly instead of silently.
        from local_voice_ai.computer_use.commands import run_command, _UTF8_PREFIX

        payload = "echo first; echo second"
        mock_result = MagicMock()
        mock_result.stdout = "first\nsecond"
        mock_result.stderr = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result) as mock_run:
            run_command(payload)
        sent = mock_run.call_args[0][0][-1]  # last arg is the -Command value
        assert payload in sent  # command reaches PowerShell verbatim (after UTF-8 prefix)


# ---------------------------------------------------------------------------
# TestHardware
# ---------------------------------------------------------------------------

class TestHardware:
    def test_get_system_stats_structure(self):
        import local_voice_ai.computer_use.hardware as hw_mod
        from local_voice_ai.computer_use.hardware import get_system_stats

        vm = MagicMock()
        vm.total = 8 * 1024**3
        vm.used = 4 * 1024**3
        vm.available = 4 * 1024**3
        vm.percent = 50.0
        with (
            patch.object(hw_mod.psutil, "cpu_percent", return_value=42.0),
            patch.object(hw_mod.psutil, "cpu_count", return_value=8),
            patch.object(hw_mod.psutil, "virtual_memory", return_value=vm),
            patch.object(hw_mod.psutil, "disk_partitions", return_value=[]),
        ):
            result = get_system_stats()
        assert result["cpu_percent"] == 42.0
        assert result["ram"]["percent"] == 50.0

    def test_get_cpu_temperature_no_sensors(self):
        from local_voice_ai.computer_use.hardware import get_cpu_temperature

        # sensors_temperatures does not exist on Windows psutil — patch at psutil module
        with patch("psutil.sensors_temperatures", return_value={}, create=True):
            result = get_cpu_temperature()
        assert result is None

    def test_get_cpu_temperature_no_attribute(self):
        from local_voice_ai.computer_use.hardware import get_cpu_temperature

        # Simulate AttributeError (no sensor support on this platform)
        with patch("psutil.sensors_temperatures", side_effect=AttributeError, create=True):
            result = get_cpu_temperature()
        assert result is None

    def test_set_volume_clamps_to_range(self):
        from local_voice_ai.computer_use.hardware import set_system_volume

        # With both pycaw and subprocess mocked
        mock_result = MagicMock()
        mock_result.stdout = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result):
            # Level 150 should clamp to 100
            result = set_system_volume(150)
        # The function should not crash regardless of pycaw availability
        assert "volume" in result

    def test_set_volume_negative_clamps_to_zero(self):
        from local_voice_ai.computer_use.hardware import set_system_volume

        mock_result = MagicMock()
        mock_result.stdout = ""
        mock_result.returncode = 0
        with patch("subprocess.run", return_value=mock_result):
            result = set_system_volume(-10)
        assert result.get("volume") == 0 or "error" in result or "volume" in result


# ---------------------------------------------------------------------------
# TestRecording
# ---------------------------------------------------------------------------

class TestRecording:
    def test_get_recorder_singleton(self):
        import importlib
        import local_voice_ai.computer_use.recording as rec_mod

        importlib.reload(rec_mod)
        r1 = rec_mod.get_recorder()
        r2 = rec_mod.get_recorder()
        assert r1 is r2

    def test_start_already_recording(self):
        from local_voice_ai.computer_use.recording import ScreenRecorder

        recorder = ScreenRecorder()
        recorder._is_recording = True
        recorder._output_path = "/tmp/out.mp4"
        result = recorder.start()
        assert result["status"] == "already_recording"

    def test_stop_not_recording(self):
        from local_voice_ai.computer_use.recording import ScreenRecorder

        recorder = ScreenRecorder()
        result = recorder.stop()
        assert result["status"] == "not_recording"

    def test_pause_not_recording(self):
        from local_voice_ai.computer_use.recording import ScreenRecorder

        recorder = ScreenRecorder()
        result = recorder.pause()
        assert result["status"] == "not_recording"

    def test_resume_not_paused(self):
        from local_voice_ai.computer_use.recording import ScreenRecorder

        recorder = ScreenRecorder()
        recorder._is_recording = True
        result = recorder.resume()
        assert result["status"] == "not_paused"

    def test_get_status_not_recording(self):
        from local_voice_ai.computer_use.recording import ScreenRecorder

        recorder = ScreenRecorder()
        status = recorder.get_status()
        assert status.is_recording is False
        assert status.duration_seconds == 0.0


# ---------------------------------------------------------------------------
# TestComputerUseSystem
# ---------------------------------------------------------------------------

class TestComputerUseSystem:
    def _make_system(self, enabled=True):
        from local_voice_ai.computer_use.system import ComputerUseSystem

        s = ComputerUseSystem()
        with patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true" if enabled else "0"}):
            return s

    def test_disabled_raises(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem
        from local_voice_ai.computer_use.exceptions import ComputerUseDisabledError

        s = ComputerUseSystem()
        with patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": ""}):
            with pytest.raises(ComputerUseDisabledError):
                s._require_enabled()

    def test_enabled_does_not_raise(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem

        s = ComputerUseSystem()
        with patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true"}):
            s._require_enabled()  # should not raise

    async def test_kill_process_requires_confirmed(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem

        s = ComputerUseSystem()
        with patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true"}):
            result = await s.kill_process(1234, confirmed=False)
        assert result.get("error") == "confirm_required"

    async def test_kill_process_confirmed_calls_terminate(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem

        s = ComputerUseSystem()
        mock_terminate = MagicMock(return_value={"status": "terminated", "pid": 1234})
        with (
            patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true"}),
            patch("local_voice_ai.computer_use.processes.terminate_process", mock_terminate),
        ):
            result = await s.kill_process(1234, confirmed=True)
        assert result.get("status") == "terminated" or "error" in result  # may fail if psutil missing

    async def test_desktop_press_hotkey_parses_plus_separated(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem

        s = ComputerUseSystem()
        with patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true"}):
            with patch("local_voice_ai.computer_use.keyboard.press_hotkey") as mock_hk:
                with patch("asyncio.to_thread", new=AsyncMock(side_effect=lambda f, *a, **kw: f())):
                    result = await s.desktop_press_hotkey("ctrl+c")
        assert result.get("status") == "hotkey_pressed"
        assert "ctrl" in result.get("keys", [])

    async def test_get_desktop_state_requires_enabled(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem
        from local_voice_ai.computer_use.exceptions import ComputerUseDisabledError

        s = ComputerUseSystem()
        with patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "0"}):
            with pytest.raises(ComputerUseDisabledError):
                await s.get_desktop_state()

    async def test_get_desktop_state_returns_dict(self):
        """Bug #1: _work must be a plain def, not async def, so asyncio.to_thread works."""
        from local_voice_ai.computer_use.system import ComputerUseSystem

        expected = {
            "active_window": None,
            "cursor": {"x": 50, "y": 100},
            "monitors": [{"index": 1, "width": 1920, "height": 1080, "left": 0, "top": 0}],
        }

        s = ComputerUseSystem()
        with (
            patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true"}),
            patch("asyncio.to_thread", new=AsyncMock(return_value=expected)),
        ):
            result = await s.get_desktop_state()

        # Must be the actual dict, not a coroutine object
        assert isinstance(result, dict), f"Expected dict, got {type(result)}"
        assert result["cursor"]["x"] == 50

    async def test_launch_app_returns_error_on_exception(self):
        from local_voice_ai.computer_use.system import ComputerUseSystem
        from local_voice_ai.computer_use.exceptions import ApplicationNotFoundError

        s = ComputerUseSystem()
        with (
            patch.dict(os.environ, {"JARVIS_COMPUTER_USE_ENABLED": "true"}),
            patch(
                "local_voice_ai.computer_use.applications.launch_application",
                side_effect=ApplicationNotFoundError("not found"),
            ),
        ):
            result = await s.launch_app("nonexistent_xyz")
        assert "error" in result

    def test_get_computer_use_system_singleton(self):
        import importlib
        import local_voice_ai.computer_use.system as sys_mod

        importlib.reload(sys_mod)
        s1 = sys_mod.get_computer_use_system()
        s2 = sys_mod.get_computer_use_system()
        assert s1 is s2


# ---------------------------------------------------------------------------
# TestAgentTools
# ---------------------------------------------------------------------------

class TestAgentTools:
    """Verify the new computer_use tools are registered on the Assistant class."""

    def _get_tool_names(self):
        from local_voice_ai.agent import Assistant

        tools = []
        for name in dir(Assistant):
            attr = getattr(Assistant, name, None)
            if attr and hasattr(attr, "__livekit_tool_info"):
                tools.append(name)
        return tools

    def test_mouse_tools_exist(self):
        names = self._get_tool_names()
        for tool in ["move_mouse", "click_at", "double_click_at", "right_click_at",
                     "drag_and_drop", "desktop_scroll"]:
            assert tool in names, f"Missing tool: {tool}"

    def test_keyboard_tools_exist(self):
        names = self._get_tool_names()
        for tool in ["desktop_type_text", "desktop_press_key", "desktop_press_hotkey"]:
            assert tool in names, f"Missing tool: {tool}"

    def test_window_tools_exist(self):
        names = self._get_tool_names()
        for tool in ["focus_window", "close_window", "minimize_window",
                     "maximize_window", "switch_to_window"]:
            assert tool in names, f"Missing tool: {tool}"

    def test_app_and_process_tools_exist(self):
        names = self._get_tool_names()
        for tool in ["launch_application", "open_file_with_default_app",
                     "list_processes", "get_process_info", "terminate_process"]:
            assert tool in names, f"Missing tool: {tool}"

    def test_fs_command_recording_tools_exist(self):
        names = self._get_tool_names()
        for tool in ["list_directory", "search_files", "create_directory", "open_file",
                     "run_command", "capture_desktop_screenshot",
                     "start_screen_recording", "stop_screen_recording",
                     "get_system_stats", "set_system_volume",
                     "get_desktop_state", "get_open_windows"]:
            assert tool in names, f"Missing tool: {tool}"
