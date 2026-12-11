"""Tests for local_voice_ai/agent.py — Jarvis assistant."""
from unittest.mock import MagicMock, patch


def test_transcript_buffer_initialized():
    with (
        patch("local_voice_ai.agent.google"),
        patch("local_voice_ai.agent.get_brain_system"),
        patch("local_voice_ai.agent.get_browser_manager"),
        patch("local_voice_ai.agent.get_computer_use_system"),
        patch("local_voice_ai.agent.get_desktop_system"),
    ):
        from local_voice_ai.agent import Assistant
        a = Assistant()
        assert a._transcript_buffer == []
        assert a._session_id is None


def test_append_turn():
    with (
        patch("local_voice_ai.agent.google"),
        patch("local_voice_ai.agent.get_brain_system"),
        patch("local_voice_ai.agent.get_browser_manager"),
        patch("local_voice_ai.agent.get_computer_use_system"),
        patch("local_voice_ai.agent.get_desktop_system"),
    ):
        from local_voice_ai.agent import Assistant
        a = Assistant()
        a._append_turn("user", "ciao")
        a._append_turn("assistant", "buongiorno")
        assert len(a._transcript_buffer) == 2
        assert a._transcript_buffer[0] == {"role": "user", "content": "ciao"}
