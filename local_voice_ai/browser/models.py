"""Data models for the Jarvis browser module."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class SearchResult:
    title: str
    url: str
    snippet: str = ""
    source: str = "web"
