'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

export function WrappedTransition({ onComplete }: { onComplete: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const burstRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Reduced motion: no burst, slam or zoom — a short cross-fade into the Wrapped.
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap
          .timeline()
          .from(containerRef.current, { opacity: 0, duration: 0.3 })
          .to(containerRef.current, { opacity: 0, duration: 0.3 }, 1)
          .call(onComplete, [], 1.3);
        return;
      }
      const tl = gsap.timeline();

      // 0s — neon burst expands
      tl.fromTo(
        burstRef.current,
        { scale: 0, opacity: 1 },
        { scale: 2.2, opacity: 0.7, duration: 0.6, ease: 'power4.out' },
        0
      );

      // 0.1s — "WRAPPED" slams down
      tl.from('.wt-title', { y: -200, opacity: 0, duration: 0.6, ease: 'expo.out' }, 0.1);

      // 0.4s — subtitle slides up
      tl.from('.wt-sub', { y: 60, opacity: 0, duration: 0.5, ease: 'expo.out' }, 0.4);

      // 0.6s — year badge fades in
      tl.from('.wt-year', { opacity: 0, duration: 0.4 }, 0.6);

      // 0.8s — burst pulses
      tl.to(
        burstRef.current,
        { scale: 2.42, duration: 0.3, ease: 'sine.inOut', yoyo: true, repeat: 1 },
        0.8
      );

      // 1.8s — everything blasts outward
      tl.to(
        containerRef.current,
        { scale: 1.4, opacity: 0, duration: 0.4, ease: 'power3.in' },
        1.8
      );

      // 2.2s — call onComplete
      tl.call(onComplete, [], 2.2);
    }, containerRef);
    return () => ctx.revert();
  }, [onComplete]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Neon burst layer */}
      <div
        ref={burstRef}
        style={{
          position: 'absolute',
          inset: '-50%',
          // Kept behind the title, fading out before the subtitle: white on #c77dff was ~2.6:1.
          background:
            'radial-gradient(circle, rgba(199,125,255,0.6) 0%, rgba(124,58,237,0.35) 18%, transparent 34%)',
          borderRadius: '50%',
          transformOrigin: 'center',
          pointerEvents: 'none',
          opacity: 0,
        }}
      />

      <h1
        className="wt-title"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 900,
          fontSize: 'clamp(5rem,18vw,14rem)',
          color: '#ffffff',
          lineHeight: 1,
          letterSpacing: '-0.04em',
          margin: 0,
          position: 'relative',
          zIndex: 1,
        }}
      >
        WRAPPED
      </h1>

      <p
        className="wt-sub"
        style={{
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 600,
          fontSize: 'clamp(1rem,2.5vw,1.6rem)',
          color: '#ffffff',
          textShadow: '0 2px 18px rgba(9,9,15,0.9)',
          margin: '0.5rem 0 0',
          position: 'relative',
          zIndex: 1,
        }}
      >
        della nostra chat
      </p>

      <p
        className="wt-year"
        style={{
          fontFamily: 'var(--font-commit-mono)',
          fontSize: 'clamp(0.7rem,1.5vw,0.95rem)',
          color: 'rgba(255,255,255,0.75)',
          textShadow: '0 2px 12px rgba(9,9,15,0.9)',
          letterSpacing: '0.2em',
          margin: '1rem 0 0',
          position: 'relative',
          zIndex: 1,
        }}
      >
        • 2021–2026 •
      </p>
    </div>
  );
}
