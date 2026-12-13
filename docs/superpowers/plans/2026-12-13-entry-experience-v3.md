# Entry Experience v3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix static stars, add Wrapped-style scroll-driven splash (3 beats), make station sections transparent so the BH stays visible during exploration, reposition station images to upper area.

**Architecture:** Three targeted changes to `entry-experience.tsx`: (1) stars animations switched from `.star` class selector to direct SVG ref targeting — bypasses scope/fixed-positioning selector issue; BH layer starts hidden (`opacity: 0`); idle text starts hidden via `gsap.set`; (2) three new scroll-pinned splash sections (`SPLASH_BEATS` module const) + updated idle ScrollTrigger with `onEnter`/`onLeaveBack` for BH reveal; (3) station section background → `transparent`, layout → `flex-start` + `paddingTop: '12vh'`, image resized to 500×330.

**Tech Stack:** GSAP 3.15, @gsap/react 2.1, Next.js 15 (`'use client'`), TypeScript, SVG

**Spec:** design approved in conversation 2026-12-13 — see plan Architecture above.

## Global Constraints

- No new npm packages.
- Build verification: `pnpm --dir frontend build` — zero TypeScript errors, zero Prettier errors.
- Prettier: 3+ imports from the same module → multi-line block import.
- Branch: `feat/entry-experience`.
- `'use client'` must remain at top of file.
- `Math.random()` only inside `useGSAP` callback — never at module level.

## Review Focus

1. **BH back-scroll:** when user back-scrolls from idle into splash beat 3, the idle `onLeaveBack` must hide the BH layer again (`opacity: 0`). Without it, the BH remains visible over the splash on back-scroll. Covered by Task 2 step 4.
2. **Idle text initial state:** `idleTextRef` and `scrollHintRef` must start `opacity: 0` via `gsap.set` in `useGSAP`, otherwise they flash visible on mount before the splash begins. Covered by Task 1 step 3.
3. **Stars array capture timing:** `starSvgRef.current.querySelectorAll('circle')` is called inside `useGSAP` body after render — the ref is populated, stars don't re-render, so the captured array is stable. No issue, but verify the array length is 90 in dev tools if stars still don't animate.
4. **Station transparency + stacking:** station sections at `zIndex: 2` with `background: 'transparent'` correctly reveal the fixed BH layer (z:1) painted below. Verify visually — if the page body has a background that shows instead, add `background: 'transparent'` to `body` or the page root.
5. **Splash section background:** splash sections use `background: '#0a0a12'` (matches BH bg color) so the fixed BH layer (at partial opacity during the reveal) doesn't bleed through the last splash beat while pinned. Covered by Task 2 step 2.

---

### Task 1: Stars fix + BH initial hidden

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: existing stars SVG, existing `useGSAP` body, `blackHoleLayerRef`, `idleTextRef`, `scrollHintRef`
- Produces: `starSvgRef: useRef<SVGSVGElement>(null)` attached to stars SVG; local `stars` array inside `useGSAP` used for all star animations; BH layer `opacity: 0` in JSX style; `gsap.set([idleTextRef.current, scrollHintRef.current], { opacity: 0 })` at start of `useGSAP`

- [ ] **Step 1: Add `starSvgRef` ref declaration**

  After the existing refs block (before `useEffect`), add:
  ```ts
  const starSvgRef = useRef<SVGSVGElement>(null);
  ```

- [ ] **Step 2: Attach `starSvgRef` to stars SVG in JSX**

  On the first `<svg>` element (the star field, the one with `{STARS.map(...)}` inside), add `ref={starSvgRef}`.

- [ ] **Step 3: Set BH layer initial opacity to 0 in JSX**

  On the `blackHoleLayerRef` div, add `opacity: 0` to its style object:
  ```tsx
  style={{ position: 'fixed', inset: 0, zIndex: 1, background: '#0a0a12', overflow: 'hidden', opacity: 0 }}
  ```

- [ ] **Step 4: Update useGSAP body**

  At the very top of the `useGSAP` callback body (before all other code), add:
  ```ts
  const stars = Array.from(starSvgRef.current?.querySelectorAll('circle') ?? []);
  gsap.set([idleTextRef.current, scrollHintRef.current], { opacity: 0 });
  ```

  Then replace every `.star` selector string in the `useGSAP` body with the `stars` variable:
  - `gsap.from('.star', ...)` → `gsap.from(stars, ...)`
  - `gsap.to('.star', { opacity: ... })` (twinkling loop) → `gsap.to(stars, ...)`
  - `gsap.to('.star', { attr: ... })` (drift loop) → `gsap.to(stars, ...)`
  - `suckTl.to('.star', { attr: { cx: '50%', cy: '50%' }, ... })` → `suckTl.to(stars, ...)`
  - `suckTl.to('.star', { opacity: 0, ... })` → `suckTl.to(stars, ...)`

- [ ] **Step 5: Verify build passes**

  Run: `pnpm --dir frontend build`
  Expected: PASS — zero TypeScript errors, zero Prettier errors.

  If Prettier fails: `pnpm --dir frontend format` then re-run.

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/components/app/entry-experience.tsx
  git commit -m "fix(entry-v3): stars via direct SVG ref, BH layer initially hidden"
  ```

---

### Task 2: Splash phase (3 scroll-driven beats + BH reveal)

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: `blackHoleLayerRef`, `idleTextRef`, `scrollHintRef` (all at `opacity: 0` from Task 1); existing idle `ScrollTrigger.create` block
- Produces: `SPLASH_BEATS` module-level const; `splashSectionRefs: useRef<(HTMLDivElement | null)[]>([null, null, null])`; `splashTextRefs: useRef<(HTMLDivElement | null)[]>([null, null, null])`; 3 pinned splash sections in JSX; 3 scrubbed `ScrollTrigger` timelines; idle `ScrollTrigger` updated with `onEnter`/`onLeaveBack` for BH reveal

- [ ] **Step 1: Add `SPLASH_BEATS` module-level const**

  After the `STATIONS` const (module level, outside the component):
  ```ts
  const SPLASH_BEATS = ['2026.', 'Ciao, Annalisa.', 'Benvenuta nel tuo universo personale.'];
  ```

- [ ] **Step 2: Add splash ref arrays inside the component**

  After the `stationTextRefs` declaration:
  ```ts
  const splashSectionRefs = useRef<(HTMLDivElement | null)[]>([null, null, null]);
  const splashTextRefs = useRef<(HTMLDivElement | null)[]>([null, null, null]);
  ```

- [ ] **Step 3: Add splash JSX before the idle trigger div**

  Immediately before `{/* Idle trigger */}` and its `<div ref={idleSectionRef} ...>`, add:
  ```tsx
  {SPLASH_BEATS.map((text, i) => (
    <div
      key={i}
      ref={(el) => {
        splashSectionRefs.current[i] = el;
      }}
      style={{
        height: '100vh',
        background: '#0a0a12',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        zIndex: 3,
      }}
    >
      <div
        ref={(el) => {
          splashTextRefs.current[i] = el;
        }}
        style={{ opacity: 0, textAlign: 'center', padding: '0 2rem' }}
      >
        <p
          style={{
            fontFamily: 'monospace',
            color: '#a78bfa',
            fontSize: 'clamp(2rem, 6vw, 4.5rem)',
            fontWeight: 700,
            margin: 0,
            letterSpacing: '-0.02em',
          }}
        >
          {text}
        </p>
      </div>
    </div>
  ))}
  ```

- [ ] **Step 4: Add splash ScrollTriggers in useGSAP**

  After the ring loops block and before the idle `ScrollTrigger.create`, add:
  ```ts
  // Splash beats — scroll-driven Wrapped style
  splashSectionRefs.current.forEach((el, i) => {
    const tl = gsap.timeline({
      scrollTrigger: { trigger: el, start: 'top top', end: '+=400', pin: true, scrub: 1 },
    });
    tl.fromTo(splashTextRefs.current[i], { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, ease: 'power2.out', duration: 0.3 })
      .to({}, { duration: 0.4 })
      .to(splashTextRefs.current[i], { opacity: 0, scale: 1.1, ease: 'power2.in', duration: 0.3 });
  });
  ```

- [ ] **Step 5: Update idle ScrollTrigger with BH reveal**

  Replace the existing `ScrollTrigger.create({ trigger: idleSectionRef.current, ... })` block with:
  ```ts
  ScrollTrigger.create({
    trigger: idleSectionRef.current,
    start: 'top top',
    end: '+=800',
    pin: true,
    onEnter: () => {
      gsap.to(blackHoleLayerRef.current, { opacity: 1, duration: 0.8, ease: 'power2.out' });
      gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 1, duration: 0.6, delay: 0.4 });
    },
    onLeaveBack: () => {
      gsap.to(blackHoleLayerRef.current, { opacity: 0, duration: 0.4 });
      gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.3 });
    },
    onLeave: () => {
      gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.4 });
    },
    onEnterBack: () => {
      gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 1, duration: 0.4 });
    },
  });
  ```

- [ ] **Step 6: Verify build passes**

  Run: `pnpm --dir frontend build`
  Expected: PASS.

  If Prettier fails: `pnpm --dir frontend format` then re-run.

- [ ] **Step 7: Commit**

  ```bash
  git add frontend/components/app/entry-experience.tsx
  git commit -m "feat(entry-v3): Wrapped-style splash — 3 scroll-driven beats, BH reveal on idle enter"
  ```

---

### Task 3: Station sections transparent + image repositioned

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: station section `style` prop, stationPhotoRefs container style, `<Image>` dimensions — all from Task 1 scaffold
- Produces: station sections with `background: 'transparent'`, `alignItems: 'flex-start'`, `paddingTop: '12vh'`; Image `width={500} height={330}`

- [ ] **Step 1: Update station section style**

  In the STATIONS map, on the outer station `div`, change:
  - `background: '#000'` → `background: 'transparent'`
  - `alignItems: 'center'` → `alignItems: 'flex-start'`
  - add `paddingTop: '12vh'`

- [ ] **Step 2: Resize Image**

  Change `<Image width={600} height={400} ...>` to `<Image width={500} height={330} ...>`.

- [ ] **Step 3: Verify build passes**

  Run: `pnpm --dir frontend build`
  Expected: PASS.

- [ ] **Step 4: Commit**

  ```bash
  git add frontend/components/app/entry-experience.tsx
  git commit -m "feat(entry-v3): transparent station sections — BH visible, image in upper area"
  ```
