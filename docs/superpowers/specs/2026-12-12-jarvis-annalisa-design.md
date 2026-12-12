# Jarvis per Annalisa — Design Document

**Data:** 2026-12-12

---

## Intent e Perché

Questo progetto trasforma il Jarvis esistente in un regalo personalizzato per Annalisa. Lei riceve un installer Windows (`.exe`) che installa un assistente vocale AI sempre attivo che la conosce per nome, e una sezione "Universo dei Ricordi" dove esplora i momenti condivisi con foto e testo.

Il risultato deve sembrare un prodotto finito. Lei non sa nulla di Python o server.

---

## Goals

- Annalisa esegue `JarvisSetup.exe`, installa, apre l'app — Jarvis la saluta per nome
- Jarvis è sempre attivo senza che lei debba navigare sezioni o cliccare bottoni
- La sezione "Universo dei Ricordi" è un canvas interattivo con foto e testi in stile cosmico
- Il design è bello, coerente, fatto per lei (viola/indaco, non ciano tecnico)
- Chi prepara il regalo aggiunge i ricordi prima della build, lei li trova già pronti
- I ricordi sopravvivono a reinstallazioni (logica "first run" nel main Electron)

## Non-goals

- Annalisa può aggiungere ricordi autonomamente (read-only per lei)
- Deploy remoto o accesso da internet
- Aggiornamenti automatici post-consegna
- Multi-utente o login

## Anti-goals

- Sembrare un progetto tecnico (nessun pannello agenti visibile, nessun gergo)
- Richiedere che lei sappia avviare un terminale
- Installer che dipende da un Python già installato sul suo PC

---

## Approcci scelti

| Decisione | Scelta |
|---|---|
| Packaging | Electron + electron-builder, Python embeddable bundle completo (~400–500 MB) |
| Dati scrapbook | DB incluso nel bundle; `main.js` copia in `~/.jarvis/` al primo avvio senza sovrascrivere |
| Scrapbook visual | PixiJS 8 — spazio cosmico con particelle viola/blu, buco nero centrale, sfere-ricordo |
| Jarvis always-on | Auto-start sessione vocale in `components/layout/shell.tsx` (client component) |
| Figma | Prima per home e shell, in parallelo per lo scrapbook (pagina nuova) |

---

## Pezzo 1: Electron App (last step)

**File da creare:**
- `electron/main.js` — avvia Python embeddable come subprocess, health-check su `:8080`, apre `BrowserWindow`; al primo avvio copia `seed/brain.db` e `seed/scrapbook/` in `~/.jarvis/` se non esistono
- `electron/preload.js` — vuoto (bridge sicuro)
- `electron/package.json` — dipendenze Electron
- `electron/assets/icon.ico` — icona custom
- `electron-builder.yml` — config NSIS Windows installer
- `scripts/build-electron.bat` — sequenza completa: `pnpm build frontend` → installa deps in Python embeddable → copia seed DB → `electron-builder`

**Python embeddable:**
- CPython 3.11 embeddable zip (ufficiale, ~8 MB) in `electron/python/`
- `pip` installato via `get-pip.py`
- Dipendenze installate in `electron/python/Lib/site-packages/` durante la build
- Risultato: installer autosufficiente, nessun requisito sul PC di Annalisa

**Splash screen:**
- Finestra 400×300 con "Jarvis" centrato e barra di caricamento
- Sostituita dalla finestra principale quando `GET http://localhost:8080/api/status` risponde `ready: true`

**Seed al primo avvio:**
```
electron/seed/
  brain.db          ← DB con ricordi già inseriti (preparato prima della build)
  scrapbook/        ← cartella foto (copiata in ~/.jarvis/scrapbook/)
```
`main.js` controlla: se `~/.jarvis/brain.db` non esiste → copia `seed/brain.db`. Se esiste → non tocca nulla.

---

## Pezzo 2: Jarvis Sempre Attivo + Personalizzazione

**Auto-start:**
- `components/layout/shell.tsx` (già `'use client'`) chiama `startSession()` in `useEffect` al mount
- La barra vocale è già visibile in basso a destra su tutte le pagine — rimane così
- Nessun click richiesto: l'app si apre, Jarvis parte

**Personalizzazione:**
- `config.py`: nuovo campo `jarvis_user_name: str = "Annalisa"` letto da `JARVIS_USER_NAME` env var
- `agent.py`: system prompt include `"L'utente si chiama {cfg.jarvis_user_name}."` e `"Inizia ogni sessione salutando per nome."`
- `.env.local` del bundle: `JARVIS_USER_NAME=Annalisa`

**Sidebar semplificata:**
- `frontend/components/layout/sidebar.tsx`: il filtro `NAV_ITEMS` mostra solo: **Universo dei Ricordi**, **Voce**, **Impostazioni**
- Nasconde: Knowledge Graph, Brain, Documenti, Conversazioni, Progetti, Capacità, Attività, Agenti, Calendario
- (In futuro, lista configurabile via env var — per ora hardcoded per il regalo)

---

## Pezzo 3: Scrapbook Backend

**Schema SQLite** (aggiunto a `brain.db` via `init_scrapbook_schema()`):
```sql
CREATE TABLE IF NOT EXISTS scrapbook_memories (
  id        TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  body      TEXT DEFAULT '',
  photo_path TEXT,
  date      TEXT,
  weight    INTEGER DEFAULT 3,  -- 1 (piccola sfera) a 5 (grande)
  created_at TEXT NOT NULL
);
```

**API** — `local_voice_ai/api_scrapbook.py` (router incluso in `api.py` prima del catch-all):
```
GET  /api/scrapbook              → lista tutti i ricordi (id, title, date, weight, has_photo)
GET  /api/scrapbook/{id}         → ricordo completo con body
GET  /api/scrapbook/{id}/photo   → serve il file immagine
POST /api/scrapbook              → crea ricordo (admin, richiede header X-Admin-Key)
DELETE /api/scrapbook/{id}       → elimina ricordo (admin)
POST /api/scrapbook/{id}/photo   → upload foto (admin, multipart)
```

**Admin auth:** header `X-Admin-Key: <valore>` confrontato con `SCRAPBOOK_ADMIN_KEY` env var via `secrets.compare_digest`. Semplice, non serve JWT.

**Foto:** salvate in `~/.jarvis/scrapbook/{id}.jpg` (resize a max 1920px con Pillow al momento dell'upload).

---

## Pezzo 4: Scrapbook Frontend (PixiJS)

**Pagina:** `frontend/app/(shell)/memories/page.tsx` (dentro shell → ha la sidebar semplificata)

**Pagina admin:** `frontend/app/memories/admin/page.tsx` (fuori dalla shell → no sidebar, no link nella nav)

**Canvas PixiJS:**
- `PixiJS 8` via `dynamic import` (no SSR)
- Sfondo: nero assoluto + particle system (piccole stelle viola/bianche che derivano lentamente)
- Centro: disco luminoso con effetto halo (shader radiale semplice) — il buco nero
- Ricordi: sfere `Graphics` di raggio proporzionale a `weight` (peso 1=20px, peso 5=60px)
  - Colore: gradiente caldo (arancio → rosa → oro) con glow viola
  - Posizione iniziale: disposizione a spirale intorno al centro
  - Animazione: lenta orbita (ogni sfera ha velocità angolare diversa)
- **Hover:** sfera si allarga del 20%, compare tooltip con `title`
- **Click:** animazione expand → overlay React con foto full-width + titolo + testo + data
- **Zoom:** scroll wheel, range 0.3×–3×, smooth con lerp
- **Pan:** drag con mouse, inerzia al rilascio

**Admin panel** (`/memories/admin`):
- Password prompt (env var `SCRAPBOOK_ADMIN_KEY`)
- Lista ricordi con miniatura, peso, delete
- Form: titolo, corpo testo (textarea), data, peso (slider 1–5), upload foto
- Nessun link visibile a lei nell'app

---

## Pezzo 5: Redesign Visivo (Figma → codice)

**Flusso:** mockup Figma approvati → implementazione CSS/Tailwind.

**Palette:**
- Background: `#0a0a0f` (quasi nero, calore viola sottile)
- Surface: `#12121a`
- Accent primario: `#8b5cf6` (viola Violet-500)
- Accent secondario: `#c084fc` (viola chiaro)
- Testo: `#f8fafc` (slate-50)
- Sostituisce completamente il ciano `#06b6d4` attuale

**Elementi da ridisegnare in Figma:**
1. **Home / shell** — header, sidebar semplificata, sfondo
2. **Pagina vocale** — onda audio, stato connessione, messaggio di benvenuto con nome
3. **Universo dei Ricordi** — preview canvas + overlay ricordo espanso

**Figma:** file nuovo dedicato "Jarvis per Annalisa", creato con Figma MCP.

---

## Ordine di implementazione

| # | Pezzo | Note |
|---|---|---|
| 0 | Rebuild frontend (`pnpm build`) | Fix immediato agenti visibili — 2 minuti |
| 1 | Figma mockup (home + shell + overlay ricordo) | Da approvare prima del frontend |
| 2 | Personalizzazione Jarvis + always-on + sidebar | Indipendente da Figma per la parte backend |
| 3 | Scrapbook backend (DB + API) | Indipendente |
| 4 | Scrapbook frontend PixiJS | Dipende da 3 e dai mockup Figma |
| 5 | Redesign visivo (applica palette Figma) | Dipende da mockup approvati |
| 6 | Electron packaging | Last step — dopo che tutto funziona |

---

## Calls del builder

- API scrapbook in file separato `api_scrapbook.py` (pattern già esistente con `api_agents.py`)
- Auto-start in `shell.tsx` non `layout.tsx` (Server Component constraint Next.js 14)
- Admin page fuori dal route group `(shell)` — no sidebar, no link nella nav
- Path foto: `Path.home() / ".jarvis" / "scrapbook"` — coerente con `brain.db`
- Admin auth: `secrets.compare_digest` contro env var (no JWT, è un regalo privato)
- Tabella `scrapbook_memories` separata dalla memoria operativa di Jarvis
