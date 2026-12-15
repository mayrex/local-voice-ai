# Story Journey Transition Scenes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Insert first-class "transition scenes" into the StoryJourney state machine — full-screen Spotify Wrapped-style pages with animated text that the user scrolls through, beginning with the transition between SceneIntro (scene -1) and Scene01 (scene 0).

**Architecture:** Replace `scene: number` state with `scene: number | string`. A `SCENE_SEQUENCE` array defines the canonical order (e.g. `[-1, 't0', 0, 1, …, 10]`). `navigate` advances/retreats by index in this array. String keys map to a `TRANSITIONS` config object. A new `SceneTransition` component renders the Wrapped-style content; `enterTransition` gains a string-key branch for GSAP animation.

**Tech Stack:** React 18, GSAP 3, TypeScript — no new dependencies.

**Spec:** `docs/superpowers/plans/2026-12-15-story-journey-transition-scenes.md` (this file) + brainstorming conversation.

## Global Constraints

- Single file: `frontend/components/app/story-journey.tsx` — no new files.
- No existing scene components (Scene01–Scene10, SceneIntro) may be touched.
- Transition scenes show no chrome (progress dots, chapter counter).
- Scroll, keyboard (Arrow/Space), and click must all advance a transition scene forward — matching existing scene behavior.
- First transition: key `'t0'`, text `'Ogni storia ha un suo inizio'`, accent `#a78bfa`.
- GSAP animations must clean up on unmount (use `gsap.context` or kill timelines).

## Review Focus

- **Back-navigation from scene 0** passes through `'t0'` before reaching -1; verify sequence lookup handles boundary at index 0.
- **`onComplete` trigger**: still fires when navigating forward past the last item in `SCENE_SEQUENCE`; verify it doesn't fire for string-keyed states.
- **`currentSceneCfg` for string scenes**: `config?.scenes['t0']` returns `undefined`; `renderScene` must guard against this before the switch.
- **`showChrome`** must be `false` for string scenes; guard with `typeof scene === 'number'`.
- **`enterTransition` with string scene called before DOM is ready**: the `useEffect` on `scene` change runs after render; the GSAP selectors inside `SceneTransition` must be stable refs, not class queries on `sceneRef`.

---

### Task 1: Refactor state machine to support string scene keys

**Files:**
- Modify: `frontend/components/app/story-journey.tsx:1516,1534-1541,1619-1620`

**Interfaces:**
- Produces: `SCENE_SEQUENCE: (number | string)[]`, exported for use in Task 2.
- Produces: `scene` state typed as `number | string`.
- Produces: `navigate` with same signature `(dir: 'forward' | 'back') => void` but index-based logic.

- [ ] **Step 1: Add `SCENE_SEQUENCE` constant** (above the `StoryJourney` function, after `TRANSITIONS` placeholder)

```ts
const SCENE_SEQUENCE: (number | string)[] = [-1, 't0', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
```

- [ ] **Step 2: Change `useState<number>(-1)` to `useState<number | string>(-1)` at line 1516**

- [ ] **Step 3: Rewrite `navigate` body (lines 1534-1541)**

New logic — replace the arithmetic with:
```ts
const idx = SCENE_SEQUENCE.indexOf(scene);
const next = SCENE_SEQUENCE[dir === 'forward' ? idx + 1 : idx - 1];
if (next === undefined) {
  if (dir === 'forward') onComplete();
  return;
}
setTransitioning(true);
setScene(next);
setTimeout(() => setTransitioning(false), 800);
```

- [ ] **Step 4: Fix `showChrome` and `currentSceneCfg` (lines 1619-1620)**

```ts
const currentSceneCfg = typeof scene === 'number' ? (config?.scenes[scene] ?? null) : null;
const showChrome = typeof scene === 'number' && scene >= 0 && scene <= 9;
```

- [ ] **Step 5: Build to verify TypeScript compiles**

```bash
pnpm --dir frontend build 2>&1 | tail -5
```
Expected: clean build, no type errors.

- [ ] **Step 6: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "refactor(story): state machine supports string scene keys via SCENE_SEQUENCE"
```

---

### Task 2: Add `TRANSITIONS` map, `SceneTransition` component, and wire into render/animate

**Files:**
- Modify: `frontend/components/app/story-journey.tsx` — add constant, component, update `renderScene`, update `enterTransition`.

**Interfaces:**
- Consumes: `SCENE_SEQUENCE` from Task 1, `navigate` from Task 1, existing GSAP helper functions (`fadeIn`, `slideUp`).
- Produces: `SceneTransition({ cfg, onNext }: { cfg: TransitionConfig; onNext: () => void })` component.
- Produces: `TRANSITIONS: Record<string, TransitionConfig>` where `TransitionConfig = { text: string; accent: string }`.

- [ ] **Step 1: Add `TransitionConfig` type and `TRANSITIONS` map** (place near top of file, after the existing GSAP helper functions)

```ts
type TransitionConfig = { text: string; accent: string };
const TRANSITIONS: Record<string, TransitionConfig> = {
  't0': { text: 'Ogni storia ha un suo inizio', accent: '#a78bfa' },
};
```

- [ ] **Step 2: Write `SceneTransition` component** (place after `SceneIntro`, before `Scene01`)

Signature: `function SceneTransition({ cfg, onNext }: { cfg: TransitionConfig; onNext: () => void })`

Renders: `position: absolute, inset: 0, cursor: pointer, onClick: onNext`. Two text elements with class names `sj-trans-line1` (the main line, large) and `sj-trans-hint` (scroll hint "↓ scorri per continuare", small monospace). Both start `opacity: 0` via inline style.

Layout: fullscreen flex column, centered, `background: '#000'`. Add a thin color accent bar at top (4px height, background: cfg.accent, full width).

Main text: `cfg.text` split on the last space into two lines for visual stagger — first part in `sj-trans-line1`, second part in `sj-trans-line2`. Use `clamp(3rem,8vw,6rem)` bold monospace uppercase for line 1, `clamp(2rem,5vw,4rem)` for line 2. Color: `cfg.accent`.

- [ ] **Step 3: Add `enterTransition` branch for string scenes** — add before `default:` in the switch

```ts
default: {
  if (typeof scene === 'string') {
    const line1 = el.querySelector('.sj-trans-line1');
    const line2 = el.querySelector('.sj-trans-line2');
    const hint = el.querySelector('.sj-trans-hint');
    slideUp(line1, 0);
    slideUp(line2, 0.15);
    fadeIn(hint, 0.5);
    return;
  }
  fadeIn(el, 0);
}
```

Note: `enterTransition` signature must change to `(scene: number | string, el: Element)`.

- [ ] **Step 4: Wire into `renderScene`** — add before the `if (!currentSceneCfg) return null;` guard

```ts
if (typeof scene === 'string') {
  const cfg = TRANSITIONS[scene];
  if (!cfg) return null;
  return <SceneTransition cfg={cfg} onNext={() => navigate('forward')} />;
}
```

- [ ] **Step 5: Build and verify**

```bash
pnpm --dir frontend build 2>&1 | tail -5
```
Expected: clean build.

- [ ] **Step 6: Manual smoke test** — navigate to `localhost:3000`, scroll through entry experience to trigger StoryJourney, verify:
  - Scene -1 shows SceneIntro; click/scroll advances to `'t0'`
  - `'t0'` shows transition text "Ogni storia ha un suo inizio" with accent color, no chrome
  - Click or scroll on `'t0'` advances to scene 0
  - Back from scene 0 returns to `'t0'`, then to scene -1

- [ ] **Step 7: Commit**

```bash
git add frontend/components/app/story-journey.tsx
git commit -m "feat(story): Wrapped-style transition scenes — SceneTransition, TRANSITIONS map, t0"
```
