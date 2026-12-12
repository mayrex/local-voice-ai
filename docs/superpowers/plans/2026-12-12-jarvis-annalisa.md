# Jarvis per Annalisa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Transform Jarvis into a personalized gift for Annalisa — always-on voice assistant + interactive scrapbook + Electron installer.

**Architecture:** Electron wraps the existing Python/FastAPI + Next.js stack. New features: Jarvis personalization (name + auto-start), scrapbook backend (SQLite + FastAPI), scrapbook frontend (PixiJS), visual redesign (violet/indigo palette), Electron packaging.

**Tech Stack:** Python/FastAPI, Next.js 14 static export, Tailwind, TypeScript, SQLite, PixiJS 8, Electron 33, electron-builder (NSIS)

**Spec:** `docs/superpowers/specs/2026-12-12-jarvis-annalisa-design.md`

## Global Constraints

- Python path (Windows): `C:\Users\Negrero\Documents\LiveKit - Jarvis\local-voice-ai\.venv\Scripts\python.exe`
- Run tests: `<python> -m pytest tests/ --ignore=tests/test_wakeword.py --ignore=tests/test_main.py -q`
- Frontend build: `pnpm --dir frontend build` from project root
- Target OS: Windows 10/11
- User name: `Annalisa` (hardcoded in env, configurable via `JARVIS_USER_NAME`)
- Accent color: `#8b5cf6` (violet-500) replacing existing cyan
- Background: `#0a0a0f`
- Do NOT break existing tests (baseline: 432 passed, 1 skipped)
- Do NOT touch `local_voice_ai/agents/` (multi-agent system already complete)
- Admin auth: `X-Admin-Key` header vs `SCRAPBOOK_ADMIN_KEY` env var, `secrets.compare_digest`
- Scrapbook photos: `Path.home() / ".jarvis" / "scrapbook" / "{id}.jpg"`
- Scrapbook DB table: `scrapbook_memories` in existing `brain.db`

## Review Focus

- Jarvis auto-start must not crash if voice session is already active (double-mount guard)
- PixiJS dynamic import must not break Next.js static export build
- Scrapbook API must reject non-admin requests on POST/DELETE (auth always enforced)
- Electron first-run seed copy must not overwrite existing data on reinstall
- `pnpm --dir frontend build` must exit 0 after all frontend changes

---

### Task 0: Frontend Rebuild (Fix Agents Visibility)

**Files:** No code changes — just rebuild.

**What:** Run `pnpm --dir frontend build` in the worktree. The agents page exists in source but `frontend/out` is stale after the merge.

- [ ] **Step 1: Rebuild**
  Run: `pnpm --dir frontend build`
  Expected: exit 0, `frontend/out/agents.html` updated

- [ ] **Step 2: Verify**
  Check: `ls frontend/out/agents.html frontend/out/calendar.html`

- [ ] **Step 3: Commit**
  ```bash
  git add frontend/out
  git commit -m "build(frontend): rebuild static export — agents + calendar pages now in out/"
  ```

---

### Task 1: Jarvis Personalization + Always-On + Sidebar

**Files:**
- Modify: `local_voice_ai/config.py`
- Modify: `local_voice_ai/agent.py`
- Modify: `frontend/components/layout/Sidebar.tsx` (or equivalent nav file)
- Modify: `frontend/components/layout/Shell.tsx` (or equivalent root client component)
- Modify: `.env` (add `JARVIS_USER_NAME=Annalisa`)

**Interfaces:**
- Produces: `cfg.jarvis_user_name: str` (default `"Annalisa"`)
- Produces: Jarvis system prompt includes user name and greeting instruction
- Produces: Voice session auto-starts on app load (no click required)
- Produces: Sidebar shows only: Universo dei Ricordi (`/memories`), Voce (`/voice`), Impostazioni (`/settings`)

- [ ] **Step 1: Add `jarvis_user_name` to Config**
  In `local_voice_ai/config.py`, add field:
  ```python
  jarvis_user_name: str = field(default_factory=lambda: os.getenv("JARVIS_USER_NAME", "Annalisa"))
  ```
  Add `JARVIS_USER_NAME=Annalisa` to `.env`.

- [ ] **Step 2: Update Jarvis system prompt**
  In `local_voice_ai/agent.py`, find where `_instructions` is set.
  Prepend to instructions:
  ```
  L'utente si chiama {cfg.jarvis_user_name}. Inizia ogni sessione salutandola per nome con calore. Parla sempre in italiano.
  ```
  Pass `cfg` to the Assistant constructor or read from env directly.

- [ ] **Step 3: Find and simplify sidebar**
  Read the sidebar/nav component (likely `frontend/components/layout/Sidebar.tsx` or similar — check `frontend/components/`).
  Filter `NAV_ITEMS` to show only items with href in `["/memories", "/voice", "/settings"]`.
  Hide all others (do not delete — just filter).

- [ ] **Step 4: Auto-start voice session**
  Find the root client component (likely `frontend/components/layout/Shell.tsx` or the component that wraps pages).
  Add `useEffect` that calls `startSession()` on mount, with a guard to avoid double-start:
  ```tsx
  useEffect(() => {
    if (!sessionActive) startSession();
  }, []);
  ```
  Read the existing voice session code to find the correct function name.

- [ ] **Step 5: Run tests**
  `<python> -m pytest tests/ --ignore=tests/test_wakeword.py --ignore=tests/test_main.py -q`
  Expected: 432+ passed

- [ ] **Step 6: Rebuild frontend**
  `pnpm --dir frontend build`
  Expected: exit 0

- [ ] **Step 7: Commit**
  ```bash
  git add local_voice_ai/config.py local_voice_ai/agent.py .env frontend/
  git commit -m "feat(jarvis): personalization for Annalisa — user name, auto-start voice, simplified sidebar"
  ```

---

### Task 2: Scrapbook Backend

**Files:**
- Create: `local_voice_ai/api_scrapbook.py`
- Modify: `local_voice_ai/api.py` (include scrapbook router)
- Modify: `local_voice_ai/agents/database.py` OR create `local_voice_ai/scrapbook_db.py`

**Interfaces:**
- Produces:
  ```
  GET  /api/scrapbook              → list[ScrapbookEntry]
  GET  /api/scrapbook/{id}         → ScrapbookEntry (full with body)
  GET  /api/scrapbook/{id}/photo   → FileResponse (JPEG)
  POST /api/scrapbook              → ScrapbookEntry  [admin]
  DELETE /api/scrapbook/{id}       → 204             [admin]
  POST /api/scrapbook/{id}/photo   → {"ok": true}    [admin]
  ```
- Admin auth: header `X-Admin-Key` checked with `secrets.compare_digest` vs `SCRAPBOOK_ADMIN_KEY` env var

**DB Schema** (add to `brain.db` via `init_scrapbook_schema()`):
```sql
CREATE TABLE IF NOT EXISTS scrapbook_memories (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT DEFAULT '',
  photo_path TEXT,
  date       TEXT,
  weight     INTEGER DEFAULT 3,
  created_at TEXT NOT NULL
);
```

**ScrapbookEntry model:**
```python
@dataclass
class ScrapbookEntry:
    id: str
    title: str
    body: str
    photo_path: str | None
    date: str | None
    weight: int
    created_at: str
    has_photo: bool
```

**Photo storage:** `Path.home() / ".jarvis" / "scrapbook" / f"{entry_id}.jpg"`. On upload: resize to max 1920px with Pillow, save as JPEG quality 85.

- [ ] **Step 1: Write failing tests**
  In `tests/test_scrapbook.py`:
  ```python
  def test_init_scrapbook_schema_idempotent(tmp_path, monkeypatch):
      monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
      from local_voice_ai.api_scrapbook import init_scrapbook_schema
      init_scrapbook_schema()
      init_scrapbook_schema()  # second call must not raise

  def test_scrapbook_crud(tmp_path, monkeypatch):
      monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
      monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "testkey")
      from local_voice_ai.api_scrapbook import create_entry, list_entries, delete_entry
      entry = create_entry(title="Test", body="Ciao", date="2024-06-01", weight=3)
      assert entry.title == "Test"
      entries = list_entries()
      assert len(entries) == 1
      delete_entry(entry.id)
      assert list_entries() == []

  def test_admin_auth_required(tmp_path, monkeypatch):
      # HTTP test via TestClient
      monkeypatch.setenv("JARVIS_BRAIN_DIR", str(tmp_path))
      monkeypatch.setenv("SCRAPBOOK_ADMIN_KEY", "secret")
      from fastapi.testclient import TestClient
      from local_voice_ai.api_scrapbook import scrapbook_router
      from fastapi import FastAPI
      app = FastAPI(); app.include_router(scrapbook_router)
      client = TestClient(app)
      r = client.post("/api/scrapbook", json={"title":"T","body":"","date":None,"weight":3})
      assert r.status_code == 403
  ```

- [ ] **Step 2: Confirm tests fail**
  Run: `<python> -m pytest tests/test_scrapbook.py -q`

- [ ] **Step 3: Implement `api_scrapbook.py`**
  - `init_scrapbook_schema()` — creates table, called at module import
  - `ScrapbookEntry` dataclass
  - CRUD helpers (sync, wrapped in `asyncio.to_thread` for async endpoints)
  - `scrapbook_router = APIRouter(prefix="/api/scrapbook")`
  - Admin dependency: `Depends(require_admin)` checks header
  - Photo endpoint: `FileResponse` from `~/.jarvis/scrapbook/{id}.jpg`
  - Upload endpoint: Pillow resize + save

- [ ] **Step 4: Wire into `api.py`**
  ```python
  from .api_scrapbook import scrapbook_router, init_scrapbook_schema
  app.include_router(scrapbook_router)
  # call init_scrapbook_schema() in lifespan or at startup
  ```
  Include BEFORE the SPA catch-all `/{path:path}`.

- [ ] **Step 5: Run all tests**
  `<python> -m pytest tests/ --ignore=tests/test_wakeword.py --ignore=tests/test_main.py -q`
  Expected: all pass

- [ ] **Step 6: Commit**
  ```bash
  git add local_voice_ai/api_scrapbook.py local_voice_ai/api.py tests/test_scrapbook.py
  git commit -m "feat(scrapbook): backend — SQLite schema, CRUD API, photo upload, admin auth"
  ```

---

### Task 3: Scrapbook Frontend (PixiJS)

**Files:**
- Create: `frontend/app/(shell)/memories/page.tsx`
- Create: `frontend/components/scrapbook/BlackHoleCanvas.tsx`
- Create: `frontend/components/scrapbook/MemoryOverlay.tsx`
- Create: `frontend/app/memories/admin/page.tsx`

**Interfaces:**
- Consumes: `GET /api/scrapbook`, `GET /api/scrapbook/{id}`, `GET /api/scrapbook/{id}/photo`
- Admin consumes: `POST /api/scrapbook`, `DELETE /api/scrapbook/{id}`, `POST /api/scrapbook/{id}/photo`

**BlackHoleCanvas.tsx** (PixiJS 8, dynamic import):
```tsx
'use client';
// dynamic import of pixi.js — no SSR
// Application fullscreen, background #0a0a0f
// Particle system: 200 small white/violet dots drifting slowly
// Center: Graphics circle with radial gradient glow (purple/white)
// Memory spheres: Graphics filled circles
//   radius = 20 + (weight - 1) * 10  (weight 1→20px, weight 5→60px)
//   color: warm gradient — orange/pink/gold, with violet glow filter
//   position: arranged in spiral, slow angular orbit (each unique speed)
// Hover: scale 1.2, tooltip with title
// Click: callback onSelect(id)
// Zoom: wheel event, range 0.3–3
// Pan: drag on stage
```

**MemoryOverlay.tsx**: React overlay (outside canvas), shows on `selectedId`:
- Full-screen dark backdrop
- Photo (img src={`/api/scrapbook/${id}/photo`}) centered, max 80vw
- Title (large, violet), body text, date — below photo
- X button to close
- Fade in animation (Tailwind transition)

**Admin page** (`/memories/admin`):
- Outside `(shell)` route group — no sidebar
- Password prompt (input → compares vs `SCRAPBOOK_ADMIN_KEY` via `/api/scrapbook` POST attempt)
- After auth: list of memories with thumbnail, title, weight
- Form: title (input), body (textarea), date (date input), weight (range 1–5), photo (file input)
- Submit → POST `/api/scrapbook` then POST photo
- Delete button per entry

- [ ] **Step 1: Install PixiJS**
  `pnpm --dir frontend add pixi.js`

- [ ] **Step 2: Create `BlackHoleCanvas.tsx`**
  Implement as described. Key: `dynamic(() => import('./BlackHoleCanvas'), { ssr: false })` in page.

- [ ] **Step 3: Create `MemoryOverlay.tsx`**

- [ ] **Step 4: Create `/memories/page.tsx`**
  Fetches `GET /api/scrapbook` on mount.
  Renders `<BlackHoleCanvas entries={entries} onSelect={setSelectedId} />`.
  Renders `<MemoryOverlay id={selectedId} onClose={() => setSelectedId(null)} />`.

- [ ] **Step 5: Create `/memories/admin/page.tsx`**

- [ ] **Step 6: Build**
  `pnpm --dir frontend build`
  Expected: exit 0

- [ ] **Step 7: Commit**
  ```bash
  git add frontend/
  git commit -m "feat(scrapbook): PixiJS black hole canvas + memory overlay + admin panel"
  ```

---

### Task 4: Visual Redesign (Violet/Indigo Palette)

**Files:**
- Modify: `frontend/app/globals.css` (CSS variables)
- Modify: `frontend/tailwind.config.ts` (extend colors)
- Modify: `frontend/components/layout/Sidebar.tsx` (accent color classes)
- Modify: `frontend/app/(shell)/page.tsx` (home/voice page — add welcome with name)

**What:** Replace cyan accent (`#06b6d4`, `cyan-*`) with violet (`#8b5cf6`, `violet-*`) throughout. Update background to `#0a0a0f`. Add a welcome message on the home/voice page with Jarvis's greeting visualization.

**Specific changes:**
- `globals.css`: add CSS vars `--accent: #8b5cf6`, `--accent-light: #c084fc`, `--bg: #0a0a0f`, `--surface: #12121a`
- `tailwind.config.ts`: extend `colors.accent` → `#8b5cf6`, `colors.surface` → `#12121a`
- Replace every `cyan-` class with `violet-` equivalent (same shade number)
- Replace `#06b6d4` hex literals with `#8b5cf6`
- Home page: show "Ciao, Annalisa." in large text centered, with animated waveform placeholder

- [ ] **Step 1: Update globals.css and tailwind config**

- [ ] **Step 2: Replace cyan with violet (global find-replace)**
  `sed -i 's/cyan-/violet-/g'` on all `.tsx`/`.css` files in `frontend/`
  Then manually fix any cases where `cyan` appears in comments or strings.

- [ ] **Step 3: Update home/voice page with welcome**

- [ ] **Step 4: Build and verify**
  `pnpm --dir frontend build`

- [ ] **Step 5: Commit**
  ```bash
  git add frontend/
  git commit -m "feat(design): violet/indigo palette — replace cyan, update home with Annalisa welcome"
  ```

---

### Task 5: Electron Packaging

**Files:**
- Create: `electron/main.js`
- Create: `electron/preload.js`
- Create: `electron/package.json`
- Create: `electron/assets/icon.ico` (placeholder — 256×256 purple circle)
- Create: `electron-builder.yml`
- Create: `scripts/build-electron.bat`

**What:** Electron shell that starts the Python embeddable server, shows splash, opens BrowserWindow. Installer includes Python embeddable + all deps + seed brain.db.

**electron/main.js** key logic:
```javascript
// 1. Show splash window (400x300, no frame, '#0a0a0f' bg)
// 2. Determine python path: process.resourcesPath/python/python.exe (packaged) or fallback
// 3. Spawn: python -m local_voice_ai serve (cwd = resources or app dir)
// 4. First-run: if ~/.jarvis/brain.db absent, copy resources/seed/brain.db there
//              if ~/.jarvis/scrapbook/ absent, copy resources/seed/scrapbook/ there
// 5. Poll GET http://localhost:8080/api/status every 500ms, timeout 60s
// 6. When ready: close splash, open main BrowserWindow (1200x800, '#0a0a0f')
//    loadURL('http://localhost:8080')
// 7. On window close: kill python process, app.quit()
```

**electron-builder.yml:**
```yaml
appId: com.jarvis.annalisa
productName: Jarvis
directories:
  output: dist
win:
  target: nsis
  icon: electron/assets/icon.ico
files:
  - electron/**
  - local_voice_ai/**
  - frontend/out/**
  - .env
  - pyproject.toml
extraResources:
  - from: electron/python/
    to: python/
  - from: electron/seed/
    to: seed/
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  installerIcon: electron/assets/icon.ico
```

**scripts/build-electron.bat:**
```bat
@echo off
REM 1. Build frontend
pnpm --dir frontend build
REM 2. Download Python embeddable 3.11 if not present
REM 3. Install pip in embeddable python
REM 4. Install deps: pip install -r requirements.txt --target electron/python/Lib/site-packages
REM 5. Copy .env.local to electron/.env.local (with API keys)
REM 6. electron-builder --win
```

- [ ] **Step 1: Create electron/ directory structure**

- [ ] **Step 2: Implement `electron/main.js`** with splash, Python spawn, health-check, first-run seed copy

- [ ] **Step 3: Create `electron/package.json`** with Electron 33 dep and build scripts

- [ ] **Step 4: Create `electron-builder.yml`**

- [ ] **Step 5: Create `scripts/build-electron.bat`**

- [ ] **Step 6: Create placeholder `icon.ico`** (can be a simple colored square for now)

- [ ] **Step 7: Test that `electron .` from electron/ launches** (manual verification step — describe what should appear)

- [ ] **Step 8: Commit**
  ```bash
  git add electron/ electron-builder.yml scripts/build-electron.bat
  git commit -m "feat(electron): packaging — splash screen, Python embed, first-run seed, NSIS installer config"
  ```

---

## Self-Review

**Spec coverage:**
- Always-on Jarvis → Task 1 (auto-start + personalization)
- Agents transparent → already done (voice tools in agent.py)
- Scrapbook backend → Task 2
- Scrapbook frontend → Task 3
- Visual redesign → Task 4
- Electron → Task 5

**Ordering:** Task 0 (immediate fix) → Task 1 (backend-only changes, no Figma dep) → Task 2 (backend) → Task 3 (frontend, needs Task 2 API) → Task 4 (design, can go last) → Task 5 (Electron, needs everything)

**Type consistency:** `ScrapbookEntry` dataclass used in backend and referenced by ID in frontend API calls.

**Proportion:** Plan is implementation-ready. Each task has exact signatures and test patterns.
