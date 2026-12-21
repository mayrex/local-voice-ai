'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import {
  Camera,
  CaretLeft,
  CaretRight,
  Cloud,
  FilmStrip,
  ImageSquare,
  Lightning,
  Moon,
  MusicNote,
  Smiley,
  VideoCamera,
} from '@phosphor-icons/react';

// ─── Data ─────────────────────────────────────────────────────────────────────

// it-IT leaves 4-digit numbers ungrouped ("1294"); the copy writes "1.294", so always group.
const NUMBER = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
const fmt = (n: number) => NUMBER.format(n);

/** Arrow keys move a chart's selected point (the charts are role="slider"). */
function stepChart(
  e: React.KeyboardEvent,
  setIndex: React.Dispatch<React.SetStateAction<number>>,
  last: number
) {
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  setIndex((i) => Math.max(0, Math.min(last, i + step)));
}

const CHART_HINT: React.CSSProperties = { color: 'rgba(255,255,255,0.5)' };

const WRAPPED = {
  totalMsgs: 127_682,
  domenicoPct: 60,
  annalisaPct: 40,
  domenico: 76_771,
  annalisa: 50_911,
  peakCount: 1_243,
  peakHourMsgs: 14_556,
  nightMsgs: 24_470,
  media: 14_442,
  avgPerDay: 70,
  puahaha: 1_294,
  skull: 1_045,
  bro: 1_562,
  vabbia: 2_068,
  cazzo: 2_591,
};

const HOURLY = [
  14556, 7294, 2473, 256, 42, 81, 199, 1299, 2225, 1833, 2621, 3107, 5271, 4518, 5941, 6092, 6171,
  7159, 9337, 9199, 7106, 8611, 9693, 13700,
];
const HOURLY_MAX = Math.max(...HOURLY);

const HOURLY_LABELS = [
  'Mezzanotte',
  "L'una",
  'Le due',
  'Le tre',
  'Le quattro',
  'Le cinque',
  'Le sei',
  'Le sette',
  'Le otto',
  'Le nove',
  'Le dieci',
  'Le undici',
  'Mezzogiorno',
  'Le tredici',
  'Le quattordici',
  'Le quindici',
  'Le sedici',
  'Le diciassette',
  'Le diciotto',
  'Le diciannove',
  'Le venti',
  'Le ventuno',
  'Le ventidue',
  'Le ventitré',
];

const MONTHLY = [5387, 7040, 9306, 9411, 14827, 15891, 13396, 14371, 13209, 10202, 7719, 8025];
const MONTHLY_LABELS = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
];
const MONTHLY_MAX = Math.max(...MONTHLY);

const YEARLY = [6643, 5494, 50658, 40058, 11674, 14257];
const YEARLY_LABELS = ['2021', '2022', '2023', '2024', '2025', '2026'];
const YEARLY_MAX = Math.max(...YEARLY);

// Smooth Catmull-Rom area path for waveform (top or reflected)
function catmullRomArea(
  data: number[],
  max: number,
  W: number,
  CY: number,
  amplitude: number,
  mirror: boolean
): string {
  const n = data.length;
  const pts = data.map((v, i) => ({
    x: (i / (n - 1)) * W,
    y: mirror ? CY + (v / max) * amplitude : CY - (v / max) * amplitude,
  }));
  let d = `M ${pts[0].x.toFixed(1)},${CY} L ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  d += ` L ${pts[n - 1].x.toFixed(1)},${CY} Z`;
  return d;
}

// Heat ramp inside the story's palette: deep violet (quiet) → violet → lilac → near-white (busy).
const HEAT_STOPS: [number, number, number][] = [
  [59, 15, 114],
  [124, 58, 237],
  [192, 132, 252],
  [240, 208, 255],
];

function heatColor(norm: number): string {
  const x = Math.min(1, Math.max(0, norm)) * (HEAT_STOPS.length - 1);
  const i = Math.min(Math.floor(x), HEAT_STOPS.length - 2);
  const t = x - i;
  const [r, g, b] = HEAT_STOPS[i].map((c, k) => Math.round(c + (HEAT_STOPS[i + 1][k] - c) * t));
  return `rgb(${r},${g},${b})`;
}

// From the WhatsApp export: mean gap before a reply, counting only replies within 6 h
// (same conversation). Timestamps are per minute, so 88% of replies land in the same minute.
const RESPONSE = {
  domenico: '3m 34s',
  annalisa: '5m 35s',
  domenicoSec: 214,
  annalisaSec: 335,
  withinMinutePct: 88,
};

const ACCENT_MAP: Record<string, string> = {
  w0: '#c77dff',
  w1: '#e879f9',
  w2: '#f0abfc',
  w3: '#c77dff',
  w4: '#a5b4fc',
  w5: '#d946ef',
  w6: '#e879f9',
  w7: '#a5b4fc',
  w8: '#c77dff',
  w9: '#f0abfc',
  w10: '#c77dff',
  w11: '#e879f9',
  w12: '#c77dff',
};

// ─── Scene sequence ───────────────────────────────────────────────────────────

export const SCENE_SEQUENCE: string[] = [
  'w0',
  'w1',
  'w2',
  'w3',
  'w4',
  'w5',
  'w6',
  'w7',
  'w8',
  'w9',
  'w10',
  'w11',
  'w12',
];

// ─── Progress bar ─────────────────────────────────────────────────────────────

function StoryProgressBar({ scene }: { scene: string }) {
  const currentIdx = SCENE_SEQUENCE.indexOf(scene);
  const accentColor = ACCENT_MAP[String(scene)] ?? '#c77dff';
  return (
    <div
      role="progressbar"
      aria-label="Slide"
      aria-valuemin={1}
      aria-valuemax={SCENE_SEQUENCE.length}
      aria-valuenow={currentIdx + 1}
      aria-valuetext={`Slide ${currentIdx + 1} di ${SCENE_SEQUENCE.length}`}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        display: 'flex',
        gap: '3px',
        padding: '12px 16px 0',
      }}
    >
      {SCENE_SEQUENCE.map((_, i) => {
        const state = i < currentIdx ? 'done' : i === currentIdx ? 'active' : 'future';
        return (
          <div
            key={i}
            style={{
              flex: 1,
              height: '2px',
              borderRadius: '1px',
              background:
                state === 'done'
                  ? 'rgba(255,255,255,0.7)'
                  : state === 'active'
                    ? accentColor
                    : 'rgba(255,255,255,0.2)',
              transition: 'background 0.3s',
            }}
          />
        );
      })}
    </div>
  );
}

// ─── SceneIntro ───────────────────────────────────────────────────────────────

export function SceneIntro({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.sj-title', { opacity: 0, y: 15, duration: 0.6, delay: 0.1, ease: 'power2.out' });
      gsap.from('.sj-hint', { opacity: 0, duration: 0.6, delay: 0.4, ease: 'power2.out' });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        padding: 'clamp(2rem,5vw,4rem)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '-20%',
          right: '-20%',
          width: '60vw',
          height: '60vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #c77dff0d 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <h1
          className="sj-title"
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(2.8rem,8vw,6rem)',
            color: '#ffffff',
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
            margin: 0,
            textAlign: 'center',
          }}
        >
          Cominciamo dall&apos;inizio.
        </h1>
      </div>
      <div
        className="sj-hint"
        style={{
          position: 'absolute',
          bottom: 'clamp(2rem,5vh,3rem)',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <button
          type="button"
          onClick={onBack}
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 600,
            fontSize: 'clamp(0.8rem,1.5vw,0.95rem)',
            color: '#c4b5fd',
            background: 'transparent',
            border: 'none',
            padding: '0.85rem 1rem',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          ← Indietro
        </button>
        <button
          type="button"
          onClick={onNext}
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 700,
            fontSize: 'clamp(0.8rem,1.5vw,0.95rem)',
            letterSpacing: '0.04em',
            color: '#fff',
            background: 'transparent',
            border: '1px solid rgba(255,255,255,0.35)',
            padding: '0.85rem 2.5rem',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          Apri l&apos;album →
        </button>
      </div>
    </div>
  );
}

// ─── WrappedPage0 — Totale messaggi ──────────────────────────────────────────

function WrappedPage0() {
  const containerRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w0-chip', { opacity: 0, y: -20, duration: 0.4 });
      const counter = { val: 0 };
      gsap.to(counter, {
        val: WRAPPED.totalMsgs,
        duration: 1.8,
        ease: 'power2.out',
        delay: 0.3,
        onUpdate() {
          if (numRef.current) numRef.current.textContent = fmt(Math.round(counter.val));
        },
      });
      gsap.from('.w0-sub', { opacity: 0, duration: 0.5, delay: 1.6 });
      gsap.from('.w0-stat', { opacity: 0, y: 20, duration: 0.4, delay: 2.0 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '-15%',
          right: '-15%',
          width: '55vw',
          height: '55vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #c77dff22 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="w0-chip"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
          marginBottom: 'clamp(1rem,3vh,1.5rem)',
        }}
      >
        CHAT WRAPPED • SET 2021 → DIC 2026
      </div>

      <span className="sr-only">{fmt(WRAPPED.totalMsgs)}</span>
      <div
        ref={numRef}
        aria-hidden
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(5rem,18vw,10rem)',
          color: '#ffffff',
          lineHeight: 1,
          letterSpacing: '-0.03em',
        }}
      >
        0
      </div>

      <div
        className="w0-sub"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(1rem,2.5vw,1.4rem)',
          color: '#e879f9',
          marginTop: '0.5rem',
          textAlign: 'center',
        }}
      >
        messaggi. 5 anni. 2 persone.
      </div>

      <div
        className="w0-stat"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.75rem,1.5vw,0.95rem)',
          color: 'rgba(255,255,255,0.6)',
          marginTop: 'clamp(1rem,2.5vh,1.5rem)',
        }}
      >
        ~{WRAPPED.avgPerDay} messaggi al giorno di media
      </div>
    </div>
  );
}

// ─── WrappedPage1 — Chi parla di più ─────────────────────────────────────────

function WrappedPage1() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w1-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w1-row', {
        opacity: 0,
        y: 30,
        duration: 0.5,
        stagger: 0.15,
        ease: 'power3.out',
        delay: 0.2,
      });
      gsap.from('.w1-bar-fill', {
        scaleX: 0,
        duration: 0.8,
        stagger: 0.15,
        delay: 0.5,
        transformOrigin: 'left center',
        ease: 'power2.out',
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: CONTROLS_ROW,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '-15%',
          left: '-10%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #e879f914 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-15%',
          right: '-10%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #a5b4fc14 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="w1-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
          textAlign: 'center',
          padding: 'clamp(2rem,5vh,3rem) 1rem clamp(1rem,3vh,2rem)',
        }}
      >
        CHI HA PIÙ COSE DA DIRE?
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '0 clamp(1.5rem,5vw,3rem)',
          gap: 'clamp(1.5rem,4vh,2.5rem)',
          // A narrower column keeps each count next to its name on wide screens.
          width: '100%',
          maxWidth: '56rem',
          margin: '0 auto',
        }}
      >
        <div className="w1-row">
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '1.5rem',
              marginBottom: '0.5rem',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 900,
                fontSize: 'clamp(2.5rem,8vw,6.5rem)',
                color: '#e879f9',
                lineHeight: 1,
                letterSpacing: '-0.03em',
                minWidth: '3ch',
              }}
            >
              60%
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-public-sans)',
                  fontWeight: 700,
                  fontSize: 'clamp(1rem,2.5vw,1.75rem)',
                  color: '#fff',
                }}
              >
                Domenico
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-public-sans)',
                  fontSize: 'clamp(0.75rem,1.5vw,1.05rem)',
                  color: 'rgba(255,255,255,0.6)',
                }}
              >
                76.771 msg
              </div>
            </div>
          </div>
          <div
            style={{
              height: '6px',
              background: 'rgba(255,255,255,0.1)',
              borderRadius: '999px',
              overflow: 'hidden',
            }}
          >
            <div
              className="w1-bar-fill"
              style={{
                height: '100%',
                width: `${WRAPPED.domenicoPct}%`,
                background: '#e879f9',
                borderRadius: '999px',
              }}
            />
          </div>
        </div>

        <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)' }} />

        <div className="w1-row">
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '1.5rem',
              marginBottom: '0.5rem',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 900,
                fontSize: 'clamp(2.5rem,8vw,6.5rem)',
                color: '#a5b4fc',
                lineHeight: 1,
                letterSpacing: '-0.03em',
                minWidth: '3ch',
              }}
            >
              40%
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-public-sans)',
                  fontWeight: 700,
                  fontSize: 'clamp(1rem,2.5vw,1.75rem)',
                  color: '#fff',
                }}
              >
                Annalisa
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-public-sans)',
                  fontSize: 'clamp(0.75rem,1.5vw,1.05rem)',
                  color: 'rgba(255,255,255,0.6)',
                }}
              >
                50.911 msg
              </div>
            </div>
          </div>
          <div
            style={{
              height: '6px',
              background: 'rgba(255,255,255,0.1)',
              borderRadius: '999px',
              overflow: 'hidden',
            }}
          >
            <div
              className="w1-bar-fill"
              style={{
                height: '100%',
                width: `${WRAPPED.annalisaPct}%`,
                background: '#a5b4fc',
                borderRadius: '999px',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── WrappedPage2 — 24 ore interattive ───────────────────────────────────────

const W2 = 480,
  H2 = 200,
  CY2 = 100,
  AMP2 = 85;

function WrappedPage2() {
  const containerRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<SVGSVGElement>(null);
  const [selectedHour, setSelectedHour] = useState(0);

  const topPath = catmullRomArea(HOURLY, HOURLY_MAX, W2, CY2, AMP2, false);
  const reflPath = catmullRomArea(HOURLY, HOURLY_MAX, W2, CY2, AMP2, true);
  const stops = HOURLY.map((v, i) => ({
    offset: `${((i / (HOURLY.length - 1)) * 100).toFixed(1)}%`,
    color: heatColor(v / HOURLY_MAX),
  }));
  const selX = (selectedHour / (HOURLY.length - 1)) * W2;
  const selY = CY2 - (HOURLY[selectedHour] / HOURLY_MAX) * AMP2;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const idx = Math.round(((e.clientX - rect.left) / rect.width) * (HOURLY.length - 1));
    setSelectedHour(Math.max(0, Math.min(HOURLY.length - 1, idx)));
  };

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w2-top', { opacity: 0, y: -20, duration: 0.5 });
      gsap.from(waveRef.current, {
        scaleY: 0,
        duration: 0.9,
        ease: 'power2.out',
        delay: 0.3,
        transformOrigin: 'center center',
      });
      gsap.from('.w2-bottom', { opacity: 0, y: 10, duration: 0.4, delay: 1.0 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        padding: SLIDE_PAD,
      }}
    >
      <div
        className="w2-top"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 'clamp(0.75rem,2vh,1.5rem)',
          flexShrink: 0,
        }}
      >
        <div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1.6rem,5vw,3rem)',
              color: '#fff',
              lineHeight: 1.1,
            }}
          >
            {HOURLY_LABELS[selectedHour]}
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,1.5vw,0.95rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.25rem',
            }}
          >
            {fmt(HOURLY[selectedHour])} messaggi
          </div>
        </div>
        <div
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 700,
            fontSize: 'clamp(0.75rem,1vw,0.85rem)',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.6)',
            textAlign: 'right',
            lineHeight: 1.5,
          }}
        >
          RITMO
          <br />
          NOTTURNO
        </div>
      </div>

      <svg
        ref={waveRef}
        viewBox={`0 0 ${W2} ${H2}`}
        preserveAspectRatio="none"
        width="100%"
        style={{ flex: 1, minHeight: 0, display: 'block', cursor: 'crosshair' }}
        onClick={handleSvgClick}
        onMouseMove={handleSvgClick}
        tabIndex={0}
        role="slider"
        aria-label="Messaggi per ora del giorno"
        aria-valuemin={0}
        aria-valuemax={HOURLY.length - 1}
        aria-valuenow={selectedHour}
        aria-valuetext={`${HOURLY_LABELS[selectedHour]}: ${fmt(HOURLY[selectedHour])} messaggi`}
        onKeyDown={(e) => stepChart(e, setSelectedHour, HOURLY.length - 1)}
      >
        <defs>
          <linearGradient id="w2-heat" gradientUnits="userSpaceOnUse" x1="0" x2={W2} y1="0" y2="0">
            {stops.map((s) => (
              <stop key={s.offset} offset={s.offset} stopColor={s.color} />
            ))}
          </linearGradient>
          <filter id="w2-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        {/* reflection */}
        <path d={reflPath} fill="url(#w2-heat)" opacity={0.18} filter="url(#w2-blur)" />
        {/* top area */}
        <path d={topPath} fill="url(#w2-heat)" opacity={0.9} />
        {/* glow stroke on top edge */}
        <path
          d={topPath.split('Z')[0]}
          fill="none"
          stroke="url(#w2-heat)"
          strokeWidth={1.5}
          opacity={0.6}
        />
        {/* center line */}
        <line x1="0" y1={CY2} x2={W2} y2={CY2} stroke="rgba(255,255,255,0.1)" strokeWidth={0.5} />
        {/* selected indicator */}
        <line
          x1={selX}
          y1={0}
          x2={selX}
          y2={H2}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth={0.5}
          strokeDasharray="3 3"
        />
        <circle cx={selX} cy={selY} r={3} fill="white" opacity={0.9} />
      </svg>

      <div
        className="w2-bottom"
        style={{
          marginTop: 'clamp(0.5rem,1.5vh,1rem)',
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.7rem,1.4vw,0.9rem)',
          color: 'rgba(255,255,255,0.6)',
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <span>Nottambuli di professione</span>
        <span style={CHART_HINT}>Passa sul grafico per vedere ogni ora</span>
      </div>
    </div>
  );
}

// ─── WrappedPage3 — Il giorno di tutti i record ───────────────────────────────

function WrappedPage3() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w3-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w3-date', { opacity: 0, y: 30, duration: 0.5, delay: 0.2, ease: 'power3.out' });
      gsap.from('.w3-stat', { opacity: 0, duration: 0.4, delay: 0.4 });
      gsap.from('.w3-bubble1', { opacity: 0, x: -40, duration: 0.5, delay: 0.6 });
      gsap.from('.w3-bubble2', { opacity: 0, x: 40, duration: 0.5, delay: 0.8 });
      gsap.from('.w3-chip', {
        opacity: 0,
        scale: 0.8,
        duration: 0.4,
        delay: 1.0,
        ease: 'back.out(1.4)',
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
        gap: 'clamp(0.5rem,1.5vh,1rem)',
      }}
    >
      <div
        className="w3-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
        }}
      >
        IL GIORNO DI TUTTI I RECORD
      </div>

      <div className="w3-date" style={{ textAlign: 'center', lineHeight: 1 }}>
        <div
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(3.5rem,13vw,7.5rem)',
            color: '#ffffff',
            letterSpacing: '-0.03em',
          }}
        >
          20 GIU
        </div>
        <div
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(2rem,8vw,5rem)',
            color: 'rgba(255,255,255,0.6)',
            letterSpacing: '-0.02em',
          }}
        >
          2024
        </div>
      </div>

      <div
        className="w3-stat"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 700,
          fontSize: 'clamp(0.85rem,1.8vw,1.1rem)',
          color: '#e879f9',
        }}
      >
        {fmt(WRAPPED.peakCount)} messaggi in un solo giorno
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '400px',
          height: 'clamp(80px,20vh,120px)',
        }}
      >
        <div
          className="w3-bubble1"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            maxWidth: '70%',
            background: '#a5b4fc11',
            border: '1px solid #a5b4fc33',
            borderRadius: '12px 12px 12px 4px',
            padding: '0.6rem 0.9rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,1.5vw,0.9rem)',
              color: '#a5b4fc',
            }}
          >
            madonna stai ancora sveglio
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: '0.75rem',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.2rem',
            }}
          >
            23:47
          </div>
        </div>

        <div
          className="w3-bubble2"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            maxWidth: '50%',
            background: '#e879f911',
            border: '1px solid #e879f933',
            borderRadius: '12px 12px 4px 12px',
            padding: '0.6rem 0.9rem',
            textAlign: 'right',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1rem,2vw,1.3rem)',
              color: '#e879f9',
            }}
          >
            SEMPRE
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: '0.75rem',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.2rem',
            }}
          >
            23:47
          </div>
        </div>
      </div>

      <div
        className="w3-chip"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.9rem)',
          color: '#c77dff',
          border: '1px solid #c77dff44',
          borderRadius: '999px',
          padding: '0.4rem 1rem',
        }}
      >
        10 TESTI IN 5 MINUTI
      </div>
    </div>
  );
}

// ─── WrappedPage4 — Nottambuli ────────────────────────────────────────────────

function WrappedPage4() {
  const containerRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w4-label', { opacity: 0, y: -20, duration: 0.4 });
      const counter = { val: 0 };
      gsap.to(counter, {
        val: WRAPPED.nightMsgs,
        duration: 1.6,
        ease: 'power2.out',
        delay: 0.3,
        onUpdate() {
          if (numRef.current) numRef.current.textContent = fmt(Math.round(counter.val));
        },
      });
      gsap.from('.w4-sub', { opacity: 0, duration: 0.5, delay: 1.2 });
      gsap.from('.w4-stat', { opacity: 0, y: 20, duration: 0.4, delay: 1.5 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#030612',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
        gap: 'clamp(0.5rem,1.5vh,1rem)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          right: '8%',
          top: '50%',
          transform: 'translateY(-50%)',
          opacity: 0.12,
          pointerEvents: 'none',
          lineHeight: 0,
          color: '#a5b4fc',
        }}
        aria-hidden
      >
        <Moon weight="fill" style={{ width: 'clamp(4rem,12vw,7rem)', height: 'auto' }} />
      </div>

      <div
        className="w4-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
        }}
      >
        NOTTI FONDE
      </div>

      <span className="sr-only">{fmt(WRAPPED.nightMsgs)}</span>
      <div
        ref={numRef}
        aria-hidden
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(4.5rem,15vw,8.5rem)',
          color: '#a5b4fc',
          lineHeight: 1,
          letterSpacing: '-0.03em',
          textShadow: '0 0 40px #a5b4fc55',
        }}
      >
        0
      </div>

      <div
        className="w4-sub"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(0.9rem,2vw,1.2rem)',
          color: '#ffffff',
        }}
      >
        messaggi inviati dopo mezzanotte
      </div>

      <div
        className="w4-stat"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.75rem,1.5vw,0.95rem)',
          color: 'rgba(255,255,255,0.6)',
          textAlign: 'center',
          maxWidth: '400px',
        }}
      >
        Il 19,2% di tutti i nostri messaggi era nel silenzio della notte.
      </div>
    </div>
  );
}

// ─── WrappedPage5 — Media e sticker ──────────────────────────────────────────

function WrappedPage5() {
  const containerRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w5-label', { opacity: 0, y: -20, duration: 0.4 });
      const counter = { val: 0 };
      gsap.to(counter, {
        val: WRAPPED.media,
        duration: 1.6,
        ease: 'power2.out',
        delay: 0.3,
        onUpdate() {
          if (numRef.current) numRef.current.textContent = fmt(Math.round(counter.val));
        },
      });
      gsap.from('.w5-sub', { opacity: 0, duration: 0.5, delay: 1.2 });
      gsap.from('.w5-stat', { opacity: 0, y: 20, duration: 0.4, delay: 1.5 });
      gsap.from('.w5-emoji', { opacity: 0, stagger: 0.1, duration: 0.3, delay: 0.5 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
        gap: 'clamp(0.5rem,1.5vh,1rem)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          bottom: '-10%',
          left: '-10%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #d946ef22 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="w5-emoji"
        style={{
          position: 'absolute',
          top: '10%',
          left: '8%',
          fontSize: 'clamp(1.5rem,3vw,2.5rem)',
          opacity: 0.08,
          pointerEvents: 'none',
        }}
        aria-hidden
      >
        <Camera size="1em" weight="fill" color="#ffffff" />
      </div>
      <div
        className="w5-emoji"
        style={{
          position: 'absolute',
          top: '15%',
          right: '10%',
          fontSize: 'clamp(1.5rem,3vw,2.5rem)',
          opacity: 0.08,
          pointerEvents: 'none',
        }}
        aria-hidden
      >
        <VideoCamera size="1em" weight="fill" color="#ffffff" />
      </div>
      <div
        className="w5-emoji"
        style={{
          position: 'absolute',
          top: '60%',
          left: '5%',
          fontSize: 'clamp(1.5rem,3vw,2.5rem)',
          opacity: 0.08,
          pointerEvents: 'none',
        }}
        aria-hidden
      >
        <ImageSquare size="1em" weight="fill" color="#ffffff" />
      </div>
      <div
        className="w5-emoji"
        style={{
          position: 'absolute',
          bottom: '20%',
          right: '8%',
          fontSize: 'clamp(1.5rem,3vw,2.5rem)',
          opacity: 0.08,
          pointerEvents: 'none',
        }}
        aria-hidden
      >
        <Smiley size="1em" weight="fill" color="#ffffff" />
      </div>
      <div
        className="w5-emoji"
        style={{
          position: 'absolute',
          bottom: '10%',
          left: '20%',
          fontSize: 'clamp(1.5rem,3vw,2.5rem)',
          opacity: 0.08,
          pointerEvents: 'none',
        }}
        aria-hidden
      >
        <MusicNote size="1em" weight="fill" color="#ffffff" />
      </div>
      <div
        className="w5-emoji"
        style={{
          position: 'absolute',
          top: '40%',
          right: '5%',
          fontSize: 'clamp(1.5rem,3vw,2.5rem)',
          opacity: 0.08,
          pointerEvents: 'none',
        }}
        aria-hidden
      >
        <FilmStrip size="1em" weight="fill" color="#ffffff" />
      </div>

      <div
        className="w5-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
        }}
      >
        FOTO, VIDEO E STICKER
      </div>

      <span className="sr-only">{fmt(WRAPPED.media)}</span>
      <div
        ref={numRef}
        aria-hidden
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(4.5rem,15vw,8.5rem)',
          color: '#d946ef',
          lineHeight: 1,
          letterSpacing: '-0.03em',
        }}
      >
        0
      </div>

      <div
        className="w5-sub"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(0.9rem,2vw,1.2rem)',
          color: '#ffffff',
        }}
      >
        media condivisi
      </div>

      <div
        className="w5-stat"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.75rem,1.5vw,0.95rem)',
          color: 'rgba(255,255,255,0.6)',
          textAlign: 'center',
          maxWidth: '400px',
        }}
      >
        1 messaggio su 9 era un&apos;immagine o un video.
      </div>
    </div>
  );
}

// ─── WrappedPage6 — Le vostre parole ─────────────────────────────────────────

function WrappedPage6() {
  const containerRef = useRef<HTMLDivElement>(null);
  // "Indovina" means she gets to guess: the words wait for her click.
  const revealRef = useRef<gsap.core.Tween | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w6-label', { opacity: 0, y: -20, duration: 0.4 });
      // Ask first, then reveal from the least used word: the answer (the biggest) lands last.
      gsap.from('.w6-hint', { opacity: 0, duration: 0.4, delay: 0.3 });
      revealRef.current = gsap.from('.w6-word', {
        scale: 0.6,
        opacity: 0,
        stagger: { each: 0.35, from: 'end' },
        duration: 0.5,
        ease: 'power3.out',
        paused: true,
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#060010',
        display: 'flex',
        flexDirection: 'column',
        padding: SLIDE_PAD,
      }}
    >
      <div
        className="w6-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
          marginBottom: 'clamp(0.5rem,1.5vh,1rem)',
        }}
      >
        LE NOSTRE PAROLE
      </div>

      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <div
          className="w6-word"
          style={{
            position: 'absolute',
            top: '35%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(2.5rem,8vw,4.5rem)',
            color: '#e879f9',
            textAlign: 'center',
          }}
        >
          cazzo
          <div
            style={{
              fontSize: 'clamp(0.75rem,1.1vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.1rem',
            }}
          >
            ×{fmt(WRAPPED.cazzo)}
          </div>
        </div>

        <div
          className="w6-word"
          style={{
            position: 'absolute',
            top: '15%',
            left: '3%',
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(1.8rem,6vw,3.2rem)',
            color: '#c77dff',
          }}
        >
          vabbè
          <div
            style={{
              fontSize: 'clamp(0.75rem,1vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.1rem',
            }}
          >
            ×{fmt(WRAPPED.vabbia)}
          </div>
        </div>

        <div
          className="w6-word"
          style={{
            position: 'absolute',
            top: '10%',
            right: '8%',
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(1.5rem,5vw,2.8rem)',
            color: '#a5b4fc',
          }}
        >
          bro
          <div
            style={{
              fontSize: 'clamp(0.75rem,1vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.1rem',
            }}
          >
            ×{fmt(WRAPPED.bro)}
          </div>
        </div>

        <div
          className="w6-word"
          style={{
            position: 'absolute',
            top: '55%',
            right: '5%',
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(1.2rem,4vw,2.2rem)',
            color: '#f0abfc',
          }}
        >
          puahaha
          <div
            style={{
              fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.1rem',
            }}
          >
            ×{fmt(WRAPPED.puahaha)}
          </div>
        </div>

        <div
          className="w6-word"
          style={{
            position: 'absolute',
            bottom: '8%',
            left: '50%',
            transform: 'translateX(-50%)',
            fontSize: 'clamp(2rem,7vw,3.5rem)',
            textAlign: 'center',
          }}
        >
          💀
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,1vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.1rem',
            }}
          >
            ×{fmt(WRAPPED.skull)}
          </div>
        </div>
      </div>

      <div
        className="w6-hint"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.7rem,1.4vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
          textAlign: 'center',
          paddingBottom: '0.5rem',
        }}
      >
        La parola più usata? Indovina.
        {!revealed && (
          <button
            type="button"
            onClick={() => {
              setRevealed(true);
              revealRef.current?.play();
            }}
            style={{
              marginLeft: '0.75rem',
              height: 32,
              padding: '0 0.875rem',
              borderRadius: 999,
              border: '1px solid rgba(167, 139, 250, 0.55)',
              background: 'rgba(124, 58, 237, 0.25)',
              color: '#ede9fe',
              fontFamily: 'var(--font-public-sans)',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Scopri
          </button>
        )}
      </div>
    </div>
  );
}

// ─── WrappedPage7 — Archetipi ─────────────────────────────────────────────────

function WrappedPage7() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w7-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w7-left', { opacity: 0, x: -50, duration: 0.5, ease: 'power3.out', delay: 0.2 });
      gsap.from('.w7-right', { opacity: 0, x: 50, duration: 0.5, ease: 'power3.out', delay: 0.35 });
      gsap.from('.w7-chip', {
        scale: 0.8,
        opacity: 0,
        duration: 0.3,
        stagger: 0.08,
        delay: 0.6,
        ease: 'back.out(1.4)',
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const leftTraits = [
    'Spiega tutto.',
    'Sbaglia a scrivere.',
    'Manda sticker a caso.',
    'Scrive tutto in MAIUSCOLO.',
    'Suona il pianoforte la notte.',
  ];
  const rightTraits = [
    '1.294 PUAHAHA.',
    '127 anime visti.',
    'Risponde con una parola.',
    'Poi ride.',
    '1.045 skull emoji.',
  ];

  const chipStyle = (color: string): React.CSSProperties => ({
    fontFamily: 'var(--font-public-sans)',
    fontSize: 'clamp(0.75rem,1vw,0.85rem)',
    fontWeight: 600,
    letterSpacing: '0.08em',
    color,
    border: `1px solid ${color}55`,
    borderRadius: '999px',
    padding: '0.3rem 0.7rem',
    whiteSpace: 'nowrap',
    display: 'inline-block',
  });

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: CONTROLS_ROW,
      }}
    >
      <div
        className="w7-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
          textAlign: 'center',
          padding: 'clamp(1.5rem,4vh,2.5rem) 1rem clamp(1rem,2vh,1.5rem)',
        }}
      >
        I NOSTRI PROFILI
      </div>

      <div
        style={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          // Cards hug their content instead of stretching into mostly empty panels.
          alignItems: 'center',
          padding: '0 clamp(1rem,3vw,2rem) clamp(1rem,3vh,2rem)',
          gap: 'clamp(0.75rem,2vw,1.5rem)',
        }}
      >
        <div
          className="w7-left"
          style={{
            flex: 1,
            background: 'linear-gradient(135deg, #1a0028 0%, #0a0014 60%, #09090f 100%)',
            border: '1px solid #e879f922',
            borderRadius: '12px',
            padding: 'clamp(1rem,3vw,1.75rem)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 700,
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
              fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
              color: '#e879f9',
              border: '1px solid #e879f944',
              borderRadius: '999px',
              padding: '0.25rem 0.75rem',
              alignSelf: 'flex-start',
            }}
          >
            IL VERBOSO
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1.4rem,4vw,2.2rem)',
              color: '#fff',
              letterSpacing: '-0.02em',
            }}
          >
            Domenico
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(2rem,6vw,3.5rem)',
              color: '#e879f9',
              lineHeight: 1,
              letterSpacing: '-0.03em',
            }}
          >
            60%
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              letterSpacing: '0.1em',
              marginBottom: '0.25rem',
            }}
          >
            dei messaggi
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '1rem' }}>
            {leftTraits.map((t, i) => (
              <span key={i} className="w7-chip" style={chipStyle('#e879f9')}>
                {t}
              </span>
            ))}
          </div>
        </div>

        <div
          className="w7-right"
          style={{
            flex: 1,
            background: 'linear-gradient(135deg, #1a0533 0%, #0d0318 60%, #09090f 100%)',
            border: '1px solid #a5b4fc22',
            borderRadius: '12px',
            padding: 'clamp(1rem,3vw,1.75rem)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 700,
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
              fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
              color: '#a5b4fc',
              border: '1px solid #a5b4fc44',
              borderRadius: '999px',
              padding: '0.25rem 0.75rem',
              alignSelf: 'flex-start',
            }}
          >
            IL GENERALE
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1.4rem,4vw,2.2rem)',
              color: '#fff',
              letterSpacing: '-0.02em',
            }}
          >
            Annalisa
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(2rem,6vw,3.5rem)',
              color: '#a5b4fc',
              lineHeight: 1,
              letterSpacing: '-0.03em',
            }}
          >
            40%
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              letterSpacing: '0.1em',
              marginBottom: '0.25rem',
            }}
          >
            dei messaggi (che valgono il doppio)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '1rem' }}>
            {rightTraits.map((t, i) => (
              <span key={i} className="w7-chip" style={chipStyle('#a5b4fc')}>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── WrappedPage8 — Finale ────────────────────────────────────────────────────

function WrappedPage8() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w8-star', { opacity: 0, stagger: 0.15, duration: 0.4 });
      gsap.from('.w8-punch', {
        scale: 0.9,
        opacity: 0,
        duration: 0.6,
        delay: 0.4,
        ease: 'power2.out',
      });
      gsap.from('.w8-sub', { opacity: 0, duration: 0.5, delay: 0.9 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: 'radial-gradient(ellipse at center, #1a0533 0%, #000 70%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
        gap: 'clamp(0.75rem,2vh,1.5rem)',
      }}
    >
      <div
        className="w8-star"
        style={{
          position: 'absolute',
          top: '8%',
          left: '10%',
          color: '#fff',
          opacity: 0.4,
          fontSize: '1.5rem',
          pointerEvents: 'none',
        }}
      >
        ✦
      </div>
      <div
        className="w8-star"
        style={{
          position: 'absolute',
          top: '20%',
          right: '15%',
          color: '#fff',
          opacity: 0.2,
          fontSize: '0.9rem',
          pointerEvents: 'none',
        }}
      >
        ✦
      </div>
      <div
        className="w8-star"
        style={{
          position: 'absolute',
          top: '65%',
          left: '7%',
          color: '#fff',
          opacity: 0.3,
          fontSize: '1.1rem',
          pointerEvents: 'none',
        }}
      >
        ✦
      </div>
      <div
        className="w8-star"
        style={{
          position: 'absolute',
          bottom: '25%',
          right: '10%',
          color: '#fff',
          opacity: 0.25,
          fontSize: '1.3rem',
          pointerEvents: 'none',
        }}
      >
        ✦
      </div>
      <div
        className="w8-star"
        style={{
          position: 'absolute',
          top: '45%',
          right: '5%',
          color: '#fff',
          opacity: 0.15,
          fontSize: '0.75rem',
          pointerEvents: 'none',
        }}
      >
        ✦
      </div>
      <div
        className="w8-star"
        style={{
          position: 'absolute',
          bottom: '15%',
          left: '20%',
          color: '#fff',
          opacity: 0.2,
          fontSize: '0.8rem',
          pointerEvents: 'none',
        }}
      >
        ✦
      </div>

      <div
        className="w8-punch"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontStyle: 'italic',
          fontSize: 'clamp(1.1rem,3vw,1.8rem)',
          color: '#ffffff',
          textAlign: 'center',
          maxWidth: '80%',
          lineHeight: 1.6,
        }}
      >
        &ldquo;60% delle parole: mie.
        <br />
        100% della roba importante: tua.&rdquo;
      </div>

      <div
        className="w8-sub"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(0.75rem,1.5vw,1rem)',
          color: '#e879f9',
          letterSpacing: '0.12em',
          textAlign: 'center',
        }}
      >
        5 anni. 127.682 messaggi. 1 storia.
      </div>
    </div>
  );
}

// ─── WrappedPage9 — Concentrazione mensile ────────────────────────────────────

const W9 = 480,
  H9 = 200,
  CY9 = 100,
  AMP9 = 85;

function WrappedPage9() {
  const containerRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<SVGSVGElement>(null);
  const [selectedMonth, setSelectedMonth] = useState(5);

  const topPath = catmullRomArea(MONTHLY, MONTHLY_MAX, W9, CY9, AMP9, false);
  const reflPath = catmullRomArea(MONTHLY, MONTHLY_MAX, W9, CY9, AMP9, true);
  const stops = MONTHLY.map((v, i) => ({
    offset: `${((i / (MONTHLY.length - 1)) * 100).toFixed(1)}%`,
    color: heatColor(v / MONTHLY_MAX),
  }));
  const selX = (selectedMonth / (MONTHLY.length - 1)) * W9;
  const selY = CY9 - (MONTHLY[selectedMonth] / MONTHLY_MAX) * AMP9;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const idx = Math.round(((e.clientX - rect.left) / rect.width) * (MONTHLY.length - 1));
    setSelectedMonth(Math.max(0, Math.min(MONTHLY.length - 1, idx)));
  };

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w9-top', { opacity: 0, y: -20, duration: 0.5 });
      gsap.from(waveRef.current, {
        scaleY: 0,
        duration: 0.9,
        ease: 'power2.out',
        delay: 0.3,
        transformOrigin: 'center center',
      });
      gsap.from('.w9-bottom', { opacity: 0, y: 10, duration: 0.4, delay: 1.0 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        padding: SLIDE_PAD,
      }}
    >
      <div
        className="w9-top"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 'clamp(0.75rem,2vh,1.5rem)',
          flexShrink: 0,
        }}
      >
        <div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1.6rem,5vw,3rem)',
              color: '#fff',
              lineHeight: 1.1,
            }}
          >
            {MONTHLY_LABELS[selectedMonth]}
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,1.5vw,0.95rem)',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.25rem',
            }}
          >
            {fmt(MONTHLY[selectedMonth])} messaggi
          </div>
        </div>
        <div
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 700,
            fontSize: 'clamp(0.75rem,1vw,0.85rem)',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.6)',
            textAlign: 'right',
            lineHeight: 1.5,
          }}
        >
          RITMO
          <br />
          MENSILE
        </div>
      </div>

      <svg
        ref={waveRef}
        viewBox={`0 0 ${W9} ${H9}`}
        preserveAspectRatio="none"
        width="100%"
        style={{ flex: 1, minHeight: 0, display: 'block', cursor: 'crosshair' }}
        onClick={handleSvgClick}
        onMouseMove={handleSvgClick}
        tabIndex={0}
        role="slider"
        aria-label="Messaggi per mese"
        aria-valuemin={0}
        aria-valuemax={MONTHLY.length - 1}
        aria-valuenow={selectedMonth}
        aria-valuetext={`${MONTHLY_LABELS[selectedMonth]}: ${fmt(MONTHLY[selectedMonth])} messaggi`}
        onKeyDown={(e) => stepChart(e, setSelectedMonth, MONTHLY.length - 1)}
      >
        <defs>
          <linearGradient id="w9-heat" gradientUnits="userSpaceOnUse" x1="0" x2={W9} y1="0" y2="0">
            {stops.map((s) => (
              <stop key={s.offset} offset={s.offset} stopColor={s.color} />
            ))}
          </linearGradient>
          <filter id="w9-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        {/* reflection */}
        <path d={reflPath} fill="url(#w9-heat)" opacity={0.18} filter="url(#w9-blur)" />
        {/* top area */}
        <path d={topPath} fill="url(#w9-heat)" opacity={0.9} />
        {/* glow stroke on top edge */}
        <path
          d={topPath.split('Z')[0]}
          fill="none"
          stroke="url(#w9-heat)"
          strokeWidth={1.5}
          opacity={0.6}
        />
        {/* center line */}
        <line x1="0" y1={CY9} x2={W9} y2={CY9} stroke="rgba(255,255,255,0.1)" strokeWidth={0.5} />
        {/* selected indicator */}
        <line
          x1={selX}
          y1={0}
          x2={selX}
          y2={H9}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth={0.5}
          strokeDasharray="3 3"
        />
        <circle cx={selX} cy={selY} r={4} fill="white" opacity={0.9} />
        {/* month label below the dot */}
        <text
          x={selX}
          y={CY9 + 14}
          textAnchor="middle"
          fill="rgba(255,255,255,0.75)"
          fontSize={12}
          fontFamily="var(--font-public-sans)"
        >
          {MONTHLY_LABELS[selectedMonth]}
        </text>
      </svg>

      <div
        className="w9-bottom"
        style={{
          marginTop: 'clamp(0.5rem,1.5vh,1rem)',
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.75rem,1.4vw,0.9rem)',
          color: 'rgba(255,255,255,0.6)',
          flexShrink: 0,
          display: 'flex',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <span>D&apos;estate scriviamo di più: giugno è il nostro mese.</span>
        <span style={CHART_HINT}>Passa sul grafico per vedere ogni mese</span>
      </div>
    </div>
  );
}

// ─── WrappedPage10 — Concentrazione annuale ───────────────────────────────────

function WrappedPage10() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedYear, setSelectedYear] = useState(2); // 2023 — peak year

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w10-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w10-bar', {
        scaleY: 0,
        stagger: 0.1,
        duration: 0.5,
        ease: 'power2.out',
        delay: 0.3,
        transformOrigin: 'bottom center',
      });
      gsap.from('.w10-barstat', { opacity: 0, y: 10, duration: 0.4, delay: 1.0 });
      gsap.from('.w10-note', { opacity: 0, duration: 0.4, delay: 1.3 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#060616',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
        gap: 'clamp(0.5rem,1.5vh,0.75rem)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '-15%',
          right: '-15%',
          width: '55vw',
          height: '55vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #c77dff15 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="w10-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
        }}
      >
        ANNO PER ANNO
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          height: 'clamp(160px,42vh,420px)',
          width: '100%',
          maxWidth: 'min(60vw, 900px)',
          gap: 'clamp(8px,1.5vw,20px)',
          padding: '0 1rem',
        }}
      >
        {YEARLY.map((v, i) => {
          const h = Math.round((v / YEARLY_MAX) * 100);
          const isSelected = i === selectedYear;
          return (
            <button
              type="button"
              key={i}
              className="w10-bar"
              aria-label={`Anno ${YEARLY_LABELS[i]}`}
              aria-pressed={isSelected}
              onClick={() => setSelectedYear(i)}
              onMouseEnter={() => setSelectedYear(i)}
              style={{
                border: 'none',
                padding: 0,
                flex: 1,
                height: `${h}%`,
                background: isSelected
                  ? 'linear-gradient(to top, #c77dff, #e879f9)'
                  : 'linear-gradient(to top, #c77dff44, #e879f944)',
                borderRadius: '2px 2px 0 0',
                cursor: 'pointer',
                outline: isSelected ? '1px solid rgba(255,255,255,0.7)' : undefined,
                boxShadow: isSelected ? '0 0 12px #c77dff55' : 'none',
                transition: 'background 0.2s, outline 0.15s, box-shadow 0.15s',
              }}
            />
          );
        })}
      </div>

      <div
        style={{
          display: 'flex',
          width: '100%',
          maxWidth: 'min(60vw, 900px)',
          gap: 'clamp(8px,1.5vw,20px)',
          padding: '0 1rem',
        }}
      >
        {YEARLY_LABELS.map((l, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              textAlign: 'center',
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,1vw,0.95rem)',
              color: i === selectedYear ? '#c77dff' : 'rgba(255,255,255,0.35)',
            }}
          >
            {l}
          </div>
        ))}
      </div>

      <div
        className="w10-barstat"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(0.85rem,1.6vw,1.25rem)',
          color: '#c77dff',
          textAlign: 'center',
        }}
      >
        {YEARLY_LABELS[selectedYear]}: {fmt(YEARLY[selectedYear])} messaggi
      </div>

      <div
        className="w10-note"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(0.75rem,1.2vw,0.9rem)',
          color: '#e879f9',
          textAlign: 'center',
          letterSpacing: '0.05em',
        }}
      >
        Il 2023 ha riscritto i record.
      </div>
    </div>
  );
}

// ─── WrappedPage11 — Tempo di risposta ────────────────────────────────────────

function WrappedPage11() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w11-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w11-dom', { opacity: 0, x: -40, duration: 0.5, ease: 'power3.out', delay: 0.2 });
      gsap.from('.w11-ann', { opacity: 0, x: 40, duration: 0.6, ease: 'power3.out', delay: 0.35 });
      gsap.from('.w11-ruler', {
        opacity: 0,
        scaleX: 0,
        duration: 0.7,
        delay: 0.7,
        transformOrigin: 'left center',
        ease: 'power2.out',
      });
      gsap.from('.w11-note', { opacity: 0, duration: 0.4, delay: 1.0 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: CONTROLS_ROW,
      }}
    >
      <div
        style={{
          position: 'absolute',
          bottom: '20%',
          left: '-5%',
          width: '30vw',
          height: '30vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #e879f914 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '10%',
          right: '-10%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #a5b4fc14 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="w11-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
          textAlign: 'center',
          padding: 'clamp(1.5rem,4vh,2.5rem) 1rem clamp(0.5rem,1.5vh,1rem)',
        }}
      >
        QUANTO CI METTIAMO A RISPONDERE?
      </div>

      {/* One centred column: the two times, then their bars right under them. */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          width: '100%',
          maxWidth: '56rem',
          margin: '0 auto',
          padding: '0 clamp(1.5rem,5vw,3rem)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 'clamp(1.5rem,5vw,3rem)',
          }}
        >
          {/* Domenico */}
          <div
            className="w11-dom"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: '0.4rem',
              flex: '0 0 auto',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 900,
                fontSize: 'clamp(3rem,9vw,6rem)',
                color: '#e879f9',
                lineHeight: 1,
                letterSpacing: '-0.02em',
              }}
            >
              {RESPONSE.domenico}
            </div>
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 700,
                fontSize: 'clamp(0.85rem,2vw,1.1rem)',
                color: 'rgba(255,255,255,0.7)',
              }}
            >
              Domenico
            </div>
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
                color: '#e879f9',
                border: '1px solid #e879f944',
                borderRadius: '999px',
                padding: '0.3rem 0.7rem',
              }}
            >
              <Lightning size={14} weight="fill" aria-hidden style={{ verticalAlign: '-2px' }} />{' '}
              ANSIOSO CRONICO
            </div>
          </div>

          {/* Annalisa */}
          <div
            className="w11-ann"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: '0.4rem',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 900,
                fontSize: 'clamp(3rem,9vw,6rem)',
                color: '#a5b4fc',
                lineHeight: 1,
                letterSpacing: '-0.03em',
              }}
            >
              {RESPONSE.annalisa}
            </div>
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 700,
                fontSize: 'clamp(1rem,2.5vw,1.4rem)',
                color: 'rgba(255,255,255,0.7)',
              }}
            >
              Annalisa
            </div>
            <div
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                fontSize: 'clamp(0.75rem,0.9vw,0.85rem)',
                color: '#a5b4fc',
                border: '1px solid #a5b4fc44',
                borderRadius: '999px',
                padding: '0.3rem 0.7rem',
              }}
            >
              <Cloud size={14} weight="fill" aria-hidden style={{ verticalAlign: '-2px' }} />{' '}
              SELETTIVA
            </div>
          </div>
        </div>

        <div style={{ marginTop: 'clamp(1.5rem,4vh,2.5rem)' }}>
          <div className="w11-ruler" style={{ display: 'grid', gap: 6 }} aria-hidden>
            {[
              { sec: RESPONSE.domenicoSec, color: '#e879f9' },
              { sec: RESPONSE.annalisaSec, color: '#a5b4fc' },
            ].map(({ sec, color }) => (
              <div
                key={color}
                style={{
                  height: 6,
                  borderRadius: 3,
                  background: color,
                  width: `${(sec / Math.max(RESPONSE.domenicoSec, RESPONSE.annalisaSec)) * 100}%`,
                }}
              />
            ))}
          </div>
          <div
            className="w11-note"
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontStyle: 'italic',
              fontSize: 'clamp(0.75rem,1.1vw,0.85rem)',
              color: 'rgba(255,255,255,0.6)',
              textAlign: 'center',
              marginTop: '0.25rem',
            }}
          >
            Media delle risposte nella stessa conversazione. Ma{' '}
            {/^(8|11|18)/.test(String(RESPONSE.withinMinutePct)) ? 'l’' : 'il '}
            {RESPONSE.withinMinutePct}% arriva entro un minuto.
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── WrappedPage12 — Legame (Amicizia) ────────────────────────────────────────

function WrappedPage12() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w12-chip', { opacity: 0, duration: 0.4 });
      gsap.from('.w12-row-label', { opacity: 0, stagger: 0.3, duration: 0.4, delay: 0.3 });
      gsap.from('.w12-bar-fill', {
        scaleX: 0,
        stagger: 0.3,
        duration: 1.5,
        ease: 'power3.out',
        delay: 0.5,
        transformOrigin: 'left center',
      });
      gsap.from('.w12-verdict', {
        scale: 0.8,
        opacity: 0,
        duration: 0.8,
        delay: 2.0,
        ease: 'power2.out',
      });
      gsap.from('.w12-ref', { opacity: 0, duration: 0.5, delay: 2.4 });
      gsap.from('.w12-final', { opacity: 0, duration: 0.5, delay: 2.6 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const sternberg = [
    { label: 'COMPLICITÀ', pct: 94, color: '#c77dff' },
    { label: 'PRESENZA', pct: 97, color: '#a5b4fc' },
    { label: 'FEDELTÀ', pct: 99, color: '#f0abfc' },
  ];

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background: 'radial-gradient(ellipse at center, #1a0533 0%, #000 70%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: SLIDE_PAD,
        gap: 'clamp(0.75rem,2vh,1.25rem)',
      }}
    >
      <div
        className="w12-chip"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.85rem)',
          color: 'rgba(255,255,255,0.6)',
        }}
      >
        LEGAME
      </div>

      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          display: 'flex',
          flexDirection: 'column',
          gap: 'clamp(0.75rem,1.5vh,1rem)',
        }}
      >
        {sternberg.map(({ label, pct, color }) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <div
              className="w12-row-label"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontFamily: 'var(--font-public-sans)',
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                fontSize: 'clamp(0.75rem,1vw,0.85rem)',
                color,
              }}
            >
              <span>{label}</span>
              <span>{pct}%</span>
            </div>
            <div
              style={{
                height: '6px',
                borderRadius: '3px',
                background: 'rgba(255,255,255,0.1)',
                overflow: 'hidden',
              }}
            >
              <div
                className="w12-bar-fill"
                style={{
                  height: '100%',
                  width: `${pct}%`,
                  background: color,
                  borderRadius: '3px',
                  boxShadow: `0 0 8px ${color}66`,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div
        className="w12-verdict"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(2.5rem,9vw,5rem)',
          color: '#ffffff',
          lineHeight: 1.05,
          textAlign: 'center',
          letterSpacing: '-0.02em',
          textShadow: '0 0 60px #a5b4fc33',
          marginTop: 'clamp(0.25rem,1vh,0.5rem)',
        }}
      >
        AMICI
        <br />
        PER SEMPRE
      </div>

      <div
        className="w12-ref"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontStyle: 'italic',
          fontSize: 'clamp(0.75rem,1.1vw,0.85rem)',
          color: 'rgba(165,180,252,0.75)',
          textAlign: 'center',
          maxWidth: '380px',
          lineHeight: 1.5,
        }}
      >
        Complicità + Presenza + Fedeltà — la triade dell&apos;amicizia vera.
      </div>

      <div
        className="w12-final"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.75rem,1.2vw,0.9rem)',
          color: '#a5b4fc',
          textAlign: 'center',
        }}
      >
        127.682 messaggi. Un legame per sempre.
      </div>
    </div>
  );
}

// The bottom edge is one control row (music + skip on the left, slide arrows on the right),
// so every slide keeps its content above it instead of under the buttons.
const CONTROLS_ROW = '4.75rem';
const SLIDE_PAD = `clamp(1.5rem,4vw,3rem) clamp(1.5rem,4vw,3rem) ${CONTROLS_ROW}`;

// ─── Main component ───────────────────────────────────────────────────────────

const NAV_BTN: React.CSSProperties = {
  height: 44,
  width: 44,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,0.28)',
  background: 'rgba(10,6,20,0.6)',
  backdropFilter: 'blur(6px)',
  color: 'rgba(255,255,255,0.9)',
  cursor: 'pointer',
};

// The current slide survives a refresh (sessionStorage: a new visit starts from the top).
export const WRAPPED_SCENE_KEY = 'jarvis:wrapped-scene';

function savedScene() {
  try {
    const s = window.sessionStorage.getItem(WRAPPED_SCENE_KEY);
    return s && SCENE_SEQUENCE.includes(s) ? s : 'w0';
  } catch {
    return 'w0';
  }
}

export function StoryJourney({
  onComplete,
  onBack,
  onLastScene,
}: {
  onComplete: () => void;
  /** Back from the first slide: returns to the album. */
  onBack: () => void;
  /** Whether the last slide (with its own "Vai a Jarvis") is showing. */
  onLastScene: (isLast: boolean) => void;
}) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<string>(savedScene);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(WRAPPED_SCENE_KEY, scene);
    } catch {
      /* private mode */
    }
  }, [scene]);
  const [transitioning, setTransitioning] = useState(false);
  const isLastScene = SCENE_SEQUENCE.indexOf(scene) === SCENE_SEQUENCE.length - 1;
  useEffect(() => onLastScene(isLastScene), [isLastScene, onLastScene]);
  const wheelGesture = useRef<{ locked: boolean; quiet?: ReturnType<typeof setTimeout> }>({
    locked: false,
  });
  useEffect(() => () => clearTimeout(wheelGesture.current.quiet), []);

  // Reduced motion: every slide's entrance (slides, slams, count-ups) plays near-instantly.
  // Restored when the Wrapped closes so nothing else is affected.
  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const previous = gsap.globalTimeline.timeScale();
    gsap.globalTimeline.timeScale(12);
    return () => {
      gsap.globalTimeline.timeScale(previous);
    };
  }, []);

  const navigate = useCallback(
    (dir: 'forward' | 'back') => {
      if (transitioning) return;
      const idx = SCENE_SEQUENCE.indexOf(scene);
      const next = SCENE_SEQUENCE[dir === 'forward' ? idx + 1 : idx - 1];
      if (next === undefined) {
        if (dir === 'forward') onComplete();
        return;
      }
      setTransitioning(true);
      setScene(next);
      setTimeout(() => setTransitioning(false), 800);
    },
    [transitioning, scene, onComplete]
  );

  useEffect(() => {
    let touchY = 0;
    // One wheel *gesture* = one slide. Touchpad inertia keeps firing wheel events for a second
    // or more, which used to skip slides once the 800ms transition lock expired: stay locked
    // until the wheel has been quiet for a moment.
    // The lock lives in a ref: this effect re-subscribes on every slide change.
    const wheel = wheelGesture.current;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      clearTimeout(wheel.quiet);
      wheel.quiet = setTimeout(() => {
        wheel.locked = false;
      }, 220);
      if (wheel.locked) return;
      if (e.deltaY > 30) {
        wheel.locked = true;
        navigate('forward');
      } else if (e.deltaY < -30) {
        wheel.locked = true;
        navigate('back');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('[role="slider"]')) return;
      // Space/Enter on a focused button already activates it: don't navigate twice.
      if (e.code === 'Space' && (e.target as HTMLElement | null)?.closest('button')) return;
      if (['ArrowDown', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
        navigate('forward');
      }
      if (['ArrowUp', 'ArrowLeft'].includes(e.code)) {
        e.preventDefault();
        navigate('back');
      }
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0].clientY;
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      const delta = touchY - e.changedTouches[0].clientY;
      if (delta > 50) navigate('forward');
      else if (delta < -50) navigate('back');
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [navigate]);

  useEffect(() => {
    if (!sceneRef.current) return;
    const ctx = gsap.context(() => {
      gsap.set(sceneRef.current!, { opacity: 0 });
      gsap.to(sceneRef.current!, { opacity: 1, duration: 0.15 });
    }, sceneRef);
    return () => ctx.revert();
  }, [scene]);

  const renderScene = () => {
    if (scene === 'w0') return <WrappedPage0 />;
    if (scene === 'w1') return <WrappedPage1 />;
    if (scene === 'w2') return <WrappedPage2 />;
    if (scene === 'w3') return <WrappedPage3 />;
    if (scene === 'w4') return <WrappedPage4 />;
    if (scene === 'w5') return <WrappedPage5 />;
    if (scene === 'w6') return <WrappedPage6 />;
    if (scene === 'w7') return <WrappedPage7 />;
    if (scene === 'w8') return <WrappedPage8 />;
    if (scene === 'w9') return <WrappedPage9 />;
    if (scene === 'w10') return <WrappedPage10 />;
    if (scene === 'w11') return <WrappedPage11 />;
    if (scene === 'w12') return <WrappedPage12 />;
    return null;
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: '#000',
        overflow: 'hidden',
        overscrollBehavior: 'none',
      }}
    >
      <StoryProgressBar scene={scene} />
      <p className="sr-only" aria-live="polite">
        Slide {SCENE_SEQUENCE.indexOf(scene) + 1} di {SCENE_SEQUENCE.length}
      </p>

      <div ref={sceneRef} style={{ position: 'absolute', inset: 0 }}>
        {renderScene()}
      </div>

      <nav
        aria-label="Slide"
        style={{
          position: 'absolute',
          right: 16,
          bottom: 12, // centred on the 36px pills at bottom: 16
          zIndex: 10,
          display: 'flex',
          gap: 8,
        }}
      >
        <button
          type="button"
          aria-label={scene === 'w0' ? "Torna all'album" : 'Slide precedente'}
          title={scene === 'w0' ? "Torna all'album" : 'Indietro (←)'}
          onClick={() => (scene === 'w0' ? onBack() : navigate('back'))}
          style={NAV_BTN}
        >
          <CaretLeft size={20} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={isLastScene ? 'Vai a Jarvis' : 'Slide successiva'}
          title={isLastScene ? 'Vai a Jarvis' : 'Avanti (→)'}
          onClick={() => navigate('forward')}
          style={{
            ...NAV_BTN,
            width: 'auto',
            padding: '0 1.1rem 0 1.25rem',
            gap: '0.4rem',
            fontFamily: 'var(--font-public-sans)',
            fontSize: '0.875rem',
            fontWeight: 600,
          }}
        >
          {isLastScene ? 'Vai a Jarvis' : 'Avanti'}
          <CaretRight size={18} aria-hidden />
        </button>
      </nav>
    </div>
  );
}
