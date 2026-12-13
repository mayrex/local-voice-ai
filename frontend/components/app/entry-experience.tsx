'use client';

import { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STAR_COUNT = 90;

// Deterministic LCG so star positions match on SSR + client
function lcg(seed: number) {
  return (1664525 * seed + 1013904223) % 100000;
}

const STARS = Array.from({ length: STAR_COUNT }, (_, i) => {
  const s1 = lcg(i * 7 + 1);
  const s2 = lcg(i * 13 + 3);
  const s3 = lcg(i * 17 + 5);
  return {
    cx: `${(s1 % 1000) / 10}%`,
    cy: `${(s2 % 1000) / 10}%`,
    r: s3 % 3 === 0 ? 1.5 : 1,
    opacity: 0.3 + (s3 % 60) / 100,
  };
});

export function EntryExperience() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);

  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useGSAP(
    () => {
      if (prefersReduced) return;

      // Stars fade in
      gsap.from('.star', { opacity: 0, duration: 1.5, stagger: 0.01, ease: 'power2.out' });

      // Splash text appears after stars
      gsap.from(textRef.current, {
        opacity: 0,
        y: 30,
        duration: 1.2,
        delay: 0.8,
        ease: 'power2.out',
      });

      // Scroll hint bounce loop
      gsap.to(scrollHintRef.current, {
        y: 8,
        duration: 1,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        delay: 2,
      });
    },
    { scope: wrapperRef }
  );

  return (
    <div ref={wrapperRef} data-testid="entry-experience" style={{ height: '500vh' }}>
      {/* Pinned canvas */}
      <div
        style={{
          height: '100vh',
          width: '100%',
          background: '#0a0a12',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Star field */}
        <svg
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
          }}
        >
          {STARS.map((s, i) => (
            <circle
              key={i}
              className="star"
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="white"
              opacity={s.opacity}
            />
          ))}
        </svg>

        {/* Splash text */}
        <div
          ref={textRef}
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <h1
            style={{
              fontSize: 'clamp(2.5rem, 7vw, 5rem)',
              fontWeight: 700,
              color: '#a78bfa',
              margin: 0,
              letterSpacing: '-0.02em',
            }}
          >
            Ciao, Annalisa.
          </h1>
          <p
            style={{
              fontSize: 'clamp(1rem, 2vw, 1.25rem)',
              color: '#94a3b8',
              margin: 0,
            }}
          >
            Il tuo universo personale ti aspetta.
          </p>
          <div
            ref={scrollHintRef}
            style={{
              marginTop: '2rem',
              color: '#475569',
              fontSize: '0.75rem',
              letterSpacing: '0.15em',
              textTransform: 'uppercase',
            }}
          >
            ↓ scorri per esplorare
          </div>
        </div>
      </div>
    </div>
  );
}
