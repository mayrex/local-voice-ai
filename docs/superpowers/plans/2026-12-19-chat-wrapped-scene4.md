# Chat Wrapped — Scene 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace scene 3 (Scene04) in StoryJourney with a 3-page "Chat Wrapped" experience using real statistics extracted from the WhatsApp chat.

**Architecture:** Insert a `'wintro'` transition scene (reuses existing SceneTransition) + 3 new string-keyed scenes (`'w0'`, `'w1'`, `'w2'`) into SCENE_SEQUENCE in place of `3`. Each WrappedPage component is self-contained with its own GSAP useEffect. No config dependency — data is hardcoded from the parsed chat.

**Tech Stack:** React (useRef, useEffect), GSAP (gsap.context scoped), TypeScript, Next.js static export.

**Spec:** User request + chat parse output: 127,682 msgs, Domenico 76,771 (60%), Annalisa 50,911 (40%), peak 20/06/2024 1,243 msgs, 24,470 night msgs, 14,442 media, 💀×1045, puahaha×1294, bro×1562, vabbè×2068, cazzo×2591.

## Global Constraints

- Modify only `frontend/components/app/story-journey.tsx` (no new files)
- All stat values must be exact numbers from parse_chat.py output — no rounding or inventing
- Font: `monospace` for labels/stats, `Georgia, serif` for display text — same as rest of file
- Colors: `#e879f9` (fuchsia, page 1), `#38bdf8` (cyan, page 2), split fuchsia+cyan (page 3) — accent palette distinct from existing `#a78bfa`
- All font sizes via `clamp()` — no fixed px except decorative elements
- No new npm dependencies
- Build must pass: `pnpm --dir frontend build`

## Review Focus

- **Mobile overflow**: wrapped pages use flex columns with clamp; ensure nothing bleeds outside `position:absolute; inset:0; overflow:hidden` on narrow viewports
- **GSAP context cleanup**: each `useEffect` must return `() => ctx.revert()` — missing cleanup causes animation leaks on back-navigation
- **Counter animation on remount**: when user navigates back then forward, component remounts and counter restarts from 0 — expected and correct
- **enterTransition for string scenes**: the existing `default: { if (typeof scene === 'string') return; }` guard already short-circuits — verify no GSAP clash with component's own useEffect
- **SCENE_SEQUENCE integrity**: removing `3` from sequence means `config.scenes[3]` is never rendered; numeric scenes 4–9 still map correctly to `config.scenes[4–9]` — verify renderScene switch cases

---

### Task 1: Wire SCENE_SEQUENCE + TRANSITIONS + renderScene

**Files:**
- Modify: `frontend/components/app/story-journey.tsx` (3 targeted edits)

**Interfaces:**
- Produces: `SCENE_SEQUENCE` exported as `[-1, 't0', 0, 1, 2, 'wintro', 'w0', 'w1', 'w2', 4, 5, 6, 7, 8, 9, 10]`
- Produces: `TRANSITIONS['wintro'] = { text: 'la nostra era', accent: '#e879f9' }`
- Produces: `renderScene()` returns `<WrappedPage1/>`, `<WrappedPage2/>`, `<WrappedPage3/>` for `'w0'`, `'w1'`, `'w2'` before the existing TRANSITIONS fallback

- [ ] **Step 1: Edit TRANSITIONS** — add `wintro: { text: 'la nostra era', accent: '#e879f9' }` as second entry

- [ ] **Step 2: Edit SCENE_SEQUENCE** — replace `3` with `'wintro', 'w0', 'w1', 'w2'`

Old: `[-1, 't0', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]`
New: `[-1, 't0', 0, 1, 2, 'wintro', 'w0', 'w1', 'w2', 4, 5, 6, 7, 8, 9, 10]`

- [ ] **Step 3: Edit renderScene()** — inside `if (typeof scene === 'string')` block, add before the TRANSITIONS lookup:

```tsx
if (scene === 'w0') return <WrappedPage1 />;
if (scene === 'w1') return <WrappedPage2 />;
if (scene === 'w2') return <WrappedPage3 />;
```

- [ ] **Step 4: Verify** — build must not error on undefined `WrappedPage1/2/3` yet (add stubs below before running)

---

### Task 2: WRAPPED_DATA constant + WrappedPage1 (Numbers)

**Files:**
- Modify: `frontend/components/app/story-journey.tsx` — add after `Scene10` function, before `// ─── Enter transitions`

**Interfaces:**
- Consumes: nothing external
- Produces: `const WRAPPED` module-level const, `function WrappedPage1(): JSX.Element`

- [ ] **Step 1: Add WRAPPED const** immediately after Scene10 closing brace:

```ts
const WRAPPED = {
  totalMsgs: 127682,
  domenico: 76771, domenicoPct: 60,
  annalisa: 50911, annalisaPct: 40,
  peakDate: '20 giu 2024', peakCount: 1243,
  nightMsgs: 24470,
  media: 14442,
  puahaha: 1294,
  skull: 1045,
  bro: 1562,
  vabbia: 2068,
  cazzo: 2591,
};
```

- [ ] **Step 2: Add WrappedPage1 component** — layout: black bg, top label row, giant animated counter `ref={counterRef}`, tagline "messaggi in 5 anni.", divider, 5 stat rows with `.w-stat` class

Stats rows (exact copy):
```
domenico ha scritto  |  76.771  |  60%     accent #e879f9
annalisa ha scritto  |  50.911  |  40%     accent #38bdf8
giornata più intensa |  1.243 msg | 20 giu 2024  accent #a78bfa
messaggi notturni    |  24.470  |  dopo le 23  accent #e879f9
media e sticker      |  14.442  |  😭        accent #38bdf8
```

- [ ] **Step 3: Add useEffect with GSAP counter** in WrappedPage1:

```tsx
const ctx = gsap.context(() => {
  const obj = { val: 0 };
  gsap.to(obj, {
    val: WRAPPED.totalMsgs, duration: 1.6, ease: 'power2.out', delay: 0.4,
    onUpdate() { if (counterRef.current) counterRef.current.textContent = Math.round(obj.val).toLocaleString('it-IT'); },
  });
  gsap.from('.w-header', { opacity: 0, y: -24, duration: 0.5 });
  gsap.from('.w-tagline', { opacity: 0, duration: 0.6, delay: 1.2 });
  gsap.from('.w-stat', { opacity: 0, x: -40, stagger: 0.1, duration: 0.5, delay: 1.6, ease: 'power3.out' });
}, containerRef);
return () => ctx.revert();
```

- [ ] **Step 4: Add page indicator** (3 dots, index 0 active/wide, fuchsia) at bottom of WrappedPage1

---

### Task 3: WrappedPage2 (Tormentoni)

**Files:**
- Modify: `frontend/components/app/story-journey.tsx` — add after WrappedPage1

**Interfaces:**
- Consumes: `WRAPPED` const
- Produces: `function WrappedPage2(): JSX.Element`

- [ ] **Step 1: Add WrappedPage2** — layout: `#060010` bg, header "TORMENTONI & INSIDE JOKES" (cyan, `.w-header`), skull feature block (`.w-skull`), 4 item rows (`.w-item`), quote box (`.w-quote`)

Skull block: emoji `💀` at ~4.5rem + `×1.045` bold white + comment "l'emoji di default. 1045 "morti" in 5 anni."

Item rows (exact values, alternating accents fuchsia/cyan/purple/fuchsia):
```
PUAHAHA  ×1.294  "ridere senza fiato"       #e879f9
bro      ×1.562  "ma siete amici o colleghi?"  #38bdf8
vabbè    ×2.068  "significa tutto e niente"  #a78bfa
cazzo    ×2.591  "è italiano, dai"            #e879f9
```

Quote box (`.w-quote`, left border fuchsia):
```
MOMENTO ICONICO — 18 set 2021
"127 anime visti"
Domenico: MADONNA / MI INCHINO 🙇🏻
Annalisa: PUAHAHAHAHAHAHAH
```

- [ ] **Step 2: Add useEffect with GSAP** in WrappedPage2:

```tsx
gsap.from('.w-header', { opacity: 0, y: -20, duration: 0.4 });
gsap.from('.w-skull', { opacity: 0, scale: 0.5, duration: 0.5, delay: 0.3, ease: 'back.out(2)' });
gsap.from('.w-item', { opacity: 0, x: -40, stagger: 0.1, duration: 0.45, delay: 0.5, ease: 'power3.out' });
gsap.from('.w-quote', { opacity: 0, y: 20, duration: 0.5, delay: 1.0 });
```
Return `() => ctx.revert()`.

- [ ] **Step 3: Add page indicator** (3 dots, index 1 active, cyan)

---

### Task 4: WrappedPage3 (Archetipi + Punchline)

**Files:**
- Modify: `frontend/components/app/story-journey.tsx` — add after WrappedPage2

**Interfaces:**
- Consumes: `WRAPPED` const
- Produces: `function WrappedPage3(): JSX.Element`

- [ ] **Step 1: Add WrappedPage3** — layout: flex column, top split (`.w-left` + `.w-divider` + `.w-right`), bottom punchline (`.w-punch`), exit hint (`.w-exit`)

Left panel (`#0a0a1a`, fuchsia accent):
```
IL VERBOSO
Domenico
60%  (dei messaggi)
traits: Spiega tutto. / Sbaglia a scrivere. / Manda sticker a caso. / Scrive tutto in maiuscolo. / Suona il pianoforte la notte.
```

Right panel (`#07001a`, cyan accent):
```
IL GENERALE
Annalisa
40%  (dei messaggi — che valgono il doppio)
traits: 1.294 PUAHAHA. / 127 anime visti. / Risponde con una parola. / Poi ride. / 1.045 skull emoji.
```

Punchline (centered, `Georgia italic`, `#f8fafc`):
```
"60% delle parole: sue. 100% della roba importante: tua."
```

- [ ] **Step 2: Add useEffect with GSAP** in WrappedPage3:

```tsx
gsap.from('.w-left', { opacity: 0, x: -60, duration: 0.6, ease: 'power3.out' });
gsap.from('.w-right', { opacity: 0, x: 60, duration: 0.6, delay: 0.15, ease: 'power3.out' });
gsap.from('.w-divider', { scaleY: 0, duration: 0.5, delay: 0.4, transformOrigin: 'top center', ease: 'power2.inOut' });
gsap.from('.w-punch', { opacity: 0, scale: 0.9, duration: 0.5, delay: 0.8, ease: 'back.out(1.4)' });
gsap.from('.w-exit', { opacity: 0, duration: 0.4, delay: 1.2 });
```
Return `() => ctx.revert()`.

- [ ] **Step 3: Add page indicator** (3 dots, index 2 active, purple) + "scorri per continuare" hint

---

### Task 5: Build verification

**Files:** none

- [ ] **Step 1: Run build**

```bash
pnpm --dir frontend build
```

Expected: `✓ Compiled successfully` with no TypeScript errors.

- [ ] **Step 2: Confirm MP3 preserved in out/**

```bash
ls frontend/out/music/
```

Expected: `milk-cassette-x.mp3`

- [ ] **Step 3: Cleanup parse script**

Delete `parse_chat.py` (was a one-shot analysis tool).

- [ ] **Step 4: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): Chat Wrapped in scene 4 — 3 pages with real chat stats and kinetic typography"
```
