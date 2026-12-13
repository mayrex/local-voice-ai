# The Annalisa Experience — Story Journey
**Date:** 2026-12-13

## Intent & Why

Extend the existing EntryExperience with a 10-scene interactive narrative journey. The journey starts immediately after the "Cominciamo dall'inizio." screen and ends by navigating to `/voice` (Jarvis). The goal is a premium, editorial, game-like experience: each scene is a fixed-viewport moment, navigated by scroll/keyboard/touch.

## Goals

- 10 distinct scenes with unique layouts, all in the same viewport (no HTML scroll)
- State-machine navigation: INTRO → CH01 → … → CH10 → END → `/voice`
- Scroll wheel, arrow keys, spacebar, swipe — all navigate between scenes
- Debounced transitions (800ms cooldown) to prevent skipping
- Reversible: can scroll/arrow back to any previous scene
- JSON-driven content (titles, copy, photo assignments, captions) — editable without code changes
- Transition to `/voice` after CH10 (auto on scroll, plus an explicit button)
- Placeholder photos: photo_1, photo_2, photo_3 from `/experience/photos/` (reused with different crops/layouts per scene)

## Non-Goals

- Do not modify the splash, black hole, idle section, or station animations
- Do not create a new page/route for the journey
- Do not add new npm dependencies
- Do not use real geographic coordinates or invent real events in copy

## Anti-Goals

- A failure would be: HTML that scrolls normally (the browser scrollbar must not appear or move)
- A failure would be: same layout repeated for every scene
- A failure would be: a scene that shows broken/missing images

## Approaches Considered

**A — New `story-journey.tsx` component, rendered by entry-experience when `showStart=true`** *(chosen)*
- Entry-experience does `{showStart && <StoryJourney onComplete={() => router.push('/voice')} />}`
- Journey has its own GSAP scope, state machine, event listeners
- Keeps entry-experience readable (~820 lines) and journey self-contained (~600-700 lines)

**B — Inline in `entry-experience.tsx`**
- Single file grows to ~1600 lines, hard to navigate
- Ruled out: not practical

## Architecture

### Files created / modified

| File | Change |
|---|---|
| `frontend/components/app/story-journey.tsx` | New — the 10-scene component |
| `frontend/public/annalisa-story.json` | New — content config (titles, copy, photo order, captions) |
| `frontend/components/app/entry-experience.tsx` | Modify: replace commenceRef div with `<StoryJourney>` |

### StoryJourney component

```
StoryJourney({ onComplete: () => void })
  state: scene  -1=INTRO | 0..9=chapters | 10=END
  state: transitioning  boolean (blocks input during 800ms cooldown)
  state: config  StoryConfig | null (fetched from /annalisa-story.json)
  state: lightbox  string | null (photo URL for fullscreen, scene 08)
```

**Layout:** `position: fixed; inset: 0; z-index: 100; background: #000; overflow: hidden`
No scrollbar. The browser document does not move.

**Navigation handler** (wheel, keydown, touchstart/touchend):
- wheel deltaY > 30 → forward; < -30 → back
- ArrowDown / ArrowRight / Space → forward
- ArrowUp / ArrowLeft → back
- Touch: swipeUp → forward, swipeDown → back
- Guard: `if (transitioning) return` — 800ms cooldown set on every scene change

**Transition engine:**
Each scene defines `enter` and `exit` GSAP animation presets (picked from: fade, slide-up, slide-left, scale, mask-reveal, card-flip-perspective, layered). `navigate(direction)`:
1. Set `transitioning = true`
2. Play exit animation on current scene DOM
3. Update `scene` state
4. Play enter animation on new scene DOM
5. After 800ms: `transitioning = false`

**Navigation chrome:**
- Top-right: `01 / 10` counter (hidden during INTRO / END)
- Left side: 10 dots progress bar
- Bottom-center: subtle `↑ ↓` hint (fades after first navigation)

### annalisa-story.json structure

```json
{
  "scenes": [
    {
      "id": "ch01",
      "chapter": 1,
      "title": "Ogni storia ha un inizio.",
      "subtitle": "...",
      "copy": "...",
      "layout": "hero-center",
      "photos": [{ "src": "/experience/photos/photo_1_2026-12-13_10-16-43.jpg", "caption": "...", "crop": "portrait" }],
      "accent": "#c084fc",
      "transition": { "enter": "fade-scale", "exit": "fade" }
    },
    ...
  ],
  "finalMessage": "E questo è soltanto un capitolo.",
  "ctaLabel": "Parla con Jarvis"
}
```

### The 10 scene layouts

| # | Title | Layout | Photos | Transition in |
|---|---|---|---|---|
| 01 | Ogni storia ha un inizio. | Hero center — 1 large photo, chapter badge, decorative corner marks | p1 (portrait, full-height) | fade + scale-up |
| 02 | Sono le piccole cose. | Asymmetric scrapbook — 3 photos at different sizes/rotations, overlapping | p1 (square) + p2 (tall) + p3 (small rotated) | slide-up layered |
| 03 | Ci sono momenti che restano. | Split — photo left 60%, text right 40%, parallax on scroll-enter | p2 (landscape) | slide-left |
| 04 | E poi ci sono quelli che fanno sorridere. | Dynamic collage — 2 photos + colored shape accents + sticker-style decorations | p3 + p1 | scale pop-in |
| 05 | Un piccolo universo di ricordi. | Album collage — 4 items (3 photos + 1 "date card"), staggered appear, slight tilts | p1+p2+p3 (cropped) | mask-reveal top-to-bottom |
| 06 | Perché sono i dettagli a fare la differenza. | Minimal — 1 photo right-aligned, negative space left, annotation lines | p3 (cropped square) | fade only |
| 07 | Le cose più belle non sempre si pianificano. | Adventure map — 3 photos connected by SVG path/dashes, pin markers, chapter numbers | p1+p2+p3 | slide-right |
| 08 | Tutti questi momenti, insieme. | Photo wall mosaic — 5 tiles (3 photos repeated+cropped differently), clickable lightbox | p1+p2+p3+p1+p2 | stagger-grid |
| 09 | Alcune cose sono belle anche solo da ricordare. | Cinematic — dark vignette, 1 large photo edge-to-edge, centered text overlay | p2 (full-bleed) | slow-fade (1.2s) |
| 10 | E questo è soltanto un capitolo. | Finale — 3 photos elegant arrangement + final message + "Parla con Jarvis" CTA | p1+p2+p3 | fade + float-up |

### Entry-experience modification

Replace in `entry-experience.tsx`:
```tsx
// BEFORE
{showStart && (
  <div ref={commenceRef} ...>
    <h1>Cominciamo dall'inizio.</h1>
    ...
    <button onClick={() => router.push('/knowledge-graph')}>[ INIZIA ]</button>
  </div>
)}

// AFTER
{showStart && (
  <StoryJourney onComplete={() => router.push('/voice')} />
)}
```

The `commenceRef` GSAP animation is absorbed into StoryJourney's INTRO scene.

### END state

After CH10, the next forward navigation:
1. GSAP: full-screen fade to black (0.8s)
2. Brief text: "Il prossimo capitolo ti aspetta." (1s, then fades)
3. `router.push('/voice')`

The "Parla con Jarvis" button in CH10 does `onComplete()` immediately (no fade-to-black).

## Constraints (from spec)

- `overflow: hidden` on the journey container — no scrollbar ever visible
- `overscroll-behavior: none` on body during journey to prevent browser bounce
- Debounce: 800ms hard cooldown between any scene changes
- Lightbox (scene 08): `z-index: 200`, closes on click/Escape
- Mobile: touch swipe threshold 50px vertical delta
- After `router.push('/voice')`, StoryJourney unmounts — cleanup all GSAP tweens and event listeners

## Builder calls (self-review)

- **Photo paths:** Only photos in `frontend/public/` are served by Next.js static export. Confirmed: photo_1 through photo_4 exist in `frontend/public/experience/photos/`. Using photo_1, photo_2, photo_3.
- **JSON fetch:** `fetch('/annalisa-story.json')` in `useEffect` — works because Next.js static export copies `public/` to `out/` verbatim and FastAPI serves `out/` as static files.
- **GSAP scope:** StoryJourney uses `useGSAP({ scope: containerRef })` — won't interfere with entry-experience's GSAP context.
- **`overscroll-behavior`:** Applied via inline style on the journey's root div, not on `<body>` globally, to avoid side effects on other pages.
- **Keyboard events:** `addEventListener` on `window` with cleanup in return of `useEffect`.
