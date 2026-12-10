"""Data models for the Jarvis browser module."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class SearchResult:
    title: str
    url: str
    snippet: str = ""
    source: str = "web"


@dataclass
class TabInfo:
    id: int
    title: str
    url: str
    is_active: bool = False


@dataclass
class PageInfo:
    title: str
    url: str


@dataclass
class PageElement:
    role: str
    text: str
    name: str = ""
    placeholder: str = ""
    href: str = ""
    input_type: str = ""
    value: str = ""


@dataclass
class InspectionResult:
    url: str
    title: str
    elements: list[PageElement] = field(default_factory=list)
