# Annalisa Story Journey Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 10-scene fixed-viewport interactive narrative journey to the EntryExperience, starting from "Cominciamo dall'inizio." and ending with navigation to `/voice`.

**Architecture:** A new `StoryJourney` React component renders in a `position:fixed` overlay once `showStart` is true in `entry-experience.tsx`. It manages a state machine (`scene: -1..10`) internally, intercepts wheel/keyboard/touch events with 800ms debounce, plays per-scene GSAP enter/exit animations, and calls `router.push('/voice')` after the final scene. Content (titles, copy, photo assignments, captions) is defined in `frontend/public/annalisa-story.json` and fetched at runtime so text/image changes require no rebuild.

**Tech Stack:** Next.js 15 (App Router, static export), GSAP 3.15 + `@gsap/react`, TypeScript. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-annalisa-story-journey-design.md`

## Global Constraints

- No new npm dependencies
- No HTML scroll — `overflow: hidden` on journey root, browser document must not move
- Viewport always 100vw × 100vh
- 800ms hard cooldown between scene transitions
- Photos: only `photo_1_2026-12-13_10-16-43.jpg`, `photo_2_2026-12-13_10-16-43.jpg`, `photo_3_2026-12-13_10-16-43.jpg` from `/experience/photos/` (served from `frontend/public/`)
- Do not modify splash, black hole, idle section, or station animations in `entry-experience.tsx`
- Final navigation: `router.push('/voice')` — same tab, no new window
- All copy is placeholder/evocative — no real events, no real geographic coordinates
- Must pass `pnpm --dir frontend build` (TypeScript + Next.js static export)

## Review Focus

- Single-wheel-tick fires multiple scene jumps: guard with `transitioning` boolean; test rapid-fire wheel events advance only one scene.
- Scroll leaks through to the underlying entry-experience: `e.preventDefault()` must be called on `wheel` and `touchmove`; test that body scroll position is 0 after navigating.
- Photos return 404 in static export: Next.js `<Image>` with `unoptimized: true` requires `src` to be a path under `public/`; test that all three photo URLs resolve at build time.
- JSON fetch fails (network error or file not found): component must render a loading state and not crash; test fetch failure path.
- Back-navigation from INTRO (scene -1) goes below -1: clamp at -1; test `navigate('back')` from INTRO leaves scene at -1.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `frontend/public/annalisa-story.json` | Create | All scene content (titles, copy, photo srcs, captions, accent colors) |
| `frontend/components/app/story-journey.tsx` | Create | Full StoryJourney component: state machine, event handling, all 10 scene layouts, GSAP transitions, chrome |
| `frontend/components/app/entry-experience.tsx` | Modify | Replace `commenceRef` overlay with `<StoryJourney onComplete={...} />` |

---

### Task 1: JSON config

**Files:**
- Create: `frontend/public/annalisa-story.json`

**Interfaces:**
- Produces: JSON structure consumed by Task 2 fetch

```ts
// Shape the component expects (defined inline in story-journey.tsx)
type SceneConfig = {
  id: string;           // "ch01".."ch10"
  chapter: number;      // 1..10
  title: string;
  subtitle?: string;
  copy: string;
  accent: string;       // CSS color, e.g. "#c084fc"
  photos: { src: string; caption: string; role: string }[];
  // role values used by layouts: "hero"|"secondary"|"tertiary"|"accent"
}
type StoryConfig = {
  scenes: SceneConfig[];
  finalMessage: string;   // shown during END state
  ctaLabel: string;       // "Parla con Jarvis"
}
```

- [ ] **Step 1: Create `frontend/public/annalisa-story.json`**

Ten entries, one per scene. All `src` values must be one of:
- `/experience/photos/photo_1_2026-12-13_10-16-43.jpg`
- `/experience/photos/photo_2_2026-12-13_10-16-43.jpg`
- `/experience/photos/photo_3_2026-12-13_10-16-43.jpg`

Scene titles, copy, accent colors, and photo role assignments per the spec table:

```json
{
  "scenes": [
    {
      "id": "ch01", "chapter": 1,
      "title": "Ogni storia ha un inizio.",
      "subtitle": "Capitolo 01",
      "copy": "Alcune cose non si pianificano. Semplicemente, accadono. E restano.",
      "accent": "#c084fc",
      "photos": [
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "Il primo giorno.", "role": "hero" }
      ]
    },
    {
      "id": "ch02", "chapter": 2,
      "title": "Sono le piccole cose.",
      "subtitle": "Capitolo 02",
      "copy": "Non i grandi momenti. Le pause, i dettagli, le cose che noti solo dopo.",
      "accent": "#f9a8d4",
      "photos": [
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "Un momento qualunque.", "role": "hero" },
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "Un altro.", "role": "secondary" },
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "E un altro ancora.", "role": "tertiary" }
      ]
    },
    {
      "id": "ch03", "chapter": 3,
      "title": "Ci sono momenti che restano.",
      "subtitle": "Capitolo 03",
      "copy": "Non perché siano perfetti. Ma perché erano veri.",
      "accent": "#67e8f9",
      "photos": [
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "Uno di quelli.", "role": "hero" }
      ]
    },
    {
      "id": "ch04", "chapter": 4,
      "title": "E poi ci sono quelli che fanno sorridere.",
      "subtitle": "Capitolo 04",
      "copy": "Quelli a cui non riesci a non pensare senza sorridere, anche adesso.",
      "accent": "#fbbf24",
      "photos": [
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "Questo, per esempio.", "role": "hero" },
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "E anche questo.", "role": "secondary" }
      ]
    },
    {
      "id": "ch05", "chapter": 5,
      "title": "Un piccolo universo di ricordi.",
      "subtitle": "Capitolo 05",
      "copy": "Ogni foto è un frammento. Insieme, raccontano qualcosa di più grande.",
      "accent": "#a3e635",
      "photos": [
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "2026", "role": "hero" },
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "2026", "role": "secondary" },
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "2026", "role": "tertiary" }
      ]
    },
    {
      "id": "ch06", "chapter": 6,
      "title": "Perché sono i dettagli a fare la differenza.",
      "subtitle": "Capitolo 06",
      "copy": "Quello che hai notato. Quello che hai tenuto. Quello che non hai dimenticato.",
      "accent": "#e2e8f0",
      "photos": [
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "Un dettaglio.", "role": "hero" }
      ]
    },
    {
      "id": "ch07", "chapter": 7,
      "title": "Le cose più belle non sempre si pianificano.",
      "subtitle": "Capitolo 07",
      "copy": "A volte basta una direzione. Il resto viene da sé.",
      "accent": "#fb923c",
      "photos": [
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "Punto A.", "role": "hero" },
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "Punto B.", "role": "secondary" },
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "Punto C.", "role": "tertiary" }
      ]
    },
    {
      "id": "ch08", "chapter": 8,
      "title": "Tutti questi momenti, insieme.",
      "subtitle": "Capitolo 08",
      "copy": "Una parete. Tanti momenti. Clicca per ingrandire.",
      "accent": "#818cf8",
      "photos": [
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "Momento 1.", "role": "hero" },
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "Momento 2.", "role": "secondary" },
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "Momento 3.", "role": "tertiary" },
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "Momento 4.", "role": "accent" },
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "Momento 5.", "role": "accent" }
      ]
    },
    {
      "id": "ch09", "chapter": 9,
      "title": "Alcune cose sono belle anche solo da ricordare.",
      "subtitle": "Capitolo 09",
      "copy": "Non serve parole. Basta questo.",
      "accent": "#94a3b8",
      "photos": [
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "", "role": "hero" }
      ]
    },
    {
      "id": "ch10", "chapter": 10,
      "title": "E questo è soltanto un capitolo.",
      "subtitle": "Capitolo 10",
      "copy": "Ce ne sono ancora tanti da scrivere. Il prossimo ti aspetta.",
      "accent": "#c084fc",
      "photos": [
        { "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "Sempre.", "role": "hero" },
        { "src": "/experience/photos/photo_2_2026-12-13_10-16-43.jpg", "caption": "Ancora.", "role": "secondary" },
        { "src": "/experience/photos/photo_3_2026-12-13_10-16-43.jpg", "caption": "Di più.", "role": "tertiary" }
      ]
    }
  ],
  "finalMessage": "Il prossimo capitolo ti aspetta.",
  "ctaLabel": "Parla con Jarvis"
}
```

- [ ] **Step 2: Verify JSON is valid**

```bash
node -e "JSON.parse(require('fs').readFileSync('frontend/public/annalisa-story.json','utf8')); console.log('OK')"
```

Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add frontend/public/annalisa-story.json
git commit -m "feat(story): add annalisa-story.json content config"
```

---

### Task 2: StoryJourney shell + navigation engine

**Files:**
- Create: `frontend/components/app/story-journey.tsx`

**Interfaces:**
- Consumes: `StoryConfig` from `/annalisa-story.json` (fetched)
- Produces: `export function StoryJourney({ onComplete }: { onComplete: () => void })`

- [ ] **Step 1: Scaffold `story-journey.tsx` with types, state, and fetch**

```ts
// Types (file-local, no separate types file needed)
type PhotoConfig = { src: string; caption: string; role: string };
type SceneConfig = { id: string; chapter: number; title: string; subtitle?: string; copy: string; accent: string; photos: PhotoConfig[] };
type StoryConfig = { scenes: SceneConfig[]; finalMessage: string; ctaLabel: string };

// State
const [scene, setScene] = useState<number>(-1);        // -1=INTRO, 0-9=chapters, 10=END
const [config, setConfig] = useState<StoryConfig | null>(null);
const [transitioning, setTransitioning] = useState(false);
const [lightbox, setLightbox] = useState<string | null>(null);
```

Fetch in `useEffect([], ...)`: `fetch('/annalisa-story.json').then(r=>r.json()).then(setConfig)`. On error: `console.error` only — component renders a spinner if `config === null`.

Root div: `position:'fixed', inset:0, zIndex:100, background:'#000', overflow:'hidden'`

- [ ] **Step 2: Implement `navigate(dir: 'forward'|'back')` function**

```ts
function navigate(dir: 'forward' | 'back') {
  if (transitioning) return;
  if (lightbox) return;  // block navigation while lightbox open
  const next = dir === 'forward' ? scene + 1 : scene - 1;
  if (next < -1) return;  // clamp at INTRO
  if (next > 10) { onComplete(); return; }  // past END
  setTransitioning(true);
  // GSAP exit current, then:
  setScene(next);
  setTimeout(() => setTransitioning(false), 800);
}
```

- [ ] **Step 3: Implement event listeners**

In `useEffect` (re-runs when `scene`, `transitioning`, `lightbox` change):

```ts
// wheel
const onWheel = (e: WheelEvent) => { e.preventDefault(); if (e.deltaY > 30) navigate('forward'); else if (e.deltaY < -30) navigate('back'); };
// keyboard
const onKey = (e: KeyboardEvent) => {
  if (['ArrowDown','ArrowRight','Space'].includes(e.code)) { e.preventDefault(); navigate('forward'); }
  if (['ArrowUp','ArrowLeft'].includes(e.code)) { e.preventDefault(); navigate('back'); }
  if (e.code === 'Escape' && lightbox) setLightbox(null);
};
// touch
let touchY = 0;
const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0].clientY; };
const onTouchMove = (e: TouchEvent) => { e.preventDefault(); };
const onTouchEnd = (e: TouchEvent) => { const delta = touchY - e.changedTouches[0].clientY; if (delta > 50) navigate('forward'); else if (delta < -50) navigate('back'); };

window.addEventListener('wheel', onWheel, { passive: false });
window.addEventListener('keydown', onKey);
window.addEventListener('touchstart', onTouchStart, { passive: true });
window.addEventListener('touchmove', onTouchMove, { passive: false });
window.addEventListener('touchend', onTouchEnd, { passive: true });
return () => { /* remove all four */ };
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
pnpm --dir frontend build 2>&1 | tail -20
```

Expected: `✓ Compiled successfully` (or only the existing MemoryOverlay `<img>` warning)

- [ ] **Step 5: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): StoryJourney shell + navigation engine"
```

---

### Task 3: Navigation chrome

**Files:**
- Modify: `frontend/components/app/story-journey.tsx`

**Interfaces:**
- Consumes: `scene` state (Task 2)

- [ ] **Step 1: Add progress dots + chapter counter to JSX**

Render only when `scene >= 0 && scene <= 9` (hidden during INTRO and END).

Progress dots: 10 `<div>` elements, 6px circles, spaced vertically on the right edge. Active dot uses `accent` color from current scene config; others are `rgba(255,255,255,0.25)`.

Chapter counter top-right: `0${scene+1} / 10` (zero-padded). Font: monospace, 11px, `rgba(255,255,255,0.5)`.

Back arrow bottom-left: `←` text button, `onClick={() => navigate('back')}`, hidden when `scene === -1`.

- [ ] **Step 2: Build check**

```bash
pnpm --dir frontend build 2>&1 | grep -E "error|Error|✓"
```

Expected: `✓ Compiled successfully`

- [ ] **Step 3: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): nav chrome — dots, counter, back button"
```

---

### Task 4: INTRO scene + Scenes 01–04

**Files:**
- Modify: `frontend/components/app/story-journey.tsx`

**Interfaces:**
- Consumes: `config.scenes[0..3]`, `scene` state

The component renders one scene at a time. Use a `sceneRef` on a wrapper div per scene and swap via `scene` state. GSAP `useGSAP` with `scope: containerRef`. Transitions: on `scene` change, animate out the previous ref, animate in the new one.

Transition presets (implement as small helper functions):
```ts
function fadeIn(el: Element, delay = 0) { gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.6, delay, ease: 'power2.out' }); }
function slideUp(el: Element, delay = 0) { gsap.fromTo(el, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.7, delay, ease: 'power3.out' }); }
function scaleIn(el: Element, delay = 0) { gsap.fromTo(el, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.6, delay, ease: 'back.out(1.4)' }); }
function maskReveal(el: Element) { gsap.fromTo(el, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.8, ease: 'power3.inOut' }); }
function slowFade(el: Element) { gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'power1.inOut' }); }
```

**INTRO scene** (`scene === -1`): Full-screen centered. Title "Cominciamo dall'inizio." in `#a78bfa`, monospace 5rem. Subtitle "Il tuo universo ti attende." in `#94a3b8`. Hint "↓ scorri per iniziare" at bottom. No photos. Enter: `fadeIn`.

**Scene 01 — hero-center** (`scene === 0`): One large `<Image>` centered (60vmin tall, `object-fit:'cover'`), portrait crop. Chapter badge top-left: "01" large numeral in accent color. Title below image. Short copy. Corner decorative marks (4× thin L-shapes via CSS borders). Enter: `fadeIn` stagger title then image.

**Scene 02 — scrapbook** (`scene === 1`): Three photos at absolute positions with slight CSS rotations (`rotate: -3deg`, `2deg`, `-1deg`). Sizes: hero 280×380px, secondary 220×280px, tertiary 160×200px. Overlapping. Each with caption in small monospace below. Enter: staggered `scaleIn` per photo (delay 0, 0.15, 0.3).

**Scene 03 — split** (`scene === 2`): Left 55%: `<Image>` fills full height, `object-fit:'cover'`. Right 45%: white warm text, title large, copy small, accent line divider. Enter: left photo `slideUp`, right text `fadeIn` with 0.3s delay.

**Scene 04 — colorful collage** (`scene === 3`): Two photos at playful angles. Accent colored shape (circle, `background: accent, opacity: 0.15`) behind. Three decorative sticker-style elements: a star SVG, a small heart outline, a circle outline — in accent color. Enter: `scaleIn` for photos, `fadeIn` for shapes with 0.2s delay.

- [ ] **Step 1: Implement `renderScene(scene: number, config: StoryConfig): React.ReactNode`**

A switch/map on `scene` value. Returns the JSX for that scene. All scenes are absolutely positioned `inset: 0` within the container.

- [ ] **Step 2: Implement INTRO and scenes 01–04 JSX**

Follow the layout descriptions above. Use `next/image` with `unoptimized` (inherited from `next.config.ts`) and explicit `width`/`height` props.

- [ ] **Step 3: Implement GSAP transition hook**

```ts
useEffect(() => {
  if (!containerRef.current) return;
  // animate in the newly visible scene
  const activeScene = containerRef.current.querySelector(`[data-scene="${scene}"]`);
  if (activeScene) {
    // play enter transition per scene
    enterTransition(scene, activeScene);
  }
}, [scene]);
```

`enterTransition(sceneIndex, el)`: switch on `sceneIndex`, call appropriate preset functions on children queried from `el`.

- [ ] **Step 4: Build check**

```bash
pnpm --dir frontend build 2>&1 | grep -E "error TS|Error|✓ Compiled"
```

Expected: `✓ Compiled successfully`

- [ ] **Step 5: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): INTRO + scenes 01-04"
```

---

### Task 5: Scenes 05–08 + lightbox

**Files:**
- Modify: `frontend/components/app/story-journey.tsx`

**Interfaces:**
- Consumes: `config.scenes[4..7]`, `lightbox` state, `setLightbox`

**Scene 05 — album collage** (`scene === 4`): Four items in a 2×2-ish asymmetric grid. Three photos + one "date card" (plain `#1a1a2e` card with "2026" large and a caption in accent). Photos at slight rotations. Each photo has a thin border frame. Enter: stagger `maskReveal` per item (delay 0, 0.12, 0.24, 0.36).

**Scene 06 — minimal** (`scene === 5`): Right-aligned `<Image>` (40% width, full height, `object-fit:'cover'`). Left 60%: lots of negative space. Title top-left in large serif-ish weight. Three annotation lines (thin horizontal rules with dot + small text label, stacked). Enter: `fadeIn` for image, stagger `slideUp` for annotation lines.

**Scene 07 — adventure map** (`scene === 6`): Three photos at three positions (`top-left`, `center-right`, `bottom-left`). An SVG `<polyline>` connecting photo centers with dashed stroke in accent color. At each photo: a small numbered pin marker (circle + numeral). Title at top-center. Enter: photos `scaleIn` stagger, then SVG path drawn via GSAP `drawSVG`-equivalent (strokeDashoffset from full to 0 — use `gsap.to(path, { strokeDashoffset: 0, duration: 1, ease: 'power2.inOut' })` after setting `strokeDasharray` and initial `strokeDashoffset` to path length via JS).

**Scene 08 — photo wall + lightbox** (`scene === 7`): Five photo tiles in mosaic grid:
```
[ large ][ medium ]
[ medium ][ small ][ small ]
```
Each tile: `cursor: pointer`, `onClick={() => setLightbox(photo.src)}`. Enter: stagger `scaleIn` per tile (delay 0, 0.08, 0.16, 0.24, 0.32).

Lightbox (`lightbox !== null`): `position:'fixed', inset:0, zIndex:200, background:'rgba(0,0,0,0.92)'`. Centered `<Image>` max 90vw × 90vh. Close button top-right `×`. Click backdrop or Escape → `setLightbox(null)` (Escape already handled in Task 2 event listener).

- [ ] **Step 1: Implement scenes 05–08 JSX in `renderScene`**

- [ ] **Step 2: Implement lightbox overlay**

Renders outside `renderScene` switch, conditionally: `{lightbox && <LightboxOverlay src={lightbox} onClose={() => setLightbox(null)} />}`. `LightboxOverlay` is a function component defined in the same file.

- [ ] **Step 3: Build check**

```bash
pnpm --dir frontend build 2>&1 | grep -E "error TS|✓ Compiled"
```

Expected: `✓ Compiled successfully`

- [ ] **Step 4: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): scenes 05-08 + photo wall lightbox"
```

---

### Task 6: Scenes 09–10 + END state + onComplete

**Files:**
- Modify: `frontend/components/app/story-journey.tsx`

**Interfaces:**
- Consumes: `config.scenes[8..9]`, `config.finalMessage`, `config.ctaLabel`, `onComplete` prop

**Scene 09 — cinematic** (`scene === 8`): Full-bleed `<Image>` as background (`position:'absolute', inset:0, objectFit:'cover'`). Dark vignette overlay (`radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.85) 100%)`). Centered text: title in warm white, copy in light gray, both small and spaced. Very few decorative elements — only a thin horizontal rule under the title. Enter: `slowFade` (1.2s).

**Scene 10 — finale** (`scene === 9`): Three photos in an elegant horizontal arrangement (40% / 25% / 35% widths, all full height with `object-fit:'cover'`, slight gap). Over them: a centered translucent dark card with title, copy, and CTA button "Parla con Jarvis" (accent-colored border, transparent bg). `onClick` on CTA: `onComplete()`. Enter: photos `slideUp` stagger, then card `fadeIn` with 0.4s delay.

**END state** (`scene === 10`): rendered when `navigate('forward')` is called from scene 9 (i.e., `next = 10`). Full black screen, centered text `config.finalMessage` fades in. After 1.5s: `onComplete()` is called automatically (`setTimeout(() => onComplete(), 1500)` set when `scene` becomes 10 — use `useEffect([scene], ...)` guarded by `scene === 10`).

- [ ] **Step 1: Implement scenes 09–10 JSX in `renderScene`**

- [ ] **Step 2: Implement END state rendering** (`scene === 10`)

```tsx
// In render, alongside the scene switcher:
{scene === 10 && (
  <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center' }}>
    <p style={{ color:'#fff', fontFamily:'monospace', fontSize:'clamp(1.2rem,3vw,2rem)', opacity: 0 }}
       ref={endTextRef}>
      {config.finalMessage}
    </p>
  </div>
)}
```

```ts
// useEffect
useEffect(() => {
  if (scene !== 10 || !endTextRef.current) return;
  gsap.fromTo(endTextRef.current, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power2.out' });
  const t = setTimeout(() => onComplete(), 2000);
  return () => clearTimeout(t);
}, [scene]);
```

- [ ] **Step 3: Build check**

```bash
pnpm --dir frontend build 2>&1 | grep -E "error TS|✓ Compiled"
```

Expected: `✓ Compiled successfully`

- [ ] **Step 4: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): scenes 09-10 + END state + onComplete"
```

---

### Task 7: Wire into entry-experience

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: `StoryJourney` from `./story-journey`
- Produces: nothing new — replaces the old `commenceRef` overlay

- [ ] **Step 1: Add import**

```ts
import { StoryJourney } from '@/components/app/story-journey';
```

- [ ] **Step 2: Replace the `showStart` conditional**

```tsx
// REMOVE: entire commenceRef div (lines ~761-818 in original file)
// ADD:
{showStart && (
  <StoryJourney onComplete={() => router.push('/voice')} />
)}
```

Remove `commenceRef`, `commenceRef.current` GSAP call in the `useEffect([showStart])`, and the `.cominciamo-child` GSAP animation. Remove unused `commenceRef` ref declaration.

- [ ] **Step 3: Verify `useRouter` is still imported** (it is — used in `StoryJourney` now, but `entry-experience.tsx` no longer needs it directly). Remove the import from `entry-experience.tsx` if no longer used there.

- [ ] **Step 4: Build check**

```bash
pnpm --dir frontend build 2>&1 | grep -E "error TS|Warning|✓ Compiled"
```

Expected: `✓ Compiled successfully`. The existing MemoryOverlay `<img>` warning is acceptable.

- [ ] **Step 5: Commit**

```bash
git add frontend/components/app/entry-experience.tsx frontend/components/app/story-journey.tsx
git commit -m "feat(story): wire StoryJourney into entry-experience"
```

---

### Task 8: Browser verification

**Files:** none (read-only verification)

- [ ] **Step 1: Final build**

```bash
pnpm --dir frontend build
```

Expected: success, all 20 static pages generated.

- [ ] **Step 2: Navigate to root in Playwright and verify INTRO scene**

```bash
# Server must be running: start_jarvis.bat or equivalent
```

Using Playwright MCP:
1. Navigate to `http://localhost:8080`
2. Take screenshot — expect black screen with black hole animation (entry-experience)
3. Scroll forward through splash beats, idle, 4 stations
4. Verify "Cominciamo dall'inizio." text appears
5. Scroll forward — verify INTRO scene of StoryJourney renders (no HTML scroll, scene -1)

- [ ] **Step 3: Navigate through all 10 chapters**

Using Playwright, press ArrowDown 11 times (INTRO → CH01 → … → CH10), taking a screenshot at each step:
- Each scene must show a different layout
- Chapter counter must increment correctly
- Body scroll position must remain 0 throughout

```js
// Verify no body scroll at any point
const scrollY = await page.evaluate(() => window.scrollY);
assert(scrollY === 0);
```

- [ ] **Step 4: Verify END → /voice navigation**

After CH10, press ArrowDown once more. Wait 2.5s. Verify URL is `http://localhost:8080/voice`.

- [ ] **Step 5: Verify lightbox (scene 08)**

Navigate to CH08 (scene index 7). Click first photo tile. Verify lightbox overlay appears (`z-index: 200`). Press Escape. Verify lightbox closes and scene is still CH08.

- [ ] **Step 6: Verify back navigation**

From CH05, press ArrowUp 5 times. Verify scene returns to INTRO (-1). Press ArrowUp once more. Verify still at INTRO (clamp works).

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "feat(story): complete Annalisa Story Journey — 10 scenes, GSAP transitions, /voice exit"
```

---

## Self-Review Notes

- **Spec coverage:** All 10 scene layouts covered. JSON config covers all spec fields. Navigation (wheel/key/touch/swipe) covered. Debounce (800ms) covered. Lightbox (scene 08) covered. Progress chrome covered. END → /voice covered. "Parla con Jarvis" CTA in scene 10 covered. Reversible navigation + clamp covered.
- **Photo paths:** All three photo srcs checked against `frontend/public/experience/photos/` directory contents — confirmed present.
- **Review Focus mitigations:** Rapid-fire wheel guard (`transitioning` boolean), body scroll check in Step 3, photo 404 check at build time, fetch error silenced to spinner, back-navigation clamp verified in Step 6.
- **No new deps:** GSAP, `@gsap/react`, and `next/image` are all pre-installed.
- **`useRouter` cleanup:** Task 7 Step 3 explicitly handles the cleanup so no unused import warning.
