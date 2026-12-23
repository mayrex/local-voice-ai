'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BlackHole } from '@/components/app/black-hole';
import { STATIONS, restartStory } from '@/components/app/story-stations';
import MemoryOverlay from '@/components/scrapbook/MemoryOverlay';
import { useStackStatus } from '@/hooks/useStackStatus';
import { IF_IT_PERSISTS } from '@/lib/copy';

interface MemoryEntry {
  id: string;
  title: string;
  weight: number;
}

interface MemoryDetail {
  id: string;
  title: string;
  body: string;
  date: string | null;
  has_photo: boolean;
  photoSrc?: string;
  photoAlt?: string;
}

interface Planet {
  key: string;
  label: string;
  ariaLabel: string;
  size: number;
  ring: 0 | 1 | 2; // 0 = story stations, 1-2 = scrapbook memories
  angle: number; // starting angle, radians
  photo?: string;
  open: () => void;
}

const TAU = Math.PI * 2;
// Seconds per full orbit: slow enough to read and click. The same for every ring, so planets
// placed apart stay apart instead of drifting over one another.
const ORBIT_SECONDS = 380;

const HEADER = 78; // px kept free above the highest planet, for the title strip
const PHONE = 640; // below this width the orbits stand upright

/** Orbit radii (px) for a box, sized like the black hole drawn by <BlackHole>. */
function orbits(w: number, h: number) {
  if (w < PHONE) {
    // A flat disk leaves no room on a tall screen: the orbits use its height instead.
    const maxRx = w / 2 - 44;
    const maxRy = h / 2 - 150; // the title above, the links below
    return [0.45, 0.82, 1].map((k, i) => ({ rx: maxRx * (i ? k : 0.62), ry: maxRy * k }));
  }
  const bhr = 150 * Math.min(w / 1920, h / 1080);
  const disk = bhr * 2.5; // outer edge of the accretion disk
  const maxRx = w / 2 - 70;
  const maxRy = h / 2 - HEADER - 42; // 42: half of the tallest planet with its label
  return [1.45, 1.9, 2.35].map((k) => ({
    rx: Math.min(disk * k, maxRx * (k / 2.35)),
    ry: Math.min(disk * k * 0.5, maxRy * (k / 2.35)),
  }));
}

export default function MemoriesPage() {
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMemory, setSelectedMemory] = useState<MemoryDetail | null>(null);
  // Failing to load the list and failing to open one memory are told apart: the first
  // replaces the "empty" sentence (with a retry), the second is a passing toast.
  const [loadFailed, setLoadFailed] = useState(false);
  // Wait for the shared status (the top bar's) before saying Jarvis is down, so they agree.
  const { checked: stackChecked } = useStackStatus();
  const [error, setError] = useState('');
  const [box, setBox] = useState({ w: 0, h: 0 });
  const boxRef = useRef<HTMLDivElement>(null);
  const planetRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const paused = useRef(false);

  const loadEntries = () => {
    setLoading(true);
    setLoadFailed(false);
    fetch('/api/scrapbook')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => setEntries(Array.isArray(data) ? data : (data.items ?? [])))
      .catch((e) => {
        console.error(e);
        setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  };
  useEffect(loadEntries, []);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSelect = async (id: string) => {
    try {
      const r = await fetch(`/api/scrapbook/${encodeURIComponent(id)}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setSelectedMemory(await r.json());
    } catch (e) {
      console.error(e);
      setError('Questo ricordo non si apre. Riprova tra poco.');
    }
  };

  const planets: Planet[] = [
    ...STATIONS.map((s, i) => ({
      key: `station-${s.id}`,
      label: s.title,
      ariaLabel: `Tappa ${i + 1} della storia: ${s.title}`,
      size: 60,
      ring: 0 as const,
      angle: (i / STATIONS.length) * TAU + Math.PI * 0.75,
      photo: s.photo,
      open: () =>
        setSelectedMemory({
          id: `station-${s.id}`,
          title: s.title,
          body: s.text,
          date: null,
          has_photo: true,
          photoSrc: s.photo,
          photoAlt: s.alt,
        }),
    })),
    ...entries.map((e, i) => {
      const ring = (i % 2 ? 2 : 1) as 1 | 2;
      return {
        key: e.id,
        label: e.title,
        ariaLabel: `Ricordo: ${e.title}`,
        size: 26 + Math.max(1, Math.min(5, e.weight || 1)) * 6,
        ring,
        // Evenly around the circle, neighbours on alternate rings, starting between two stations.
        angle: ((i + 0.5) / entries.length) * TAU + Math.PI * 0.75 + Math.PI / 4,
        open: () => handleSelect(e.id),
      };
    }),
  ];

  const scale = box.w && box.w < PHONE ? 0.75 : 1;

  // One loop moves every planet along its tilted orbit. It holds still while the pointer or
  // focus is on a planet (moving targets are hard to click) and under reduced motion.
  useEffect(() => {
    if (!box.w) return;
    const radii = orbits(box.w, box.h);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    let t = 0;
    const place = () => {
      planets.forEach((p, i) => {
        const el = planetRefs.current[i];
        if (!el) return;
        const a = p.angle + (t / ORBIT_SECONDS) * TAU;
        const { rx, ry } = radii[p.ring];
        const depth = (Math.sin(a) + 1) / 2; // 0 far side, 1 near side
        el.style.transform = `translate(${box.w / 2 + Math.cos(a) * rx}px, ${box.h / 2 + Math.sin(a) * ry}px) translate(-50%, -50%) scale(${0.82 + 0.18 * depth})`;
        el.style.zIndex = String(10 + Math.round(depth * 10));
      });
    };
    const tick = (now: number) => {
      if (!paused.current) t += (now - last) / 1000;
      last = now;
      place();
      raf = requestAnimationFrame(tick);
    };
    place();
    if (!reduce) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // planets is rebuilt each render; its shape only changes with entries
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, entries]);

  // Previous / next in the open memory: the same order as the planets, all the way round.
  const step = (delta: number) => {
    const i = planets.findIndex((p) => p.key === selectedMemory?.id);
    if (i >= 0) planets[(i + delta + planets.length) % planets.length].open();
  };

  return (
    <div
      ref={boxRef}
      className="relative overflow-hidden bg-black"
      style={{ width: '100%', height: 'calc(100dvh - var(--topbar-height))' }}
    >
      <BlackHole />

      <div
        onPointerEnter={() => (paused.current = true)}
        onPointerLeave={() => (paused.current = false)}
        onFocus={() => (paused.current = true)}
        onBlur={() => (paused.current = false)}
      >
        {planets.map((p, i) => (
          <button
            key={p.key}
            ref={(el) => {
              planetRefs.current[i] = el;
            }}
            type="button"
            onClick={p.open}
            aria-label={p.ariaLabel}
            className="group absolute top-0 left-0 flex flex-col items-center gap-1.5 rounded-full outline-none hover:!z-30 focus-visible:!z-30"
          >
            <span
              className="block rounded-full bg-cover bg-center outline-1 outline-violet-300/40 group-hover:outline-2 group-hover:outline-violet-200 group-focus-visible:outline-3 group-focus-visible:outline-offset-3 group-focus-visible:outline-white"
              style={{
                width: p.size * scale,
                height: p.size * scale,
                backgroundImage: p.photo
                  ? `url(${p.photo})`
                  : 'radial-gradient(circle at 35% 30%, #f0d0ff 0%, #a855f7 42%, #3b0f72 100%)',
                boxShadow: p.photo
                  ? '0 0 24px rgba(192,132,252,0.45)'
                  : '0 0 18px rgba(168,85,247,0.55)',
              }}
            />
            <span
              className="max-w-[9rem] truncate rounded px-1.5 text-xs font-medium text-violet-100 group-hover:max-w-none group-focus-visible:max-w-none max-sm:max-w-[6rem]"
              style={{ background: 'rgba(0,0,0,0.55)' }}
            >
              {p.label}
            </span>
          </button>
        ))}
      </div>

      {/* One strip, shorter than HEADER: no planet ever passes behind it. */}
      <div className="absolute inset-x-6 top-4 z-30">
        <h1 className="text-lg font-semibold text-[var(--color-foreground)]">
          Universo dei Ricordi
        </h1>
        <div className="flex items-center gap-3 text-sm whitespace-nowrap text-[var(--color-muted-foreground)] max-sm:flex-wrap max-sm:gap-y-1 max-sm:whitespace-normal">
          <p>
            {loading || (loadFailed && !stackChecked)
              ? 'Carico i ricordi…'
              : loadFailed
                ? `Vedi solo le quattro tappe della storia: gli altri ricordi non si caricano. ${IF_IT_PERSISTS}`
                : `Vicino al buco nero ci sono le quattro tappe della storia. ${
                    entries.length === 0
                      ? 'Quando Domenico aggiungerà altri ricordi, saranno pianeti più lontani.'
                      : `Più lontano, ${entries.length} ${entries.length === 1 ? 'ricordo' : 'ricordi'}.`
                  }`}
          </p>
          {loadFailed && !loading && stackChecked && (
            <button
              type="button"
              onClick={loadEntries}
              className="rounded-lg border border-[var(--brain-border)] px-2.5 py-0.5 font-medium text-[var(--color-foreground)] hover:bg-[var(--brain-surface-hover)]"
            >
              Riprova
            </button>
          )}
          {entries.length > 0 && (
            <details className="relative">
              <summary className="cursor-pointer font-medium text-[var(--brand-text)]">
                Elenco dei ricordi
              </summary>
              <ul className="absolute top-full left-0 mt-2 max-h-[40vh] w-72 space-y-1 overflow-y-auto rounded-xl border border-[var(--brain-border)] bg-[var(--color-background)] p-2 whitespace-normal">
                {entries.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(e.id)}
                      className="w-full rounded-md px-2 py-1.5 text-left text-sm text-[var(--color-foreground)] hover:bg-[var(--brain-surface-hover)]"
                    >
                      {e.title}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      {/* Bottom-left corner: the one spot no orbit crosses. */}
      <div className="absolute bottom-6 left-6 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:right-20">
        <Link
          href="/"
          onClick={() => restartStory()}
          className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--brand-hover)]"
        >
          Rivivi la storia dall’inizio
        </Link>
        {(
          [
            ['album', 'Rivedi l’album'],
            ['wrapped', 'Rivedi il Wrapped'],
            ['letter', 'Rileggi la lettera'],
          ] as const
        ).map(([phase, label]) => (
          <Link
            key={phase}
            href="/"
            className="text-sm font-medium text-[var(--brand-text)] hover:underline"
            onClick={() => restartStory(phase)}
          >
            {label}
          </Link>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="absolute bottom-24 left-1/2 z-30 w-max max-w-[calc(100%-3rem)] -translate-x-1/2 rounded-lg border border-[var(--brain-error)]/40 bg-[var(--color-background)]/90 px-4 py-2 text-sm text-[var(--color-foreground)]"
        >
          {error}
        </p>
      )}

      <MemoryOverlay
        memory={selectedMemory}
        onStep={step}
        onClose={() => setSelectedMemory(null)}
      />
    </div>
  );
}
