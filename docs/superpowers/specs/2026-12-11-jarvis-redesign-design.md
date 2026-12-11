# Jarvis Redesign — Design Document

**Date:** 2026-12-11
**Status:** Approved

## Intent & Why

Jarvis must feel like a true AI presence, not a web dashboard. Two pillars:

1. **Nebula UI** — an interface that makes the user feel they're inside their own mind. Dark, cosmic, graph-centric. First impression and daily use are both visceral.
2. **Deep Memory** — Jarvis accumulates knowledge from every session automatically. The user never has to manually trigger remembering. Over time, Jarvis knows the user's preferences, decisions, projects, and thinking patterns.

## Goals

- UI redesign produces a visually stunning interface inspired by dark knowledge-graph tools (force-directed nodes, violet/blue glows, deep black background).
- Every voice session is saved to the brain. Memories are extracted automatically post-session using Gemini.
- Jarvis injects relevant past context at session start so it truly "remembers" across conversations.
- The Knowledge Graph is the homepage and visual centerpiece.

## Non-Goals

- Calendar, email, or external service integrations (future).
- Mobile companion app.
- Light mode (Nebula is always dark).

## Anti-Goals

- A redesign that looks like a standard SaaS dashboard.
- Jarvis asking the user "should I remember this?" during conversation (auto-extraction happens silently, then surfaced in UI for review).

## Constraints

- Stack: Next.js 14+ static export, pnpm, Tailwind CSS v4, `@phosphor-icons/react`
- Python backend: FastAPI + uvicorn, livekit-agents, google-genai already installed
- CSS tokens live in `frontend/styles/globals.css` (dark tokens in `.dark {}` block, also mirrored to `:root` for always-dark)
- Next.js build lint: 3+ imports from same module must be multi-line
- Windows dev environment; Python at `.venv/Scripts/python`

## Decisions

### UI (Approach A — Shell first, pages gradually)
- Always dark: `defaultTheme="dark"` in ThemeProvider, remove `enableSystem`
- Sidebar: 56px wide, icon-only, violet glow on active, tooltip on hover
- Shell main: no `p-6` wrapper; each page owns its own padding
- Knowledge Graph: full-bleed (edge-to-edge canvas), becomes first sidebar item + redirect target from `/overview`
- Graph renderer: replace React Flow (`@xyflow/react`) with **Sigma.js + graphology** for force-directed layout (ForceAtlas2)
- Nebula node palette: violet `#7c6af7` (memory), cyan `#4a9eff` (concept), emerald `#10e09a` (person), amber `#f59e0b` (project), pink `#ec4899` (document)
- Voice activation: corner widget (bottom-right), compact, non-occlusive, shows waveform + live transcript when LiveKit session is active

### Deep Memory (Approach C — hybrid auto-extract + context injection)
- `Assistant._transcript_buffer`: accumulates `{role, content}` per session turn
- Session start: `build_session_context()` → inject top-10 recent memories as system context
- Session end (room disconnect): `extract_and_save(transcript, session_id)` → calls existing `smart_memory.extract_memories_from_text()` → auto-saves PROCEDURAL+PREFERENCE, sets rest to `pending_review`
- API: `GET /api/brain/memories/pending` for sidebar badge; `PATCH /api/brain/memories/{id}/review` to approve/reject
- Sidebar: Brain icon shows orange badge when pending count > 0
