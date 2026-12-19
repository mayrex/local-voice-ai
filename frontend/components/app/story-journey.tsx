'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';

// ─── Data ─────────────────────────────────────────────────────────────────────

const WRAPPED = {
  totalMsgs: 127_682,
  domenicoPct: 60,
  annalisaPct: 40,
  domenico: 76_771,
  annalisa: 50_911,
  peakCount: 1_243,
  peakHourMsgs: 14_494,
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
  14494, 3600, 2800, 2400, 900, 700, 1200, 2000, 3400, 4600, 5100, 5500, 5700, 5800, 5300, 4800,
  5000, 5400, 6200, 7000, 7700, 8400, 11523, 11019,
];
const HOURLY_MAX = Math.max(...HOURLY);

const ACCENT_MAP: Record<string, string> = {
  '-1': '#c77dff',
  w0: '#c77dff',
  w1: '#e879f9',
  w2: '#39ff14',
  w3: '#c77dff',
  w4: '#00f0ff',
  w5: '#ff006e',
  w6: '#e879f9',
  w7: '#00f0ff',
  w8: '#c77dff',
};

// ─── Scene sequence ───────────────────────────────────────────────────────────

export const SCENE_SEQUENCE: (number | string)[] = [
  -1,
  'w0',
  'w1',
  'w2',
  'w3',
  'w4',
  'w5',
  'w6',
  'w7',
  'w8',
];

// ─── Progress bar ─────────────────────────────────────────────────────────────

function StoryProgressBar({ scene }: { scene: number | string }) {
  const currentIdx = SCENE_SEQUENCE.indexOf(scene);
  const accentColor = ACCENT_MAP[String(scene)] ?? '#c77dff';
  return (
    <div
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

function SceneIntro({ onNext }: { onNext: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.sj-title', { opacity: 0, duration: 0.6, ease: 'power2.out' });
      gsap.from('.sj-copy', { opacity: 0, duration: 0.6, delay: 0.2, ease: 'power2.out' });
      gsap.from('.sj-hint', { opacity: 0, duration: 0.6, delay: 0.5, ease: 'power2.out' });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      data-scene="-1"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '2rem',
      }}
    >
      <h1
        className="sj-title"
        style={{
          fontFamily: 'monospace',
          fontSize: 'clamp(2.5rem,7vw,5rem)',
          fontWeight: 700,
          color: '#a78bfa',
          margin: 0,
          letterSpacing: '-0.02em',
        }}
      >
        Cominciamo dall&apos;inizio.
      </h1>
      <p
        className="sj-copy"
        style={{
          fontFamily: 'monospace',
          color: '#94a3b8',
          fontSize: 'clamp(1rem,2vw,1.25rem)',
          margin: '1.5rem 0 0',
        }}
      >
        Il viaggio inizia da qui
      </p>
      <button
        className="sj-hint"
        onClick={onNext}
        style={{
          position: 'absolute',
          bottom: '2.5rem',
          left: '50%',
          transform: 'translateX(-50%)',
          fontFamily: 'monospace',
          fontSize: 'clamp(0.85rem,1.5vw,1rem)',
          fontWeight: 400,
          color: '#a78bfa',
          background: 'transparent',
          border: '1px solid #a78bfa',
          padding: '0.75rem 2rem',
          cursor: 'pointer',
          letterSpacing: '0.15em',
          whiteSpace: 'nowrap',
        }}
      >
        COMINCIAMO →
      </button>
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
          if (numRef.current)
            numRef.current.textContent = Math.round(counter.val).toLocaleString('it-IT');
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
        padding: 'clamp(1.5rem,4vw,3rem)',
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
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
          marginBottom: 'clamp(1rem,3vh,1.5rem)',
        }}
      >
        CHAT WRAPPED • SET 2021 → DIC 2026
      </div>

      <div
        ref={numRef}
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
          color: 'rgba(255,255,255,0.45)',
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
      gsap.from('.w1-left', { opacity: 0, x: -60, duration: 0.5, ease: 'power3.out' });
      gsap.from('.w1-right', { opacity: 0, x: 60, duration: 0.5, delay: 0.15, ease: 'power3.out' });
      gsap.from('.w1-divider', {
        scaleY: 0,
        duration: 0.5,
        delay: 0.3,
        transformOrigin: 'top center',
        ease: 'power2.inOut',
      });
      gsap.from('.w1-bar', {
        scaleX: 0,
        duration: 0.6,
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
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '20%',
          left: '-10%',
          width: '40vw',
          height: '40vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #e879f922 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '20%',
          right: '-10%',
          width: '40vw',
          height: '40vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #00f0ff22 0%, transparent 70%)',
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
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
          textAlign: 'center',
          padding: 'clamp(2rem,5vh,3rem) 1rem 0',
        }}
      >
        CHI HA PIÙ COSE DA DIRE?
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        <div
          className="w1-left"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            padding: '2rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(4rem,14vw,8rem)',
              color: '#e879f9',
              lineHeight: 1,
              letterSpacing: '-0.03em',
            }}
          >
            60%
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              fontSize: 'clamp(1.2rem,3vw,1.8rem)',
              color: '#fff',
            }}
          >
            Domenico
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 600,
              fontSize: 'clamp(0.75rem,1.5vw,0.9rem)',
              color: 'rgba(255,255,255,0.45)',
            }}
          >
            76.771 msg
          </div>
        </div>

        <div
          className="w1-divider"
          style={{
            width: '1px',
            flexShrink: 0,
            alignSelf: 'stretch',
            margin: '2rem 0',
            background:
              'linear-gradient(to bottom, transparent, rgba(255,255,255,0.3) 20%, rgba(255,255,255,0.3) 80%, transparent)',
          }}
        />

        <div
          className="w1-right"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            padding: '2rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(4rem,14vw,8rem)',
              color: '#00f0ff',
              lineHeight: 1,
              letterSpacing: '-0.03em',
            }}
          >
            40%
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              fontSize: 'clamp(1.2rem,3vw,1.8rem)',
              color: '#fff',
            }}
          >
            Annalisa
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 600,
              fontSize: 'clamp(0.75rem,1.5vw,0.9rem)',
              color: 'rgba(255,255,255,0.45)',
            }}
          >
            50.911 msg
          </div>
        </div>
      </div>

      <div style={{ padding: '0 2rem clamp(1.5rem,4vh,2.5rem)' }}>
        <div
          className="w1-bar"
          style={{
            height: '4px',
            borderRadius: '999px',
            overflow: 'hidden',
            background: `linear-gradient(to right, #e879f9 ${WRAPPED.domenicoPct}%, #00f0ff ${WRAPPED.domenicoPct}%)`,
          }}
        />
      </div>
    </div>
  );
}

// ─── WrappedPage2 — Ora di punta ─────────────────────────────────────────────

function WrappedPage2() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w2-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w2-hero', {
        scale: 1.2,
        opacity: 0,
        duration: 0.6,
        delay: 0.2,
        ease: 'power2.out',
      });
      gsap.from('.w2-sub', { opacity: 0, duration: 0.4, delay: 0.6 });
      gsap.from('.w2-bar', {
        y: 50,
        opacity: 0,
        stagger: 0.02,
        duration: 0.3,
        ease: 'power2.out',
        delay: 0.4,
      });
      gsap.from('.w2-barstat', { opacity: 0, y: 10, duration: 0.4, delay: 1.2 });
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
        padding: 'clamp(1.5rem,4vw,3rem)',
        gap: 'clamp(0.5rem,2vh,1rem)',
      }}
    >
      <div
        className="w2-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
        }}
      >
        ORA DI PUNTA
      </div>

      <div
        className="w2-hero"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(4.5rem,16vw,9rem)',
          color: '#ffffff',
          lineHeight: 1,
          letterSpacing: '-0.03em',
        }}
      >
        00:00
      </div>

      <div
        className="w2-sub"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(0.9rem,2vw,1.2rem)',
          color: '#39ff14',
        }}
      >
        Nottambuli di professione
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          height: '80px',
          width: '100%',
          gap: '2px',
          padding: '0 0.25rem',
        }}
      >
        {HOURLY.map((v, i) => {
          const h = Math.round((v / HOURLY_MAX) * 80);
          return (
            <div
              key={i}
              className="w2-bar"
              style={{
                flex: 1,
                height: `${h}px`,
                background: i === 0 ? '#39ff14' : 'linear-gradient(to top, #39ff1466, #00f0ff88)',
                boxShadow: i === 0 ? '0 0 8px #39ff1466' : 'none',
                borderRadius: '1px 1px 0 0',
              }}
            />
          );
        })}
      </div>

      <div
        className="w2-barstat"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.65rem,1.2vw,0.8rem)',
          color: 'rgba(255,255,255,0.45)',
          textAlign: 'center',
        }}
      >
        {WRAPPED.peakHourMsgs.toLocaleString('it-IT')} messaggi in quell&apos;ora, sommati in 5 anni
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
        padding: 'clamp(1.5rem,4vw,3rem)',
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
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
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
            color: 'rgba(255,255,255,0.45)',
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
        {WRAPPED.peakCount.toLocaleString('it-IT')} messaggi in un solo giorno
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
            background: '#00f0ff11',
            border: '1px solid #00f0ff33',
            borderRadius: '12px 12px 12px 4px',
            padding: '0.6rem 0.9rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.75rem,1.5vw,0.9rem)',
              color: '#00f0ff',
            }}
          >
            madonna stai ancora sveglio
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.3)',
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
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.3)',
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
          fontSize: 'clamp(0.65rem,1.2vw,0.8rem)',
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
          if (numRef.current)
            numRef.current.textContent = Math.round(counter.val).toLocaleString('it-IT');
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
        padding: 'clamp(1.5rem,4vw,3rem)',
        gap: 'clamp(0.5rem,1.5vh,1rem)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          right: '8%',
          top: '50%',
          transform: 'translateY(-50%)',
          fontSize: 'clamp(4rem,12vw,7rem)',
          opacity: 0.1,
          pointerEvents: 'none',
          lineHeight: 1,
        }}
      >
        🌙
      </div>

      <div
        className="w4-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
        }}
      >
        NOTTI FONDE
      </div>

      <div
        ref={numRef}
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(4.5rem,15vw,8.5rem)',
          color: '#00f0ff',
          lineHeight: 1,
          letterSpacing: '-0.03em',
          textShadow: '0 0 40px #00f0ff55',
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
          color: 'rgba(255,255,255,0.45)',
          textAlign: 'center',
          maxWidth: '400px',
        }}
      >
        Il 19.2% di tutti i vostri messaggi era nel silenzio della notte.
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
          if (numRef.current)
            numRef.current.textContent = Math.round(counter.val).toLocaleString('it-IT');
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
        padding: 'clamp(1.5rem,4vw,3rem)',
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
          background: 'radial-gradient(circle, #ff006e22 0%, transparent 70%)',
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
      >
        📷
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
      >
        🎥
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
      >
        🖼️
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
      >
        😂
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
      >
        🎵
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
      >
        📹
      </div>

      <div
        className="w5-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
        }}
      >
        FOTO, VIDEO E STICKER
      </div>

      <div
        ref={numRef}
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(4.5rem,15vw,8.5rem)',
          color: '#ff006e',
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
          color: 'rgba(255,255,255,0.45)',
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

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w6-label', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w6-word', {
        scale: 0,
        opacity: 0,
        stagger: 0.1,
        duration: 0.5,
        ease: 'back.out(1.5)',
        delay: 0.4,
      });
      gsap.from('.w6-hint', { opacity: 0, duration: 0.4, delay: 1.0 });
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
        padding: 'clamp(1.5rem,4vw,3rem)',
      }}
    >
      <div
        className="w6-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
          marginBottom: 'clamp(0.5rem,1.5vh,1rem)',
        }}
      >
        LE VOSTRE PAROLE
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
              fontSize: 'clamp(0.6rem,1.1vw,0.75rem)',
              color: 'rgba(255,255,255,0.45)',
              marginTop: '0.1rem',
            }}
          >
            ×{WRAPPED.cazzo.toLocaleString('it-IT')}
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
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: 'rgba(255,255,255,0.45)',
              marginTop: '0.1rem',
            }}
          >
            ×{WRAPPED.vabbia.toLocaleString('it-IT')}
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
            color: '#00f0ff',
          }}
        >
          bro
          <div
            style={{
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: 'rgba(255,255,255,0.45)',
              marginTop: '0.1rem',
            }}
          >
            ×{WRAPPED.bro.toLocaleString('it-IT')}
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
            color: '#39ff14',
          }}
        >
          puahaha
          <div
            style={{
              fontSize: 'clamp(0.5rem,0.9vw,0.65rem)',
              color: 'rgba(255,255,255,0.45)',
              marginTop: '0.1rem',
            }}
          >
            ×{WRAPPED.puahaha.toLocaleString('it-IT')}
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
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: 'rgba(255,255,255,0.45)',
              marginTop: '0.1rem',
            }}
          >
            ×{WRAPPED.skull.toLocaleString('it-IT')}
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
      gsap.from('.w7-left', { opacity: 0, x: -50, duration: 0.5, ease: 'power3.out' });
      gsap.from('.w7-right', { opacity: 0, x: 50, duration: 0.5, delay: 0.15, ease: 'power3.out' });
      gsap.from('.w7-divider', {
        scaleY: 0,
        duration: 0.5,
        delay: 0.3,
        transformOrigin: 'top center',
        ease: 'power2.inOut',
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
      }}
    >
      <div
        className="w7-label"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
          color: 'rgba(255,255,255,0.45)',
          textAlign: 'center',
          padding: 'clamp(1.5rem,4vh,2.5rem) 1rem 0',
        }}
      >
        I VOSTRI PROFILI
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div
          className="w7-left"
          style={{
            flex: 1,
            background: '#0a0010',
            padding: 'clamp(1.5rem,4vw,2.5rem)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '0.6rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 600,
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: '#e879f9',
            }}
          >
            IL VERBOSO
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              fontSize: 'clamp(1.2rem,3vw,1.8rem)',
              color: '#fff',
            }}
          >
            Domenico
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1.8rem,5vw,3rem)',
              color: '#e879f9',
              lineHeight: 1,
            }}
          >
            60%
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: 'rgba(255,255,255,0.3)',
              letterSpacing: '0.1em',
            }}
          >
            dei messaggi
          </div>
          <div
            style={{
              width: '2rem',
              height: '1px',
              background: 'rgba(232,121,249,0.4)',
              margin: '0.1rem 0',
            }}
          />
          {leftTraits.map((t, i) => (
            <div
              key={i}
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontSize: 'clamp(0.65rem,1.3vw,0.8rem)',
                color: 'rgba(255,255,255,0.5)',
                lineHeight: 1.4,
              }}
            >
              — {t}
            </div>
          ))}
        </div>

        <div
          className="w7-divider"
          style={{ width: '1px', background: 'rgba(255,255,255,0.1)', flexShrink: 0 }}
        />

        <div
          className="w7-right"
          style={{
            flex: 1,
            background: '#07001a',
            padding: 'clamp(1.5rem,4vw,2.5rem)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '0.6rem',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 600,
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: '#00f0ff',
            }}
          >
            IL GENERALE
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              fontSize: 'clamp(1.2rem,3vw,1.8rem)',
              color: '#fff',
            }}
          >
            Annalisa
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontWeight: 900,
              fontSize: 'clamp(1.8rem,5vw,3rem)',
              color: '#00f0ff',
              lineHeight: 1,
            }}
          >
            40%
          </div>
          <div
            style={{
              fontFamily: 'var(--font-public-sans)',
              fontSize: 'clamp(0.55rem,1vw,0.7rem)',
              color: 'rgba(255,255,255,0.3)',
              letterSpacing: '0.1em',
            }}
          >
            dei messaggi (che valgono il doppio)
          </div>
          <div
            style={{
              width: '2rem',
              height: '1px',
              background: 'rgba(0,240,255,0.4)',
              margin: '0.1rem 0',
            }}
          />
          {rightTraits.map((t, i) => (
            <div
              key={i}
              style={{
                fontFamily: 'var(--font-public-sans)',
                fontSize: 'clamp(0.65rem,1.3vw,0.8rem)',
                color: 'rgba(255,255,255,0.5)',
                lineHeight: 1.4,
              }}
            >
              — {t}
            </div>
          ))}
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
      gsap.from('.w8-hint', { opacity: 0, duration: 0.4, delay: 1.3 });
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
        padding: 'clamp(1.5rem,4vw,3rem)',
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
          fontSize: '0.7rem',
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
          fontFamily: 'Georgia, serif',
          fontStyle: 'italic',
          fontSize: 'clamp(1.1rem,3vw,1.8rem)',
          color: '#ffffff',
          textAlign: 'center',
          maxWidth: '80%',
          lineHeight: 1.6,
        }}
      >
        &ldquo;60% delle parole: sue.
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

      <div
        className="w8-hint"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontSize: 'clamp(0.7rem,1.5vw,0.85rem)',
          color: 'rgba(255,255,255,0.3)',
          marginTop: 'clamp(1rem,2.5vh,1.5rem)',
        }}
      >
        scorri per continuare →
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function StoryJourney({ onComplete }: { onComplete: () => void }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<number | string>(-1);
  const [transitioning, setTransitioning] = useState(false);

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
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY > 30) navigate('forward');
      else if (e.deltaY < -30) navigate('back');
    };
    const onKey = (e: KeyboardEvent) => {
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
    if (scene === -1) return <SceneIntro onNext={() => navigate('forward')} />;
    if (scene === 'w0') return <WrappedPage0 />;
    if (scene === 'w1') return <WrappedPage1 />;
    if (scene === 'w2') return <WrappedPage2 />;
    if (scene === 'w3') return <WrappedPage3 />;
    if (scene === 'w4') return <WrappedPage4 />;
    if (scene === 'w5') return <WrappedPage5 />;
    if (scene === 'w6') return <WrappedPage6 />;
    if (scene === 'w7') return <WrappedPage7 />;
    if (scene === 'w8') return <WrappedPage8 />;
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

      <div ref={sceneRef} style={{ position: 'absolute', inset: 0 }}>
        {renderScene()}
      </div>

      {SCENE_SEQUENCE.indexOf(scene) > 0 && (
        <button
          onClick={() => navigate('back')}
          style={{
            position: 'absolute',
            bottom: '1.5rem',
            left: '1.5rem',
            background: 'none',
            border: 'none',
            color: 'rgba(255,255,255,0.3)',
            fontFamily: 'var(--font-public-sans)',
            fontSize: '0.8rem',
            cursor: 'pointer',
            letterSpacing: '0.1em',
            zIndex: 10,
            padding: '0.3rem',
          }}
        >
          ← indietro
        </button>
      )}
    </div>
  );
}
