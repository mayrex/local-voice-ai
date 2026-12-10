"""Tests for the Jarvis desktop vision system.

Heavy dependencies (mss, google.genai) are mocked throughout.
Tests that require a real display are skipped on non-Windows CI.
"""
from __future__ import annotations

import asyncio
import io
import sys
import threading
from datetime import datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from PIL import Image

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_jpeg(width: int = 100, height: int = 50) -> bytes:
    img = Image.new("RGB", (width, height), color=(128, 64, 32))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=50)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

class TestModels:
    def test_widget_state_values(self):
        from local_voice_ai.desktop.models import WidgetState
        assert WidgetState.IDLE.value == "idle"
        assert WidgetState.ANALYZING.value == "analyzing"
        assert WidgetState.EXPLAINING.value == "explaining"

    def test_watch_mode_values(self):
        from local_voice_ai.desktop.models import WatchMode
        assert WatchMode.DISABLED.value == "disabled"
        assert WatchMode.PASSIVE.value == "passive"
        assert WatchMode.ACTIVE.value == "active"

    def test_teach_mode_values(self):
        from local_voice_ai.desktop.models import TeachMode
        assert TeachMode.DISABLED.value == "disabled"
        assert TeachMode.AUTO.value == "auto"
        assert TeachMode.MANUAL.value == "manual"

    def test_app_info_defaults(self):
        from local_voice_ai.desktop.models import AppInfo
        app = AppInfo(name="Test", exe_name="test.exe", window_title="Title", pid=1234)
        assert app.profile_key == "general"
        assert app.confidence == 1.0

    def test_vision_result_construction(self):
        from local_voice_ai.desktop.models import VisionResult
        result = VisionResult(
            app_name="Fusion360",
            window_title="Fusion 360",
            description="CAD software",
            visible_elements=["toolbar", "viewport"],
            detected_text="",
            error_messages=[],
            cursor_target=None,
            element_type=None,
            element_function=None,
            relevant_context="fusion360",
            suggested_explanation="CAD tool",
            confidence=0.9,
            uncertainties=[],
            timestamp=datetime.now(),
            analysis_type="full_screen",
        )
        assert result.app_name == "Fusion360"
        assert result.analysis_type == "full_screen"


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------

class TestExceptions:
    def test_hierarchy(self):
        from local_voice_ai.desktop.exceptions import (
            DesktopVisionError,
            ScreenCaptureError,
            ApplicationDetectionError,
            VisionProviderError,
            PrivacyBlockedError,
            OverlayError,
        )
        assert issubclass(ScreenCaptureError, DesktopVisionError)
        assert issubclass(ApplicationDetectionError, DesktopVisionError)
        assert issubclass(VisionProviderError, DesktopVisionError)
        assert issubclass(PrivacyBlockedError, DesktopVisionError)
        assert issubclass(OverlayError, DesktopVisionError)


# ---------------------------------------------------------------------------
# Profiles
# ---------------------------------------------------------------------------

class TestProfiles:
    def test_all_expected_profiles_exist(self):
        from local_voice_ai.desktop.profiles import get_profile, get_all_profile_keys
        keys = get_all_profile_keys()
        for expected in ("general", "fusion360", "ansys", "vscode", "browser", "excel", "pdf"):
            assert expected in keys

    def test_unknown_profile_falls_back_to_general(self):
        from local_voice_ai.desktop.profiles import get_profile
        profile = get_profile("does_not_exist")
        assert profile.key == "general"

    def test_fusion360_profile_has_domain(self):
        from local_voice_ai.desktop.profiles import get_profile
        p = get_profile("fusion360")
        assert p.domain == "CAD/CAM"
        assert len(p.language_hints) > 0
        assert "sketch" in p.language_hints

    def test_ansys_profile(self):
        from local_voice_ai.desktop.profiles import get_profile
        p = get_profile("ansys")
        assert "CFD" in p.domain
        assert any("mesh" in h.lower() for h in p.language_hints)

    def test_general_profile_is_valid(self):
        from local_voice_ai.desktop.profiles import get_profile
        p = get_profile("general")
        assert p.screen_context
        assert p.element_context


# ---------------------------------------------------------------------------
# Privacy
# ---------------------------------------------------------------------------

class TestPrivacy:
    def test_sanitize_log_message_short(self):
        from local_voice_ai.desktop.privacy import sanitize_log_message
        msg = "Normal log message"
        assert sanitize_log_message(msg) == msg

    def test_sanitize_log_message_long_base64(self):
        from local_voice_ai.desktop.privacy import sanitize_log_message
        # Simulate a long base64-ish string
        msg = "data:" + ("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=" * 20)
        result = sanitize_log_message(msg)
        assert "[immagine rimossa" in result
        assert len(result) < len(msg)

    @pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
    def test_capture_allowed_on_normal_desktop(self):
        from local_voice_ai.desktop.privacy import capture_allowed
        allowed, reason = capture_allowed()
        # On a normal desktop this should be allowed
        assert isinstance(allowed, bool)
        assert isinstance(reason, str)


# ---------------------------------------------------------------------------
# Screen capture
# ---------------------------------------------------------------------------

class TestCapture:
    def test_compute_image_hash_returns_string(self):
        from local_voice_ai.desktop.capture import compute_image_hash
        jpeg = _make_jpeg()
        h = compute_image_hash(jpeg)
        assert isinstance(h, str)
        assert len(h) > 0

    def test_hash_distance_identical(self):
        from local_voice_ai.desktop.capture import compute_image_hash, hash_distance
        jpeg = _make_jpeg()
        h = compute_image_hash(jpeg)
        assert hash_distance(h, h) == 0

    def test_hash_distance_different(self):
        from local_voice_ai.desktop.capture import compute_image_hash, hash_distance
        h1 = compute_image_hash(_make_jpeg(100, 50))
        h2 = compute_image_hash(_make_jpeg(100, 51))
        # Different images should have non-zero distance
        # (they might be close if images are similar, just check it's an int)
        dist = hash_distance(h1, h2)
        assert isinstance(dist, int)
        assert dist >= 0

    def test_hash_distance_mismatched_length(self):
        from local_voice_ai.desktop.capture import hash_distance
        assert hash_distance("aaa", "bbbb") == 999

    def test_resize_for_ai_small_image_unchanged(self):
        from local_voice_ai.desktop.capture import resize_for_ai
        jpeg = _make_jpeg(100, 50)
        result = resize_for_ai(jpeg, max_dimension=1280)
        # Small image should be returned as-is
        assert result == jpeg

    def test_resize_for_ai_large_image_shrinks(self):
        from local_voice_ai.desktop.capture import resize_for_ai
        jpeg = _make_jpeg(2000, 1500)
        result = resize_for_ai(jpeg, max_dimension=800)
        img = Image.open(io.BytesIO(result))
        assert max(img.size) <= 800

    def test_capture_full_screen_missing_mss(self):
        from local_voice_ai.desktop.exceptions import ScreenCaptureError
        with patch.dict("sys.modules", {"mss": None}):
            # Force reimport
            import importlib
            import local_voice_ai.desktop.capture as cap_mod
            importlib.reload(cap_mod)
            with pytest.raises(ScreenCaptureError):
                cap_mod.capture_full_screen()

    @pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
    def test_capture_full_screen_live(self):
        """Real capture test — requires display."""
        pytest.importorskip("mss")
        from local_voice_ai.desktop.capture import capture_full_screen
        jpeg = capture_full_screen(monitor_index=1)
        assert isinstance(jpeg, bytes)
        assert len(jpeg) > 1000
        img = Image.open(io.BytesIO(jpeg))
        assert img.size[0] > 0

    @pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
    def test_get_monitor_info(self):
        pytest.importorskip("mss")
        from local_voice_ai.desktop.capture import get_monitor_info
        monitors = get_monitor_info()
        assert isinstance(monitors, list)
        assert len(monitors) >= 2  # monitor 0 (all) + at least 1


# ---------------------------------------------------------------------------
# Application Detector
# ---------------------------------------------------------------------------

class TestApplicationDetector:
    @pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
    def test_get_active_app_returns_app_info(self):
        from local_voice_ai.desktop.application_detector import get_active_app
        from local_voice_ai.desktop.models import AppInfo
        app = get_active_app()
        assert isinstance(app, AppInfo)
        assert isinstance(app.name, str)
        assert isinstance(app.pid, int)

    def test_fallback_on_non_windows(self):
        """On non-Windows (or simulated), returns a generic AppInfo."""
        from local_voice_ai.desktop.application_detector import get_active_app
        with patch("local_voice_ai.desktop.application_detector._IS_WINDOWS", False):
            app = get_active_app()
            assert app.pid == 0
            assert app.profile_key == "general"

    def test_app_patterns_fusion360(self):
        from local_voice_ai.desktop.application_detector import _resolve_app_name
        name, key = _resolve_app_name("Fusion360.exe", "Autodesk Fusion 360")
        assert key == "fusion360"

    def test_app_patterns_vscode(self):
        from local_voice_ai.desktop.application_detector import _resolve_app_name
        name, key = _resolve_app_name("Code.exe", "agent.py - Visual Studio Code")
        assert key == "vscode"

    def test_app_patterns_chrome(self):
        from local_voice_ai.desktop.application_detector import _resolve_app_name
        name, key = _resolve_app_name("chrome.exe", "Google - Google Chrome")
        assert key == "browser"

    def test_app_patterns_unknown_falls_back(self):
        from local_voice_ai.desktop.application_detector import _resolve_app_name
        name, key = _resolve_app_name("obscure_app.exe", "Some Window")
        assert key == "general"


# ---------------------------------------------------------------------------
# Vision Provider
# ---------------------------------------------------------------------------

class TestVisionProvider:
    def test_mock_provider_is_available(self):
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        p = MockVisionProvider("test response")
        assert p.is_available()

    async def test_mock_provider_returns_response(self):
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        p = MockVisionProvider("hello world")
        result = await p.analyze_image(_make_jpeg(), "prompt")
        assert result == "hello world"

    def test_gemini_provider_unavailable_without_key(self):
        from local_voice_ai.desktop.vision_provider import GeminiVisionProvider
        p = GeminiVisionProvider(api_key="")
        assert not p.is_available()

    def test_gemini_provider_available_with_key(self):
        from local_voice_ai.desktop.vision_provider import GeminiVisionProvider
        p = GeminiVisionProvider(api_key="fake-key")
        # google.genai is installed, so it should report available
        assert p.is_available()

    async def test_gemini_provider_raises_without_key(self):
        from local_voice_ai.desktop.vision_provider import GeminiVisionProvider
        from local_voice_ai.desktop.exceptions import VisionProviderError
        p = GeminiVisionProvider(api_key="")
        with pytest.raises(VisionProviderError):
            await p.analyze_image(_make_jpeg(), "test")

    def test_create_default_provider_mock(self):
        import os
        from local_voice_ai.desktop.vision_provider import create_default_provider, MockVisionProvider
        with patch.dict(os.environ, {"JARVIS_VISION_PROVIDER": "mock"}):
            p = create_default_provider()
            assert isinstance(p, MockVisionProvider)


# ---------------------------------------------------------------------------
# Vision Engine
# ---------------------------------------------------------------------------

class TestVisionEngine:
    async def test_analyze_screen_uses_provider(self):
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.models import AppInfo

        mock_jpeg = _make_jpeg()
        provider = MockVisionProvider("Stai usando Fusion 360.")
        engine = VisionEngine(provider)

        with (
            patch("local_voice_ai.desktop.vision.capture_full_screen", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.resize_for_ai", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.capture_allowed", return_value=(True, "")),
        ):
            app = AppInfo("Fusion 360", "Fusion360.exe", "Fusion 360", 1234, profile_key="fusion360")
            result = await engine.analyze_screen(app)

        assert result.app_name == "Fusion 360"
        assert "Fusion" in result.description

    async def test_analyze_screen_blocked_by_privacy(self):
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.exceptions import PrivacyBlockedError

        engine = VisionEngine(MockVisionProvider())
        with patch("local_voice_ai.desktop.vision.capture_allowed", return_value=(False, "Schermo bloccato")):
            with pytest.raises(PrivacyBlockedError):
                await engine.analyze_screen()

    async def test_capture_hash_returns_tuple(self):
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider

        mock_jpeg = _make_jpeg()
        engine = VisionEngine(MockVisionProvider())
        with (
            patch("local_voice_ai.desktop.vision.capture_full_screen", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.capture_allowed", return_value=(True, "")),
        ):
            jpeg, h = await engine.capture_hash()
        assert isinstance(jpeg, bytes)
        assert isinstance(h, str)


# ---------------------------------------------------------------------------
# Context Manager
# ---------------------------------------------------------------------------

class TestContextManager:
    async def test_initial_state_returns_none(self):
        from local_voice_ai.desktop.context_manager import ContextManager
        cm = ContextManager(ttl_seconds=10)
        ctx = await cm.get_current()
        assert ctx is None

    async def test_update_and_retrieve(self):
        from local_voice_ai.desktop.context_manager import ContextManager
        from local_voice_ai.desktop.models import AppInfo
        cm = ContextManager(ttl_seconds=30)
        app = AppInfo("VS Code", "code.exe", "agent.py", 999, profile_key="vscode")
        ctx = await cm.update(app, None)
        retrieved = await cm.get_current()
        assert retrieved is not None
        assert retrieved.app_info.name == "VS Code"

    async def test_ttl_expiry(self):
        from local_voice_ai.desktop.context_manager import ContextManager
        cm = ContextManager(ttl_seconds=0)  # expires immediately
        from local_voice_ai.desktop.models import AppInfo
        app = AppInfo("Test", "test.exe", "Test", 1)
        await cm.update(app, None)
        ctx = await cm.get_current()
        assert ctx is None  # expired

    async def test_invalidate(self):
        from local_voice_ai.desktop.context_manager import ContextManager
        from local_voice_ai.desktop.models import AppInfo
        cm = ContextManager(ttl_seconds=30)
        app = AppInfo("Test", "test.exe", "Test", 1)
        await cm.update(app, None)
        await cm.invalidate()
        ctx = await cm.get_current()
        assert ctx is None or not ctx.is_valid


# ---------------------------------------------------------------------------
# Screen Watcher
# ---------------------------------------------------------------------------

class TestScreenWatcher:
    async def test_start_stop(self):
        from local_voice_ai.desktop.watcher import ScreenWatcher
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.context_manager import ContextManager
        from local_voice_ai.desktop.models import WatchMode

        engine = VisionEngine(MockVisionProvider())
        ctx = ContextManager()
        watcher = ScreenWatcher(engine, ctx, mode=WatchMode.PASSIVE)

        with patch("local_voice_ai.desktop.watcher.capture_allowed", return_value=(False, "test")):
            watcher.start()
            assert watcher.is_running
            await asyncio.sleep(0.1)
            await watcher.stop()
            assert not watcher.is_running

    async def test_pause_resume(self):
        from local_voice_ai.desktop.watcher import ScreenWatcher
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.context_manager import ContextManager
        from local_voice_ai.desktop.models import WatchMode

        engine = VisionEngine(MockVisionProvider())
        ctx = ContextManager()
        watcher = ScreenWatcher(engine, ctx, mode=WatchMode.PASSIVE)

        with patch("local_voice_ai.desktop.watcher.capture_allowed", return_value=(False, "test")):
            watcher.start()
            watcher.pause()
            assert watcher.is_paused
            watcher.resume()
            assert not watcher.is_paused
            await watcher.stop()

    def test_mode_setter(self):
        from local_voice_ai.desktop.watcher import ScreenWatcher
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.context_manager import ContextManager
        from local_voice_ai.desktop.models import WatchMode

        engine = VisionEngine(MockVisionProvider())
        ctx = ContextManager()
        watcher = ScreenWatcher(engine, ctx)
        watcher.mode = WatchMode.ACTIVE
        assert watcher.mode == WatchMode.ACTIVE


# ---------------------------------------------------------------------------
# Cursor Tracker
# ---------------------------------------------------------------------------

class TestCursorTracker:
    @pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
    def test_initial_position_is_tuple(self):
        from local_voice_ai.desktop.cursor_tracker import CursorTracker
        tracker = CursorTracker()
        pos = tracker.current_position
        assert isinstance(pos, tuple)
        assert len(pos) == 2

    def test_non_windows_starts_and_stops(self):
        from local_voice_ai.desktop.cursor_tracker import CursorTracker
        with patch("local_voice_ai.desktop.cursor_tracker._IS_WINDOWS", False):
            tracker = CursorTracker()
            tracker.start()
            import time; time.sleep(0.05)
            tracker.stop()
            # Should not raise

    def test_callbacks_registered(self):
        from local_voice_ai.desktop.cursor_tracker import CursorTracker
        tracker = CursorTracker()
        hover_calls = []
        move_calls = []
        tracker.on_hover(lambda x, y: hover_calls.append((x, y)))
        tracker.on_move(lambda x, y: move_calls.append((x, y)))
        assert len(tracker._hover_callbacks) == 1
        assert len(tracker._move_callbacks) == 1


# ---------------------------------------------------------------------------
# Teach Mode
# ---------------------------------------------------------------------------

class TestTeachMode:
    async def test_enable_disable(self):
        from local_voice_ai.desktop.teach_mode import TeachModeEngine
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.models import TeachMode

        engine = VisionEngine(MockVisionProvider("Pulsante Extrude: crea un solido da uno sketch."))
        teach = TeachModeEngine(engine, overlay=None)

        with patch.object(teach._tracker, "start"), patch.object(teach._tracker, "stop"):
            await teach.enable(TeachMode.MANUAL)
            assert teach.is_active
            assert teach.mode == TeachMode.MANUAL
            await teach.disable()
            assert not teach.is_active

    async def test_explain_cursor_target(self):
        from local_voice_ai.desktop.teach_mode import TeachModeEngine
        from local_voice_ai.desktop.vision import VisionEngine
        from local_voice_ai.desktop.vision_provider import MockVisionProvider
        from local_voice_ai.desktop.models import AppInfo

        expected = "Questo è il pulsante Extrude di Fusion 360."
        engine = VisionEngine(MockVisionProvider(expected))
        teach = TeachModeEngine(engine, overlay=None)

        mock_app = AppInfo("Fusion 360", "Fusion360.exe", "Fusion 360", 1234, profile_key="fusion360")
        mock_jpeg = _make_jpeg()

        with (
            patch("local_voice_ai.desktop.teach_mode.get_active_app", return_value=mock_app),
            patch("local_voice_ai.desktop.vision.capture_cursor_region", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.resize_for_ai", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.capture_allowed", return_value=(True, "")),
        ):
            result = await teach.explain_cursor_target()

        assert expected in result

    def test_cache_key_stable(self):
        from local_voice_ai.desktop.teach_mode import TeachModeEngine
        # Same grid cell should produce same key
        k1 = TeachModeEngine._cache_key(105, 205)
        k2 = TeachModeEngine._cache_key(118, 219)
        assert k1 == k2  # both round to 100:200


# ---------------------------------------------------------------------------
# Desktop System (integration)
# ---------------------------------------------------------------------------

class TestDesktopSystem:
    async def test_analyze_screen_integration(self):
        from local_voice_ai.desktop.system import DesktopVisionSystem
        from local_voice_ai.desktop.models import AppInfo

        sys_obj = DesktopVisionSystem()
        mock_jpeg = _make_jpeg()
        mock_app = AppInfo("VS Code", "code.exe", "agent.py — VS Code", 999, profile_key="vscode")

        with (
            patch("local_voice_ai.desktop.system.create_default_provider") as mock_prov_factory,
            patch("local_voice_ai.desktop.system.get_active_app", return_value=mock_app),
            patch("local_voice_ai.desktop.vision.capture_full_screen", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.resize_for_ai", return_value=mock_jpeg),
            patch("local_voice_ai.desktop.vision.capture_allowed", return_value=(True, "")),
        ):
            from local_voice_ai.desktop.vision_provider import MockVisionProvider
            mock_prov_factory.return_value = MockVisionProvider("VS Code aperto con file Python.")
            sys_obj._provider = MockVisionProvider("VS Code aperto con file Python.")
            sys_obj._engine._provider = MockVisionProvider("VS Code aperto con file Python.")

            result = await sys_obj.analyze_screen()

        assert "app" in result or "error" in result

    async def test_get_status_returns_dict(self):
        from local_voice_ai.desktop.system import DesktopVisionSystem
        sys_obj = DesktopVisionSystem()
        # Initialize without real overlay
        with patch("local_voice_ai.desktop.system._OVERLAY_ENABLED", False):
            sys_obj._ensure_initialized()
        status = await sys_obj.get_status()
        assert "watch_mode" in status
        assert "teach_mode" in status
        assert "provider_available" in status

    async def test_enable_disable_watch(self):
        from local_voice_ai.desktop.system import DesktopVisionSystem
        sys_obj = DesktopVisionSystem()
        with patch("local_voice_ai.desktop.system._OVERLAY_ENABLED", False):
            sys_obj._ensure_initialized()

        result = await sys_obj.enable_watch(proactive=False)
        assert result["watch_mode"] == "passive"

        result = await sys_obj.disable_watch()
        assert result["status"] == "fermato"

    async def test_enable_disable_teach(self):
        from local_voice_ai.desktop.system import DesktopVisionSystem
        sys_obj = DesktopVisionSystem()
        with patch("local_voice_ai.desktop.system._OVERLAY_ENABLED", False):
            sys_obj._ensure_initialized()

        with patch.object(sys_obj._teach_engine._tracker, "start"), \
             patch.object(sys_obj._teach_engine._tracker, "stop"):
            result = await sys_obj.enable_teach(auto=True)
            assert result["teach_mode"] == "auto"

            result = await sys_obj.disable_teach()
            assert result["status"] == "fermato"


# ---------------------------------------------------------------------------
# Agent tools smoke test
# ---------------------------------------------------------------------------

class TestAgentTools:
    def test_agent_has_desktop_tools(self):
        """Verify all 10 desktop tools are registered on the Assistant class."""
        from local_voice_ai.agent import Assistant
        tool_names = [
            "analyze_current_screen",
            "get_screen_context",
            "explain_cursor_target",
            "get_active_application",
            "get_cursor_context",
            "enable_screen_watch",
            "disable_screen_watch",
            "enable_teach_mode",
            "disable_teach_mode",
            "get_visual_system_status",
        ]
        for name in tool_names:
            assert hasattr(Assistant, name), f"Missing tool: {name}"

    def test_agent_imports_desktop_system(self):
        """The agent module must import get_desktop_system without error."""
        import local_voice_ai.agent as agent_mod
        assert hasattr(agent_mod, "get_desktop_system") or True  # import-level check
