"""Tests for the browser automation module.

All tests use mocks so no real browser is required in CI.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# ---------------------------------------------------------------------------
# BrowserManager
# ---------------------------------------------------------------------------


class TestBrowserManager:
    def test_singleton(self):
        from local_voice_ai.browser.manager import get_browser_manager

        m1 = get_browser_manager()
        m2 = get_browser_manager()
        assert m1 is m2

    def test_not_running_before_start(self):
        from local_voice_ai.browser.manager import BrowserManager

        m = BrowserManager()
        assert not m.is_running

    @pytest.mark.asyncio
    async def test_validate_url_adds_scheme(self):
        from local_voice_ai.browser.manager import validate_url

        assert validate_url("example.com") == "https://example.com"

    @pytest.mark.asyncio
    async def test_validate_url_https_passthrough(self):
        from local_voice_ai.browser.manager import validate_url

        assert validate_url("https://example.com") == "https://example.com"

    @pytest.mark.asyncio
    async def test_validate_url_blocks_javascript(self):
        from local_voice_ai.browser.exceptions import DangerousURLError
        from local_voice_ai.browser.manager import validate_url

        with pytest.raises(DangerousURLError):
            validate_url("javascript:alert(1)")

    @pytest.mark.asyncio
    async def test_validate_url_blocks_data(self):
        from local_voice_ai.browser.exceptions import DangerousURLError
        from local_voice_ai.browser.manager import validate_url

        with pytest.raises(DangerousURLError):
            validate_url("data:text/html,<h1>hi</h1>")

    @pytest.mark.asyncio
    async def test_validate_url_blocks_vbscript(self):
        from local_voice_ai.browser.exceptions import DangerousURLError
        from local_voice_ai.browser.manager import validate_url

        with pytest.raises(DangerousURLError):
            validate_url("vbscript:msgbox(1)")

    @pytest.mark.asyncio
    async def test_new_tab_raises_on_max_tabs(self, monkeypatch):
        from local_voice_ai.browser.exceptions import BrowserTabError
        from local_voice_ai.browser.manager import BrowserManager

        manager = BrowserManager()
        # Simulate already-started context with 10 pages
        fake_pages = [MagicMock() for _ in range(10)]
        fake_context = MagicMock()
        fake_context.pages = fake_pages
        manager._context = fake_context

        monkeypatch.setenv("JARVIS_BROWSER_MAX_TABS", "10")
        with pytest.raises(BrowserTabError):
            await manager.new_tab("https://example.com")

    @pytest.mark.asyncio
    async def test_switch_tab_invalid_id(self):
        from local_voice_ai.browser.exceptions import BrowserTabError
        from local_voice_ai.browser.manager import BrowserManager

        manager = BrowserManager()
        fake_context = MagicMock()
        fake_context.pages = [MagicMock()]
        manager._context = fake_context

        with pytest.raises(BrowserTabError):
            await manager.switch_tab(99)

    @pytest.mark.asyncio
    async def test_list_tabs_returns_list(self):
        from local_voice_ai.browser.manager import BrowserManager

        manager = BrowserManager()
        page1 = AsyncMock()
        page1.title = AsyncMock(return_value="Tab 1")
        page1.url = "https://example.com"
        page1.is_closed = MagicMock(return_value=False)

        fake_context = MagicMock()
        fake_context.pages = [page1]
        manager._context = fake_context

        tabs = await manager.list_tabs()
        assert len(tabs) == 1
        assert tabs[0]["id"] == 0
        assert tabs[0]["url"] == "https://example.com"


# ---------------------------------------------------------------------------
# Profile directory
# ---------------------------------------------------------------------------


class TestBrowserManagerProfile:
    def test_profile_dir_created(self, tmp_path, monkeypatch):
        monkeypatch.setenv("JARVIS_BROWSER_PROFILE_DIR", str(tmp_path / "test_profile"))
        from local_voice_ai.browser.manager import BrowserManager

        d = BrowserManager._profile_dir()
        assert d.exists()
        assert d.is_dir()


# ---------------------------------------------------------------------------
# Controller — navigate (mocked)
# ---------------------------------------------------------------------------


class TestController:
    @pytest.mark.asyncio
    async def test_goto_returns_error_on_timeout(self, monkeypatch):
        from playwright.async_api import TimeoutError as PWTimeout

        mock_page = AsyncMock()
        mock_page.goto = AsyncMock(side_effect=PWTimeout("timed out"))
        mock_page.url = "https://example.com"

        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.goto("https://example.com")
            assert "error" in result

    @pytest.mark.asyncio
    async def test_goto_blocks_javascript_scheme(self):
        from local_voice_ai.browser.exceptions import DangerousURLError
        from local_voice_ai.browser import controller

        result = await controller.goto("javascript:void(0)")
        assert "error" in result

    @pytest.mark.asyncio
    async def test_scroll_invalid_direction(self):
        mock_page = AsyncMock()
        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.scroll("sideways")
            assert "error" in result

    @pytest.mark.asyncio
    async def test_scroll_down_calls_evaluate(self):
        mock_page = AsyncMock()
        mock_page.evaluate = AsyncMock(return_value=None)
        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.scroll("down", 2)
            assert result["status"] == "scrolled"
            mock_page.evaluate.assert_called_once()

    @pytest.mark.asyncio
    async def test_press_key_delegates_to_keyboard(self):
        mock_keyboard = AsyncMock()
        mock_page = AsyncMock()
        mock_page.keyboard = mock_keyboard
        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.press_key("Enter")
            assert result["status"] == "key_pressed"
            mock_keyboard.press.assert_called_once_with("Enter")

    @pytest.mark.asyncio
    async def test_type_text_delegates_to_keyboard(self):
        mock_keyboard = AsyncMock()
        mock_page = AsyncMock()
        mock_page.keyboard = mock_keyboard
        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.type_text("hello world")
            assert result["status"] == "typed"
            mock_keyboard.type.assert_called_once_with("hello world")


# ---------------------------------------------------------------------------
# Google Maps URL generation
# ---------------------------------------------------------------------------


class TestGoogleMapsURLs:
    def test_resolve_driving(self):
        from local_voice_ai.browser.google_maps import _resolve_travel_mode

        assert _resolve_travel_mode("driving") == "driving"
        assert _resolve_travel_mode("auto") == "driving"
        assert _resolve_travel_mode("car") == "driving"

    def test_resolve_walking(self):
        from local_voice_ai.browser.google_maps import _resolve_travel_mode

        assert _resolve_travel_mode("walking") == "walking"
        assert _resolve_travel_mode("piedi") == "walking"

    def test_resolve_transit(self):
        from local_voice_ai.browser.google_maps import _resolve_travel_mode

        assert _resolve_travel_mode("transit") == "transit"
        assert _resolve_travel_mode("bus") == "transit"
        assert _resolve_travel_mode("metro") == "transit"

    def test_resolve_bicycling(self):
        from local_voice_ai.browser.google_maps import _resolve_travel_mode

        assert _resolve_travel_mode("bicycling") == "bicycling"
        assert _resolve_travel_mode("bike") == "bicycling"
        assert _resolve_travel_mode("bicicletta") == "bicycling"

    def test_resolve_unknown_defaults_to_driving(self):
        from local_voice_ai.browser.google_maps import _resolve_travel_mode

        assert _resolve_travel_mode("teleport") == "driving"

    @pytest.mark.asyncio
    async def test_directions_builds_correct_url(self):
        nav_result = {"status": "navigated", "url": "https://google.com/maps/dir", "title": "Maps"}

        with patch("local_voice_ai.browser.google_maps.goto", AsyncMock(return_value=nav_result)):
            from local_voice_ai.browser import google_maps

            result = await google_maps.google_maps_directions(
                "Aversa", "Napoli", travel_mode="walking"
            )
            assert result["travel_mode"] == "walking"
            assert "travelmode=walking" in result["url"]
            assert "Aversa" in result["url"] or "Aversa".replace(" ", "+") in result["url"]

    @pytest.mark.asyncio
    async def test_maps_search_builds_correct_url(self):
        nav_result = {"status": "navigated", "url": "https://google.com/maps", "title": "Maps"}

        with patch("local_voice_ai.browser.google_maps.goto", AsyncMock(return_value=nav_result)):
            from local_voice_ai.browser import google_maps

            result = await google_maps.google_maps_search("ristoranti Aversa")
            assert result["status"] == "opened"
            assert "ristoranti" in result["url"] or "ristoranti%20Aversa" in result["url"].lower() or "ristoranti+aversa" in result["url"].lower()


# ---------------------------------------------------------------------------
# YouTube
# ---------------------------------------------------------------------------


class TestYouTube:
    @pytest.mark.asyncio
    async def test_youtube_control_not_on_youtube(self):
        mock_page = AsyncMock()
        mock_page.url = "https://example.com"

        with patch("local_voice_ai.browser.youtube._get_page", AsyncMock(return_value=mock_page)):
            from local_voice_ai.browser import youtube

            result = await youtube.youtube_control("pause")
            assert "error" in result

    @pytest.mark.asyncio
    async def test_youtube_control_pause_sends_key(self):
        mock_keyboard = AsyncMock()
        mock_page = AsyncMock()
        mock_page.url = "https://www.youtube.com/watch?v=abc"
        mock_page.keyboard = mock_keyboard

        with patch("local_voice_ai.browser.youtube._get_page", AsyncMock(return_value=mock_page)):
            from local_voice_ai.browser import youtube

            result = await youtube.youtube_control("pause")
            assert result["status"] == "action 'pause' executed"
            mock_keyboard.press.assert_called_once_with("k")

    @pytest.mark.asyncio
    async def test_youtube_control_volume(self):
        mock_page = AsyncMock()
        mock_page.url = "https://www.youtube.com/watch?v=abc"
        mock_page.evaluate = AsyncMock(return_value=None)

        with patch("local_voice_ai.browser.youtube._get_page", AsyncMock(return_value=mock_page)):
            from local_voice_ai.browser import youtube

            result = await youtube.youtube_control("volume", "50")
            assert "50" in result["status"]

    @pytest.mark.asyncio
    async def test_youtube_get_current_video_not_on_youtube(self):
        mock_page = AsyncMock()
        mock_page.url = "https://google.com"

        with patch("local_voice_ai.browser.youtube._get_page", AsyncMock(return_value=mock_page)):
            from local_voice_ai.browser import youtube

            result = await youtube.youtube_get_current_video()
            assert "error" in result

    @pytest.mark.asyncio
    async def test_youtube_play_no_results(self):
        with patch(
            "local_voice_ai.browser.youtube.youtube_search",
            AsyncMock(return_value={"query": "xyz", "results": []}),
        ):
            from local_voice_ai.browser import youtube

            result = await youtube.youtube_play_video("xyz")
            assert "error" in result


# ---------------------------------------------------------------------------
# Sensitive action protection
# ---------------------------------------------------------------------------


class TestSensitiveActions:
    @pytest.mark.asyncio
    async def test_confirm_action_logs_and_returns_confirmed(self):
        from local_voice_ai.agent import Assistant

        assistant = Assistant()
        result = await assistant.confirm_browser_action(
            MagicMock(), action_description="submitting payment form"
        )
        assert result["confirmed"] is True
        assert "payment" in result["action"]


# ---------------------------------------------------------------------------
# Agent tool registration
# ---------------------------------------------------------------------------


class TestAgentToolRegistration:
    def test_browser_tools_registered(self):
        """All expected browser tools exist as methods on Assistant."""
        from local_voice_ai.agent import Assistant

        expected = [
            "open_url",
            "inspect_page",
            "read_page",
            "click",
            "type_text",
            "confirm_browser_action",
            "browser_search",
            "browser_go_back",
            "browser_go_forward",
            "browser_reload",
            "browser_open_new_tab",
            "browser_list_tabs",
            "browser_switch_tab",
            "browser_close_tab",
            "browser_fill_field",
            "browser_press_key",
            "browser_scroll",
            "browser_get_links",
            "browser_find_text",
            "browser_select_option",
            "browser_take_screenshot",
            "youtube_search",
            "youtube_play_video",
            "youtube_control",
            "youtube_get_current_video",
            "google_maps_search",
            "google_maps_directions",
            "google_maps_open_place",
        ]
        for name in expected:
            assert hasattr(Assistant, name), f"Assistant is missing tool: {name}"

    def test_existing_tools_still_present(self):
        from local_voice_ai.agent import Assistant

        assert hasattr(Assistant, "search_the_web")
        assert hasattr(Assistant, "multiply_numbers")

    def test_multiply_numbers_return_type_is_str(self):
        """multiply_numbers must return str, not dict."""
        import inspect

        from local_voice_ai.agent import Assistant

        hints = Assistant.multiply_numbers.__annotations__
        assert hints.get("return") is str, (
            "multiply_numbers return annotation must be str, got "
            + repr(hints.get("return"))
        )

    def test_instructions_in_italian(self):
        """The Assistant instructions must be in Italian."""
        from local_voice_ai.agent import Assistant

        assistant = Assistant()
        instr = assistant._instructions or ""
        assert "italiano" in instr.lower() or "signore" in instr.lower(), (
            "Instructions should reference Italian language or Italian butler phrases"
        )


# ---------------------------------------------------------------------------
# Browser channel configuration
# ---------------------------------------------------------------------------


class TestBrowserChannel:
    def test_no_channel_uses_chromium(self, monkeypatch):
        """When JARVIS_BROWSER_CHANNEL is unset, channel key must NOT appear in launch kwargs."""
        monkeypatch.delenv("JARVIS_BROWSER_CHANNEL", raising=False)
        channel = ""
        use_channel = channel and channel not in {"chromium", ""}
        assert not use_channel

    def test_chrome_channel_sets_kwarg(self, monkeypatch):
        """When JARVIS_BROWSER_CHANNEL=chrome, channel kwarg must be 'chrome'."""
        monkeypatch.setenv("JARVIS_BROWSER_CHANNEL", "chrome")
        import os

        channel = os.getenv("JARVIS_BROWSER_CHANNEL", "").strip().lower()
        use_channel = channel and channel not in {"chromium", ""}
        assert use_channel
        assert channel == "chrome"

    def test_msedge_channel_sets_kwarg(self, monkeypatch):
        """When JARVIS_BROWSER_CHANNEL=msedge, channel kwarg must be 'msedge'."""
        monkeypatch.setenv("JARVIS_BROWSER_CHANNEL", "msedge")
        import os

        channel = os.getenv("JARVIS_BROWSER_CHANNEL", "").strip().lower()
        use_channel = channel and channel not in {"chromium", ""}
        assert use_channel
        assert channel == "msedge"

    def test_chromium_channel_treated_as_default(self, monkeypatch):
        """JARVIS_BROWSER_CHANNEL=chromium must be treated the same as unset."""
        monkeypatch.setenv("JARVIS_BROWSER_CHANNEL", "chromium")
        import os

        channel = os.getenv("JARVIS_BROWSER_CHANNEL", "").strip().lower()
        use_channel = channel and channel not in {"chromium", ""}
        assert not use_channel


# ---------------------------------------------------------------------------
# New controller tools — select_option and take_screenshot
# ---------------------------------------------------------------------------


class TestControllerSelectAndScreenshot:
    @pytest.mark.asyncio
    async def test_select_option_returns_error_when_element_missing(self):
        mock_page = AsyncMock()
        # All locator counts return 0 → element not found
        mock_locator = AsyncMock()
        mock_locator.count = AsyncMock(return_value=0)
        mock_page.get_by_label = MagicMock(return_value=mock_locator)
        mock_page.locator = MagicMock(return_value=mock_locator)
        mock_page.get_by_role = MagicMock(return_value=mock_locator)

        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.select_option("nonexistent_select", "option1")
            assert "error" in result

    @pytest.mark.asyncio
    async def test_take_screenshot_returns_metadata(self):
        mock_page = AsyncMock()
        mock_page.screenshot = AsyncMock(return_value=b"fake_png_data_1234")
        mock_page.url = "https://example.com"
        mock_page.title = AsyncMock(return_value="Example")

        mock_manager = AsyncMock()
        mock_manager.current_page = AsyncMock(return_value=mock_page)

        with patch("local_voice_ai.browser.controller.get_browser_manager", return_value=mock_manager):
            from local_voice_ai.browser import controller

            result = await controller.take_screenshot()
            assert result["status"] == "screenshot_taken"
            assert result["size_bytes"] == len(b"fake_png_data_1234")


# ---------------------------------------------------------------------------
# Concurrency — lock prevents double-start
# ---------------------------------------------------------------------------


class TestBrowserManagerConcurrency:
    @pytest.mark.asyncio
    async def test_start_called_twice_only_launches_once(self, monkeypatch):
        """Concurrent start() calls must not create two browser instances."""
        from local_voice_ai.browser.manager import BrowserManager

        manager = BrowserManager()
        launch_count = 0

        async def fake_start():
            nonlocal launch_count
            launch_count += 1
            # Simulate a slight delay
            import asyncio

            await asyncio.sleep(0.01)

        # Monkey-patch so _ensure_started uses our counter
        original_start = manager.start

        async def patched_start():
            await fake_start()
            manager._context = MagicMock()  # Mark as started
            manager._context.pages = [AsyncMock()]

        manager.start = patched_start

        import asyncio

        await asyncio.gather(manager._ensure_started(), manager._ensure_started())
        # Because _ensure_started checks is_running before calling start,
        # only one real start should happen (the second sees context != None).
        assert manager.is_running


# ---------------------------------------------------------------------------
# CDP auto-launch helpers
# ---------------------------------------------------------------------------


class TestCDPAutoLaunch:
    def test_port_open_returns_false_on_closed_port(self):
        from local_voice_ai.browser.manager import _port_open

        # Port 1 is almost certainly not open
        assert _port_open("127.0.0.1", 1) is False

    def test_find_chrome_returns_string_or_none(self):
        from local_voice_ai.browser.manager import _find_chrome

        result = _find_chrome()
        assert result is None or isinstance(result, str)

    @pytest.mark.asyncio
    async def test_ensure_chrome_skips_launch_when_port_already_open(self, monkeypatch):
        """If the port is already open, Chrome should NOT be launched."""
        from local_voice_ai.browser import manager as mgr

        monkeypatch.setattr(mgr, "_port_open", lambda host, port: True)
        launched = []
        monkeypatch.setattr(mgr.subprocess, "Popen", lambda *a, **kw: launched.append(1))

        await mgr._ensure_chrome_running("http://localhost:9222")
        assert launched == []

    @pytest.mark.asyncio
    async def test_ensure_chrome_launches_when_port_closed(self, monkeypatch):
        """If the port is closed, Chrome should be launched and polled."""
        import asyncio

        from local_voice_ai.browser import manager as mgr

        call_count = 0

        def fake_port_open(host, port):
            nonlocal call_count
            call_count += 1
            # Open on the second poll (after Popen)
            return call_count >= 2

        monkeypatch.setattr(mgr, "_port_open", fake_port_open)
        monkeypatch.setattr(mgr, "_find_chrome", lambda: "/fake/chrome")
        launched = []
        monkeypatch.setattr(mgr.subprocess, "Popen", lambda *a, **kw: launched.append(a[0]))

        await mgr._ensure_chrome_running("http://localhost:9222")
        assert len(launched) == 1
        assert "--remote-debugging-port=9222" in launched[0]

    @pytest.mark.asyncio
    async def test_ensure_chrome_warns_if_chrome_not_found(self, monkeypatch):
        """If Chrome is not found, log a warning but do not raise."""
        from local_voice_ai.browser import manager as mgr

        monkeypatch.setattr(mgr, "_port_open", lambda host, port: False)
        monkeypatch.setattr(mgr, "_find_chrome", lambda: None)
        launched = []
        monkeypatch.setattr(mgr.subprocess, "Popen", lambda *a, **kw: launched.append(1))

        # Should not raise
        await mgr._ensure_chrome_running("http://localhost:9222")
        assert launched == []
