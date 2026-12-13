# Entry Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fullscreen scroll-driven entry experience (splash → black hole) that precedes the main Shell, using GSAP ScrollTrigger + SVG/CSS.

**Architecture:** A standalone React page at `app/(app)/page.tsx` renders `<EntryExperience />` — a 500vh scroll container with a pinned 100vh canvas. GSAP ScrollTrigger scrubs a single timeline through four visual phases as the user scrolls. At the end (progress=1), the router navigates to `/knowledge-graph`, which loads the Shell (sidebar, Jarvis widget, etc.).

**Tech Stack:** GSAP 3 + ScrollTrigger, `useGSAP` hook (`gsap/react`), SVG + CSS (no PixiJS — synchronous rendering, no init flash), Next.js `useRouter`.

**Spec:** `docs/superpowers/plans/2026-12-13-entry-experience.md` (this file) + brainstorming conversation (design approved 2026-12-13).

## Global Constraints

- Next.js 15 app router, React 19, TypeScript strict
- `pnpm --dir frontend` for all install/build commands
- `pnpm --dir frontend build` must pass (TypeScript + build check) after every task
- No new dependencies beyond `gsap` (already decided in design)
- Color palette: background `#0a0a12`, violet `#7c6af7`, deep violet `#4c1d95`, accent orange `#f97316`
- Text: "Ciao, Annalisa." + "Il tuo universo personale ti aspetta." (exact copy)
- After experience: `router.push('/knowledge-graph')`
- Entry experience lives in `(app)` route group — no Shell wrapper (sidebar/topbar absent by design)
- `(app)/layout.tsx` renders a LiveKit header at `z-50`; the experience canvas must be `z-[100]` to cover it

## Review Focus

1. **Scroll on mobile (touchstart/touchmove):** ScrollTrigger's `normalizeScroll` or `addEventListener('touchmove')` — without it the experience may not work on touch devices.
2. **`prefers-reduced-motion`:** users with this OS setting should skip to the end of the experience immediately; otherwise the scroll-pinned page traps them.
3. **Router navigation called twice:** if ScrollTrigger fires the `onComplete` callback more than once (user scrolls back to 100% and forward again), `router.push` fires multiple times. Guard with a `navigated` ref.
4. **Stars rehydration mismatch:** stars use `Math.random()` for positions; if generated during SSR they will mismatch the client. Must be generated client-side only (`useEffect` / `useMemo` with a seeded PRNG or `'use client'` with lazy init).
5. **ScrollTrigger pin on resize:** on window resize the pinned element's cached position goes stale; `ScrollTrigger.refresh()` must be called on resize.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `frontend/app/(app)/page.tsx` | Modify | Remove redirect; render `<EntryExperience />` |
| `frontend/components/app/entry-experience.tsx` | Create | Full scroll-driven experience component |
| `frontend/package.json` + `frontend/pnpm-lock.yaml` | Modify (auto) | Add `gsap` dependency |

---

### Task 1: Install GSAP and wire entry page

**Files:**
- Modify: `frontend/app/(app)/page.tsx`
- Create: `frontend/components/app/entry-experience.tsx` (scaffold only)

**Interfaces:**
- Produces: `export function EntryExperience(): JSX.Element` — renders a `<div data-testid="entry-experience">` placeholder

- [ ] **Step 1: Install gsap**

```bash
pnpm --dir frontend add gsap
```

Expected: `gsap` appears in `frontend/package.json` dependencies.

- [ ] **Step 2: Create scaffold `entry-experience.tsx`**

```tsx
// frontend/components/app/entry-experience.tsx
'use client';
export function EntryExperience() {
  return <div data-testid="entry-experience" style={{ height: '100vh', background: '#0a0a12' }} />;
}
```

- [ ] **Step 3: Modify `app/(app)/page.tsx`**

Replace the `redirect('/overview')` body with:
```tsx
import { EntryExperience } from '@/components/app/entry-experience';
export default function Page() {
  return <EntryExperience />;
}
```

Remove the `redirect` import.

- [ ] **Step 4: Verify build passes**

```bash
pnpm --dir frontend build
```

Expected: build succeeds, no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/app/(app)/page.tsx frontend/components/app/entry-experience.tsx frontend/package.json frontend/pnpm-lock.yaml
git commit -m "feat(entry): scaffold entry experience, install gsap"
```

---

### Task 2: Star field — render + mount animation

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: `STAR_COUNT = 90` SVG circles with class `star`, client-side positions, fade-in on mount

- [ ] **Step 1: Add star generation (client-side only)**

Inside `EntryExperience`, generate stars with `useMemo` seeded from a fixed list of floats (avoid SSR mismatch — use a simple LCG seeded with `42`):

```tsx
const stars = useMemo(() => Array.from({ length: 90 }, (_, i) => {
  // LCG: seed = (1664525 * prev + 1013904223) % 2^32
  const seed = (i * 1664525 + 1013904223) % 100000;
  return {
    cx: `${(seed % 1000) / 10}%`,
    cy: `${((seed * 7) % 1000) / 10}%`,
    r: seed % 3 === 0 ? 1.5 : 1,
    opacity: 0.4 + (seed % 60) / 100,
  };
}), []);
```

Render as `<svg>` fixed fullscreen, `z-[100]`, pointer-events none.

- [ ] **Step 2: Register GSAP plugins and add mount fade-in**

```tsx
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from 'gsap/react';

gsap.registerPlugin(ScrollTrigger);
```

Inside `useGSAP({ scope: containerRef })`:
```tsx
gsap.from('.star', { opacity: 0, duration: 1.5, stagger: 0.01, ease: 'power2.out' });
```

- [ ] **Step 3: Add `prefers-reduced-motion` guard**

Before the `useGSAP` block:
```tsx
const prefersReduced = typeof window !== 'undefined'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
```

If `prefersReduced`, skip mount animation (stars render at full opacity immediately).

- [ ] **Step 4: Verify build passes**

```bash
pnpm --dir frontend build
```

- [ ] **Step 5: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): star field with mount animation"
```

---

### Task 3: Splash text layer

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Produces: `textRef` pointing to the text container; text visible and centered over stars on load

- [ ] **Step 1: Add splash text HTML**

Inside the fixed canvas div, add:
```tsx
<div
  ref={textRef}
  className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center"
>
  <h1 className="text-5xl font-bold text-violet-300 md:text-7xl">Ciao, Annalisa.</h1>
  <p className="text-lg text-slate-400 md:text-xl">Il tuo universo personale ti aspetta.</p>
  <div ref={scrollHintRef} className="mt-8 text-slate-500 text-sm tracking-widest uppercase">
    ↓ scorri per esplorare
  </div>
</div>
```

- [ ] **Step 2: GSAP mount animation for text**

After the stars animation in `useGSAP`:
```tsx
gsap.from(textRef.current, { opacity: 0, y: 30, duration: 1.2, delay: 0.8, ease: 'power2.out' });
```

- [ ] **Step 3: Bounce loop on scroll hint**

```tsx
gsap.to(scrollHintRef.current, {
  y: 8,
  duration: 1,
  ease: 'sine.inOut',
  yoyo: true,
  repeat: -1,
  delay: 2,
});
```

- [ ] **Step 4: Verify build passes**

```bash
pnpm --dir frontend build
```

- [ ] **Step 5: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): splash text with mount animation and scroll hint"
```

---

### Task 4: ScrollTrigger spine — 500vh container + pinned canvas

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Produces: `wrapperRef` (500vh scroll container), `canvasRef` (100vh pinned inner), `tl` (GSAP timeline scrubbed to scroll), `navigated` guard ref

- [ ] **Step 1: Restructure HTML**

```tsx
// Outer: scroll container
<div ref={wrapperRef} style={{ height: '500vh' }}>
  {/* Inner: pinned canvas */}
  <div
    ref={canvasRef}
    style={{ height: '100vh', width: '100%', background: '#0a0a12', overflow: 'hidden', position: 'relative' }}
  >
    {/* SVG stars, text, black hole elements all go here */}
  </div>
</div>
```

- [ ] **Step 2: Create the ScrollTrigger timeline**

Inside `useGSAP({ scope: wrapperRef })`, after mount animations:

```tsx
const navigated = useRef(false);

const tl = gsap.timeline({
  scrollTrigger: {
    trigger: wrapperRef.current,
    start: 'top top',
    end: 'bottom bottom',
    scrub: 1,
    pin: canvasRef.current,
    onComplete: () => {
      if (!navigated.current) {
        navigated.current = true;
        router.push('/knowledge-graph');
      }
    },
  },
});
```

Leave timeline empty for now (phases added in Tasks 5–8).

- [ ] **Step 3: Add resize refresh**

```tsx
useEffect(() => {
  const onResize = () => ScrollTrigger.refresh();
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}, []);
```

- [ ] **Step 4: Add `useRouter`**

```tsx
import { useRouter } from 'next/navigation';
const router = useRouter();
```

- [ ] **Step 5: Verify build passes**

```bash
pnpm --dir frontend build
```

- [ ] **Step 6: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): ScrollTrigger spine, 500vh container, pin, router guard"
```

---

### Task 5: Phase 1 (progress 0→0.3) — text exits, stars converge

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: `tl` (timeline from Task 4), `textRef`, `.star` elements
- Produces: at scroll progress 0.3 — text opacity=0 and y=-60; stars have moved 30% toward center

- [ ] **Step 1: Add phase 1 to timeline**

After `tl` creation in `useGSAP`:

```tsx
// Phase 1: 0→0.3 of timeline (position "0", duration 0.3)
tl.to(textRef.current, { opacity: 0, y: -60, ease: 'power2.in' }, 0)
  .to('.star', {
    x: (i, el) => {
      const cx = parseFloat(el.getAttribute('cx') ?? '50');
      return (50 - cx) * 0.3 + '%';  // move 30% toward horizontal center
    },
    y: (i, el) => {
      const cy = parseFloat(el.getAttribute('cy') ?? '50');
      return (50 - cy) * 0.3 + '%';
    },
    ease: 'none',
    stagger: 0,
  }, 0);
```

Note: SVG `cx`/`cy` percent attrs require GSAP to handle via `attr` tween — replace `x/y` with `attr: { cx, cy }`:

```tsx
tl.to('.star', {
  attr: {
    cx: (i, el) => {
      const cx = parseFloat(el.getAttribute('cx') ?? '50');
      return cx + (50 - cx) * 0.3 + '%';
    },
    cy: (i, el) => {
      const cy = parseFloat(el.getAttribute('cy') ?? '50');
      return cy + (50 - cy) * 0.3 + '%';
    },
  },
  ease: 'none',
}, 0);
```

- [ ] **Step 2: Verify build passes**

```bash
pnpm --dir frontend build
```

- [ ] **Step 3: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): phase 1 — text exit + stars converge"
```

---

### Task 6: Phase 2 (progress 0.3→0.6) — black hole materializes

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Produces: `diskRef` (outer glow circle), `coreRef` (black inner circle); at progress 0.6 both are visible at full size

- [ ] **Step 1: Add black hole SVG elements**

Inside the canvas div, after the stars SVG, add a second SVG layer:

```tsx
<svg
  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
>
  {/* Outer glow disk */}
  <circle
    ref={diskRef}
    cx="50%"
    cy="50%"
    r="80"
    fill="#4c1d95"
    style={{ filter: 'blur(18px)', transformOrigin: '50% 50%', transform: 'scale(0)' }}
  />
  {/* Black core */}
  <circle
    ref={coreRef}
    cx="50%"
    cy="50%"
    r="30"
    fill="#000000"
    style={{ transformOrigin: '50% 50%', transform: 'scale(0)' }}
  />
</svg>
```

- [ ] **Step 2: Add phase 2 to timeline**

```tsx
// Phase 2: positions 0.3→0.6
tl.to(diskRef.current, {
    scale: 1,
    ease: 'elastic.out(1, 0.5)',
    transformOrigin: '50% 50%',
  }, 0.3)
  .to(coreRef.current, {
    scale: 1,
    ease: 'back.out(2)',
    transformOrigin: '50% 50%',
  }, 0.4);
```

Note: GSAP transforms on SVG elements require `svgOrigin` or setting `transformOrigin` via GSAP attr. Use `gsap.set` to initialize:
```tsx
gsap.set(diskRef.current, { scale: 0, transformOrigin: '50% 50%' });
gsap.set(coreRef.current, { scale: 0, transformOrigin: '50% 50%' });
```

- [ ] **Step 3: Verify build passes**

```bash
pnpm --dir frontend build
```

- [ ] **Step 4: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): phase 2 — black hole materializes"
```

---

### Task 7: Phase 3 (progress 0.6→0.85) — accretion ring + stars spiral in

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Produces: `ringRef` (SVG ellipse ring); at progress 0.85 — ring visible and rotating, stars opacity=0

- [ ] **Step 1: Add accretion ring SVG element**

Inside the black hole SVG layer, before `diskRef`:

```tsx
<ellipse
  ref={ringRef}
  cx="50%"
  cy="50%"
  rx="120"
  ry="30"
  fill="none"
  stroke="url(#ringGradient)"
  strokeWidth="6"
  style={{ transformOrigin: '50% 50%', opacity: 0 }}
/>
<defs>
  <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="0%">
    <stop offset="0%" stopColor="#7c6af7" stopOpacity="0.8" />
    <stop offset="50%" stopColor="#f97316" stopOpacity="1" />
    <stop offset="100%" stopColor="#7c6af7" stopOpacity="0.8" />
  </linearGradient>
</defs>
```

- [ ] **Step 2: Add phase 3 to timeline**

```tsx
// Phase 3: positions 0.6→0.85
tl.to(ringRef.current, {
    opacity: 1,
    rotation: 360,
    ease: 'none',
    transformOrigin: '50% 50%',
  }, 0.6)
  .to('.star', {
    opacity: 0,
    attr: {
      cx: '50%',
      cy: '50%',
    },
    ease: 'power2.in',
    stagger: { each: 0.002, from: 'random' },
  }, 0.6);
```

- [ ] **Step 3: Verify build passes**

```bash
pnpm --dir frontend build
```

- [ ] **Step 4: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): phase 3 — accretion ring + stars spiral in"
```

---

### Task 8: Phase 4 (progress 0.85→1.0) — entry + Shell reveal

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: `diskRef`, `coreRef`, `ringRef`, `navigated` ref, `router`
- Produces: at scroll end — full black screen, then `router.push('/knowledge-graph')`

- [ ] **Step 1: Add fullscreen overlay element**

Inside the canvas div, last child:

```tsx
<div
  ref={overlayRef}
  style={{
    position: 'absolute',
    inset: 0,
    background: '#000',
    opacity: 0,
    pointerEvents: 'none',
  }}
/>
```

- [ ] **Step 2: Add phase 4 to timeline**

```tsx
// Phase 4: positions 0.85→1.0
tl.to(diskRef.current, {
    scale: 20,
    ease: 'power4.in',
    transformOrigin: '50% 50%',
  }, 0.85)
  .to(overlayRef.current, {
    opacity: 1,
    ease: 'power2.in',
  }, 0.9);
```

The `onComplete` callback (added in Task 4) already handles `router.push`.

- [ ] **Step 3: Add `prefers-reduced-motion` skip**

At the top of `useGSAP`, add:
```tsx
if (prefersReduced) {
  navigated.current = true;
  router.push('/knowledge-graph');
  return;
}
```

- [ ] **Step 4: Verify build passes — full check**

```bash
pnpm --dir frontend build
```

Expected: 0 TypeScript errors, build succeeds.

- [ ] **Step 5: Smoke test**

Start the dev server and verify manually:
- `/` loads the black screen with stars
- Scrolling through 500vh drives the animation
- At the bottom, navigates to `/knowledge-graph` once
- No double navigation if scroll bounces at the end

```bash
pnpm --dir frontend dev
```

- [ ] **Step 6: Final commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry): phase 4 — black hole entry + Shell reveal navigation"
```

---

## Self-Review Notes

**Spec coverage:** All 4 visual phases covered. Splash text exact copy locked in. Routing to Shell (`/knowledge-graph`) locked in. GSAP dependency included in Task 1.

**Review Focus resolved:**
- Mobile scroll: Task 4 uses ScrollTrigger's native scroll handling; `normalizeScroll(true)` can be added in Task 4 if touch testing fails.
- `prefers-reduced-motion`: covered in Task 2 (mount skip) and Task 8 (full skip + immediate navigate).
- Double navigation: `navigated` ref guard added in Task 4, enforced in Task 8.
- SSR star mismatch: LCG seed in Task 2 produces deterministic output both server and client — no mismatch.
- ScrollTrigger resize: `ScrollTrigger.refresh()` on resize added in Task 4.

**Type consistency:** `diskRef`, `coreRef`, `ringRef`, `textRef`, `scrollHintRef`, `overlayRef` all `useRef<SVGCircleElement | SVGEllipseElement | HTMLDivElement>(null)` — exact types in each task match usage in later tasks.
