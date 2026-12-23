'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowRight } from '@phosphor-icons/react';
import { ALBUM_DIR } from '@/components/app/album-items';
import {
  BAR,
  CAPTIONS,
  FIRST_CHORD,
  LOUDNESS,
  VOICE,
  VOICE_END,
} from '@/components/app/finale-voice';
import { STORY_BTN } from '@/components/app/story-nav';
import { fadeMusic, musicTime } from '@/lib/audio-manager';

/**
 * Jarvis introduces himself over the song. He is one ring of light that becomes whatever he is
 * talking about: a voice, a lens, a pin on the map, a cursor, the sun of their memories.
 * A single timeline follows the clock of his recorded voice, so words and pictures stay together.
 */

const FONT = 'var(--font-public-sans)';
const WHITE = '#f5f3ff';
const LILAC = '#c4b5fd';
const HERS = '#a5b4fc';
const PINK = '#f0abfc';
const PANEL = '#0f0a1c';
const LINE = '#4c3a7a';

/** With reduced motion each scene is shown finished: from `at` on, the timeline stands at `shown`. */
const STILLS: [at: number, shown: number][] = [
  [0, 1.2],
  [2.6, 4.1],
  [4.3, 7],
  [7.6, 10.2],
  [10.7, 11.65],
  [13.8, 15],
  [17, 21.8],
  [22, 23.25],
  [25.5, 26.2],
  [27.4, 29.6],
  [29.8, 32],
  [32.1, 34.8],
  [35.3, 39],
  [41.1, 44],
  [44.5, 50.2],
  [50.4, 52.1],
  [52.4, 55.2],
  [55.5, 56.6],
  [58.8, 62],
  [64.2, 71],
];

// What this gift is made of, falling into him while he thanks Domenico.
const MADE_OF: [string, number, number][] = [
  ['le foto', 200, 130],
  ['la lettera', 800, 100],
  ['il Wrapped', 215, 440],
  ['il tavolo', 805, 400],
  ['la musica', 330, 40],
  ['la voce', 700, 500],
];
const TOLD: [string, number, number][] = [
  ['un esame', 220, 95],
  ['una canzone', 390, 40],
  ['un compleanno', 660, 60],
  ['un posto', 800, 130],
];
const PHOTOS = ['01', '10', '12', '18', '20', '25', '05', '09', '16', '23'];
const JARVIS = [...'JARVIS'];
const BARS = Array.from({ length: 17 }, (_, i) => i);
const QUERY = 'ricetta del tiramisù';

export function JarvisFinale({ onOver, onEnter }: { onOver: () => void; onEnter: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [caption, setCaption] = useState(-1);
  const [over, setOver] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const overRef = useRef(onOver);
  overRef.current = onOver;

  useEffect(() => {
    const fit = () => setNarrow(window.innerWidth < window.innerHeight);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Before the first paint: until the timeline hides them, every scene is on the stage.
  useLayoutEffect(() => {
    const root = rootRef.current!;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (s: string) => root.querySelector<SVGGraphicsElement>(s)!;

    // The ring: position, radius, how much the voice bends it, tilt of the bow tie.
    const o = { x: 500, y: 385, r: 0, bend: 1, tilt: 0, light: 1, orbit: 0, spread: 0, bars: 0 };
    const tl = gsap.timeline({ paused: true, defaults: { duration: 0.6, ease: 'power3.out' } });
    const ctx = gsap.context(() => {
      gsap.set('.fx', { autoAlpha: 0 });
      const show = (s: string, at: number, duration = 0.4) =>
        tl.to(s, { autoAlpha: 1, duration }, at);
      const hide = (s: string, at: number, duration = 0.3) =>
        tl.to(s, { autoAlpha: 0, duration, ease: 'power2.in' }, at);
      const pop = (s: string, at: number, vars: gsap.TweenVars = {}) =>
        tl.fromTo(
          s,
          { autoAlpha: 0, scale: 0.6, transformOrigin: '50% 50%' },
          { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'back.out(1.7)', ...vars },
          at
        );

      // ── 0 · The first chord: he lights up, once per hit of the riff ─────────
      tl.fromTo('.f-flash', { opacity: 0.85 }, { opacity: 0, duration: 0.7 }, 0);
      tl.to(o, { r: 70, duration: 0.5, ease: 'expo.out' }, 0);
      tl.to(o, { r: 120, duration: 0.45, ease: 'expo.out' }, 0.664);
      tl.to(o, { r: 175, duration: 0.45, ease: 'expo.out' }, 1.325);
      [0, 0.664, 1.325, BAR, 64.27].forEach((at, i) =>
        tl.fromTo(
          `.f-wave-${i}`,
          { attr: { r: 60 }, opacity: 0.8 },
          {
            attr: { r: 620 },
            opacity: 0,
            duration: 1.3,
            ease: 'power2.out',
            immediateRender: false,
          },
          at
        )
      );
      // "Ciao, Annalisa. Benvenuta in Jarvis."
      tl.to(o, { r: 700, duration: 0.7, ease: 'power3.in' }, 2.05);
      tl.fromTo(
        '.f-ciao',
        { autoAlpha: 0, scale: 1.7 },
        { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'expo.out' },
        BAR
      );
      tl.to('.f-ciao', { autoAlpha: 0, scale: 0.86, duration: 0.25, ease: 'power2.in' }, 4.12);
      tl.fromTo('.f-benvenuta', { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0 }, 4.4);
      tl.fromTo(
        '.f-letter',
        { autoAlpha: 0, scale: 2.2, y: -40 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.3, stagger: 0.075, ease: 'expo.out' },
        5.3
      );
      tl.to(
        '.f-title',
        { autoAlpha: 0, scale: 0.4, duration: 0.45, ease: 'power3.in', stagger: 0.04 },
        7.25
      );

      // ── 1 · The butler ──────────────────────────────────────────────────────
      tl.to(o, { y: 290, r: 115, duration: 0.7, ease: 'expo.out' }, 7.5);
      tl.fromTo(
        '.f-tie',
        { autoAlpha: 0, y: -330 },
        { autoAlpha: 1, y: 0, duration: 0.75, ease: 'bounce.out' },
        9
      );
      MADE_OF.forEach(([, x, y], i) => {
        const s = `.f-made-${i}`;
        const at = 10.7 + i * 0.27;
        tl.fromTo(s, { x, y, autoAlpha: 0, scale: 1 }, { autoAlpha: 1, duration: 0.3 }, at);
        tl.to(s, { x: 500, y: 290, scale: 0.1, duration: 0.7, ease: 'power3.in' }, at + 0.95);
        tl.set(s, { autoAlpha: 0 }, at + 1.65);
        tl.to(o, { r: 118 + i * 3, duration: 0.2, ease: 'power2.out' }, at + 1.62);
      });
      // A bow, modestly
      tl.to(o, { y: 318, tilt: -12, duration: 0.5, ease: 'power2.inOut' }, 14.3);
      tl.to(o, { y: 290, tilt: 0, duration: 0.7, ease: 'back.out(2)' }, 15.5);

      // ── 2 · The voice ───────────────────────────────────────────────────────
      tl.to(o, { x: 715, y: 250, r: 92, bend: 1.5, duration: 0.8, ease: 'power3.inOut' }, 16.85);
      show('.f-hers', 17.1);
      tl.to(o, { bars: 1, duration: 0.4 }, 18.3);
      pop('.f-ask', 19.7);
      tl.to(o, { bars: 0.12, duration: 0.3 }, 20.6);
      pop('.f-answer', 20.75);
      hide('.f-ask, .f-answer', 22);
      pop('.f-long', 22.15);
      tl.to(o, { bars: 1.25, duration: 0.2 }, 23);
      pop('.f-stop', 23.05, { duration: 0.3 });
      tl.to(
        '.f-long',
        { rotation: 9, y: 90, autoAlpha: 0, duration: 0.6, ease: 'power2.in' },
        23.25
      );
      tl.to(o, { bars: 0.12, duration: 0.4 }, 24.2);
      // "Quasi mai."
      tl.to(o, { tilt: 24, duration: 0.18, ease: 'power4.out' }, 25.55);
      tl.to(o, { tilt: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' }, 26.4);
      hide('.f-hers, .f-stop', 26.95);

      // ── 3 · The web: he is the lens, the pin, the play button ───────────────
      hide('.f-tie', 26.95);
      tl.to(
        o,
        { x: 236, y: 145, r: 27, bend: 0.4, light: 0.5, duration: 0.65, ease: 'power3.inOut' },
        27
      );
      show('.f-handle', 27.4, 0.2);
      show('.f-search', 27.3);
      tl.fromTo(
        '.f-typed',
        { attr: { width: 0 } },
        { attr: { width: 480 }, duration: 0.95, ease: `steps(${QUERY.length})` },
        27.6
      );
      tl.fromTo(
        '.f-result',
        { autoAlpha: 0, y: 26 },
        { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.1 },
        28.6
      );
      hide('.f-search, .f-handle', 29.6, 0.25);
      show('.f-map', 29.75);
      tl.to(o, { x: 690, y: 150, r: 38, duration: 0.6, ease: 'power3.inOut' }, 29.65);
      pop('.f-tail', 30.1, { transformOrigin: '50% 0%' });
      tl.fromTo(
        '.f-route',
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' },
        30.1
      );
      hide('.f-map, .f-tail', 32, 0.25);
      show('.f-player', 32.15);
      tl.to(o, { x: 500, y: 230, r: 56, duration: 0.5, ease: 'power3.inOut' }, 32);
      pop('.f-play', 32.5);
      tl.fromTo(
        '.f-played',
        { attr: { width: 0 } },
        { attr: { width: 330 }, duration: 2.5, ease: 'none' },
        32.7
      );
      hide('.f-player, .f-play', 34.95);

      // ── 4 · The screen: he is the eye ───────────────────────────────────────
      show('.f-screen', 35.2);
      tl.to(o, { x: 330, y: 160, r: 58, light: 0.35, duration: 0.6, ease: 'power3.inOut' }, 35.05);
      tl.to(o, { x: 640, duration: 1, ease: 'sine.inOut' }, 35.7);
      tl.to(o, { x: 340, y: 285, duration: 1, ease: 'sine.inOut' }, 36.75);
      show('.f-error', 37.95, 0.15);
      tl.fromTo(
        '.f-shake',
        { x: 0 },
        { x: 7, duration: 0.06, repeat: 7, yoyo: true, ease: 'none' },
        37.95
      );
      tl.to(o, { x: 705, y: 214, r: 46, duration: 0.8, ease: 'power3.inOut' }, 40.7);
      pop('.f-fix', 42.1);
      pop('.f-why', 42.3);
      hide('.f-error', 42.2);
      hide('.f-screen, .f-fix, .f-why', 44.1);

      // ── 5 · The computer: he is the cursor ──────────────────────────────────
      show('.f-desk', 44.45);
      tl.to(o, { x: 560, y: 300, r: 17, bend: 0.2, duration: 0.6, ease: 'power3.inOut' }, 44.3);
      show('.f-arrow', 44.7, 0.2);
      tl.to(o, { x: 440, y: 432, duration: 0.6, ease: 'power2.inOut' }, 45.8);
      const opening = (s: string, at: number, x: number) =>
        tl.fromTo(
          s,
          { autoAlpha: 0, scale: 0.08, svgOrigin: `${x} 432` },
          { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'expo.out' },
          at
        );
      opening('.f-win-a', 46.5, 440);
      tl.to(o, { x: 500, duration: 0.25, ease: 'power2.inOut' }, 46.75);
      opening('.f-win-b', 47.05, 500);
      tl.to(o, { x: 620, y: 150, duration: 0.35, ease: 'power2.inOut' }, 47.35);
      tl.to('.f-win-a', { x: -118, y: 12, duration: 0.5, ease: 'expo.inOut' }, 47.75);
      tl.to('.f-win-b', { x: 88, y: -30, duration: 0.5, ease: 'expo.inOut' }, 47.95);
      tl.to(o, { x: 790, y: 380, duration: 0.5, ease: 'power2.inOut' }, 48.55);
      show('.f-volume', 48.8, 0.25);
      tl.to(o, { y: 205, duration: 0.8, ease: 'power2.inOut' }, 49.2);
      tl.fromTo(
        '.f-level',
        { attr: { y: 380, height: 30 } },
        { attr: { y: 205, height: 205 }, duration: 0.8, ease: 'power2.inOut' },
        49.2
      );
      hide('.f-desk, .f-volume, .f-arrow, .f-win-a, .f-win-b', 50.2);
      // "Lei stia pure comoda."
      tl.to(
        o,
        { x: 430, y: 270, r: 95, bend: 1, light: 1, duration: 0.7, ease: 'back.out(1.4)' },
        50.3
      );
      show('.f-tie', 50.6);
      tl.fromTo(
        '.f-cup',
        { autoAlpha: 0, x: 260 },
        { autoAlpha: 1, x: 0, duration: 0.8, ease: 'power3.out' },
        50.55
      );
      hide('.f-cup, .f-tie', 52.2);

      // ── 6 · Memory: he is the sun ───────────────────────────────────────────
      tl.to(o, { x: 500, y: 285, r: 74, duration: 0.8, ease: 'power3.inOut' }, 52.3);
      TOLD.forEach(([, x, y], i) => {
        const s = `.f-told-${i}`;
        const at = 55.5 + i * 0.32;
        tl.fromTo(s, { x, y, autoAlpha: 0, scale: 1 }, { autoAlpha: 1, duration: 0.25 }, at);
        tl.to(s, { x: 500, y: 285, scale: 0.15, duration: 0.75, ease: 'power2.in' }, at + 1.15);
        tl.set(s, { autoAlpha: 0 }, at + 1.9);
        tl.to(o, { r: 78 + i * 4, light: 1.1 + i * 0.12, duration: 0.25 }, at + 1.88);
      });
      show('.f-photos', 58.6, 0.2);
      tl.to(o, { spread: 1, duration: 1.6, ease: 'expo.out' }, 58.75);
      tl.to(o, { r: 58, duration: 0.9 }, 58.75);
      tl.to(o, { orbit: 1, duration: 5.7, ease: 'none' }, 58.6);

      // ── 7 · At her service ──────────────────────────────────────────────────
      tl.to(o, { spread: 0, duration: 0.55, ease: 'power3.in' }, 63.72);
      hide('.f-photos', 64.2, 0.08);
      tl.to(o, { r: 135, light: 1.2, duration: 0.7, ease: 'expo.out' }, 64.27);
      show('.f-tie', 64.5);
      tl.to(o, { y: 312, tilt: -12, duration: 0.6, ease: 'power2.inOut' }, 68.5);
      tl.to(o, { y: 285, tilt: 0, duration: 0.8, ease: 'back.out(2)' }, 69.9);
      tl.set({}, {}, VOICE_END + 1);
    }, root);

    const ring = [...root.querySelectorAll('.f-ring')];
    const halo = $('.f-halo');
    const tools = $('.f-tools');
    const tie = $('.f-tie-place');
    const hers = [...root.querySelectorAll('.f-bar')];
    const sound = [...root.querySelectorAll('.f-eq')];
    const steam = $('.f-steam');
    const photos = [...root.querySelectorAll('.f-photo')];

    function draw(t: number, live: number) {
      const loud = reduceMotion ? 0 : Number(LOUDNESS[Math.floor(t * 30)] ?? 0) / 9;
      // He breathes with the song: one push per beat.
      const beat = Math.exp(-(((t % (BAR / 4)) + BAR) % (BAR / 4)) * 7);
      const bend = reduceMotion ? 0 : o.bend;
      let d = '';
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        const wave =
          Math.sin(a * 5 + live * 5.2) * 0.5 +
          Math.sin(a * 8 - live * 7.1) * 0.32 +
          Math.sin(a * 13 + live * 9.4) * 0.18;
        const r = o.r * (1 + bend * (0.012 * beat + loud * (0.045 + 0.11 * wave)));
        d += `${i ? 'L' : 'M'}${(o.x + Math.cos(a) * r).toFixed(1)} ${(o.y + Math.sin(a) * r).toFixed(1)}`;
      }
      ring.forEach((p) => p.setAttribute('d', d + 'Z'));
      const glow = o.r * (2.1 + (reduceMotion ? 0 : 0.35 * loud + 0.12 * beat));
      halo.setAttribute('transform', `translate(${o.x} ${o.y}) scale(${glow / 100})`);
      halo.setAttribute('opacity', String(Math.min(1, o.light * (0.55 + 0.45 * loud))));
      tools.setAttribute('transform', `translate(${o.x} ${o.y}) scale(${o.r / 100})`);
      tie.setAttribute(
        'transform',
        `translate(${o.x} ${o.y + o.r * 1.02}) rotate(${o.tilt}) scale(${o.r / 100})`
      );
      hers.forEach((b, i) => {
        const k = Math.abs(Math.sin(live * 6 + i * 1.7) * Math.cos(live * 3.7 + i * 0.9));
        const h = 8 + o.bars * (1 - Math.abs(i - 8) / 10) * (24 + (reduceMotion ? 50 : 100 * k));
        b.setAttribute('y', String(250 - h / 2));
        b.setAttribute('height', String(h));
      });
      sound.forEach((b, i) => {
        const h = 10 + (reduceMotion ? 26 : 46 * beat * (0.4 + Math.abs(Math.sin(i * 2.3 + live))));
        b.setAttribute('y', String(372 - h));
        b.setAttribute('height', String(h));
      });
      if (!reduceMotion) steam.setAttribute('transform', `translate(0 ${Math.sin(live * 2) * 4})`);
      photos.forEach((p, i) => {
        const inner = i % 5 < 2;
        const n = photos.length;
        const a = (i / n) * Math.PI * 2 + (o.orbit - 0.5) * (inner ? 1.1 : 0.8);
        const rx = (inner ? 220 : 340) * o.spread;
        const ry = (inner ? 165 : 215) * o.spread;
        const s = (inner ? 0.78 : 1) * Math.max(0.02, o.spread);
        p.setAttribute(
          'transform',
          `translate(${500 + Math.cos(a) * rx} ${285 + Math.sin(a) * ry}) rotate(${((i * 37) % 17) - 8}) scale(${s})`
        );
      });
    }

    // ── Clock ────────────────────────────────────────────────────────────────
    const voice = new Audio(VOICE);
    voice.preload = 'auto';
    // The time it took to start is skipped (his first word comes a bar later): he stays on the beat.
    const onBeat = () => {
      const song = musicTime();
      if (song !== null) voice.currentTime = Math.max(0, song - FIRST_CHORD);
    };
    voice.addEventListener('playing', onBeat, { once: true });
    let raf = 0;
    let last = performance.now();
    const born = last;
    let t = -1; // before the first chord
    let shown = -1;
    let low = false;
    let ended = false;

    function frame(now: number) {
      const dt = (now - last) / 1000;
      last = now;
      if (t < 0) {
        const song = musicTime();
        // The song decides when it starts. Without a song (refused, missing), it starts anyway.
        if (song !== null ? song >= FIRST_CHORD : now - born > 700) {
          t = 0;
          voice.play().catch((e) => console.error(e)); // the captions go on by themselves
        }
      } else {
        t += dt;
        if (!voice.paused && !voice.ended && voice.currentTime > 0.1) {
          const drift = voice.currentTime - t;
          t += Math.abs(drift) > 0.25 ? drift : drift * 0.1;
        }
      }
      if (t >= 0) {
        if (!low && t > BAR - 0.35) {
          low = true;
          fadeMusic(0.13, 0.5);
        }
        if (!ended && t > VOICE_END) {
          ended = true;
          fadeMusic(0.5, 2.5);
          setOver(true);
          overRef.current();
        }
        const still = reduceMotion ? STILLS.findLast(([at]) => at <= t)![1] : t;
        tl.time(Math.min(still, tl.duration()));
        draw(t, reduceMotion ? 0 : t);
        const c = CAPTIONS.findLastIndex(([from]) => t >= from);
        if (c !== shown) setCaption((shown = c));
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      voice.pause();
      voice.removeAttribute('src');
      ctx.revert();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-black"
      data-blackout={caption < 0 && !over ? '' : undefined}
    >
      <h2 className="sr-only">Jarvis si presenta</h2>

      <svg
        aria-hidden
        viewBox={narrow ? '110 0 780 600' : '0 0 1000 600'}
        className="min-h-0 w-full flex-1 overflow-visible"
        style={{ fontFamily: FONT }}
      >
        <defs>
          <radialGradient id="f-glow">
            <stop offset="0" stopColor="#7c3aed" stopOpacity="0.1" />
            <stop offset="0.44" stopColor="#7c3aed" stopOpacity="0.42" />
            <stop offset="0.5" stopColor="#a21caf" stopOpacity="0.34" />
            <stop offset="1" stopColor="#4c1d95" stopOpacity="0" />
          </radialGradient>
          <clipPath id="f-typing">
            <rect className="f-typed" x="290" y="110" width="0" height="70" />
          </clipPath>
          <clipPath id="f-map-clip">
            <rect x="180" y="50" width="640" height="410" rx="22" />
          </clipPath>
        </defs>

        <circle className="f-halo" r="100" fill="url(#f-glow)" opacity="0" />
        {[0, 1, 2, 3, 4].map((i) => (
          <circle
            key={i}
            className={`f-wave-${i}`}
            cx="500"
            cy={i < 4 ? 385 : 285} // the first ones in the middle of the screen, captions excluded
            r="0"
            fill="none"
            stroke={PINK}
            strokeWidth="3"
            opacity="0"
          />
        ))}

        {/* 1 · what the gift is made of */}
        {MADE_OF.map(([word], i) => (
          <g key={word} className={`fx f-made-${i}`}>
            <text textAnchor="middle" fontSize="32" fontWeight="600" fill={LILAC}>
              {word}
            </text>
          </g>
        ))}

        {/* 2 · her voice and his */}
        <g className="fx f-hers">
          {BARS.map((i) => (
            <rect
              key={i}
              className="f-bar"
              x={170 + i * 14}
              y="246"
              width="7"
              height="8"
              rx="3.5"
              fill={HERS}
            />
          ))}
        </g>
        <Bubble className="f-ask" x={285} y={400} w={270} color={HERS} text="Jarvis, ci sei?" />
        <Bubble className="f-answer" x={715} y={430} w={270} color={PINK} text="Ai suoi ordini." />
        <Bubble
          className="f-long"
          x={715}
          y={430}
          w={370}
          color={PINK}
          text="Nel lontano 1998, a…"
        />
        <Bubble className="f-stop" x={285} y={400} w={270} color={HERS} text="Ok, ho capito!" />

        {/* 3a · search */}
        <g className="fx f-search">
          <rect
            x="180"
            y="105"
            width="640"
            height="80"
            rx="40"
            fill={PANEL}
            stroke={LINE}
            strokeWidth="2"
          />
          <text x="292" y="157" fontSize="34" fill={WHITE} clipPath="url(#f-typing)">
            {QUERY}
          </text>
          {[0, 1, 2].map((i) => (
            <g key={i} className="f-result">
              <rect
                x="180"
                y={215 + i * 88}
                width="640"
                height="72"
                rx="16"
                fill={i ? PANEL : '#2a1850'}
                stroke={i ? LINE : LILAC}
                strokeWidth="2"
              />
              <rect
                x="206"
                y={236 + i * 88}
                width={[300, 250, 340][i]}
                height="12"
                rx="6"
                fill={i ? '#8b7bb8' : WHITE}
              />
              <rect
                x="206"
                y={258 + i * 88}
                width={[520, 470, 420][i]}
                height="8"
                rx="4"
                fill={i ? LINE : '#9d86d6'}
              />
            </g>
          ))}
        </g>

        {/* 3b · map */}
        <g className="fx f-map">
          <rect x="180" y="50" width="640" height="410" rx="22" fill="#130d24" />
          <g clipPath="url(#f-map-clip)" fill="none" strokeLinecap="round">
            <path d="M560 40 Q600 200 850 250 L850 40Z" fill="#1c2c4e" />
            <g stroke="#33265a" strokeWidth="13">
              <path d="M160 150 L560 120 M160 300 L840 330 M160 420 L840 440" />
              <path d="M270 30 L300 480 M430 30 L440 480 M590 230 L600 480 M740 270 L730 480" />
              <path d="M170 60 L560 460" />
            </g>
            <path
              className="f-route"
              d="M268 415 L300 415 L296 306 L432 312 L436 130 Q540 118 566 160 Q600 226 690 232"
              pathLength={1}
              strokeDasharray="1"
              stroke={PINK}
              strokeWidth="9"
              strokeLinejoin="round"
            />
          </g>
          <circle cx="268" cy="415" r="13" fill={WHITE} stroke="#7c3aed" strokeWidth="6" />
          <rect
            x="180"
            y="50"
            width="640"
            height="410"
            rx="22"
            fill="none"
            stroke={LINE}
            strokeWidth="2"
          />
        </g>

        {/* 3c · music */}
        <g className="fx f-player">
          <rect
            x="240"
            y="60"
            width="520"
            height="380"
            rx="20"
            fill={PANEL}
            stroke={LINE}
            strokeWidth="2"
          />
          {Array.from({ length: 24 }, (_, i) => (
            <rect
              key={i}
              className="f-eq"
              x={274 + i * 19}
              y="362"
              width="11"
              height="10"
              rx="3"
              fill={i % 3 ? '#6d4bc0' : PINK}
            />
          ))}
          <rect x="274" y="400" width="452" height="8" rx="4" fill="#33265a" />
          <rect className="f-played" x="274" y="400" width="0" height="8" rx="4" fill={WHITE} />
        </g>

        {/* 4 · an error on the screen */}
        <g className="fx f-screen">
          <Monitor />
          <g
            className="f-shake"
            style={{ fontFamily: 'var(--font-commit-mono)' }}
            fontSize="25"
            fill={LILAC}
          >
            <text x="215" y="140">
              voti = [28, 30, 27, 30]
            </text>
            <text x="215" y="222">
              media = sum(voti) / len(voti
            </text>
            <text x="215" y="304">
              print(media)
            </text>
            <g className="fx f-error">
              <rect x="203" y="190" width="594" height="48" rx="8" fill="#f43f5e" opacity="0.22" />
              <text x="215" y="378" fill="#fda4af">
                SyntaxError: &apos;(&apos; was never closed
              </text>
            </g>
            <g className="fx f-fix">
              <text x="638" y="222" fill="#6ee7b7" fontWeight="700">
                )
              </text>
            </g>
          </g>
        </g>
        <Bubble
          className="f-why"
          x={500}
          y={372}
          w={500}
          color="#6ee7b7"
          text="Manca solo una parentesi, qui."
        />

        {/* 5 · the desktop */}
        <g className="fx f-desk">
          <Monitor />
          <rect x="404" y="404" width="192" height="58" rx="16" fill="#221740" />
          {['#7c3aed', '#6366f1', '#d946ef'].map((c, i) => (
            <rect key={c} x={418 + i * 60} y="416" width="44" height="34" rx="10" fill={c} />
          ))}
        </g>
        <Win className="f-win-a" x={330} y={120} color="#7c3aed" />
        <Win className="f-win-b" x={405} y={162} color="#6366f1" />
        <g className="fx f-volume">
          <rect x="772" y="190" width="36" height="230" rx="18" fill="#221740" stroke={LINE} />
          <rect className="f-level" x="772" y="380" width="36" height="30" rx="18" fill={PINK} />
        </g>
        <g className="fx f-cup" fill="none" stroke={WHITE} strokeWidth="6" strokeLinecap="round">
          <path d="M612 280 H716 V318 Q716 362 664 362 Q612 362 612 318Z" fill="#2a1850" />
          <path d="M716 296 Q750 296 746 322 Q742 342 710 338 M590 376 H738" />
          <g className="f-steam" stroke={LILAC} strokeWidth="4">
            <path d="M644 258 q-12 -16 0 -32 q12 -16 0 -32 M684 258 q-12 -16 0 -32 q12 -16 0 -32" />
          </g>
        </g>

        {/* 6 · what she tells him, and their photos */}
        {TOLD.map(([word], i) => (
          <g key={word} className={`fx f-told-${i}`}>
            <text textAnchor="middle" fontSize="34" fontWeight="600" fill={WHITE}>
              {word}
            </text>
          </g>
        ))}
        <g className="fx f-photos">
          <g fill="none" stroke={LINE} strokeWidth="1.5">
            <ellipse cx="500" cy="285" rx="220" ry="165" />
            <ellipse cx="500" cy="285" rx="340" ry="215" />
          </g>
          {PHOTOS.map((id) => (
            <g key={id} className="f-photo">
              <rect x="-49" y="-57" width="98" height="114" rx="3" fill="#f3efe5" />
              <image
                href={`${ALBUM_DIR}/${id}.jpg`}
                x="-43"
                y="-51"
                width="86"
                height="90"
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
          ))}
        </g>

        {/* He, and what he turns into */}
        <g fill="none" strokeLinejoin="round">
          <path className="f-ring" stroke="#7c3aed" strokeWidth="20" opacity="0.28" />
          <path className="f-ring" stroke="#d946ef" strokeWidth="9" opacity="0.5" />
          <path className="f-ring" stroke="#fdf4ff" strokeWidth="3.5" />
        </g>
        <g className="f-tools">
          <g className="fx f-handle">
            <path d="M74 74 L150 150" stroke={WHITE} strokeWidth="26" strokeLinecap="round" />
          </g>
          <g className="fx f-tail">
            <path d="M-58 86 L0 206 L58 86" fill="none" stroke={WHITE} strokeWidth="11" />
          </g>
          <g className="fx f-play">
            <path d="M-26 -42 L46 0 L-26 42Z" fill={WHITE} stroke={WHITE} strokeWidth="10" />
          </g>
          <g className="fx f-arrow">
            <path
              d="M0 0 L0 190 L46 146 L78 214 L112 198 L80 132 L144 132Z"
              fill={WHITE}
              stroke="#000"
              strokeWidth="10"
            />
          </g>
        </g>
        <g className="f-tie-place">
          <g className="fx f-tie" strokeLinejoin="round" strokeWidth="5" stroke="#0b0614">
            <path d="M0 0 Q-34 -34 -74 -32 Q-64 0 -74 32 Q-34 34 0 0Z" fill={WHITE} />
            <path d="M0 0 Q34 -34 74 -32 Q64 0 74 32 Q34 34 0 0Z" fill={WHITE} />
            <rect x="-14" y="-16" width="28" height="32" rx="8" fill={LILAC} />
          </g>
        </g>
      </svg>

      {/* The greeting, as large as the screen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center text-white"
        style={{ fontFamily: FONT, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 0.95 }}
      >
        <p className="fx f-ciao absolute" style={{ fontSize: 'clamp(2.5rem, 12vw, 26vh)' }}>
          Ciao, Annalisa.
        </p>
        <p
          className="fx f-title f-benvenuta"
          style={{ fontSize: 'clamp(1.5rem, 5vw, 11vh)', color: '#c4b5fd' }}
        >
          Benvenuta in
        </p>
        <p className="f-title flex" style={{ fontSize: 'clamp(4.5rem, 23vw, 46vh)' }}>
          {JARVIS.map((c, i) => (
            <span key={i} className="fx f-letter">
              {c}
            </span>
          ))}
        </p>
      </div>
      <div
        aria-hidden
        className="f-flash pointer-events-none absolute inset-0 bg-white opacity-0 motion-reduce:hidden"
      />

      {/* His words. Whoever can't hear him reads them here. */}
      <div className="flex h-[24vh] min-h-36 shrink-0 flex-col items-center gap-5 px-6 pb-17 text-center">
        <p
          key={caption}
          className="animate-in fade-in slide-in-from-bottom-2 max-w-4xl text-balance text-white duration-300"
          style={{
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: 'clamp(1.25rem, 2.4vw, 2.25rem)',
            lineHeight: 1.2,
          }}
        >
          {CAPTIONS[caption]?.[1]}
        </p>
        {over && (
          <button
            type="button"
            autoFocus
            onClick={onEnter}
            className="animate-in fade-in slide-in-from-bottom-3 duration-700"
            style={{
              ...STORY_BTN,
              flexShrink: 0,
              height: '3.25rem',
              padding: '0 2rem',
              fontSize: '1.125rem',
              background: '#6d28d9',
            }}
          >
            Entra in Jarvis
            <ArrowRight size={20} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

function Bubble({
  className,
  x,
  y,
  w,
  color,
  text,
}: {
  className: string;
  x: number;
  y: number;
  w: number;
  color: string;
  text: string;
}) {
  return (
    <g className={`fx ${className}`}>
      <rect
        x={x - w / 2}
        y={y - 36}
        width={w}
        height="72"
        rx="36"
        fill={PANEL}
        stroke={color}
        strokeWidth="3"
      />
      <text x={x} y={y + 11} textAnchor="middle" fontSize="31" fontWeight="600" fill={WHITE}>
        {text}
      </text>
    </g>
  );
}

function Monitor() {
  return (
    <>
      <path d="M440 480 L425 530 H575 L560 480Z" fill="#221740" />
      <rect
        x="170"
        y="60"
        width="660"
        height="420"
        rx="22"
        fill={PANEL}
        stroke={LINE}
        strokeWidth="4"
      />
    </>
  );
}

function Win({
  className,
  x,
  y,
  color,
}: {
  className: string;
  x: number;
  y: number;
  color: string;
}) {
  return (
    <g className={`fx ${className}`}>
      <rect
        x={x}
        y={y}
        width="270"
        height="212"
        rx="12"
        fill="#1b1233"
        stroke={color}
        strokeWidth="3"
      />
      <path d={`M${x} ${y + 34} H${x + 270}`} stroke={color} strokeWidth="3" />
      <circle cx={x + 20} cy={y + 17} r="5" fill={color} />
      {[180, 214, 150].map((w, i) => (
        <rect key={w} x={x + 24} y={y + 62 + i * 34} width={w} height="12" rx="6" fill="#4c3a7a" />
      ))}
    </g>
  );
}
