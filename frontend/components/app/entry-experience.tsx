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

  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useGSAP(
    () => {
      if (prefersReduced) return;
      gsap.from('.star', { opacity: 0, duration: 1.5, stagger: 0.01, ease: 'power2.out' });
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
      </div>
    </div>
  );
}
