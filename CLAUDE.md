# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Python interpreter (Windows)
On Windows use `.venv/Scripts/python` instead of `.venv/bin/python` in all commands below.

### Development setup (native, no Docker)
```bash
uv sync --extra ml --extra dev
.venv/bin/python -m local_voice_ai.agent download-files
```

### Run the full stack
```bash
.venv/bin/python -m local_voice_ai serve
```
This reads env precedence: real env > `.env.local` > `.local-voice-ai.toml` profile > `.env`.

### Starting the stack (native Windows)
```bash
# Kill port 8081 if occupied from a prior run:
for port in 8080 8081 7880; do pid=$(netstat -ano | grep ":$port " | grep LISTENING | awk '{print $NF}' | head -1); [ -n "$pid" ] && taskkill //F //PID $pid; done
# Start (livekit-server.exe must be in project root):
FRONTEND_DIR="$(pwd)/frontend/out" MANAGE_LLAMA=0 MANAGE_STT=0 MANAGE_TTS=0 LIVEKIT_BIN="$(pwd)/livekit-server.exe" .venv/Scripts/python -m local_voice_ai serve
```

### Run with the interactive setup launcher
```bash
python3 run.py          # interactive
python3 run.py start --profile auto --yes   # non-interactive
```

### Desktop app (Jarvis.exe and its installer, Windows)
```bash
scripts/build-electron.bat    # -> dist/Jarvis-Setup-<version>.exe, dist/win-unpacked/Jarvis.exe
```
`scripts/prepare_electron.py` gathers Python, site-packages, LiveKit, Chromium and the keys Jarvis needs into `electron/bundle/`. The installer therefore contains the API keys: never publish it. `dist/` and `electron/bundle/` are gitignored.

### Lint
```bash
.venv/bin/ruff check .
.venv/bin/ruff check --fix .        # auto-fix
.venv/bin/ruff format --check .
.venv/bin/ruff format .             # auto-format
```

### Tests
```bash
.venv/Scripts/python -m pytest -q           # all tests
.venv/Scripts/python -m pytest tests/ --ignore=tests/test_wakeword.py --ignore=tests/test_main.py -q  # skip binary-dependent tests
.venv/Scripts/python -m pytest tests/test_profiles.py -q   # single file
.venv/Scripts/python -m pytest -q -k "test_resolve_profile"  # by keyword
pnpm --dir frontend build               # frontend type/build check
```

### Frontend dev server (when changing frontend)
```bash
corepack enable
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend dev
```

## Architecture

The application is a **supervised single-process stack**: one Python process (`local_voice_ai`) owns the entire lifetime of four child processes plus a FastAPI web server.

### Process topology

```
python -m local_voice_ai serve
  ├── livekit-server  (Go binary, WebRTC signalling + media relay)
  ├── llama-server    (C++ binary, OpenAI-compatible LLM API on :11434)
  ├── nemo-speech     (C++ binary, streaming Nemotron STT on :8000)
  ├── kokoro server   (Python, TTS on :8880)
  ├── agent worker    (Python, LiveKit Agents worker on :8081)
  └── FastAPI / uvicorn  (web UI + token mint on :8080)
```

Each child is defined as a `ChildSpec` in `local_voice_ai/__main__.py:_build_specs()`. Whether a child is spawned depends on its "manage X" flag in `Config`: if the matching `*_BASE_URL` env var points at a loopback address the supervisor manages it; point it at a remote host to skip spawning it locally.

### Key modules

| File | Purpose |
|---|---|
| `local_voice_ai/__main__.py` | Entry point. Builds `ChildSpec` list, creates `Supervisor`, runs FastAPI + children. |
| `local_voice_ai/supervisor.py` | Async process supervisor: spawn, readiness probing, health polling, restart with backoff. |
| `local_voice_ai/agent.py` | LiveKit Agents worker. Defines `Assistant` (the Jarvis persona), sets up STT/LLM/TTS, handles wake word gate. |
| `local_voice_ai/config.py` | `Config` dataclass built from env vars. "manage X" auto-detection lives here. |
| `local_voice_ai/profiles.py` | Hardware detection (`detect_hardware`), profile catalog loading (`profiles.json`), profile resolution (`resolve_profile`). Uses stdlib only — safe to import before the venv exists. |
| `local_voice_ai/native_runtime.py` | Downloads and verifies the pinned NeMo-Speech.cpp binary for the current platform. |
| `local_voice_ai/services/` | Thin FastAPI servers for Kokoro TTS (full and ONNX), legacy Python Nemotron, and faster-whisper. Each is started as a subprocess by the supervisor. |

### Configuration layering

1. Real environment (highest priority)
2. `.env.local` (device-specific overrides, not committed)
3. `.local-voice-ai.toml` (saved hardware profile from `run.py configure`)
4. `.env` (repository defaults, committed)

An external service is selected by pointing the matching `*_BASE_URL` env var at a non-loopback address. The supervisor will skip spawning the local child automatically.

### Agent persona

The agent (`local_voice_ai/agent.py`) is "Jarvis", a sarcastic AI butler. It **intentionally** uses `google.beta.realtime.RealtimeModel` (Gemini live) as the sole LLM/STT/TTS pipeline — **`GOOGLE_API_KEY` must be set in `.env.local` or the agent worker will crash at startup.** The local NemotronSTT/llama/Kokoro stack is infrastructure for the supervisor but is NOT wired into `AgentSession`; do not add it back unless the user explicitly asks to switch away from Google Realtime. Voice: "Enceladus". Model: `gemini-3.8-live` (current; "Gemini 4 Live" does not exist). Supported Live models: `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-3.1-flash-live-preview`.

### Model profiles

Defined in `local_voice_ai/profiles.json`. Profile resolution selects the highest-ranked model that fits within the memory budget. Profiles: `lean` (4.7 GB), `compact` (5.5 GB), `balanced` (6.5 GB), `jetson-realtime`.

### Docker vs native

- Docker path: `run.py` → `docker-compose.yml` + overlay files per platform
- Native path: `python -m local_voice_ai serve` — the supervisor spawns all binaries directly on loopback ports. The `llama-server` and `livekit-server` binaries must be on `PATH` (Homebrew on macOS, manual install on Linux).

### Services async rule

All CPU/GPU inference in `local_voice_ai/services/` **must** run off the event loop:
- One-shot calls: `await asyncio.to_thread(fn, *args)`
- Streaming generators: `loop.run_in_executor(None, _run)` + `asyncio.Queue` to yield results
- Model loading in `lifespan`: `await asyncio.to_thread(load_model)`

### Testing notes

Tests live in `tests/`. They are `pytest-asyncio` with `asyncio_mode = "auto"`. The `ml` extra is not required for tests — heavy ML imports are mocked or skipped. Run `pytest -q` from the repo root with the `.venv` active.

### Docker rebuild required after code changes

Edits to `local_voice_ai/` do **not** hot-reload into the running container. Always rebuild:
```bash
docker compose down && docker compose build && docker compose up -d
```

### Web search tool (`search_the_web`)

Uses **Serper** (Google results, 2,500 free queries, no credit card — serper.dev). Requires `SERPER_API_KEY` in `.env.local`. Implemented with `httpx` (no extra dependency). Do not reintroduce `ddgs`/`duckduckgo-search` — both rate-limit aggressively under Docker.

### Frontend (Next.js static export)

- `FRONTEND_DIR` must point to `frontend/out` for FastAPI to serve the SPA — without it every request returns `{"detail":"Not Found"}`.
- `start_jarvis.bat` sets `FRONTEND_DIR=%~dp0frontend\out` automatically.
- After any frontend change: `pnpm --dir frontend build` to regenerate `frontend/out`.
- Next.js build runs Prettier lint: 3+ imports from the same module must be multi-line or the build fails.

### Vision pipeline (Python-side desktop capture)

- `getDisplayMedia()` **always** shows a browser picker dialog — it cannot be automated even from a click handler.
- Python-side capture: subclass `io.VideoInput`, set `session.input.video = MyInput()` after `session.start()`. `AgentSession._forward_video_task()` auto-pushes frames to Gemini Live.
- `on_attached()` is called when the input is set (starts capture); `on_detached()` when set to `None` (stops capture).
- Use `asyncio.to_thread()` for `mss` grabs to avoid blocking the event loop.
- Env vars: `DESKTOP_CAPTURE_FPS` (default `1.0`), `DESKTOP_CAPTURE_MONITOR` (default `1` = primary).
- Omit `video_input=True` in `RoomOptions` when using a custom `VideoInput` (default is `False`).

### SPA navigation caveat

Starlette's StaticFiles fallback does NOT serve per-page `.html` for direct URL access to hyphenated paths (e.g. `/knowledge-graph`). Navigate from root or via sidebar (client-side). Pages are in `frontend/out/*.html`.

### Cross-platform ctypes guard

Always wrap `ctypes.windll.*` calls in `try/except AttributeError` — `windll` doesn't exist on Linux/macOS (Docker).

### FastAPI route ordering

Register specific routes (`/memories/pending`, `/memories/pending/count`) BEFORE wildcard `/{memory_id}` or FastAPI shadows them. Include `brain_router` in `api.py` BEFORE the SPA catch-all `/{path:path}`.

### Sigma.js v3 (installed version)

- No `defaultEdgeColor`/`defaultEdgeType` in `SigmaOptions` — set `color`/`size` as graph-level edge attributes via `graph.addEdge(from, to, { color, size })`
- `forceAtlas2.assign(graph, { iterations, settings })` — NOT `assignLayout`
- Type `sigma` as `any` when using dynamic imports; event API not fully typed
- `useMaybeRoomContext()` from `@livekit/components-react` returns `Room | undefined` without throwing outside RoomProvider

### SQLite FK enforcement

`PRAGMA foreign_keys=ON` is set by `get_connection()`. Do NOT add `PRAGMA foreign_keys=OFF` anywhere. Tests that insert into FK-constrained tables (e.g. `run_artifacts`, `agent_messages` → `agent_runs`) must insert the parent row first:
```python
from local_voice_ai.agents.database import get_connection, init_agents_schema
from local_voice_ai.brain.utils import _now_iso
init_agents_schema()
conn = get_connection()
conn.execute("INSERT OR IGNORE INTO agent_runs (id, title, status, created_at) VALUES (?,?,?,?)", ("run-id", "title", "RUNNING", _now_iso()))
conn.commit(); conn.close()
```

### Brain DB schema notes

- `extracted_sessions (id TEXT PRIMARY KEY)` — idempotency guard for `session_extractor.py`; sessions inserted here are skipped on re-run.
- `/api/brain/stats` does NOT return `db_path` (removed — filesystem path leak).
- `agents/tools.py` ToolRegistry has no `read_file`/`write_file` tools — they were placeholders and have been removed.

### LiveKit token TTL

Token TTL is **2 hours** (`with_ttl(timedelta(hours=2))` in `api.py`). 15 min caused failures when pages loaded after the token was minted. Token is only validated at room join, not mid-session.
