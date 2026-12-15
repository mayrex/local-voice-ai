# SceneTransition Wrapped Ticker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current centered-text `SceneTransition` component with a fullscreen Spotify Wrapped-style scrolling ticker — 7 rows of repeating text scrolling in alternating directions with alternating accent colors.

**Architecture:** `SceneTransition` is rewritten in-place (lines 196–273 of `story-journey.tsx`). It uses `useRef` for row elements and a `useEffect` with `gsap.context` to start infinite marquee animations on mount and clean up on unmount. The `enterTransition` string branch (lines 1591–1598) is simplified to a no-op since the component manages its own animation. No files added.

**Tech Stack:** React 18, GSAP 3, TypeScript — all already in the project.

**Spec:** `docs/superpowers/plans/2026-12-15-scene-transition-ticker.md` (this file) + brainstorming conversation.

## Global Constraints

- Single file: `frontend/components/app/story-journey.tsx` only — no new files, no new dependencies.
- `SceneTransition` signature unchanged: `function SceneTransition({ cfg, onNext }: { cfg: TransitionConfig; onNext: () => void })`
- `TransitionConfig`, `TRANSITIONS`, `SCENE_SEQUENCE`, state machine: untouched.
- 7 rows exactly, colors verbatim: `['#a78bfa', '#e879f9', '#38bdf8', '#ffffff', '#a78bfa', '#e879f9', '#38bdf8']`
- Speeds per row (seconds): `[14, 12, 16, 13, 15, 11, 14]`
- Text content per row: `` `${cfg.text} · `.repeat(8) `` (8 repetitions with separator)
- Font: `fontFamily: 'monospace'`, `fontWeight: 700`, `textTransform: 'uppercase'`, `fontSize: 'clamp(2.5rem,5vw,4rem)'`
- GSAP cleanup: `gsap.context` + `ctx.revert()` in the component's own `useEffect`.
- Background: `#000`, `cursor: pointer`, `onClick: onNext` on the outer wrapper.
- Build must pass clean: `pnpm --dir frontend build` exits 0.

## Review Focus

- **Fast click before GSAP starts** — if user clicks `onNext` before the `useEffect` fires, `ctx.revert()` must not throw. The `gsap.context` returns a context object regardless of whether tweens were started; `revert()` on an empty context is a no-op. No special guard needed, but verify the build has no uninitialized-ref error.
- **`scrollWidth` read before layout** — `halfW = el.scrollWidth / 2` inside `useEffect` runs after first paint (React guarantees this); verify that `scrollWidth` is non-zero at that point. If a row ref is null (e.g. during SSR), skip it with `if (!el) return`.
- **Right-scroll seamless loop** — even-indexed rows use `gsap.fromTo(el, { x: -halfW }, { x: 0 })`: verify the text does not visibly jump at repeat boundaries (the content is 2× `halfW` wide, so at `x=0` the second copy aligns exactly with where the first started).
- **`ctx.revert()` kills in-flight tweens** — if the user navigates away mid-scroll, the `useEffect` cleanup fires `ctx.revert()` which kills all tweens in the context. This is the same pattern as the existing animate `useEffect` (added in the previous plan's fix wave); verify no console errors on fast navigation.
- **`enterTransition` string branch** — after this change, `sj-trans-line1/line2/hint` class names no longer exist in the DOM. The old branch queried those classes. The new branch must not query them. Verify the string branch is a bare `return` with no DOM queries.

---

### Task 1: Replace SceneTransition with Wrapped ticker and simplify enterTransition string branch

**Files:**
- Modify: `frontend/components/app/story-journey.tsx:196-273` (SceneTransition) and `1591-1598` (enterTransition string case)

**Interfaces:**
- Consumes: `TransitionConfig` (already defined: `{ text: string; accent: string }`), `gsap` (already imported), `useRef`, `useEffect` (already imported).
- Produces: same external signature `SceneTransition({ cfg, onNext })` — callers at line 1757 are unaffected.

- [ ] **Step 1: Replace `SceneTransition` body (lines 196–273)**

  Replace the entire function body. Keep the function signature `function SceneTransition({ cfg, onNext }: { cfg: TransitionConfig; onNext: () => void })`.

  New body structure:
  - `const rowRefs = useRef<(HTMLDivElement | null)[]>([])`
  - `useEffect` that creates a `gsap.context` targeting `containerRef`, iterates `rowRefs.current`, reads `el.scrollWidth`, computes `halfW = el.scrollWidth / 2`, and calls `gsap.fromTo` for each row. Returns `() => ctx.revert()`.
  - Even-index rows (0, 2, 4, 6): `gsap.fromTo(el, { x: 0 }, { x: -halfW, duration: SPEEDS[i], repeat: -1, ease: 'none' })`
  - Odd-index rows (1, 3, 5): `gsap.fromTo(el, { x: -halfW }, { x: 0, duration: SPEEDS[i], repeat: -1, ease: 'none' })`
  - Constants (declare inside the function or as module-level consts above it):
    ```ts
    const ROW_COLORS = ['#a78bfa', '#e879f9', '#38bdf8', '#ffffff', '#a78bfa', '#e879f9', '#38bdf8'];
    const ROW_SPEEDS = [14, 12, 16, 13, 15, 11, 14];
    const ROW_COUNT = 7;
    ```
  - `containerRef = useRef<HTMLDivElement>(null)`
  - Return JSX: outer `<div ref={containerRef} onClick={onNext}>` with `position: absolute, inset: 0, background: '#000', overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly'`
  - 7 row wrappers with `overflow: 'hidden', display: 'flex', alignItems: 'center'`
  - Each row: `<div ref={el => { rowRefs.current[i] = el }}` with `whiteSpace: 'nowrap', display: 'inline-block'` containing the text string `` `${cfg.text} · `.repeat(8) `` styled with the font constraints and `color: ROW_COLORS[i]`.

- [ ] **Step 2: Simplify `enterTransition` string branch (lines 1591–1598)**

  Replace the block:
  ```ts
  if (typeof scene === 'string') {
    const line1 = el.querySelector('.sj-trans-line1');
    const line2 = el.querySelector('.sj-trans-line2');
    const hint = el.querySelector('.sj-trans-hint');
    slideUp(line1, 0);
    slideUp(line2, 0.15);
    fadeIn(hint, 0.5);
    return;
  }
  ```
  With:
  ```ts
  if (typeof scene === 'string') return;
  ```
  The ticker animates itself; `enterTransition` has nothing to do for string scenes.

- [ ] **Step 3: Build to verify**

  Run: `pnpm --dir frontend build 2>&1 | tail -10`
  Expected: clean exit 0, no TypeScript errors, no Prettier lint failures.

- [ ] **Step 4: Commit**

  ```bash
  git add frontend/components/app/story-journey.tsx
  git commit -m "feat(story): Wrapped ticker transition — 7 scrolling rows, alternating direction/color"
  ```
