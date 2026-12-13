# Entry Experience VFX Enhancement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the entry experience visually cinematic: stars twinkle and drift continuously, and the black hole is larger with multiple glow layers and a second accretion ring.

**Architecture:** All changes are confined to `frontend/components/app/entry-experience.tsx`. Task 1 adds continuous GSAP loops for star animation (twinkling + drift) and adds `overwrite: 'auto'` to the scroll phases that animate stars so the loops yield cleanly when scrolling begins. Task 2 enlarges the black hole SVG, adds an outer corona circle and a second accretion ring, adds two new refs, and updates the GSAP timeline to materialize and rotate them.

**Tech Stack:** GSAP 3.15, @gsap/react 2.1, Next.js 15 (`'use client'`), TypeScript, SVG

**Spec:** `docs/superpowers/plans/2026-12-13-entry-experience.md` (original plan; this plan extends the visual layer it produced)

## Global Constraints

- No new npm packages — gsap and @gsap/react are already installed.
- `'use client'` directive must stay at top of file.
- `Math.random()` calls are acceptable inside `useGSAP` (browser-only) but must NOT occur at module level where SSR would run them.
- Build verification command: `pnpm --dir frontend build`; TypeScript errors and Prettier lint failures both fail the build.
- Prettier: 3+ imports from same module → multi-line block import.
- Branch: `feat/entry-experience` (already exists; continue on it).

## Review Focus

1. Scroll-driven star phases (Phase 1 cx/cy convergence, Phase 3 opacity/cx/cy spiral) may conflict with continuous drift tweens — scroll phases must include `overwrite: 'auto'` on `.star` tweens.
2. `Math.random()` inside function-based GSAP values runs once at tween creation (browser only); values are deterministic per mount but vary across reloads — acceptable for visual drift, not for position-dependent layout.
3. `prefers-reduced-motion` path skips all animations and navigates immediately; new animations must not be added outside the `if (prefersReduced)` guard.
4. Scale value in Phase 4 (`scale: N` on diskRef) must still cause the disk to fill the viewport; with r=180 on the disk, `scale: 10` produces ~3600px visual diameter — sufficient for 1080p + 4K.
5. Corona circle (r=300) uses `overflow: visible` on its SVG parent; already set on the black hole SVG layer — no change needed, but verify it stays.

---

### Task 1: Living star field (twinkling + drift)

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: existing `useGSAP` body, `.star` class selector, Phase 1 star tween at position `0`, Phase 3 star tween at position `0.6`
- Produces: two new continuous GSAP loops (twinkling, drift) starting after mount fade-in; Phase 1 and Phase 3 star tweens gain `overwrite: 'auto'`

- [ ] **Step 1: Write the failing build check**

  In `entry-experience.tsx`, add a temporary line inside `useGSAP` after the existing mount animations:

  ```ts
  // @ts-expect-error task1-placeholder
  const _starLoops: gsap.core.Tween[] = [];
  ```

  Run: `pnpm --dir frontend build`
  Expected: FAIL — `@ts-expect-error` with an unused suppression OR a type error on `gsap.core.Tween`; either way confirms the build runs and that adding this line changes state.

  > Note: if the build already passes with this line (ts-expect-error used correctly suppresses nothing) that is fine — the real test is step 4 confirming both loops animate and the scroll phases include `overwrite`.

- [ ] **Step 2: Remove the placeholder, add twinkling loop**

  Inside `useGSAP`, after the `gsap.to(scrollHintRef.current, { ... })` scroll-hint bounce (around line 75), remove the placeholder and add:

  ```ts
  // Continuous twinkling — starts after mount fade-in completes (delay 1.5s)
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
  ```

- [ ] **Step 3: Add drift loop**

  Immediately after the twinkling loop, inside the same `useGSAP` block:

  ```ts
  // Continuous slow positional drift
  gsap.to('.star', {
    attr: {
      cx: (i: number, el: Element) => {
        const cx = parseFloat(el.getAttribute('cx') ?? '50');
        return `${cx + (Math.random() - 0.5) * 3}%`;
      },
      cy: (i: number, el: Element) => {
        const cy = parseFloat(el.getAttribute('cy') ?? '50');
        return `${cy + (Math.random() - 0.5) * 3}%`;
      },
    },
    duration: () => 5 + Math.random() * 6,
    repeat: -1,
    yoyo: true,
    ease: 'sine.inOut',
    stagger: { each: 0.18, from: 'random' as const },
    delay: 2,
  });
  ```

- [ ] **Step 4: Add `overwrite: 'auto'` to scroll-driven star tweens**

  Phase 1 (position `0`) — add `overwrite: 'auto'` to the `.star` `tl.to`:

  ```ts
  tl.to(
    '.star',
    {
      attr: { cx: ..., cy: ... },
      ease: 'none',
      duration: 0.3,
      overwrite: 'auto',  // ← add this
    },
    0
  );
  ```

  Phase 3 (position `0.6`) — add `overwrite: 'auto'` to the `.star` `tl.to`:

  ```ts
  tl.to(
    '.star',
    {
      opacity: 0,
      attr: { cx: '50%', cy: '50%' },
      ease: 'power2.in',
      stagger: { each: 0.002, from: 'random' as const },
      duration: 0.25,
      overwrite: 'auto',  // ← add this
    },
    0.6
  );
  ```

- [ ] **Step 5: Verify build passes**

  Run: `pnpm --dir frontend build`
  Expected: PASS — zero TypeScript errors, zero Prettier errors, `✓ Compiled successfully`

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/components/app/entry-experience.tsx
  git commit -m "feat(entry): living star field — twinkling and drift loops"
  ```

---

### Task 2: Cinematic black hole (larger disk, corona, second ring)

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx`

**Interfaces:**
- Consumes: existing refs `diskRef`, `coreRef`, `ringRef`, `overlayRef`; existing Phase 2 (0.3→0.6) and Phase 4 (0.85→1.0) timeline tweens
- Produces: two new refs `coronaRef: useRef<SVGCircleElement>(null)` and `ring2Ref: useRef<SVGEllipseElement>(null)`; updated SVG structure; updated timeline phases

- [ ] **Step 1: Write the failing build check**

  At the top of `EntryExperience`, add:

  ```ts
  const coronaRef = useRef<SVGCircleElement>(null);
  const ring2Ref = useRef<SVGEllipseElement>(null);
  ```

  Immediately reference them so TypeScript notices they're unused if not wired:

  ```ts
  // @ts-expect-error task2-placeholder
  void [coronaRef, ring2Ref];
  ```

  Run: `pnpm --dir frontend build`
  Expected: FAIL (unused `@ts-expect-error` or type error) — confirms the new refs cause a change in the compilation state.

- [ ] **Step 2: Remove placeholder; update SVG gradients + structure**

  Remove the placeholder. In the JSX, replace the `<defs>` block and the entire black hole SVG with:

  ```tsx
  <defs>
    <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stopColor="#7c6af7" stopOpacity="0.9" />
      <stop offset="50%" stopColor="#f97316" stopOpacity="1" />
      <stop offset="100%" stopColor="#7c6af7" stopOpacity="0.9" />
    </linearGradient>
    <linearGradient id="ring2Gradient" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.5" />
      <stop offset="50%" stopColor="#818cf8" stopOpacity="0.7" />
      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.5" />
    </linearGradient>
  </defs>
  {/* Outer corona */}
  <circle
    ref={coronaRef}
    cx="50%"
    cy="50%"
    r="300"
    fill="#1e1b4b"
    style={{ filter: 'blur(70px)' }}
  />
  {/* Outer glow disk */}
  <circle
    ref={diskRef}
    cx="50%"
    cy="50%"
    r="180"
    fill="#5b21b6"
    style={{ filter: 'blur(28px)' }}
  />
  {/* Inner bright halo */}
  <circle
    cx="50%"
    cy="50%"
    r="90"
    fill="#7c3aed"
    className="inner-halo"
    style={{ filter: 'blur(14px)' }}
  />
  {/* Outer accretion ring */}
  <ellipse
    ref={ring2Ref}
    cx="50%"
    cy="50%"
    rx="210"
    ry="52"
    fill="none"
    stroke="url(#ring2Gradient)"
    strokeWidth="3"
  />
  {/* Primary accretion ring */}
  <ellipse
    ref={ringRef}
    cx="50%"
    cy="50%"
    rx="155"
    ry="39"
    fill="none"
    stroke="url(#ringGradient)"
    strokeWidth="8"
  />
  {/* Black core */}
  <circle ref={coreRef} cx="50%" cy="50%" r="50" fill="#000000" />
  ```

- [ ] **Step 3: Update GSAP initial states**

  Inside `useGSAP`, after the existing `gsap.set` block (lines ~78-81), add:

  ```ts
  gsap.set(coronaRef.current, { scale: 0, transformOrigin: '50% 50%' });
  gsap.set('.inner-halo', { scale: 0, transformOrigin: '50% 50%' });
  gsap.set(ring2Ref.current, { opacity: 0, transformOrigin: '50% 50%' });
  ```

- [ ] **Step 4: Update Phase 2 timeline (0.3 → 0.6)**

  Replace the existing Phase 2 block with:

  ```ts
  // Phase 2 (0.25 → 0.65): black hole materializes — corona first, then disk, then halo+core
  tl.to(coronaRef.current, { scale: 1, ease: 'power2.out', transformOrigin: '50% 50%' }, 0.25)
    .to(diskRef.current, { scale: 1, ease: 'elastic.out(1, 0.5)', transformOrigin: '50% 50%' }, 0.3)
    .to('.inner-halo', { scale: 1, ease: 'back.out(2)', transformOrigin: '50% 50%' }, 0.38)
    .to(coreRef.current, { scale: 1, ease: 'back.out(2)', transformOrigin: '50% 50%' }, 0.42);
  ```

- [ ] **Step 5: Update Phase 3 timeline (0.6 → 0.85)**

  Replace the existing Phase 3 block with:

  ```ts
  // Phase 3 (0.6 → 0.85): rings materialize + counter-rotate; stars spiral in
  tl.to(ringRef.current, { opacity: 1, rotation: 360, ease: 'none', transformOrigin: '50% 50%' }, 0.6)
    .to(ring2Ref.current, { opacity: 0.65, rotation: -360, ease: 'none', transformOrigin: '50% 50%' }, 0.6)
    .to(
      '.star',
      {
        opacity: 0,
        attr: { cx: '50%', cy: '50%' },
        ease: 'power2.in',
        stagger: { each: 0.002, from: 'random' as const },
        duration: 0.25,
        overwrite: 'auto',
      },
      0.6
    );
  ```

- [ ] **Step 6: Update Phase 4 scale value**

  In Phase 4 (position `0.85`), change `scale: 20` to `scale: 10`:

  ```ts
  tl.to(diskRef.current, { scale: 10, ease: 'power4.in', transformOrigin: '50% 50%' }, 0.85)
  ```

  With r=180, `scale: 10` → 3600px visual diameter, covering any viewport.

- [ ] **Step 7: Verify build passes**

  Run: `pnpm --dir frontend build`
  Expected: PASS — zero TypeScript errors, zero Prettier errors, `✓ Compiled successfully`

- [ ] **Step 8: Commit**

  ```bash
  git add frontend/components/app/entry-experience.tsx
  git commit -m "feat(entry): cinematic black hole — corona, inner halo, dual rings, larger disk"
  ```
