# Convergence Animation + Entry Button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the infinite-loop ticker in `SceneTransition` with a 3-second convergence animation, and replace the auto-trigger in `EntryExperience` with a "COMINCIAMO →" button that fades to black before mounting `StoryJourney`.

**Architecture:** Two independent edits to two files. Task 1 rewrites `SceneTransition` (lines 196–271 of `story-journey.tsx`) to use a `gsap.timeline()` with two phases: a 2.5-second scroll phase where outer rows move faster than the center row, followed by a 0.5-second convergence phase where all rows animate y toward center and fade out, revealing a single centered text. Task 2 edits `entry-experience.tsx` to add a `showCominciamo` state, a ref for the overlay div, and a click handler that runs a 0.4-second black fade before mounting `StoryJourney`.

**Tech Stack:** React 18, GSAP 3, TypeScript — all already in the project. No new files or dependencies.

**Spec:** `docs/superpowers/plans/2026-12-15-convergence-and-button.md` (this file).

## Global Constraints

- Single files: `frontend/components/app/story-journey.tsx` (Task 1) and `frontend/components/app/entry-experience.tsx` (Task 2). No new files.
- `SceneTransition` signature unchanged: `function SceneTransition({ cfg, onNext }: { cfg: TransitionConfig; onNext: () => void })`.
- `ROW_COLORS` unchanged: `['#a78bfa', '#e879f9', '#38bdf8', '#ffffff', '#a78bfa', '#e879f9', '#38bdf8']`.
- Scroll-phase durations (seconds): `[2, 2.5, 3.5, 5, 3.5, 2.5, 2]` — symmetric, center slowest, outer fastest.
- Font spec for scrolling rows: `fontFamily: 'monospace'`, `fontWeight: 700`, `textTransform: 'uppercase'`, `fontSize: 'clamp(2.5rem,5vw,4rem)'`.
- Final centered text: same monospace bold uppercase, `fontSize: 'clamp(3rem,8vw,6rem)'`, color `ROW_COLORS[3]` (`#ffffff`), content `cfg.text`.
- Button text: `COMINCIAMO →`, `fontFamily: 'monospace'`, `color: '#a78bfa'`, `border: '1px solid #a78bfa'`, `background: 'transparent'`.
- Fade duration: `0.4s` GSAP to black (`backgroundColor: '#000'`), then `setShowStart(true)` in `onComplete`.
- Build must pass clean: `pnpm --dir frontend build` exits 0 (Prettier multi-line rule: 3+ args inline → expand to multi-line).

## Review Focus

- **Convergence y-delta formula** — `deltaY = containerH * (3 - i) / 8` for 7 rows in `justifyContent: space-evenly`. Rows 0–2 move down, rows 4–6 move up, row 3 stays. Verify signs: row 0 → positive deltaY (moves down toward center), row 6 → negative deltaY.
- **Row wrapper y animation clips inner text** — `rowWrapperRefs` have `overflow: hidden` (clips scrolling text horizontally). Animating the wrapper's `y` moves the clipping box with it; the inner x-scroll text remains clipped. No visible artifact if container's own `overflow: hidden` is kept.
- **GSAP timeline at t=0 adds all scroll tweens** — position parameter `0` causes all scroll tweens to start at the same time. Verify the timeline does not auto-sequence them (default position adds tweens sequentially — must pass `'<'` or `0` explicitly to start them simultaneously).
- **`backgroundColor: 'rgba(0,0,0,0)'` initial value in GSAP fade** — GSAP can interpolate from `rgba(0,0,0,0)` to `'#000'`. If Prettier reformats the string as `'rgba(0, 0, 0, 0)'` (spaces), verify GSAP still parses it.
- **`showCominciamo` state resets if user navigates back** — `setShowCominciamo(true)` fires once via `once: true` in the ScrollTrigger. If `StoryJourney` unmounts and `showStart` returns to false, `showCominciamo` remains true (OK — the overlay is conditional on `!showStart`, so it reappears). No reset needed.

---

### Task 1: Replace SceneTransition with convergence animation

**Files:**
- Modify: `frontend/components/app/story-journey.tsx:196–271` (SceneTransition body and constants above it)

**Interfaces:**
- Consumes: `TransitionConfig` (`{ text: string; accent: string }`), `ROW_COLORS` (unchanged), `useRef`, `useEffect`, `gsap` (all already imported).
- Produces: same `SceneTransition({ cfg, onNext })` signature — caller at line 1757 unaffected.

- [ ] **Step 1: Update constants (lines 196–198)**

  Replace `ROW_SPEEDS` with `ROW_SCROLL_DURATIONS`. Keep `ROW_COLORS` and `ROW_COUNT` unchanged:

  ```ts
  const ROW_COLORS = ['#a78bfa', '#e879f9', '#38bdf8', '#ffffff', '#a78bfa', '#e879f9', '#38bdf8'];
  const ROW_SCROLL_DURATIONS = [2, 2.5, 3.5, 5, 3.5, 2.5, 2];
  const ROW_COUNT = 7;
  ```

- [ ] **Step 2: Rewrite `SceneTransition` body (lines 200–271)**

  Refs:
  ```ts
  const containerRef = useRef<HTMLDivElement>(null);
  const rowWrapperRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const finalTextRef = useRef<HTMLDivElement>(null);
  ```

  `useEffect` structure:
  ```ts
  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      const H = containerRef.current?.clientHeight ?? 0;

      // Phase 1 (t=0..~2.5s): scroll rows at varying speeds
      rowRefs.current.forEach((el, i) => {
        if (!el) return;
        const halfW = el.scrollWidth / 2;
        const dur = ROW_SCROLL_DURATIONS[i];
        if (i % 2 === 0) {
          tl.fromTo(el, { x: 0 }, { x: -halfW, duration: dur, ease: 'none' }, 0);
        } else {
          tl.fromTo(el, { x: -halfW }, { x: 0, duration: dur, ease: 'none' }, 0);
        }
      });

      // Phase 2 (t=2.5..3s): rows converge toward center and fade out
      rowWrapperRefs.current.forEach((el, i) => {
        if (!el) return;
        const deltaY = (3 - i) * H / 8;
        tl.to(
          el,
          { y: deltaY, opacity: 0, duration: 0.5, ease: 'power2.in' },
          2.5
        );
      });

      // Final centered text fades in (t=2.7)
      if (finalTextRef.current) {
        tl.to(finalTextRef.current, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 2.7);
      }
    }, containerRef);
    return () => ctx.revert();
  }, []);
  ```

  Return JSX: outer container is unchanged (position absolute, inset 0, background #000, overflow hidden, cursor pointer, onClick onNext, flexbox column space-evenly). Row wrappers get `rowWrapperRefs`. Inner text divs get `rowRefs`. Add `finalTextRef` div after the rows:

  ```tsx
  {/* Final centered text — fades in during convergence */}
  <div
    ref={finalTextRef}
    style={{
      position: 'absolute',
      inset: 0,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0,
      pointerEvents: 'none',
      gap: '1.5rem',
    }}
  >
    <div
      style={{
        fontFamily: 'monospace',
        fontSize: 'clamp(3rem,8vw,6rem)',
        fontWeight: 700,
        textTransform: 'uppercase',
        color: ROW_COLORS[3],
        textAlign: 'center',
      }}
    >
      {cfg.text}
    </div>
    <div
      style={{
        fontFamily: 'monospace',
        fontSize: '0.9rem',
        color: 'rgba(255,255,255,0.4)',
        letterSpacing: '0.1em',
      }}
    >
      ↓ scorri per continuare
    </div>
  </div>
  ```

- [ ] **Step 3: Build to verify**

  Run: `pnpm --dir frontend build 2>&1 | tail -10`
  Expected: exit 0, no TypeScript errors, no Prettier lint failures.

- [ ] **Step 4: Commit**

  ```bash
  git add frontend/components/app/story-journey.tsx
  git commit -m "feat(story): convergence animation — rows scroll then collapse to centered text"
  ```

---

### Task 2: Entry-experience "COMINCIAMO →" button with fade to black

**Files:**
- Modify: `frontend/components/app/entry-experience.tsx` — lines 73 (state), 91 (ref comment), 460 (onLeave), 748–749 (JSX render)

**Interfaces:**
- Consumes: `useState`, `useRef`, `gsap` (all already imported), `setShowStart` (already exists).
- Produces: `showCominciamo` state, `overlayRef`, `handleCominciamo` function — all scoped to `EntryExperience`.

- [ ] **Step 1: Add `showCominciamo` state (line 73 area)**

  After `const [showStart, setShowStart] = useState(false);`, add:
  ```ts
  const [showCominciamo, setShowCominciamo] = useState(false);
  ```

- [ ] **Step 2: Add `overlayRef` (line 91 area)**

  Replace the `// Cominciamo overlay` comment with:
  ```ts
  // Cominciamo overlay
  const overlayRef = useRef<HTMLDivElement>(null);
  ```

- [ ] **Step 3: Change ScrollTrigger `onLeave` (line 460)**

  Change:
  ```ts
  onLeave: () => setShowStart(true),
  ```
  To:
  ```ts
  onLeave: () => setShowCominciamo(true),
  ```

- [ ] **Step 4: Add `handleCominciamo` function**

  Add before the `return (` statement in `EntryExperience`:
  ```ts
  const handleCominciamo = () => {
    if (!overlayRef.current) return;
    gsap.to(overlayRef.current, {
      backgroundColor: '#000',
      duration: 0.4,
      ease: 'power2.inOut',
      onComplete: () => setShowStart(true),
    });
  };
  ```

- [ ] **Step 5: Add overlay JSX and guard StoryJourney (lines 748–749 area)**

  Replace:
  ```tsx
  {showStart && <StoryJourney onComplete={() => router.push('/voice')} />}
  ```
  With:
  ```tsx
  {showCominciamo && !showStart && (
    <div
      ref={overlayRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0)',
      }}
    >
      <button
        onClick={handleCominciamo}
        style={{
          fontFamily: 'monospace',
          fontSize: 'clamp(1rem,2.5vw,1.5rem)',
          fontWeight: 400,
          color: '#a78bfa',
          background: 'transparent',
          border: '1px solid #a78bfa',
          padding: '1rem 2.5rem',
          cursor: 'pointer',
          letterSpacing: '0.15em',
        }}
      >
        COMINCIAMO →
      </button>
    </div>
  )}
  {showStart && <StoryJourney onComplete={() => router.push('/voice')} />}
  ```

- [ ] **Step 6: Build to verify**

  Run: `pnpm --dir frontend build 2>&1 | tail -10`
  Expected: exit 0, no TypeScript errors, no Prettier lint failures.

- [ ] **Step 7: Commit**

  ```bash
  git add frontend/components/app/entry-experience.tsx
  git commit -m "feat(entry): COMINCIAMO button with 0.4s fade-to-black before StoryJourney"
  ```
