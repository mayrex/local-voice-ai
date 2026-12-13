# Entry Experience v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite the entry experience as a full-screen scroll journey: idle spinning black hole → 4 photo stations (zoom in/out, game style) → suck-in sequence → "Cominciamo dall'inizio" overlay.

**Architecture:** A single `entry-experience.tsx` with a `position: fixed` black hole layer (z-index 1) always in the viewport, and station sections in document flow (z-index 2, solid black) that cover it as they scroll into view. Each section has its own independent ScrollTrigger; the suck-in reuses the fixed BH layer elements. Five sequential tasks: scaffold → idle animations → station animations → suck-in → cominciamo overlay.

**Tech Stack:** Next.js 15 (`'use client'`), React 19, GSAP 3.15, @gsap/react 2.1, TypeScript, SVG, `next/image`

**Spec:** `docs/superpowers/specs/2026-12-13-entry-experience-v2-design.md`

## Global Constraints

- No new npm packages.
- Photos must be in `frontend/public/experience/photos/` (Next.js serves only `public/`).
- Build verification: `pnpm --dir frontend build` — zero TypeScript errors, zero Prettier errors.
- Prettier: 3+ imports from the same module → multi-line block import.
- Branch: `feat/entry-experience`.
- Italian text with apostrophes in JSX: use `&apos;` or backtick template strings in TSX string literals (never bare `'` inside JSX text that Prettier would reformat).
- `'use client'` must remain at top of file.
- `Math.random()` only inside `useGSAP` callback — never at module level.

## Review Focus

1. **Ring loops vs suck-in:** ring rotation loops are `repeat: -1`; suck-in must call `gsap.killTweensOf(ringRef.current, 'rotation')` and `gsap.killTweensOf(ring2Ref.current, 'rotation')` before its own ring tweens, or the loops fight the suck-in animation. Covered by Task 4 step 3.
2. **Star loops vs suck-in:** drift and twinkling loops use `repeat: -1`; suck-in star convergence tween must use `overwrite: true` to kill them. Covered by Task 4 step 3.
3. **ScrollTrigger refresh order:** ScrollTriggers must be created top-to-bottom (idle → station 1 → … → suck-in) so `refresh()` runs in page order. Task 2 creates idle, Task 3 creates stations in forEach order, Task 4 creates suck-in — verify this order in Task 4.
4. **pinSpacing on idle:** `pin: true` with `pinSpacing: true` (default) adds a spacer after the idle trigger; subsequent sections' positions shift. The idle ScrollTrigger must use `pinSpacing: true` (let it default) so station sections are correctly positioned. Covered by Task 2 step 4.
5. **onComplete on scrubbed timeline:** `onComplete` on a `scrub: 1` timeline fires when the user scrolls to the end of the suck-in trigger range; if the user back-scrubs past the end, `setShowStart(true)` has already fired and the overlay persists — acceptable for this experience. No task covers this; noted here for the reviewer.

---

### Task 1: Photos + complete scaffold

**Files:**
- Copy (bash): `frontend/public/experience/photos/` (4 jpg files)
- Rewrite: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: nothing from prior tasks in this plan.
- Produces:
  - Named export `EntryExperience()` — same as today, no props.
  - `STATIONS` module-level const (array of 4 objects, type below).
  - All refs: `wrapperRef`, `blackHoleLayerRef`, `idleSectionRef`, `idleTextRef`, `scrollHintRef`, `diskRef`, `coronaRef`, `coreRef`, `ringRef`, `ring2Ref`, `suckOverlayRef`, `suckSectionRef`, `commenceRef`, `stationSectionRefs`, `stationPhotoRefs`, `stationTextRefs` — exact names and types listed in steps below.
  - State: `showStart: boolean`, `setShowStart`.

- [ ] **Step 1: Copy 4 photos to public**

```bash
mkdir -p "frontend/public/experience/photos"
cp "frontend/experience/photos/photo_1_2026-12-13_10-16-43.jpg" "frontend/public/experience/photos/"
cp "frontend/experience/photos/photo_2_2026-12-13_10-16-43.jpg" "frontend/public/experience/photos/"
cp "frontend/experience/photos/photo_3_2026-12-13_10-16-43.jpg" "frontend/public/experience/photos/"
cp "frontend/experience/photos/photo_4_2026-12-13_10-16-43.jpg" "frontend/public/experience/photos/"
```

Run: `ls frontend/public/experience/photos/`
Expected: 4 files listed.

- [ ] **Step 2: Write the failing build check**

Add to the top of `entry-experience.tsx`, after the existing imports:

```ts
// @ts-expect-error scaffold-placeholder
const _v2: never = undefined as never;
```

Run: `pnpm --dir frontend build`
Expected: FAIL — `Unused '@ts-expect-error' directive` or type error — confirms build runs and this line breaks it.

- [ ] **Step 3: Replace file with full scaffold**

Remove the placeholder. Rewrite `frontend/components/app/entry-experience.tsx` completely:

**Imports** (multi-line because 3+ from same modules):
```ts
'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);
```

**STARS constant** — keep identical to today (deterministic LCG, 90 stars, same values).

**STATIONS constant** — module-level, type `{ id: number; label: string; title: string; text: string; photo: string }[]`:

```ts
const STATIONS = [
  {
    id: 1,
    label: '> SCHEDA 01',
    title: 'I RICORDI',
    text: "Ogni momento vissuto è un dato che il tuo universo custodisce. Annalisa, la tua storia è qui.",
    photo: '/experience/photos/photo_1_2026-12-13_10-16-43.jpg',
  },
  {
    id: 2,
    label: '> SCHEDA 02',
    title: 'LE CONNESSIONI',
    text: "Le persone che hai incontrato, i legami che hai creato. Jarvis li conosce tutti.",
    photo: '/experience/photos/photo_2_2026-12-13_10-16-43.jpg',
  },
  {
    id: 3,
    label: '> SCHEDA 03',
    title: 'I PROGETTI',
    text: "Le idee che stai costruendo prendono forma. Il futuro si pianifica adesso.",
    photo: '/experience/photos/photo_3_2026-12-13_10-16-43.jpg',
  },
  {
    id: 4,
    label: '> SCHEDA 04',
    title: 'IL FUTURO',
    text: "Quello che verrà dipende da quello che sai. Sei pronta a esplorare?",
    photo: '/experience/photos/photo_4_2026-12-13_10-16-43.jpg',
  },
];
```

**Component refs and state** — inside `export function EntryExperience()`:

```ts
const router = useRouter();
const [showStart, setShowStart] = useState(false);

// Container
const wrapperRef = useRef<HTMLDivElement>(null);

// Fixed BH layer
const blackHoleLayerRef = useRef<HTMLDivElement>(null);

// Idle text elements (inside BH layer)
const idleTextRef = useRef<HTMLDivElement>(null);
const scrollHintRef = useRef<HTMLDivElement>(null);

// Black hole SVG elements
const diskRef = useRef<SVGCircleElement>(null);
const coronaRef = useRef<SVGCircleElement>(null);
const coreRef = useRef<SVGCircleElement>(null);
const ringRef = useRef<SVGEllipseElement>(null);
const ring2Ref = useRef<SVGEllipseElement>(null);

// Black overlay inside BH layer (for suck-in phase 4)
const suckOverlayRef = useRef<HTMLDivElement>(null);

// Section triggers
const idleSectionRef = useRef<HTMLDivElement>(null);
const suckSectionRef = useRef<HTMLDivElement>(null);

// Cominciamo overlay
const commenceRef = useRef<HTMLDivElement>(null);

// Station refs (array, populated via callback refs in JSX)
const stationSectionRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
const stationPhotoRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
const stationTextRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
```

**useEffect for resize** — keep identical to today.

**useGSAP** — empty body for now (`() => {}`), `{ scope: wrapperRef }`.

**useEffect for cominciamo** — empty for now (`useEffect(() => {}, [showStart])`).

**JSX structure:**

```tsx
return (
  <div ref={wrapperRef}>
    {/* Fixed BH layer — always in viewport */}
    <div
      ref={blackHoleLayerRef}
      style={{ position: 'fixed', inset: 0, zIndex: 1, background: '#0a0a12', overflow: 'hidden' }}
    >
      {/* Stars SVG — identical to today */}
      {/* Black hole SVG layer — identical to today (corona, disk, inner-halo, ring2, ring1, core) */}
      {/* Idle text */}
      <div
        ref={idleTextRef}
        style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: '1rem', textAlign: 'center',
          pointerEvents: 'none' }}
      >
        <h1 style={{ fontSize: 'clamp(2.5rem, 7vw, 5rem)', fontWeight: 700, color: '#a78bfa',
          margin: 0, letterSpacing: '-0.02em', fontFamily: 'monospace' }}>
          Ciao, Annalisa.
        </h1>
        <p style={{ fontSize: 'clamp(1rem, 2vw, 1.25rem)', color: '#94a3b8', margin: 0,
          fontFamily: 'monospace' }}>
          Il tuo universo personale ti aspetta.
        </p>
        <div ref={scrollHintRef} style={{ marginTop: '2rem', color: '#475569',
          fontSize: '0.75rem', letterSpacing: '0.15em', textTransform: 'uppercase',
          fontFamily: 'monospace' }}>
          ↓ scorri per esplorare
        </div>
      </div>
      {/* Suck-in black overlay */}
      <div
        ref={suckOverlayRef}
        style={{ position: 'absolute', inset: 0, background: '#000', opacity: 0,
          pointerEvents: 'none' }}
      />
    </div>

    {/* Idle trigger — transparent spacer, pin holds user at BH view */}
    <div ref={idleSectionRef} style={{ height: '100vh' }} />

    {/* Photo stations */}
    {STATIONS.map((station, i) => (
      <section
        key={station.id}
        ref={(el) => { stationSectionRefs.current[i] = el; }}
        style={{ height: '100vh', background: '#000', position: 'relative', zIndex: 2,
          display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        {/* Photo + text container */}
        <div
          ref={(el) => { stationPhotoRefs.current[i] = el; }}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
            opacity: 0, transform: 'scale(0.3)', transformOrigin: 'center center' }}
        >
          {/* Photo frame */}
          <div style={{ border: '1px solid rgba(124, 58, 237, 0.6)',
            boxShadow: '0 0 40px rgba(124, 58, 237, 0.4), inset 0 0 20px rgba(124, 58, 237, 0.1)',
            borderRadius: '2px', overflow: 'hidden' }}>
            <Image
              src={station.photo}
              alt={station.title}
              width={600}
              height={400}
              style={{ objectFit: 'cover', display: 'block' }}
            />
          </div>
          {/* Text below photo */}
          <div
            ref={(el) => { stationTextRefs.current[i] = el; }}
            style={{ marginTop: '1.5rem', textAlign: 'center', opacity: 0 }}
          >
            <div style={{ fontFamily: 'monospace', color: '#38bdf8', fontSize: '0.75rem',
              letterSpacing: '0.2em', marginBottom: '0.5rem' }}>
              {station.label}
            </div>
            <h2 style={{ fontFamily: 'monospace', color: '#a78bfa',
              fontSize: 'clamp(1.2rem, 3vw, 2rem)', fontWeight: 700, margin: '0 0 1rem',
              letterSpacing: '0.1em' }}>
              {station.title}
            </h2>
            <p style={{ fontFamily: 'monospace', color: '#94a3b8',
              fontSize: 'clamp(0.85rem, 1.5vw, 1rem)', maxWidth: '500px',
              lineHeight: 1.7, margin: '0 auto' }}>
              {station.text}
            </p>
          </div>
        </div>
      </section>
    ))}

    {/* Suck-in trigger — transparent (BH visible through, z-index 0) */}
    <div ref={suckSectionRef} style={{ height: '100vh', position: 'relative', zIndex: 0 }} />
  </div>
);
```

**Cominciamo overlay** — after the main return, as a sibling (or at end of return before closing tag of a React.Fragment wrapper — builder's call, as long as `commenceRef` is attached):

```tsx
{showStart && (
  <div
    ref={commenceRef}
    style={{ position: 'fixed', inset: 0, zIndex: 100, background: '#000',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: '1.5rem' }}
  >
    <h1 className="cominciamo-child" style={{ fontSize: 'clamp(2.5rem, 7vw, 5rem)',
      color: '#a78bfa', fontFamily: 'monospace', fontWeight: 700, margin: 0,
      letterSpacing: '-0.02em' }}>
      Cominciamo dall&apos;inizio.
    </h1>
    <p className="cominciamo-child" style={{ color: '#94a3b8', fontFamily: 'monospace',
      margin: 0, fontSize: 'clamp(1rem, 2vw, 1.25rem)' }}>
      Il tuo universo ti attende.
    </p>
    <button
      className="cominciamo-child"
      onClick={() => router.push('/knowledge-graph')}
      style={{ marginTop: '1rem', border: '1px solid #7c3aed', background: 'transparent',
        color: '#a78bfa', fontFamily: 'monospace', fontSize: '1rem',
        letterSpacing: '0.15em', padding: '0.75rem 2.5rem', cursor: 'pointer' }}
    >
      [ INIZIA ]
    </button>
  </div>
)}
```

To return both the main div and the overlay, wrap in a fragment: `return (<> <div ref={wrapperRef}>...</div> {showStart && <div ...>...</div>} </>)`.

- [ ] **Step 4: Verify build passes**

Run: `pnpm --dir frontend build`
Expected: PASS — zero TypeScript errors, zero Prettier errors.

If Prettier fails: run `pnpm --dir frontend format` then re-run build.

- [ ] **Step 5: Commit**

```bash
git add frontend/public/experience/photos/ frontend/components/app/entry-experience.tsx
git commit -m "feat(entry-v2): scaffold — fixed BH layer, 4 station sections, photo assets"
```

---

### Task 2: Idle section — ring loops + star loops + idle ScrollTrigger

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx` — `useGSAP` body only

**Interfaces:**
- Consumes: `ringRef`, `ring2Ref`, `idleSectionRef`, `idleTextRef`, `scrollHintRef`, `wrapperRef` (scope) — all from Task 1.
- Produces: continuous ring rotation loops; star twinkling + drift loops; idle ScrollTrigger that pins the idle trigger div for 800px and fades idle text on `onLeave`/`onEnterBack`.

- [ ] **Step 1: Add star mount animation + twinkling + drift loops**

Inside `useGSAP` (replace the empty body). Add these in order:

```ts
// Mount fade-in
gsap.from('.star', { opacity: 0, duration: 1.5, stagger: 0.01, ease: 'power2.out' });

// Twinkling loop — starts after mount (delay 1.5s)
gsap.to('.star', {
  opacity: (i: number, el: Element) => {
    const base = parseFloat(el.getAttribute('opacity') ?? '0.5');
    return Math.max(0.05, base + (Math.random() - 0.5) * 0.45);
  },
  duration: () => 1.5 + Math.random() * 2.5,
  repeat: -1,
  yoyo: true,
  ease: 'sine.inOut',
  stagger: { each: 0.07, from: 'random' as const },
  delay: 1.5,
});

// Drift loop — starts after mount (delay 2s)
gsap.to('.star', {
  attr: {
    cx: (i: number, el: Element) => `${parseFloat(el.getAttribute('cx') ?? '50') + (Math.random() - 0.5) * 3}%`,
    cy: (i: number, el: Element) => `${parseFloat(el.getAttribute('cy') ?? '50') + (Math.random() - 0.5) * 3}%`,
  },
  duration: () => 5 + Math.random() * 6,
  repeat: -1,
  yoyo: true,
  ease: 'sine.inOut',
  stagger: { each: 0.18, from: 'random' as const },
  delay: 2,
});
```

- [ ] **Step 2: Add ring rotation loops**

After the star loops, inside the same `useGSAP` body:

```ts
gsap.to(ringRef.current, {
  rotation: 360,
  duration: 8,
  ease: 'none',
  repeat: -1,
  transformOrigin: '50% 50%',
});
gsap.to(ring2Ref.current, {
  rotation: -360,
  duration: 12,
  ease: 'none',
  repeat: -1,
  transformOrigin: '50% 50%',
});
```

- [ ] **Step 3: Verify build passes**

Run: `pnpm --dir frontend build`
Expected: PASS.

- [ ] **Step 4: Add idle ScrollTrigger**

After the ring loops, inside the same `useGSAP` body:

```ts
ScrollTrigger.create({
  trigger: idleSectionRef.current,
  start: 'top top',
  end: '+=800',
  pin: true,
  // pinSpacing: true is the default — do NOT set pinSpacing: false
  onLeave: () => {
    gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.4 });
  },
  onEnterBack: () => {
    gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 1, duration: 0.4 });
  },
});
```

- [ ] **Step 5: Verify build passes**

Run: `pnpm --dir frontend build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry-v2): idle — ring loops, star twinkling/drift, idle ScrollTrigger"
```

---

### Task 3: Photo station ScrollTriggers

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx` — `useGSAP` body only

**Interfaces:**
- Consumes: `stationSectionRefs`, `stationPhotoRefs`, `stationTextRefs` — from Task 1.
- Produces: 4 independent scrubbed ScrollTrigger timelines; each pins its section for 1200px and drives photo zoom in/hold/zoom out + text fade.

- [ ] **Step 1: Add station ScrollTriggers**

After the idle ScrollTrigger, inside the same `useGSAP` body:

```ts
STATIONS.forEach((_, i) => {
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: stationSectionRefs.current[i],
      start: 'top top',
      end: '+=1200',
      pin: true,
      scrub: 1,
    },
  });

  // Phase A (0 → 0.4): zoom in + text appear
  tl.fromTo(
    stationPhotoRefs.current[i],
    { scale: 0.3, opacity: 0 },
    { scale: 1, opacity: 1, ease: 'power2.out', duration: 0.4 }
  ).fromTo(
    stationTextRefs.current[i],
    { opacity: 0, y: 20 },
    { opacity: 1, y: 0, ease: 'power2.out', duration: 0.3 },
    '<0.2'
  );

  // Phase B (0.4 → 0.6): hold — achieved by an empty .to with duration 0.2
  tl.to({}, { duration: 0.2 });

  // Phase C (0.6 → 1.0): zoom out + text fade
  tl.to(stationPhotoRefs.current[i], { scale: 0.3, opacity: 0, ease: 'power2.in', duration: 0.4 }).to(
    stationTextRefs.current[i],
    { opacity: 0, duration: 0.2 },
    '<'
  );
});
```

- [ ] **Step 2: Verify build passes**

Run: `pnpm --dir frontend build`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry-v2): 4 photo stations with scroll-driven zoom in/out"
```

---

### Task 4: Suck-in ScrollTrigger

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx` — `useGSAP` body only

**Interfaces:**
- Consumes: `suckSectionRef`, `diskRef`, `coronaRef`, `coreRef`, `ringRef`, `ring2Ref`, `suckOverlayRef`, `setShowStart` — from Tasks 1 and 2.
- Produces: suck-in scrubbed timeline that pins `suckSectionRef` for 1000px; on complete calls `setShowStart(true)`.

- [ ] **Step 1: Add suck-in timeline**

After the station forEach, inside the same `useGSAP` body:

```ts
const suckTl = gsap.timeline({
  onComplete: () => setShowStart(true),
  scrollTrigger: {
    trigger: suckSectionRef.current,
    start: 'top top',
    end: '+=1000',
    pin: true,
    scrub: 1,
  },
});
```

- [ ] **Step 2: Kill ring loops + add ring loop review step**

This is a Review Focus item (rings fight suck-in). Add immediately after `suckTl` declaration, before any tween:

```ts
// Kill ring loops so suck-in timeline controls the rings cleanly
suckTl.add(() => {
  gsap.killTweensOf(ringRef.current, 'rotation');
  gsap.killTweensOf(ring2Ref.current, 'rotation');
}, 0);
```

- [ ] **Step 3: Add suck-in tweens**

```ts
// 0 → 0.3: stars converge to center (overwrite: true kills drift loops)
suckTl.to(
  '.star',
  { attr: { cx: '50%', cy: '50%' }, ease: 'power2.in', duration: 0.3, overwrite: true },
  0
);

// 0.3 → 0.55: stars vanish (overwrite: 'auto' kills twinkling loop)
suckTl.to(
  '.star',
  { opacity: 0, ease: 'power2.in', duration: 0.25, overwrite: 'auto' },
  0.3
);

// 0.55 → 0.9: corona + disk fill screen
suckTl
  .to(coronaRef.current, { scale: 15, ease: 'power4.in', transformOrigin: '50% 50%' }, 0.55)
  .to(diskRef.current, { scale: 10, ease: 'power4.in', transformOrigin: '50% 50%' }, 0.6);

// 0.85 → 1.0: overlay fades in
suckTl.to(suckOverlayRef.current, { opacity: 1, ease: 'power2.in', duration: 0.1 }, 0.85);
```

- [ ] **Step 4: Verify build passes**

Run: `pnpm --dir frontend build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry-v2): suck-in sequence — stars converge, BH fills screen"
```

---

### Task 5: Cominciamo overlay animation

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx` — `useEffect` for cominciamo only

**Interfaces:**
- Consumes: `commenceRef`, `showStart` — from Task 1; `router` — already in component.
- Produces: `useEffect` that animates the overlay and its children when `showStart` becomes true.

- [ ] **Step 1: Populate the cominciamo useEffect**

Replace the empty `useEffect(() => {}, [showStart])` with:

```ts
useEffect(() => {
  if (!showStart || !commenceRef.current) return;
  gsap.from(commenceRef.current, { opacity: 0, duration: 1, ease: 'power2.out' });
  gsap.from('.cominciamo-child', {
    opacity: 0,
    y: 20,
    duration: 0.8,
    stagger: 0.2,
    delay: 0.3,
    ease: 'power2.out',
  });
}, [showStart]);
```

- [ ] **Step 2: Verify build passes**

Run: `pnpm --dir frontend build`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add frontend/components/app/entry-experience.tsx
git commit -m "feat(entry-v2): cominciamo overlay — fade-in animation + INIZIA button"
```
