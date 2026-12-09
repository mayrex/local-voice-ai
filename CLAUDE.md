# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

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

### Run with the interactive setup launcher
```bash
python3 run.py          # interactive
python3 run.py start --profile auto --yes   # non-interactive
```

### Lint
```bash
.venv/bin/ruff check .
.venv/bin/ruff check --fix .        # auto-fix
.venv/bin/ruff format --check .
.venv/bin/ruff format .             # auto-format
```

### Tests
```bash
.venv/bin/python -m pytest -q           # all tests
.venv/bin/python -m pytest tests/test_profiles.py -q   # single file
.venv/bin/python -m pytest -q -k "test_resolve_profile"  # by keyword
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
| `local_voice_ai/nemotron_stt.py` | Custom LiveKit STT plugin wrapping the NeMo-Speech.cpp streaming HTTP API. Uses Silero VAD for utterance endpointing. |
| `local_voice_ai/services/` | Thin FastAPI servers for Kokoro TTS (full and ONNX), legacy Python Nemotron, and faster-whisper. Each is started as a subprocess by the supervisor. |

### Configuration layering

1. Real environment (highest priority)
2. `.env.local` (device-specific overrides, not committed)
3. `.local-voice-ai.toml` (saved hardware profile from `run.py configure`)
4. `.env` (repository defaults, committed)

An external service is selected by pointing the matching `*_BASE_URL` env var at a non-loopback address. The supervisor will skip spawning the local child automatically.

### Agent persona

The agent (`local_voice_ai/agent.py`) is "Jarvis", a sarcastic AI butler. It currently uses `google.beta.realtime.RealtimeModel` (Gemini live) for the LLM/TTS pipeline — **`GOOGLE_API_KEY` must be set in `.env.local` or the agent worker will crash at startup.** This model handles speech recognition, language, and voice output together, so the local NemotronSTT/llama/Kokoro stack configured earlier in `my_agent()` is currently bypassed. Voice output uses the Google Realtime voice "Enceladus".

### Model profiles

Defined in `local_voice_ai/profiles.json`. Profile resolution selects the highest-ranked model that fits within the memory budget. Profiles: `lean` (4.7 GB), `compact` (5.5 GB), `balanced` (6.5 GB), `jetson-realtime`.

### Docker vs native

- Docker path: `run.py` → `docker-compose.yml` + overlay files per platform
- Native path: `python -m local_voice_ai serve` — the supervisor spawns all binaries directly on loopback ports. The `llama-server` and `livekit-server` binaries must be on `PATH` (Homebrew on macOS, manual install on Linux).

### Testing notes

Tests live in `tests/`. They are `pytest-asyncio` with `asyncio_mode = "auto"`. The `ml` extra is not required for tests — heavy ML imports are mocked or skipped. Run `pytest -q` from the repo root with the `.venv` active.
