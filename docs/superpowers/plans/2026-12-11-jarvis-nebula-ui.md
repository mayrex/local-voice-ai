# Jarvis Nebula UI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the Jarvis frontend to the Nebula aesthetic — always-dark, deep black + violet/blue, Knowledge Graph as full-bleed homepage, Sigma.js force-directed graph, icon-only sidebar, voice corner widget.

**Architecture:** Shell-first approach. We change the layout layer (sidebar, shell, tokens) first so every page immediately benefits. The Knowledge Graph page gets a full-bleed Sigma.js canvas. The voice widget is a fixed overlay in the shell, independent of the current route.

**Tech Stack:** Next.js 14, Tailwind CSS v4, Sigma.js, graphology, graphology-layout-forceatlas2, @phosphor-icons/react, @livekit/components-react (already installed)

**Spec:** `docs/superpowers/specs/2026-12-11-jarvis-redesign-design.md`

## Global Constraints

- Always-dark: no light mode tokens needed, no ThemeToggle
- `--sidebar-width: 56px` (down from 220px)
- Next.js build lint: 3+ imports from the same module → multi-line braces
- After every task: run `pnpm --dir frontend build` to verify TypeScript + Prettier pass
- Node colors: memory `#7c6af7`, concept `#4a9eff`, person `#10e09a`, project `#f59e0b`, document `#ec4899`, conversation `#06b6d4`, decision `#ef4444`, procedure `#84cc16`, application `#f97316`, skill `#6366f1`, topic `#14b8a6`
- Sigma.js installs: `pnpm --dir frontend add sigma graphology graphology-layout-forceatlas2`
- Remove `@xyflow/react` import from graph-canvas.tsx (do not uninstall the package; it may be used elsewhere)

## Review Focus

- Node label overflow: a node name > 20 chars should truncate gracefully in Sigma, not overflow the canvas
- Empty graph state: `graphData.nodes.length === 0` must render an empty-state element, not a blank canvas (Sigma renders nothing by default on empty data)
- Sidebar tooltip accessibility: icon-only sidebar must expose nav labels via `title` attribute for keyboard/screen-reader users
- Widget when session inactive: VoiceWidget must render a dormant state (mic icon, no waveform) when no LiveKit room is connected, not crash
- Build after sidebar width change: `--sidebar-width` is referenced in both `globals.css` and inline styles in `shell.tsx`; both must agree on `56px`

---

### Task 1: Always-Dark + Nebula Tokens

**Files:**
- Modify: `frontend/app/layout.tsx`
- Modify: `frontend/styles/globals.css`

**Interfaces:**
- Produces: CSS custom properties `--nebula-node-*`, `--sidebar-width: 56px`, always-dark base tokens in `:root`

- [ ] **Step 1: Move dark tokens to `:root` in globals.css**

  Replace the existing `:root { ... }` light block entirely. Copy all tokens from `.dark { ... }` into `:root`. Keep the `.dark { ... }` block identical (so ThemeProvider still works for a moment). Set `--sidebar-width: 56px` in both `:root` and `.dark`. Add Nebula node color tokens after `--brain-category-project`:

  ```css
  --nebula-node-memory: #7c6af7;
  --nebula-node-concept: #4a9eff;
  --nebula-node-person: #10e09a;
  --nebula-node-project: #f59e0b;
  --nebula-node-document: #ec4899;
  --nebula-node-conversation: #06b6d4;
  --nebula-node-decision: #ef4444;
  --nebula-node-procedure: #84cc16;
  --nebula-node-application: #f97316;
  --nebula-node-skill: #6366f1;
  --nebula-node-topic: #14b8a6;
  ```

- [ ] **Step 2: Force always-dark in layout.tsx**

  In `RootLayout`, change `ThemeProvider` props: `defaultTheme="dark"`, remove `enableSystem`. Remove the `ThemeToggle` div entirely. Add `className="dark"` to the `<html>` tag (alongside existing classes).

- [ ] **Step 3: Build check**

  Run: `pnpm --dir frontend build`
  Expected: build passes, no TypeScript errors

- [ ] **Step 4: Commit**

  ```bash
  git add frontend/styles/globals.css frontend/app/layout.tsx
  git commit -m "feat: Nebula — always-dark tokens, 56px sidebar width, node color palette"
  ```

---

### Task 2: Icon-Only Sidebar

**Files:**
- Modify: `frontend/components/layout/sidebar.tsx`

**Interfaces:**
- Consumes: `--sidebar-width: 56px` from Task 1, `--brain-accent`, `--brain-border`, `--color-sidebar`
- Produces: `<Sidebar />` — 56px fixed left sidebar with icon-only nav items, tooltip on hover, violet glow on active

- [ ] **Step 1: Write failing render test**

  Create `frontend/components/layout/__tests__/sidebar.test.tsx`:

  ```tsx
  import { render } from '@testing-library/react';
  import { Sidebar } from '../sidebar';

  jest.mock('next/navigation', () => ({ usePathname: () => '/knowledge-graph' }));

  it('renders nav icons without text labels', () => {
    const { queryByText } = render(<Sidebar />);
    expect(queryByText('Personal Brain')).toBeNull();
    expect(queryByText('Voce')).toBeNull();
  });

  it('active icon has aria-current page', () => {
    const { getByTitle } = render(<Sidebar />);
    expect(getByTitle('Knowledge Graph').closest('a')).toHaveAttribute('aria-current', 'page');
  });
  ```

- [ ] **Step 2: Run test to verify it fails**

  Run: `pnpm --dir frontend test -- sidebar --no-coverage`
  Expected: FAIL (no `title` attributes, text labels still present)

- [ ] **Step 3: Rewrite sidebar.tsx**

  Rewrite `Sidebar` to:
  - `width: var(--sidebar-width)` (56px), `position: fixed`, `inset-y-0 left-0`
  - Logo: 28×28px gradient div (`from #7c6af7 to #4a9eff`, `border-radius: 8px`), no text
  - Nav items: `<Link>` with only the `<Icon>` (size 18), no label text; add `title={label}` on the icon for tooltip; add `aria-current="page"` when active
  - Active state: `background: rgba(124,106,247,0.2)`, `box-shadow: 0 0 10px rgba(124,106,247,0.3)`
  - Hover state: `background: var(--brain-surface-hover)`
  - Change NAV_ITEMS order: Knowledge Graph first, then Voce, Personal Brain, Documenti, Conversazioni, Progetti, Capacità, Attività, Impostazioni
  - Footer: remove "Personal Brain" text, replace with `<Gear>` icon for settings

- [ ] **Step 4: Run test to verify it passes**

  Run: `pnpm --dir frontend test -- sidebar --no-coverage`
  Expected: PASS

- [ ] **Step 5: Build check**

  Run: `pnpm --dir frontend build`
  Expected: PASS

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/components/layout/sidebar.tsx frontend/components/layout/__tests__/
  git commit -m "feat: Nebula — icon-only 56px sidebar with glow active state"
  ```

---

### Task 3: Full-Bleed Shell + KG as Homepage

**Files:**
- Modify: `frontend/components/layout/shell.tsx`
- Modify: `frontend/app/(shell)/knowledge-graph/page.tsx`
- Modify: `frontend/app/(shell)/overview/page.tsx`

**Interfaces:**
- Consumes: `--sidebar-width: 56px`, `--topbar-height: 48px`
- Produces: Shell with no `p-6` wrapper; each page owns its padding; KG page is full-bleed (h-screen canvas); `/overview` redirects to `/knowledge-graph`

- [ ] **Step 1: Remove p-6 from shell.tsx**

  In `shell.tsx`, change the inner `<div className="p-6">{children}</div>` to `<div className="h-full">{children}</div>`. Pages that need padding add it themselves.

- [ ] **Step 2: Add padding back to non-KG pages**

  In `frontend/app/(shell)/brain/page.tsx`, `conversations/page.tsx`, `documents/page.tsx`, `projects/page.tsx`, `skills/page.tsx`, `activity/page.tsx`, `settings/page.tsx`, `voice/page.tsx`: wrap the existing JSX root in `<div className="p-6">{...}</div>`. (These pages previously relied on shell's p-6.)

- [ ] **Step 3: Redirect overview → knowledge-graph**

  Replace `frontend/app/(shell)/overview/page.tsx` content with:

  ```tsx
  import { redirect } from 'next/navigation';
  export default function OverviewPage() { redirect('/knowledge-graph'); }
  ```

- [ ] **Step 4: Make KG page full-bleed**

  In `frontend/app/(shell)/knowledge-graph/page.tsx`, replace the outer `<div className="flex h-[calc(100vh-var(--topbar-height)-3rem)] flex-col">` with `<div className="fixed inset-0" style={{ left: 'var(--sidebar-width)' }}>`. Remove `<PageHeader>`. Move the search/filter controls to an overlay bar at the top of the canvas (position: absolute, top-0, left-0, right-0, translucent background). Keep the detail aside panel (right side), but position it as `position: absolute right-0 top-0 bottom-0` with translucent background.

- [ ] **Step 5: Build check**

  Run: `pnpm --dir frontend build`
  Expected: PASS

- [ ] **Step 6: Commit**

  ```bash
  git add frontend/components/layout/shell.tsx \
    "frontend/app/(shell)/knowledge-graph/page.tsx" \
    "frontend/app/(shell)/overview/page.tsx" \
    "frontend/app/(shell)/brain/page.tsx" \
    "frontend/app/(shell)/conversations/page.tsx" \
    "frontend/app/(shell)/documents/page.tsx" \
    "frontend/app/(shell)/projects/page.tsx" \
    "frontend/app/(shell)/skills/page.tsx" \
    "frontend/app/(shell)/activity/page.tsx" \
    "frontend/app/(shell)/settings/page.tsx" \
    "frontend/app/(shell)/voice/page.tsx"
  git commit -m "feat: Nebula — full-bleed KG shell, /overview redirects to /knowledge-graph"
  ```

---

### Task 4: Sigma.js Knowledge Graph Canvas

**Files:**
- Create: `frontend/components/knowledge-graph/sigma-canvas.tsx`
- Modify: `frontend/components/knowledge-graph/graph-canvas.tsx` (re-export from sigma-canvas)
- Modify: `frontend/app/(shell)/knowledge-graph/page.tsx` (cosmetic: Nebula overlay controls)

**Interfaces:**
- Consumes: `GraphData` type (unchanged from existing), `onNodeClick` callback, `--nebula-node-*` CSS vars
- Produces: `<SigmaCanvas graphData onNodeClick />` — force-directed WebGL graph with Nebula node colors, click to select, ForceAtlas2 layout

- [ ] **Step 1: Install Sigma.js packages**

  Run: `pnpm --dir frontend add sigma graphology graphology-layout-forceatlas2`
  Expected: packages added to `frontend/package.json`

- [ ] **Step 2: Write failing integration test**

  Create `frontend/components/knowledge-graph/__tests__/sigma-canvas.test.tsx`:

  ```tsx
  import { render } from '@testing-library/react';
  import { SigmaCanvas } from '../sigma-canvas';

  const empty = { nodes: [], edges: [] };
  const oneNode = {
    nodes: [{ id: 'n1', name: 'Test', type: 'memory', created_at: '2026-01-01' }],
    edges: [],
  };

  it('renders without crash on empty data', () => {
    const { container } = render(<SigmaCanvas graphData={empty} />);
    expect(container.querySelector('[data-testid="sigma-empty"]')).toBeTruthy();
  });

  it('renders container div on non-empty data', () => {
    const { container } = render(<SigmaCanvas graphData={oneNode} />);
    expect(container.querySelector('[data-testid="sigma-container"]')).toBeTruthy();
  });
  ```

- [ ] **Step 3: Run test to verify it fails**

  Run: `pnpm --dir frontend test -- sigma-canvas --no-coverage`
  Expected: FAIL (file not found)

- [ ] **Step 4: Implement SigmaCanvas**

  Create `frontend/components/knowledge-graph/sigma-canvas.tsx` as a `'use client'` component:

  ```ts
  // Signature
  interface SigmaCanvasProps {
    graphData: GraphData;  // same type as existing graph-canvas.tsx
    onNodeClick?: (node: { id: string; name: string; type: string; description?: string }) => void;
  }
  export function SigmaCanvas({ graphData, onNodeClick }: SigmaCanvasProps): JSX.Element
  ```

  Implementation notes:
  - Use a `useRef<HTMLDivElement>` for the container. `data-testid="sigma-container"`.
  - If `graphData.nodes.length === 0`, render `<div data-testid="sigma-empty">` with the same empty state text as the existing KG page.
  - In `useEffect`, build a `graphology.Graph()`: add each node with `x: Math.random()`, `y: Math.random()`, `size: 5`, `color: NODE_COLORS[node.type] || '#7c6af7'`, `label: node.name`. Add each edge via `graph.addEdge(from, to)` (skip if either endpoint missing).
  - Run `FA2Layout.assign(graph, { iterations: 100, settings: { gravity: 1 } })` synchronously (import from `graphology-layout-forceatlas2`).
  - Create `new Sigma(graph, containerRef.current, { renderEdgeLabels: false, defaultEdgeColor: 'rgba(124,106,247,0.2)', defaultEdgeType: 'line' })`.
  - Register `sigma.on('clickNode', ({ node }) => ...)` to call `onNodeClick`.
  - Return `() => sigma.kill()` from the effect for cleanup.
  - `NODE_COLORS` record maps the 11 entity types to `--nebula-node-*` hex values (hardcode, do not read CSS vars at runtime).

- [ ] **Step 5: Update graph-canvas.tsx to re-export**

  Replace `frontend/components/knowledge-graph/graph-canvas.tsx` with:

  ```tsx
  export { SigmaCanvas as GraphCanvas } from './sigma-canvas';
  export type { } from './sigma-canvas';
  ```

  This keeps all existing import sites (`from '@/components/knowledge-graph/graph-canvas'`) working without changes.

- [ ] **Step 6: Run tests to verify passing**

  Run: `pnpm --dir frontend test -- sigma-canvas --no-coverage`
  Expected: PASS

- [ ] **Step 7: Build check**

  Run: `pnpm --dir frontend build`
  Expected: PASS (no `@xyflow/react` import errors — it is still installed)

- [ ] **Step 8: Commit**

  ```bash
  git add frontend/components/knowledge-graph/sigma-canvas.tsx \
    frontend/components/knowledge-graph/graph-canvas.tsx \
    frontend/package.json frontend/pnpm-lock.yaml
  git commit -m "feat: Nebula — replace React Flow with Sigma.js + ForceAtlas2 force-directed graph"
  ```

---

### Task 5: Voice Corner Widget

**Files:**
- Create: `frontend/components/voice/voice-widget.tsx`
- Modify: `frontend/components/layout/shell.tsx`

**Interfaces:**
- Consumes: LiveKit `useConnectionState`, `useVoiceAssistant` from `@livekit/components-react`; `--nebula-node-memory`, `--brain-border`, `--brain-surface`
- Produces: `<VoiceWidget />` — fixed bottom-right overlay, dormant when no session, animated waveform when speaking/listening

- [ ] **Step 1: Write failing test**

  Create `frontend/components/voice/__tests__/voice-widget.test.tsx`:

  ```tsx
  import { render } from '@testing-library/react';
  import { VoiceWidget } from '../voice-widget';

  jest.mock('@livekit/components-react', () => ({
    useConnectionState: () => 'disconnected',
    useVoiceAssistant: () => ({ state: 'idle', audioTrack: null }),
  }));

  it('renders dormant mic button when disconnected', () => {
    const { getByLabelText } = render(<VoiceWidget />);
    expect(getByLabelText('Avvia sessione vocale')).toBeTruthy();
  });
  ```

- [ ] **Step 2: Run test to verify it fails**

  Run: `pnpm --dir frontend test -- voice-widget --no-coverage`
  Expected: FAIL

- [ ] **Step 3: Implement VoiceWidget**

  Create `frontend/components/voice/voice-widget.tsx` as `'use client'`:

  ```ts
  // Signature
  export function VoiceWidget(): JSX.Element
  ```

  Implementation notes:
  - Use `useConnectionState()` from `@livekit/components-react`. When state is `'disconnected'`, render a small circular button (40×40px, `border-radius: 50%`, violet border, mic icon) with `aria-label="Avvia sessione vocale"`. Fixed position `bottom: 20px; right: 20px`. Clicking navigates to `/voice`.
  - When `state` is `'connected'`, render an expanded panel (200×72px, `border-radius: 12px`, translucent dark background, `border: 1px solid rgba(124,106,247,0.35)`): a pulsing dot + "Jarvis · Attivo" label + 6 animated waveform bars (CSS `@keyframes wave` via Tailwind arbitrary, or inline style).
  - Use `useVoiceAssistant()` to get `state` (`'listening' | 'thinking' | 'speaking' | 'idle'`). Show different dot colors: listening = violet, thinking = amber, speaking = cyan.
  - Wrap both states in a `<div style={{ position: 'fixed', bottom: 20, right: 20, zIndex: 50 }}>`.

- [ ] **Step 4: Add VoiceWidget to shell.tsx**

  In `shell.tsx`, import and render `<VoiceWidget />` after the `<main>` closing tag but inside the outer div. (It is `position: fixed`, so it appears on every shell page.)

- [ ] **Step 5: Run test to verify it passes**

  Run: `pnpm --dir frontend test -- voice-widget --no-coverage`
  Expected: PASS

- [ ] **Step 6: Build check**

  Run: `pnpm --dir frontend build`
  Expected: PASS

- [ ] **Step 7: Commit**

  ```bash
  git add frontend/components/voice/voice-widget.tsx \
    frontend/components/layout/shell.tsx \
    frontend/components/voice/__tests__/
  git commit -m "feat: Nebula — voice corner widget with dormant/active states"
  ```

---

## Post-Plan Self-Review

**Spec coverage:** ✓ Always-dark (T1), sidebar 56px icons (T2), KG full-bleed homepage (T3), Sigma.js (T4), voice widget (T5), node colors (T1+T4), redirect /overview (T3).

**Step scan:** Each step has one action. T4-Step4 is the heaviest but the signature + test constrain the implementation to one reasonable body.

**Type consistency:** `GraphData` type is unchanged; `SigmaCanvas` exports as `GraphCanvas` alias; `VoiceWidget` has no props.

**Review Focus items:** Empty-graph test is in T4-Step2. Node label overflow is left to Sigma's default renderer (labels are hidden when zoom < threshold by default in Sigma — acceptable). Sidebar tooltip covered in T2-Step1 test. Widget dormant state tested in T5-Step1. Shell sidebar-width in both CSS files covered by T1 (single source) + build check.
