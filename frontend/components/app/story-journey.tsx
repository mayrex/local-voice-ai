'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { gsap } from 'gsap';

// ─── Types ───────────────────────────────────────────────────────────────────

type PhotoConfig = { src: string; caption: string; role: string };
type SceneConfig = {
  id: string;
  chapter: number;
  title: string;
  subtitle?: string;
  copy: string;
  accent: string;
  photos: PhotoConfig[];
};
type StoryConfig = {
  scenes: SceneConfig[];
  finalMessage: string;
  ctaLabel: string;
};

// ─── GSAP transition presets ─────────────────────────────────────────────────

function fadeIn(el: Element | null, delay = 0) {
  if (!el) return;
  gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.6, delay, ease: 'power2.out' });
}

function slideUp(el: Element | null, delay = 0) {
  if (!el) return;
  gsap.fromTo(
    el,
    { opacity: 0, y: 40 },
    { opacity: 1, y: 0, duration: 0.7, delay, ease: 'power3.out' }
  );
}

function scaleIn(el: Element | null, delay = 0) {
  if (!el) return;
  gsap.fromTo(
    el,
    { opacity: 0, scale: 0.9 },
    { opacity: 1, scale: 1, duration: 0.6, delay, ease: 'back.out(1.4)' }
  );
}

function maskReveal(el: Element | null, delay = 0) {
  if (!el) return;
  gsap.fromTo(
    el,
    { clipPath: 'inset(0 0 100% 0)' },
    { clipPath: 'inset(0 0 0% 0)', duration: 0.8, delay, ease: 'power3.inOut' }
  );
}

function slowFade(el: Element | null) {
  if (!el) return;
  gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'power1.inOut' });
}

function slideLeft(el: Element | null, delay = 0) {
  if (!el) return;
  gsap.fromTo(
    el,
    { opacity: 0, x: 60 },
    { opacity: 1, x: 0, duration: 0.7, delay, ease: 'power3.out' }
  );
}

// ─── Transition config ───────────────────────────────────────────────────────

type TransitionConfig = { text: string; accent: string };
const TRANSITIONS: Record<string, TransitionConfig> = {
  t0: { text: 'Ogni storia ha un suo inizio', accent: '#a78bfa' },
  wintro: { text: 'la nostra era', accent: '#e879f9' },
};

// ─── Lightbox ────────────────────────────────────────────────────────────────

function LightboxOverlay({ src, onClose }: { src: string; onClose: () => void }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: 'rgba(0,0,0,0.92)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'zoom-out',
      }}
    >
      <button
        onClick={onClose}
        style={{
          position: 'absolute',
          top: '1.5rem',
          right: '1.5rem',
          background: 'none',
          border: '1px solid rgba(255,255,255,0.3)',
          color: '#fff',
          fontSize: '1.5rem',
          width: '2.5rem',
          height: '2.5rem',
          borderRadius: '50%',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        ×
      </button>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '90vw', maxHeight: '90vh', cursor: 'default' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          style={{ maxWidth: '90vw', maxHeight: '90vh', objectFit: 'contain', display: 'block' }}
        />
      </div>
    </div>
  );
}

// ─── Scene renders ───────────────────────────────────────────────────────────

function SceneIntro({ onNext }: { onNext: () => void }) {
  return (
    <div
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

const ROW_COLORS = ['#a78bfa', '#e879f9', '#38bdf8', '#ffffff', '#a78bfa', '#e879f9', '#38bdf8'];
const ROW_SCROLL_DURATIONS = [1.2, 1.5, 2, 3, 2, 1.5, 1.2];
const ROW_COUNT = 7;

function SceneTransition({ cfg, onNext }: { cfg: TransitionConfig; onNext: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rowWrapperRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const finalTextRef = useRef<HTMLDivElement>(null);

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

      // Phase 2 (t=1.5..1.9s): rows physically converge toward center, fully visible
      rowWrapperRefs.current.forEach((el, i) => {
        if (!el) return;
        const deltaY = ((3 - i) * H) / 8;
        tl.to(el, { y: deltaY, duration: 0.4, ease: 'power2.in' }, 1.5);
      });

      // t=1.9: all rows flash out together once converged
      rowWrapperRefs.current.forEach((el) => {
        if (!el) return;
        tl.to(el, { opacity: 0, duration: 0.08, ease: 'none' }, 1.9);
      });

      // Final centered text fades in as rows disappear (t=1.85)
      if (finalTextRef.current) {
        tl.to(finalTextRef.current, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 1.85);
      }
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      onClick={onNext}
      style={{
        position: 'absolute',
        inset: 0,
        background: '#000',
        overflow: 'hidden',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-evenly',
      }}
    >
      {Array.from({ length: ROW_COUNT }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            rowWrapperRefs.current[i] = el;
          }}
          style={{
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <div
            ref={(el) => {
              rowRefs.current[i] = el;
            }}
            style={{
              whiteSpace: 'nowrap',
              display: 'inline-block',
              fontFamily: 'monospace',
              fontSize: 'clamp(2.5rem,5vw,4rem)',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: ROW_COLORS[i],
            }}
          >
            {`${cfg.text} · `.repeat(8)}
          </div>
        </div>
      ))}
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
    </div>
  );
}

function Scene01({ cfg }: { cfg: SceneConfig }) {
  const hero = cfg.photos[0];
  return (
    <div
      data-scene="0"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Corner decorations */}
      {(['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const).map((pos) => (
        <div
          key={pos}
          style={{
            position: 'absolute',
            [pos.includes('top') ? 'top' : 'bottom']: '1.5rem',
            [pos.includes('left') ? 'left' : 'right']: '1.5rem',
            width: '1.5rem',
            height: '1.5rem',
            borderTop: pos.includes('top') ? `1px solid ${cfg.accent}` : 'none',
            borderBottom: pos.includes('bottom') ? `1px solid ${cfg.accent}` : 'none',
            borderLeft: pos.includes('left') ? `1px solid ${cfg.accent}` : 'none',
            borderRight: pos.includes('right') ? `1px solid ${cfg.accent}` : 'none',
            opacity: 0.6,
          }}
        />
      ))}
      {/* Chapter badge */}
      <div
        className="sj-badge"
        style={{
          position: 'absolute',
          top: '2rem',
          left: '2.5rem',
          fontFamily: 'monospace',
          fontSize: '0.7rem',
          letterSpacing: '0.2em',
          color: cfg.accent,
          textTransform: 'uppercase',
        }}
      >
        {cfg.subtitle}
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '2rem',
          textAlign: 'center',
        }}
      >
        <div
          className="sj-photo-hero"
          style={{
            border: `1px solid ${cfg.accent}44`,
            boxShadow: `0 0 60px ${cfg.accent}22`,
            overflow: 'hidden',
            borderRadius: '2px',
          }}
        >
          <Image
            src={hero.src}
            alt={hero.caption}
            width={340}
            height={480}
            style={{ objectFit: 'cover', display: 'block', width: '340px', height: '480px' }}
          />
        </div>
        <div>
          <h2
            className="sj-title"
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: 'clamp(1.5rem,3.5vw,2.5rem)',
              fontWeight: 400,
              color: '#f8fafc',
              margin: 0,
              letterSpacing: '0.01em',
            }}
          >
            {cfg.title}
          </h2>
          <p
            className="sj-copy"
            style={{
              fontFamily: 'monospace',
              color: '#94a3b8',
              fontSize: 'clamp(0.8rem,1.5vw,0.95rem)',
              margin: '0.75rem 0 0',
              maxWidth: '480px',
            }}
          >
            {cfg.copy}
          </p>
          <p
            style={{
              fontFamily: 'monospace',
              color: cfg.accent,
              fontSize: '0.7rem',
              margin: '0.5rem 0 0',
              opacity: 0.7,
            }}
          >
            {hero.caption}
          </p>
        </div>
      </div>
    </div>
  );
}

function Scene02({ cfg }: { cfg: SceneConfig }) {
  const photos = cfg.photos;
  const layout = [
    { w: 280, h: 380, top: '10%', left: '15%', rotate: '-3deg', zIndex: 1 },
    { w: 220, h: 300, top: '20%', left: '48%', rotate: '2deg', zIndex: 2 },
    { w: 170, h: 220, top: '50%', left: '32%', rotate: '-1.5deg', zIndex: 3 },
  ];
  return (
    <div data-scene="1" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          top: '1.5rem',
          left: '2rem',
          fontFamily: 'monospace',
          fontSize: '0.7rem',
          letterSpacing: '0.2em',
          color: cfg.accent,
          textTransform: 'uppercase',
        }}
      >
        {cfg.subtitle}
      </div>
      <div
        className="sj-title-block"
        style={{
          position: 'absolute',
          bottom: '8%',
          right: '6%',
          textAlign: 'right',
          maxWidth: '300px',
        }}
      >
        <h2
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(1.3rem,3vw,2rem)',
            fontWeight: 400,
            color: '#f8fafc',
            margin: 0,
          }}
        >
          {cfg.title}
        </h2>
        <p
          style={{
            fontFamily: 'monospace',
            color: '#94a3b8',
            fontSize: '0.85rem',
            margin: '0.5rem 0 0',
          }}
        >
          {cfg.copy}
        </p>
      </div>
      {photos.map((photo, i) => {
        const l = layout[i];
        if (!l) return null;
        return (
          <div
            key={i}
            className="sj-photo-scrap"
            style={{
              position: 'absolute',
              top: l.top,
              left: l.left,
              transform: `rotate(${l.rotate})`,
              zIndex: l.zIndex,
              border: '3px solid #1e1e2e',
              boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
              background: '#0f0f1a',
            }}
          >
            <Image
              src={photo.src}
              alt={photo.caption}
              width={l.w}
              height={l.h}
              style={{
                objectFit: 'cover',
                display: 'block',
                width: `${l.w}px`,
                height: `${l.h}px`,
              }}
            />
            <p
              style={{
                fontFamily: 'monospace',
                color: '#64748b',
                fontSize: '0.65rem',
                textAlign: 'center',
                padding: '0.4rem 0',
                margin: 0,
              }}
            >
              {photo.caption}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Scene03({ cfg }: { cfg: SceneConfig }) {
  const hero = cfg.photos[0];
  return (
    <div data-scene="2" style={{ position: 'absolute', inset: 0, display: 'flex' }}>
      <div
        className="sj-photo-left"
        style={{ width: '55%', position: 'relative', overflow: 'hidden' }}
      >
        <Image src={hero.src} alt={hero.caption} fill style={{ objectFit: 'cover' }} />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to right, transparent 70%, #000 100%)',
          }}
        />
      </div>
      <div
        className="sj-text-right"
        style={{
          width: '45%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '3rem 2.5rem',
          gap: '1.5rem',
        }}
      >
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: '0.7rem',
            letterSpacing: '0.2em',
            color: cfg.accent,
            textTransform: 'uppercase',
          }}
        >
          {cfg.subtitle}
        </span>
        <div style={{ width: '2rem', height: '1px', background: cfg.accent, opacity: 0.6 }} />
        <h2
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(1.4rem,3vw,2.2rem)',
            fontWeight: 400,
            color: '#f8fafc',
            margin: 0,
            lineHeight: 1.3,
          }}
        >
          {cfg.title}
        </h2>
        <p
          style={{
            fontFamily: 'monospace',
            color: '#94a3b8',
            fontSize: '0.9rem',
            margin: 0,
            lineHeight: 1.8,
          }}
        >
          {cfg.copy}
        </p>
        <p
          style={{
            fontFamily: 'monospace',
            color: cfg.accent,
            fontSize: '0.7rem',
            margin: 0,
            opacity: 0.7,
          }}
        >
          {hero.caption}
        </p>
      </div>
    </div>
  );
}

function Scene04({ cfg }: { cfg: SceneConfig }) {
  const [p1, p2] = cfg.photos;
  return (
    <div
      data-scene="3"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Accent circle background */}
      <div
        style={{
          position: 'absolute',
          width: '400px',
          height: '400px',
          borderRadius: '50%',
          background: cfg.accent,
          opacity: 0.07,
          top: '50%',
          left: '50%',
          transform: 'translate(-30%, -50%)',
        }}
      />
      {/* Title top */}
      <div
        style={{
          position: 'absolute',
          top: '1.5rem',
          left: '2rem',
          fontFamily: 'monospace',
          fontSize: '0.7rem',
          letterSpacing: '0.2em',
          color: cfg.accent,
          textTransform: 'uppercase',
        }}
      >
        {cfg.subtitle}
      </div>
      {/* Sticker decorations */}
      <div
        style={{
          position: 'absolute',
          top: '15%',
          right: '8%',
          fontFamily: 'monospace',
          fontSize: '1.5rem',
          color: cfg.accent,
          opacity: 0.5,
        }}
      >
        ✦
      </div>
      <div
        style={{
          position: 'absolute',
          bottom: '20%',
          left: '10%',
          width: '24px',
          height: '24px',
          border: `1.5px solid ${cfg.accent}`,
          borderRadius: '50%',
          opacity: 0.4,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '30%',
          left: '12%',
          fontFamily: 'monospace',
          fontSize: '1rem',
          color: cfg.accent,
          opacity: 0.4,
        }}
      >
        ♥
      </div>
      {/* Two photos */}
      <div
        style={{
          display: 'flex',
          gap: '2rem',
          alignItems: 'center',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {p1 && (
          <div
            className="sj-photo-p1"
            style={{
              transform: 'rotate(-4deg)',
              border: `2px solid ${cfg.accent}44`,
              boxShadow: `0 12px 40px rgba(0,0,0,0.5)`,
            }}
          >
            <Image
              src={p1.src}
              alt={p1.caption}
              width={260}
              height={340}
              style={{ objectFit: 'cover', display: 'block', width: '260px', height: '340px' }}
            />
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '220px' }}>
          <h2
            className="sj-title"
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: 'clamp(1.1rem,2.5vw,1.6rem)',
              fontWeight: 400,
              color: '#f8fafc',
              margin: 0,
              lineHeight: 1.4,
            }}
          >
            {cfg.title}
          </h2>
          <p
            style={{
              fontFamily: 'monospace',
              color: '#94a3b8',
              fontSize: '0.82rem',
              margin: 0,
              lineHeight: 1.7,
            }}
          >
            {cfg.copy}
          </p>
          {p2 && (
            <div
              className="sj-photo-p2"
              style={{
                transform: 'rotate(3deg)',
                border: `2px solid ${cfg.accent}44`,
                boxShadow: `0 8px 24px rgba(0,0,0,0.4)`,
              }}
            >
              <Image
                src={p2.src}
                alt={p2.caption}
                width={180}
                height={130}
                style={{ objectFit: 'cover', display: 'block', width: '180px', height: '130px' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Scene05({ cfg }: { cfg: SceneConfig }) {
  const [p1, p2, p3] = cfg.photos;
  return (
    <div
      data-scene="4"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '1.5rem',
          left: '2rem',
          fontFamily: 'monospace',
          fontSize: '0.7rem',
          letterSpacing: '0.2em',
          color: cfg.accent,
          textTransform: 'uppercase',
        }}
      >
        {cfg.subtitle}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gridTemplateRows: 'auto auto',
          gap: '1rem',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {p1 && (
          <div
            className="sj-album-item"
            style={{
              transform: 'rotate(-2deg)',
              border: '3px solid #1e1e2e',
              boxShadow: '0 6px 24px rgba(0,0,0,0.5)',
              background: '#0f0f1a',
            }}
          >
            <Image
              src={p1.src}
              alt={p1.caption}
              width={200}
              height={160}
              style={{ objectFit: 'cover', display: 'block', width: '200px', height: '160px' }}
            />
            <p
              style={{
                fontFamily: 'monospace',
                color: cfg.accent,
                fontSize: '0.65rem',
                textAlign: 'center',
                padding: '0.3rem 0',
                margin: 0,
              }}
            >
              {p1.caption}
            </p>
          </div>
        )}
        {/* Date card */}
        <div
          className="sj-album-item"
          style={{
            background: '#1a1a2e',
            border: `1px solid ${cfg.accent}33`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '200px',
            height: '196px',
            transform: 'rotate(1.5deg)',
          }}
        >
          <span
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: '2.5rem',
              color: cfg.accent,
              fontWeight: 400,
            }}
          >
            2026
          </span>
          <span
            style={{
              fontFamily: 'monospace',
              fontSize: '0.65rem',
              color: '#475569',
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
              marginTop: '0.5rem',
            }}
          >
            i tuoi ricordi
          </span>
        </div>
        {p2 && (
          <div
            className="sj-album-item"
            style={{
              transform: 'rotate(1deg)',
              border: '3px solid #1e1e2e',
              boxShadow: '0 6px 24px rgba(0,0,0,0.5)',
              background: '#0f0f1a',
            }}
          >
            <Image
              src={p2.src}
              alt={p2.caption}
              width={200}
              height={160}
              style={{ objectFit: 'cover', display: 'block', width: '200px', height: '160px' }}
            />
            <p
              style={{
                fontFamily: 'monospace',
                color: cfg.accent,
                fontSize: '0.65rem',
                textAlign: 'center',
                padding: '0.3rem 0',
                margin: 0,
              }}
            >
              {p2.caption}
            </p>
          </div>
        )}
        {p3 && (
          <div
            className="sj-album-item"
            style={{
              transform: 'rotate(-1.5deg)',
              border: '3px solid #1e1e2e',
              boxShadow: '0 6px 24px rgba(0,0,0,0.5)',
              background: '#0f0f1a',
            }}
          >
            <Image
              src={p3.src}
              alt={p3.caption}
              width={200}
              height={160}
              style={{ objectFit: 'cover', display: 'block', width: '200px', height: '160px' }}
            />
            <p
              style={{
                fontFamily: 'monospace',
                color: cfg.accent,
                fontSize: '0.65rem',
                textAlign: 'center',
                padding: '0.3rem 0',
                margin: 0,
              }}
            >
              {p3.caption}
            </p>
          </div>
        )}
      </div>
      <h2
        className="sj-title"
        style={{
          position: 'absolute',
          bottom: '8%',
          left: '50%',
          transform: 'translateX(-50%)',
          fontFamily: 'Georgia, serif',
          fontSize: 'clamp(1rem,2.5vw,1.5rem)',
          fontWeight: 400,
          color: '#f8fafc',
          margin: 0,
          textAlign: 'center',
          whiteSpace: 'nowrap',
        }}
      >
        {cfg.title}
      </h2>
    </div>
  );
}

function Scene06({ cfg }: { cfg: SceneConfig }) {
  const hero = cfg.photos[0];
  const annotations = [
    'texture — la memoria ha una superficie',
    'luce — ogni istante ha la sua tonalità',
    'silenzio — quello che non si dice, si sente',
  ];
  return (
    <div data-scene="5" style={{ position: 'absolute', inset: 0, display: 'flex' }}>
      {/* Left — negative space + annotations */}
      <div
        style={{
          width: '55%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '3rem 3rem 3rem 4rem',
          gap: '2rem',
        }}
      >
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: '0.7rem',
            letterSpacing: '0.2em',
            color: cfg.accent,
            textTransform: 'uppercase',
          }}
        >
          {cfg.subtitle}
        </span>
        <h2
          className="sj-title"
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(1.3rem,3vw,2rem)',
            fontWeight: 400,
            color: '#f8fafc',
            margin: 0,
            lineHeight: 1.3,
          }}
        >
          {cfg.title}
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          {annotations.map((ann, i) => (
            <div
              key={i}
              className="sj-annotation"
              style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}
            >
              <div
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  border: `1px solid ${cfg.accent}`,
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1, height: '1px', background: `${cfg.accent}33` }} />
              <span
                style={{
                  fontFamily: 'monospace',
                  color: '#64748b',
                  fontSize: '0.72rem',
                  letterSpacing: '0.05em',
                  whiteSpace: 'nowrap',
                }}
              >
                {ann}
              </span>
            </div>
          ))}
        </div>
        <p
          style={{
            fontFamily: 'monospace',
            color: '#475569',
            fontSize: '0.82rem',
            margin: '0.5rem 0 0',
            lineHeight: 1.8,
            maxWidth: '340px',
          }}
        >
          {cfg.copy}
        </p>
      </div>
      {/* Right — photo */}
      {hero && (
        <div
          className="sj-photo-right"
          style={{ width: '45%', position: 'relative', overflow: 'hidden' }}
        >
          <Image src={hero.src} alt={hero.caption} fill style={{ objectFit: 'cover' }} />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to left, transparent 60%, #000 100%)',
            }}
          />
        </div>
      )}
    </div>
  );
}

function Scene07({ cfg }: { cfg: SceneConfig }) {
  const [p1, p2, p3] = cfg.photos;
  // Three fixed positions for the adventure map
  const positions = [
    { top: '12%', left: '8%', label: 'A' },
    { top: '35%', left: '55%', label: 'B' },
    { top: '60%', left: '20%', label: 'C' },
  ];
  const photos = [p1, p2, p3].filter(Boolean);
  return (
    <div data-scene="6" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          top: '1.5rem',
          left: '50%',
          transform: 'translateX(-50%)',
          fontFamily: 'monospace',
          fontSize: '0.7rem',
          letterSpacing: '0.2em',
          color: cfg.accent,
          textTransform: 'uppercase',
          textAlign: 'center',
        }}
      >
        {cfg.subtitle} — {cfg.title}
      </div>
      {/* SVG path connecting photos */}
      <svg
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      >
        <defs>
          <marker id="arrowhead" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
            <polygon points="0 0, 6 3, 0 6" fill={cfg.accent} opacity="0.5" />
          </marker>
        </defs>
        {/* Dashed path A→B→C — pixel coords matching photo positions */}
        <polyline
          className="sj-map-path"
          points="270,210 820,340 400,500"
          fill="none"
          stroke={cfg.accent}
          strokeWidth="1.5"
          strokeDasharray="6 4"
          opacity="0.5"
          markerEnd="url(#arrowhead)"
        />
      </svg>
      {/* Photos with pin markers */}
      {photos.map((photo, i) => {
        const pos = positions[i];
        if (!pos || !photo) return null;
        return (
          <div
            key={i}
            className="sj-map-photo"
            style={{ position: 'absolute', top: pos.top, left: pos.left }}
          >
            <div
              style={{
                position: 'relative',
                border: `2px solid ${cfg.accent}66`,
                boxShadow: `0 8px 24px rgba(0,0,0,0.5)`,
              }}
            >
              <Image
                src={photo.src}
                alt={photo.caption}
                width={180}
                height={140}
                style={{ objectFit: 'cover', display: 'block', width: '180px', height: '140px' }}
              />
              {/* Pin marker */}
              <div
                style={{
                  position: 'absolute',
                  top: '-14px',
                  left: '-14px',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: cfg.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'monospace',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#000',
                }}
              >
                {pos.label}
              </div>
            </div>
            <p
              style={{
                fontFamily: 'monospace',
                color: '#64748b',
                fontSize: '0.65rem',
                margin: '0.3rem 0 0',
                textAlign: 'center',
              }}
            >
              {photo.caption}
            </p>
          </div>
        );
      })}
      <p
        style={{
          position: 'absolute',
          bottom: '5%',
          right: '5%',
          fontFamily: 'monospace',
          color: '#475569',
          fontSize: '0.8rem',
          maxWidth: '260px',
          textAlign: 'right',
          lineHeight: 1.7,
        }}
      >
        {cfg.copy}
      </p>
    </div>
  );
}

function Scene08({ cfg, onLightbox }: { cfg: SceneConfig; onLightbox: (src: string) => void }) {
  // Mosaic grid: [large][medium] / [medium][small][small]
  const photos = cfg.photos;
  const tiles = [
    { photo: photos[0], gridColumn: '1 / 2', gridRow: '1 / 3', w: 300, h: 320 },
    { photo: photos[1], gridColumn: '2 / 3', gridRow: '1 / 2', w: 220, h: 150 },
    { photo: photos[2], gridColumn: '2 / 4', gridRow: '2 / 3', w: 220, h: 160 },
    { photo: photos[3], gridColumn: '1 / 2', gridRow: '3 / 4', w: 300, h: 150 },
    { photo: photos[4], gridColumn: '2 / 3', gridRow: '3 / 4', w: 220, h: 150 },
  ];
  return (
    <div
      data-scene="7"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.5rem',
      }}
    >
      <div>
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: '0.7rem',
            letterSpacing: '0.2em',
            color: cfg.accent,
            textTransform: 'uppercase',
            display: 'block',
            textAlign: 'center',
            marginBottom: '0.3rem',
          }}
        >
          {cfg.subtitle}
        </span>
        <h2
          className="sj-title"
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(1.1rem,2.5vw,1.6rem)',
            fontWeight: 400,
            color: '#f8fafc',
            margin: 0,
            textAlign: 'center',
          }}
        >
          {cfg.title}
        </h2>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto auto auto',
          gridTemplateRows: 'auto auto auto',
          gap: '4px',
        }}
      >
        {tiles.map((tile, i) => {
          if (!tile.photo) return null;
          return (
            <div
              key={i}
              className="sj-wall-tile"
              onClick={() => tile.photo && onLightbox(tile.photo.src)}
              style={{
                gridColumn: tile.gridColumn,
                gridRow: tile.gridRow,
                cursor: 'zoom-in',
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              <Image
                src={tile.photo.src}
                alt={tile.photo.caption}
                width={tile.w}
                height={tile.h}
                style={{
                  objectFit: 'cover',
                  display: 'block',
                  width: `${tile.w}px`,
                  height: `${tile.h}px`,
                  transition: 'transform 0.3s ease',
                }}
              />
            </div>
          );
        })}
      </div>
      <p
        style={{
          fontFamily: 'monospace',
          color: '#475569',
          fontSize: '0.72rem',
          margin: 0,
          letterSpacing: '0.1em',
        }}
      >
        {cfg.copy}
      </p>
    </div>
  );
}

function Scene09({ cfg }: { cfg: SceneConfig }) {
  const hero = cfg.photos[0];
  return (
    <div data-scene="8" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {hero && (
        <Image
          src={hero.src}
          alt={hero.caption}
          fill
          style={{ objectFit: 'cover', filter: 'brightness(0.45) saturate(0.7)' }}
        />
      )}
      {/* Vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.85) 100%)',
        }}
      />
      {/* Centered text */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5rem',
          textAlign: 'center',
          padding: '2rem',
        }}
      >
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: '0.65rem',
            letterSpacing: '0.2em',
            color: cfg.accent,
            textTransform: 'uppercase',
          }}
        >
          {cfg.subtitle}
        </span>
        <h2
          className="sj-title"
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(1.8rem,4vw,3rem)',
            fontWeight: 400,
            color: '#f8fafc',
            margin: 0,
            lineHeight: 1.3,
            maxWidth: '600px',
          }}
        >
          {cfg.title}
        </h2>
        <div style={{ width: '3rem', height: '1px', background: cfg.accent, opacity: 0.5 }} />
        <p
          style={{
            fontFamily: 'Georgia, serif',
            color: '#94a3b8',
            fontSize: 'clamp(0.9rem,2vw,1.1rem)',
            margin: 0,
            fontStyle: 'italic',
            maxWidth: '400px',
            lineHeight: 1.8,
          }}
        >
          {cfg.copy}
        </p>
      </div>
    </div>
  );
}

function Scene10({
  cfg,
  onComplete,
}: {
  cfg: SceneConfig;
  onComplete: () => void;
  ctaLabel: string;
}) {
  const [p1, p2, p3] = cfg.photos;
  return (
    <div data-scene="9" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {/* Three photos horizontal strip */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
        }}
      >
        {[
          { photo: p1, flex: '0 0 40%' },
          { photo: p2, flex: '0 0 25%' },
          { photo: p3, flex: '0 0 35%' },
        ].map(
          ({ photo, flex }, i) =>
            photo && (
              <div key={i} style={{ flex, position: 'relative', overflow: 'hidden' }}>
                <Image
                  src={photo.src}
                  alt={photo.caption}
                  fill
                  style={{ objectFit: 'cover', filter: 'brightness(0.4) saturate(0.8)' }}
                />
              </div>
            )
        )}
      </div>
      {/* Dark gradient overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,0.55)',
        }}
      />
      {/* Center card */}
      <div
        className="sj-finale-card"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5rem',
          textAlign: 'center',
          padding: '2rem',
        }}
      >
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: '0.65rem',
            letterSpacing: '0.2em',
            color: cfg.accent,
            textTransform: 'uppercase',
          }}
        >
          {cfg.subtitle}
        </span>
        <h2
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(2rem,5vw,3.5rem)',
            fontWeight: 400,
            color: '#f8fafc',
            margin: 0,
            lineHeight: 1.2,
            maxWidth: '700px',
          }}
        >
          {cfg.title}
        </h2>
        <p
          style={{
            fontFamily: 'Georgia, serif',
            color: '#94a3b8',
            fontSize: 'clamp(0.9rem,2vw,1.1rem)',
            margin: 0,
            fontStyle: 'italic',
            maxWidth: '480px',
            lineHeight: 1.8,
          }}
        >
          {cfg.copy}
        </p>
        <button
          onClick={onComplete}
          style={{
            marginTop: '1rem',
            border: `1px solid ${cfg.accent}`,
            background: 'transparent',
            color: cfg.accent,
            fontFamily: 'monospace',
            fontSize: '0.9rem',
            letterSpacing: '0.15em',
            padding: '0.85rem 2.5rem',
            cursor: 'pointer',
            transition: 'background 0.2s, color 0.2s',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = cfg.accent;
            (e.currentTarget as HTMLButtonElement).style.color = '#000';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
            (e.currentTarget as HTMLButtonElement).style.color = cfg.accent;
          }}
        >
          Parla con Jarvis →
        </button>
        <p
          style={{
            fontFamily: 'monospace',
            color: '#334155',
            fontSize: '0.7rem',
            margin: 0,
            letterSpacing: '0.1em',
          }}
        >
          oppure continua a scorrere
        </p>
      </div>
    </div>
  );
}

// ─── Chat Wrapped — real stats from parse_chat.py ────────────────────────────

const WRAPPED = {
  totalMsgs: 127682,
  domenico: 76771,
  domenicoPct: 60,
  annalisa: 50911,
  annalisaPct: 40,
  peakDate: '20 giu 2024',
  peakCount: 1243,
  nightMsgs: 24470,
  media: 14442,
  puahaha: 1294,
  skull: 1045,
  bro: 1562,
  vabbia: 2068,
  cazzo: 2591,
};

// ─── Wrapped Page 1 — Numbers ────────────────────────────────────────────────

function WrappedPage1() {
  const containerRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const obj = { val: 0 };
      gsap.to(obj, {
        val: WRAPPED.totalMsgs,
        duration: 1.6,
        ease: 'power2.out',
        delay: 0.4,
        onUpdate() {
          if (counterRef.current)
            counterRef.current.textContent = Math.round(obj.val).toLocaleString('it-IT');
        },
      });
      gsap.from('.w-header', { opacity: 0, y: -24, duration: 0.5 });
      gsap.from('.w-tagline', { opacity: 0, duration: 0.6, delay: 1.2 });
      gsap.from('.w-stat', {
        opacity: 0,
        x: -40,
        stagger: 0.1,
        duration: 0.5,
        delay: 1.6,
        ease: 'power3.out',
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const stats = [
    { label: 'domenico ha scritto', value: '76.771', note: '60%', accent: '#e879f9' },
    { label: 'annalisa ha scritto', value: '50.911', note: '40%', accent: '#38bdf8' },
    { label: 'giornata più intensa', value: '1.243 msg', note: '20 giu 2024', accent: '#a78bfa' },
    { label: 'messaggi notturni', value: '24.470', note: 'dopo le 23', accent: '#e879f9' },
    { label: 'media e sticker', value: '14.442', note: '😭', accent: '#38bdf8' },
  ];

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        background: '#000',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        padding: 'clamp(1.5rem, 4vw, 3rem)',
      }}
    >
      {/* Radial glow */}
      <div
        style={{
          position: 'absolute',
          top: '-20%',
          right: '-10%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #e879f922 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Header row */}
      <div
        className="w-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.5rem',
        }}
      >
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.6rem, 1.2vw, 0.8rem)',
            letterSpacing: '0.2em',
            color: '#e879f9',
            textTransform: 'uppercase',
          }}
        >
          CHAT WRAPPED
        </span>
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.6rem, 1.2vw, 0.8rem)',
            color: 'rgba(255,255,255,0.3)',
            letterSpacing: '0.1em',
          }}
        >
          set 2021 → dic 2026
        </span>
      </div>

      {/* Main counter + stats */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '0.5rem',
        }}
      >
        <div
          style={{
            fontFamily: 'monospace',
            fontWeight: 700,
            fontSize: 'clamp(4rem, 14vw, 9rem)',
            color: '#fff',
            lineHeight: 0.9,
            letterSpacing: '-0.03em',
          }}
        >
          <span ref={counterRef}>0</span>
        </div>
        <div
          className="w-tagline"
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.85rem, 2vw, 1.2rem)',
            color: '#e879f9',
            letterSpacing: '0.08em',
            marginBottom: 'clamp(1.5rem, 4vh, 3rem)',
          }}
        >
          messaggi in 5 anni.
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            borderTop: '1px solid rgba(255,255,255,0.08)',
            paddingTop: '1.5rem',
          }}
        >
          {stats.map((stat, i) => (
            <div
              key={i}
              className="w-stat"
              style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem' }}
            >
              <span
                style={{
                  fontFamily: 'monospace',
                  fontSize: 'clamp(0.65rem, 1.3vw, 0.8rem)',
                  color: 'rgba(255,255,255,0.4)',
                  minWidth: '12ch',
                  flexShrink: 0,
                }}
              >
                {stat.label}
              </span>
              <div
                style={{
                  flex: 1,
                  height: '1px',
                  background: 'rgba(255,255,255,0.08)',
                  marginBottom: '2px',
                }}
              />
              <span
                style={{
                  fontFamily: 'monospace',
                  fontSize: 'clamp(0.85rem, 1.8vw, 1.1rem)',
                  fontWeight: 700,
                  color: stat.accent,
                  whiteSpace: 'nowrap',
                }}
              >
                {stat.value}
              </span>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontSize: 'clamp(0.6rem, 1vw, 0.72rem)',
                  color: 'rgba(255,255,255,0.3)',
                }}
              >
                {stat.note}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Page dots */}
      <div
        style={{
          display: 'flex',
          gap: '0.4rem',
          justifyContent: 'center',
          paddingBottom: '0.25rem',
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              width: i === 0 ? '1.5rem' : '0.4rem',
              height: '0.3rem',
              borderRadius: '999px',
              background: i === 0 ? '#e879f9' : 'rgba(255,255,255,0.2)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Wrapped Page 2 — Tormentoni ─────────────────────────────────────────────

function WrappedPage2() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w2-header', { opacity: 0, y: -20, duration: 0.4 });
      gsap.from('.w2-skull', {
        opacity: 0,
        scale: 0.5,
        duration: 0.5,
        delay: 0.3,
        ease: 'back.out(2)',
      });
      gsap.from('.w2-item', {
        opacity: 0,
        x: -40,
        stagger: 0.1,
        duration: 0.45,
        delay: 0.5,
        ease: 'power3.out',
      });
      gsap.from('.w2-quote', { opacity: 0, y: 20, duration: 0.5, delay: 1.0 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const items = [
    { word: 'PUAHAHA', count: '×1.294', note: 'ridere senza fiato', accent: '#e879f9' },
    { word: 'bro', count: '×1.562', note: 'ma siete amici o colleghi?', accent: '#38bdf8' },
    { word: 'vabbè', count: '×2.068', note: 'significa tutto e niente', accent: '#a78bfa' },
    { word: 'cazzo', count: '×2.591', note: 'è italiano, dai', accent: '#e879f9' },
  ];

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        background: '#060010',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        padding: 'clamp(1.5rem, 4vw, 3rem)',
      }}
    >
      {/* Radial glow */}
      <div
        style={{
          position: 'absolute',
          bottom: '-10%',
          left: '-5%',
          width: '40vw',
          height: '40vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #38bdf822 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Header */}
      <div
        className="w2-header"
        style={{
          fontFamily: 'monospace',
          fontSize: 'clamp(0.6rem, 1.2vw, 0.8rem)',
          letterSpacing: '0.2em',
          color: '#38bdf8',
          textTransform: 'uppercase',
          marginBottom: 'clamp(1rem, 3vh, 2rem)',
        }}
      >
        TORMENTONI &amp; INSIDE JOKES
      </div>

      {/* Skull feature */}
      <div
        className="w2-skull"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: 'clamp(1rem, 3vh, 2rem)',
        }}
      >
        <span style={{ fontSize: 'clamp(2.5rem, 7vw, 4.5rem)', lineHeight: 1 }}>💀</span>
        <div>
          <div
            style={{
              fontFamily: 'monospace',
              fontWeight: 700,
              fontSize: 'clamp(2rem, 6vw, 3.5rem)',
              color: '#fff',
              lineHeight: 1,
              letterSpacing: '-0.02em',
            }}
          >
            ×1.045
          </div>
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: 'clamp(0.65rem, 1.2vw, 0.8rem)',
              color: 'rgba(255,255,255,0.4)',
              marginTop: '0.2rem',
            }}
          >
            l&apos;emoji di default. 1045 &ldquo;morti&rdquo; in 5 anni.
          </div>
        </div>
      </div>

      {/* Item rows */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          paddingTop: '1rem',
          marginBottom: 'clamp(1rem, 2.5vh, 1.5rem)',
        }}
      >
        {items.map((item, i) => (
          <div
            key={i}
            className="w2-item"
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}
          >
            <span
              style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: 'clamp(0.9rem, 2vw, 1.2rem)',
                color: item.accent,
                minWidth: '8ch',
              }}
            >
              {item.word}
            </span>
            <span
              style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: 'clamp(0.85rem, 1.8vw, 1.1rem)',
                color: '#fff',
              }}
            >
              {item.count}
            </span>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.06)' }} />
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: 'clamp(0.6rem, 1vw, 0.72rem)',
                color: 'rgba(255,255,255,0.3)',
              }}
            >
              {item.note}
            </span>
          </div>
        ))}
      </div>

      {/* Quote box */}
      <div
        className="w2-quote"
        style={{
          borderLeft: '2px solid #e879f9',
          paddingLeft: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.3rem',
          flex: 1,
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.6rem, 1.1vw, 0.72rem)',
            letterSpacing: '0.15em',
            color: 'rgba(255,255,255,0.3)',
            textTransform: 'uppercase',
          }}
        >
          momento iconico — 18 set 2021
        </div>
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.75rem, 1.5vw, 0.9rem)',
            color: '#fff',
          }}
        >
          &ldquo;127 anime visti&rdquo;
        </div>
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.72rem, 1.3vw, 0.85rem)',
            color: 'rgba(255,255,255,0.5)',
            fontStyle: 'italic',
          }}
        >
          Domenico: MADONNA / MI INCHINO 🙇🏻
        </div>
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: 'clamp(0.72rem, 1.3vw, 0.85rem)',
            color: 'rgba(255,255,255,0.5)',
            fontStyle: 'italic',
          }}
        >
          Annalisa: PUAHAHAHAHAHAHAH
        </div>
      </div>

      {/* Page dots */}
      <div
        style={{
          display: 'flex',
          gap: '0.4rem',
          justifyContent: 'center',
          paddingTop: 'clamp(0.75rem, 2vh, 1.5rem)',
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              width: i === 1 ? '1.5rem' : '0.4rem',
              height: '0.3rem',
              borderRadius: '999px',
              background: i === 1 ? '#38bdf8' : 'rgba(255,255,255,0.2)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Wrapped Page 3 — Archetipi + Punchline ───────────────────────────────────

function WrappedPage3() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.w3-left', { opacity: 0, x: -60, duration: 0.6, ease: 'power3.out' });
      gsap.from('.w3-right', { opacity: 0, x: 60, duration: 0.6, delay: 0.15, ease: 'power3.out' });
      gsap.from('.w3-divider', {
        scaleY: 0,
        duration: 0.5,
        delay: 0.4,
        transformOrigin: 'top center',
        ease: 'power2.inOut',
      });
      gsap.from('.w3-punch', {
        opacity: 0,
        scale: 0.9,
        duration: 0.5,
        delay: 0.8,
        ease: 'back.out(1.4)',
      });
      gsap.from('.w3-exit', { opacity: 0, duration: 0.4, delay: 1.2 });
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
        background: '#000',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top split */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {/* Left — Domenico */}
        <div
          className="w3-left"
          style={{
            flex: 1,
            background: '#0a0a1a',
            padding: 'clamp(1.5rem, 4vw, 2.5rem)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '0.6rem',
          }}
        >
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: 'clamp(0.55rem, 1vw, 0.7rem)',
              letterSpacing: '0.2em',
              color: '#e879f9',
              textTransform: 'uppercase',
            }}
          >
            IL VERBOSO
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: 'clamp(1.2rem, 3vw, 1.8rem)',
              color: '#fff',
              fontWeight: 400,
            }}
          >
            Domenico
          </div>
          <div
            style={{
              fontFamily: 'monospace',
              fontWeight: 700,
              fontSize: 'clamp(1.8rem, 5vw, 3rem)',
              color: '#e879f9',
              lineHeight: 1,
            }}
          >
            60%
          </div>
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: 'clamp(0.55rem, 1vw, 0.7rem)',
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
                fontFamily: 'monospace',
                fontSize: 'clamp(0.65rem, 1.3vw, 0.8rem)',
                color: 'rgba(255,255,255,0.5)',
                lineHeight: 1.4,
              }}
            >
              {t}
            </div>
          ))}
        </div>

        {/* Divider */}
        <div
          className="w3-divider"
          style={{ width: '1px', background: 'rgba(255,255,255,0.08)', flexShrink: 0 }}
        />

        {/* Right — Annalisa */}
        <div
          className="w3-right"
          style={{
            flex: 1,
            background: '#07001a',
            padding: 'clamp(1.5rem, 4vw, 2.5rem)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '0.6rem',
          }}
        >
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: 'clamp(0.55rem, 1vw, 0.7rem)',
              letterSpacing: '0.2em',
              color: '#38bdf8',
              textTransform: 'uppercase',
            }}
          >
            IL GENERALE
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: 'clamp(1.2rem, 3vw, 1.8rem)',
              color: '#fff',
              fontWeight: 400,
            }}
          >
            Annalisa
          </div>
          <div
            style={{
              fontFamily: 'monospace',
              fontWeight: 700,
              fontSize: 'clamp(1.8rem, 5vw, 3rem)',
              color: '#38bdf8',
              lineHeight: 1,
            }}
          >
            40%
          </div>
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: 'clamp(0.55rem, 1vw, 0.7rem)',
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
              background: 'rgba(56,189,248,0.4)',
              margin: '0.1rem 0',
            }}
          />
          {rightTraits.map((t, i) => (
            <div
              key={i}
              style={{
                fontFamily: 'monospace',
                fontSize: 'clamp(0.65rem, 1.3vw, 0.8rem)',
                color: 'rgba(255,255,255,0.5)',
                lineHeight: 1.4,
              }}
            >
              {t}
            </div>
          ))}
        </div>
      </div>

      {/* Punchline */}
      <div
        className="w3-punch"
        style={{
          padding: 'clamp(1rem, 3vh, 1.5rem) clamp(1.5rem, 4vw, 2.5rem)',
          textAlign: 'center',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          background: '#050005',
        }}
      >
        <p
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(0.85rem, 2vw, 1.15rem)',
            fontStyle: 'italic',
            color: '#f8fafc',
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          &ldquo;60% delle parole: sue. 100% della roba importante: tua.&rdquo;
        </p>
      </div>

      {/* Page dots + exit hint */}
      <div
        className="w3-exit"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.75rem',
          background: '#050005',
        }}
      >
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: i === 2 ? '1.5rem' : '0.4rem',
                height: '0.3rem',
                borderRadius: '999px',
                background: i === 2 ? '#a78bfa' : 'rgba(255,255,255,0.2)',
              }}
            />
          ))}
        </div>
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: '0.65rem',
            color: 'rgba(255,255,255,0.2)',
            letterSpacing: '0.1em',
          }}
        >
          scorri per continuare
        </div>
      </div>
    </div>
  );
}

// ─── Enter transitions ────────────────────────────────────────────────────────

function enterTransition(scene: number | string, el: Element) {
  switch (scene) {
    case -1: {
      // INTRO
      const title = el.querySelector('.sj-title');
      const copy = el.querySelector('.sj-copy');
      const hint = el.querySelector('.sj-hint');
      fadeIn(title, 0);
      fadeIn(copy, 0.2);
      fadeIn(hint, 0.5);
      break;
    }
    case 0: {
      // Scene 01
      const badge = el.querySelector('.sj-badge');
      const photo = el.querySelector('.sj-photo-hero');
      const title = el.querySelector('.sj-title');
      const copy = el.querySelector('.sj-copy');
      fadeIn(badge, 0);
      scaleIn(photo, 0.1);
      slideUp(title, 0.3);
      fadeIn(copy, 0.5);
      break;
    }
    case 1: {
      // Scene 02 — staggered scrapbook
      const photos = Array.from(el.querySelectorAll('.sj-photo-scrap'));
      photos.forEach((p, i) => scaleIn(p, i * 0.15));
      slideUp(el.querySelector('.sj-title-block'), 0.5);
      break;
    }
    case 2: {
      // Scene 03 — split
      const left = el.querySelector('.sj-photo-left');
      const right = el.querySelector('.sj-text-right');
      slideLeft(left, 0);
      fadeIn(right, 0.3);
      break;
    }
    case 3: {
      // Scene 04 — collage
      scaleIn(el.querySelector('.sj-photo-p1'), 0);
      scaleIn(el.querySelector('.sj-photo-p2'), 0.15);
      slideUp(el.querySelector('.sj-title'), 0.3);
      break;
    }
    case 4: {
      // Scene 05 — album, mask reveal stagger
      const items = Array.from(el.querySelectorAll('.sj-album-item'));
      items.forEach((item, i) => maskReveal(item, i * 0.12));
      slideUp(el.querySelector('.sj-title'), 0.6);
      break;
    }
    case 5: {
      // Scene 06 — minimal
      const photo = el.querySelector('.sj-photo-right');
      const title = el.querySelector('.sj-title');
      const annotations = Array.from(el.querySelectorAll('.sj-annotation'));
      fadeIn(photo, 0);
      slideUp(title, 0.2);
      annotations.forEach((ann, i) => slideUp(ann, 0.3 + i * 0.12));
      break;
    }
    case 6: {
      // Scene 07 — adventure map
      const photos = Array.from(el.querySelectorAll('.sj-map-photo'));
      photos.forEach((p, i) => scaleIn(p, i * 0.15));
      // Draw SVG path
      const path = el.querySelector('.sj-map-path') as SVGPolylineElement | null;
      if (path) {
        // Approximate length via bounding box — use a fixed large dashoffset
        gsap.fromTo(
          path,
          { strokeDashoffset: 800 },
          { strokeDashoffset: 0, duration: 1.2, delay: 0.4, ease: 'power2.inOut' }
        );
        gsap.set(path, { strokeDasharray: '6 4' });
      }
      break;
    }
    case 7: {
      // Scene 08 — photo wall
      const tiles = Array.from(el.querySelectorAll('.sj-wall-tile'));
      tiles.forEach((t, i) => scaleIn(t, i * 0.08));
      slideUp(el.querySelector('.sj-title'), 0.5);
      break;
    }
    case 8: {
      // Scene 09 — cinematic slow fade
      slowFade(el);
      break;
    }
    case 9: {
      // Scene 10 — finale
      const card = el.querySelector('.sj-finale-card');
      fadeIn(el, 0);
      slideUp(card, 0.3);
      break;
    }
    default: {
      if (typeof scene === 'string') return;
      fadeIn(el, 0);
    }
  }
}

// ─── Scene sequence ───────────────────────────────────────────────────────────

export const SCENE_SEQUENCE: (number | string)[] = [
  -1,
  't0',
  0,
  1,
  2,
  'wintro',
  'w0',
  'w1',
  'w2',
  4,
  5,
  6,
  7,
  8,
  9,
  10,
];

// ─── Main component ───────────────────────────────────────────────────────────

export function StoryJourney({ onComplete }: { onComplete: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const endTextRef = useRef<HTMLParagraphElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);

  const [scene, setScene] = useState<number | string>(-1);
  const [config, setConfig] = useState<StoryConfig | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);

  // Fetch config
  useEffect(() => {
    fetch('/annalisa-story.json')
      .then((r) => r.json())
      .then(setConfig)
      .catch(console.error);
  }, []);

  // Navigate
  const navigate = useCallback(
    (dir: 'forward' | 'back') => {
      if (transitioning) return;
      if (lightbox) return;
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
    [transitioning, lightbox, scene, onComplete]
  );

  // Event listeners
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
      if (e.code === 'Escape' && lightbox) setLightbox(null);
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
  }, [navigate, lightbox]);

  // Animate scene on change
  useEffect(() => {
    if (!sceneRef.current) return;
    const ctx = gsap.context(() => {
      gsap.set(sceneRef.current!, { opacity: 0 });
      gsap.to(sceneRef.current!, {
        opacity: 1,
        duration: 0.15,
        onComplete: () => {
          if (sceneRef.current) enterTransition(scene, sceneRef.current);
        },
      });
    }, sceneRef);
    return () => ctx.revert();
  }, [scene]);

  // END state auto-redirect
  useEffect(() => {
    if (scene !== 10 || !endTextRef.current) return;
    gsap.fromTo(
      endTextRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.8, ease: 'power2.out' }
    );
    const t = setTimeout(() => onComplete(), 2000);
    return () => clearTimeout(t);
  }, [scene, onComplete]);

  const currentSceneCfg = typeof scene === 'number' ? (config?.scenes[scene] ?? null) : null;
  const showChrome = typeof scene === 'number' && scene >= 0 && scene <= 9;

  const renderScene = () => {
    if (scene === 10) {
      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <p
            ref={endTextRef}
            style={{
              color: '#fff',
              fontFamily: 'Georgia, serif',
              fontSize: 'clamp(1.2rem,3vw,2rem)',
              opacity: 0,
              textAlign: 'center',
              fontStyle: 'italic',
            }}
          >
            {config?.finalMessage ?? 'Il prossimo capitolo ti aspetta.'}
          </p>
        </div>
      );
    }

    if (scene === -1) return <SceneIntro onNext={() => navigate('forward')} />;
    if (typeof scene === 'string') {
      if (scene === 'w0') return <WrappedPage1 />;
      if (scene === 'w1') return <WrappedPage2 />;
      if (scene === 'w2') return <WrappedPage3 />;
      const cfg = TRANSITIONS[scene];
      if (!cfg) return null;
      return <SceneTransition cfg={cfg} onNext={() => navigate('forward')} />;
    }
    if (!currentSceneCfg) return null;

    switch (scene) {
      case 0:
        return <Scene01 cfg={currentSceneCfg} />;
      case 1:
        return <Scene02 cfg={currentSceneCfg} />;
      case 2:
        return <Scene03 cfg={currentSceneCfg} />;
      case 3:
        return <Scene04 cfg={currentSceneCfg} />;
      case 4:
        return <Scene05 cfg={currentSceneCfg} />;
      case 5:
        return <Scene06 cfg={currentSceneCfg} />;
      case 6:
        return <Scene07 cfg={currentSceneCfg} />;
      case 7:
        return <Scene08 cfg={currentSceneCfg} onLightbox={setLightbox} />;
      case 8:
        return <Scene09 cfg={currentSceneCfg} />;
      case 9:
        return (
          <Scene10
            cfg={currentSceneCfg}
            onComplete={onComplete}
            ctaLabel={config?.ctaLabel ?? 'Parla con Jarvis'}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <div
        ref={containerRef}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: '#000',
          overflow: 'hidden',
          overscrollBehavior: 'none',
        }}
      >
        {/* Loading state */}
        {!config && scene !== 10 && typeof scene === 'number' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <p style={{ fontFamily: 'monospace', color: '#475569', fontSize: '0.8rem' }}>
              caricamento…
            </p>
          </div>
        )}

        {/* Scene */}
        <div ref={sceneRef} style={{ position: 'absolute', inset: 0 }}>
          {renderScene()}
        </div>

        {/* Chrome — progress dots + counter */}
        {showChrome && (
          <>
            {/* Chapter counter — top right */}
            <div
              style={{
                position: 'absolute',
                top: '1.2rem',
                right: '1.5rem',
                fontFamily: 'monospace',
                fontSize: '11px',
                color: 'rgba(255,255,255,0.4)',
                letterSpacing: '0.1em',
                zIndex: 10,
              }}
            >
              {String((scene as number) + 1).padStart(2, '0')} / 10
            </div>

            {/* Progress dots — right edge */}
            <div
              style={{
                position: 'absolute',
                right: '1rem',
                top: '50%',
                transform: 'translateY(-50%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                zIndex: 10,
              }}
            >
              {Array.from({ length: 10 }, (_, i) => (
                <div
                  key={i}
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background:
                      i === scene
                        ? (currentSceneCfg?.accent ?? '#c084fc')
                        : 'rgba(255,255,255,0.2)',
                    transition: 'background 0.3s',
                  }}
                />
              ))}
            </div>
          </>
        )}

        {/* Back button — bottom left */}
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
              fontFamily: 'monospace',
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

      {/* Lightbox */}
      {lightbox && <LightboxOverlay src={lightbox} onClose={() => setLightbox(null)} />}
    </>
  );
}
