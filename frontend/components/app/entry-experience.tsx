'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STAR_COUNT = 90;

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
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const diskRef = useRef<SVGCircleElement>(null);
  const coronaRef = useRef<SVGCircleElement>(null);
  const coreRef = useRef<SVGCircleElement>(null);
  const ringRef = useRef<SVGEllipseElement>(null);
  const ring2Ref = useRef<SVGEllipseElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const navigated = useRef(false);

  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Refresh ScrollTrigger on resize (auto-handled by GSAP but kept per plan)
  useEffect(() => {
    const onResize = () => ScrollTrigger.refresh();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useGSAP(
    () => {
      if (prefersReduced) {
        navigated.current = true;
        router.push('/knowledge-graph');
        return;
      }

      // --- Mount animations (not scroll-driven) ---
      gsap.from('.star', { opacity: 0, duration: 1.5, stagger: 0.01, ease: 'power2.out' });
      gsap.from(textRef.current, {
        opacity: 0,
        y: 30,
        duration: 1.2,
        delay: 0.8,
        ease: 'power2.out',
      });
      gsap.to(scrollHintRef.current, {
        y: 8,
        duration: 1,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        delay: 2,
      });

      // --- Continuous star twinkling (starts after mount fade-in) ---
      gsap.to('.star', {
        opacity: (i: number, el: Element) => {
          const base = parseFloat(el.getAttribute('opacity') ?? '0.5');
          return Math.max(0.05, base + (Math.random() - 0.5) * 0.45);
        },
        duration: () => 1.5 + Math.random() * 2.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        stagger: { each: 0.07, from: 'random' as const },
        delay: 1.5,
      });

      // --- Continuous slow star drift ---
      gsap.to('.star', {
        attr: {
          cx: (i: number, el: Element) => {
            const cx = parseFloat(el.getAttribute('cx') ?? '50');
            return `${cx + (Math.random() - 0.5) * 3}%`;
          },
          cy: (i: number, el: Element) => {
            const cy = parseFloat(el.getAttribute('cy') ?? '50');
            return `${cy + (Math.random() - 0.5) * 3}%`;
          },
        },
        duration: () => 5 + Math.random() * 6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        stagger: { each: 0.18, from: 'random' as const },
        delay: 2,
      });

      // --- Initial state for black hole elements ---
      gsap.set(coronaRef.current, { scale: 0, transformOrigin: '50% 50%' });
      gsap.set(diskRef.current, { scale: 0, transformOrigin: '50% 50%' });
      gsap.set('.inner-halo', { scale: 0, transformOrigin: '50% 50%' });
      gsap.set(coreRef.current, { scale: 0, transformOrigin: '50% 50%' });
      gsap.set(ringRef.current, { opacity: 0, transformOrigin: '50% 50%' });
      gsap.set(ring2Ref.current, { opacity: 0, transformOrigin: '50% 50%' });
      gsap.set(overlayRef.current, { opacity: 0 });

      // --- ScrollTrigger scrub timeline ---
      const tl = gsap.timeline({
        onComplete: () => {
          if (!navigated.current) {
            navigated.current = true;
            router.push('/knowledge-graph');
          }
        },
        scrollTrigger: {
          trigger: wrapperRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1,
          pin: canvasRef.current,
        },
      });

      // Phase 1 (0 → 0.3): text exits, stars converge
      tl.to(textRef.current, { opacity: 0, y: -60, ease: 'power2.in' }, 0).to(
        '.star',
        {
          attr: {
            cx: (i: number, el: Element) => {
              const cx = parseFloat(el.getAttribute('cx') ?? '50');
              return cx + (50 - cx) * 0.3 + '%';
            },
            cy: (i: number, el: Element) => {
              const cy = parseFloat(el.getAttribute('cy') ?? '50');
              return cy + (50 - cy) * 0.3 + '%';
            },
          },
          ease: 'none',
          duration: 0.3,
          overwrite: 'auto',
        },
        0
      );

      // Phase 2 (0.25 → 0.65): black hole materializes — corona first, then disk, halo, core
      tl.to(coronaRef.current, { scale: 1, ease: 'power2.out', transformOrigin: '50% 50%' }, 0.25)
        .to(
          diskRef.current,
          { scale: 1, ease: 'elastic.out(1,0.5)', transformOrigin: '50% 50%' },
          0.3
        )
        .to('.inner-halo', { scale: 1, ease: 'back.out(2)', transformOrigin: '50% 50%' }, 0.38)
        .to(coreRef.current, { scale: 1, ease: 'back.out(2)', transformOrigin: '50% 50%' }, 0.42);

      // Phase 3 (0.6 → 0.85): dual rings materialize + counter-rotate; stars spiral in
      tl.to(
        ringRef.current,
        { opacity: 1, rotation: 360, ease: 'none', transformOrigin: '50% 50%' },
        0.6
      )
        .to(
          ring2Ref.current,
          { opacity: 0.65, rotation: -360, ease: 'none', transformOrigin: '50% 50%' },
          0.6
        )
        .to(
          '.star',
          {
            opacity: 0,
            attr: { cx: '50%', cy: '50%' },
            ease: 'power2.in',
            stagger: { each: 0.002, from: 'random' as const },
            duration: 0.25,
            overwrite: 'auto',
          },
          0.6
        );

      // Phase 4 (0.85 → 1.0): black hole fills screen, fade to black
      tl.to(diskRef.current, { scale: 10, ease: 'power4.in', transformOrigin: '50% 50%' }, 0.85).to(
        overlayRef.current,
        { opacity: 1, ease: 'power2.in', duration: 0.1 },
        0.9
      );
    },
    { scope: wrapperRef, dependencies: [prefersReduced] }
  );

  return (
    <div ref={wrapperRef} data-testid="entry-experience" style={{ height: '500vh' }}>
      {/* Pinned canvas */}
      <div
        ref={canvasRef}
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

        {/* Black hole SVG layer */}
        <svg
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            overflow: 'visible',
          }}
        >
          <defs>
            <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7c6af7" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#f97316" stopOpacity="1" />
              <stop offset="100%" stopColor="#7c6af7" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="ring2Gradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.5" />
              <stop offset="50%" stopColor="#818cf8" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          {/* Outer corona */}
          <circle
            ref={coronaRef}
            cx="50%"
            cy="50%"
            r="300"
            fill="#1e1b4b"
            style={{ filter: 'blur(70px)' }}
          />
          {/* Outer glow disk */}
          <circle
            ref={diskRef}
            cx="50%"
            cy="50%"
            r="180"
            fill="#5b21b6"
            style={{ filter: 'blur(28px)' }}
          />
          {/* Inner bright halo */}
          <circle
            cx="50%"
            cy="50%"
            r="90"
            fill="#7c3aed"
            className="inner-halo"
            style={{ filter: 'blur(14px)' }}
          />
          {/* Outer accretion ring */}
          <ellipse
            ref={ring2Ref}
            cx="50%"
            cy="50%"
            rx="210"
            ry="52"
            fill="none"
            stroke="url(#ring2Gradient)"
            strokeWidth="3"
          />
          {/* Primary accretion ring */}
          <ellipse
            ref={ringRef}
            cx="50%"
            cy="50%"
            rx="155"
            ry="39"
            fill="none"
            stroke="url(#ringGradient)"
            strokeWidth="8"
          />
          {/* Black core */}
          <circle ref={coreRef} cx="50%" cy="50%" r="50" fill="#000000" />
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
          <p style={{ fontSize: 'clamp(1rem, 2vw, 1.25rem)', color: '#94a3b8', margin: 0 }}>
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

        {/* Full-screen fade overlay (phase 4) */}
        <div
          ref={overlayRef}
          style={{
            position: 'absolute',
            inset: 0,
            background: '#000',
            opacity: 0,
            pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
}
