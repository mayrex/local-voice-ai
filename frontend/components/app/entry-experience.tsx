'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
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

const SPLASH_BEATS = ['Ciao, Annalisa.', 'Benvenuta nel tuo universo personale.'];

const BEACON_POSITIONS = [
  { cx: '25%', cy: '32%' },
  { cx: '72%', cy: '20%' },
  { cx: '18%', cy: '68%' },
  { cx: '74%', cy: '66%' },
];

const STATIONS = [
  {
    id: 1,
    label: '> SCHEDA 01',
    title: 'I RICORDI',
    text: 'Ogni momento vissuto è un dato che il tuo universo custodisce. Annalisa, la tua storia è qui.',
    photo: '/experience/photos/photo_1_2026-12-13_10-16-43.jpg',
  },
  {
    id: 2,
    label: '> SCHEDA 02',
    title: 'LE CONNESSIONI',
    text: 'Le persone che hai incontrato, i legami che hai creato. Jarvis li conosce tutti.',
    photo: '/experience/photos/photo_2_2026-12-13_10-16-43.jpg',
  },
  {
    id: 3,
    label: '> SCHEDA 03',
    title: 'I PROGETTI',
    text: 'Le idee che stai costruendo prendono forma. Il futuro si pianifica adesso.',
    photo: '/experience/photos/photo_3_2026-12-13_10-16-43.jpg',
  },
  {
    id: 4,
    label: '> SCHEDA 04',
    title: 'IL FUTURO',
    text: 'Quello che verrà dipende da quello che sai. Sei pronta a esplorare?',
    photo: '/experience/photos/photo_4_2026-12-13_10-16-43.jpg',
  },
];

export function EntryExperience() {
  const router = useRouter();
  const [showStart, setShowStart] = useState(false);

  // Container
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Fixed BH layer
  const blackHoleLayerRef = useRef<HTMLDivElement>(null);

  // Idle text elements (inside BH layer)
  const idleTextRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);

  // Black hole SVG elements
  const diskRef = useRef<SVGCircleElement>(null);
  const coronaRef = useRef<SVGCircleElement>(null);
  const coreRef = useRef<SVGCircleElement>(null);
  const ringRef = useRef<SVGEllipseElement>(null);
  const ring2Ref = useRef<SVGEllipseElement>(null);

  // Black overlay inside BH layer (for suck-in phase 4)
  const suckOverlayRef = useRef<HTMLDivElement>(null);

  // Section triggers
  const idleSectionRef = useRef<HTMLDivElement>(null);
  const suckSectionRef = useRef<HTMLDivElement>(null);

  // Cominciamo overlay
  const commenceRef = useRef<HTMLDivElement>(null);

  // Station refs (array, populated via callback refs in JSX)
  const stationSectionRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const stationPhotoRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const stationTextRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);

  // Star field SVG — direct ref bypasses scope/fixed-positioning selector issue
  const starSvgRef = useRef<SVGSVGElement>(null);

  // Splash beats
  const splashSectionRefs = useRef<(HTMLDivElement | null)[]>([null, null]);
  const splashTextRefs = useRef<(HTMLDivElement | null)[]>([null, null]);

  // Station beacons — bright points in the BH space
  const beaconRefs = useRef<(SVGGElement | null)[]>([null, null, null, null]);

  // Refresh ScrollTrigger on resize
  useEffect(() => {
    const onResize = () => ScrollTrigger.refresh();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useGSAP(
    () => {
      const stars = Array.from(starSvgRef.current?.querySelectorAll('circle') ?? []);
      gsap.set([idleTextRef.current, scrollHintRef.current], { opacity: 0 });

      // Mount fade-in
      gsap.from(stars, { opacity: 0, duration: 1.5, stagger: 0.01, ease: 'power2.out' });

      // Twinkling loop — starts after mount (delay 1.5s)
      gsap.to(stars, {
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

      // Drift loop — starts after mount (delay 2s)
      gsap.to(stars, {
        attr: {
          cx: (i: number, el: Element) =>
            `${parseFloat(el.getAttribute('cx') ?? '50') + (Math.random() - 0.5) * 3}%`,
          cy: (i: number, el: Element) =>
            `${parseFloat(el.getAttribute('cy') ?? '50') + (Math.random() - 0.5) * 3}%`,
        },
        duration: () => 5 + Math.random() * 6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        stagger: { each: 0.18, from: 'random' as const },
        delay: 2,
      });

      // Ring rotation loops
      gsap.to(ringRef.current, {
        rotation: 360,
        duration: 8,
        ease: 'none',
        repeat: -1,
        transformOrigin: '50% 50%',
      });
      gsap.to(ring2Ref.current, {
        rotation: -360,
        duration: 12,
        ease: 'none',
        repeat: -1,
        transformOrigin: '50% 50%',
      });

      // Splash beats — scroll-driven Wrapped style
      splashSectionRefs.current.forEach((el, i) => {
        const tl = gsap.timeline({
          scrollTrigger: { trigger: el, start: 'top top', end: '+=400', pin: true, scrub: 1 },
        });
        tl.fromTo(
          splashTextRefs.current[i],
          { opacity: 0, scale: 0.8 },
          { opacity: 1, scale: 1, ease: 'power2.out', duration: 0.3 }
        )
          .to({}, { duration: 0.4 })
          .to(splashTextRefs.current[i], {
            opacity: 0,
            scale: 1.1,
            ease: 'power2.in',
            duration: 0.3,
          });
      });

      // Idle ScrollTrigger — pins the spacer div for 800px; reveals BH on enter
      ScrollTrigger.create({
        trigger: idleSectionRef.current,
        start: 'top top',
        end: '+=800',
        pin: true,
        onEnter: () => {
          gsap.to(blackHoleLayerRef.current, { opacity: 1, duration: 0.8, ease: 'power2.out' });
          gsap.to([idleTextRef.current, scrollHintRef.current], {
            opacity: 1,
            duration: 0.6,
            delay: 0.4,
          });
        },
        onLeaveBack: () => {
          gsap.to(blackHoleLayerRef.current, { opacity: 0, duration: 0.4 });
          gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.3 });
        },
        onLeave: () => {
          gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.4 });
        },
        onEnterBack: () => {
          gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 1, duration: 0.4 });
        },
      });

      // Station ScrollTriggers — approach beacon → dissolve to photo
      STATIONS.forEach((_, i) => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stationSectionRefs.current[i],
            start: 'top top',
            end: '+=1200',
            pin: true,
            scrub: 1,
          },
        });

        // Phase A (0 → 0.4): beacon zooms toward viewer and fades out
        tl.to(
          beaconRefs.current[i],
          { scale: 28, opacity: 0, ease: 'power2.in', duration: 0.4, transformOrigin: '50% 50%' },
          0
        );

        // Phase B (0.3 → 0.6): photo + text dissolve in
        tl.fromTo(
          stationPhotoRefs.current[i],
          { opacity: 0 },
          { opacity: 1, ease: 'power2.out', duration: 0.3 },
          0.3
        ).fromTo(
          stationTextRefs.current[i],
          { opacity: 0, y: 15 },
          { opacity: 1, y: 0, ease: 'power2.out', duration: 0.25 },
          0.42
        );

        // Phase C (0.55 → 0.65): hold
        tl.to({}, { duration: 0.1 });

        // Phase D (0.65 → 1.0): fade out photo + text, restore beacon
        tl.to([stationPhotoRefs.current[i], stationTextRefs.current[i]], {
          opacity: 0,
          ease: 'power2.in',
          duration: 0.3,
        }).to(
          beaconRefs.current[i],
          { scale: 1, opacity: 1, ease: 'power2.out', duration: 0.2 },
          '<0.1'
        );
      });

      // Suck-in timeline
      const suckTl = gsap.timeline({
        onComplete: () => setShowStart(true),
        scrollTrigger: {
          trigger: suckSectionRef.current,
          start: 'top top',
          end: '+=1000',
          pin: true,
          scrub: 1,
        },
      });

      // Kill ring loops so suck-in timeline controls the rings cleanly
      suckTl.add(() => {
        gsap.killTweensOf(ringRef.current, 'rotation');
        gsap.killTweensOf(ring2Ref.current, 'rotation');
      }, 0);

      // 0 → 0.3: stars converge to center (overwrite: true kills drift loops)
      suckTl.to(
        stars,
        { attr: { cx: '50%', cy: '50%' }, ease: 'power2.in', duration: 0.3, overwrite: true },
        0
      );

      // 0.3 → 0.55: stars vanish (overwrite: 'auto' kills twinkling loop)
      suckTl.to(stars, { opacity: 0, ease: 'power2.in', duration: 0.25, overwrite: 'auto' }, 0.3);

      // 0.55 → 0.9: corona + disk fill screen
      suckTl
        .to(coronaRef.current, { scale: 15, ease: 'power4.in', transformOrigin: '50% 50%' }, 0.55)
        .to(diskRef.current, { scale: 10, ease: 'power4.in', transformOrigin: '50% 50%' }, 0.6);

      // 0.85 → 1.0: overlay fades in
      suckTl.to(suckOverlayRef.current, { opacity: 1, ease: 'power2.in', duration: 0.1 }, 0.85);
    },
    { scope: wrapperRef }
  );

  useEffect(() => {
    if (!showStart || !commenceRef.current) return;
    gsap.from(commenceRef.current, { opacity: 0, duration: 1, ease: 'power2.out' });
    gsap.from('.cominciamo-child', {
      opacity: 0,
      y: 20,
      duration: 0.8,
      stagger: 0.2,
      delay: 0.3,
      ease: 'power2.out',
    });
  }, [showStart]);

  return (
    <>
      <div ref={wrapperRef}>
        {/* Fixed BH layer — always in viewport */}
        <div
          ref={blackHoleLayerRef}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1,
            background: '#0a0a12',
            overflow: 'hidden',
            opacity: 0,
          }}
        >
          {/* Stars SVG */}
          <svg
            ref={starSvgRef}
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
            {/* Station beacons — bright destination points */}
            {BEACON_POSITIONS.map((bp, i) => (
              <g
                key={i}
                ref={(el) => {
                  beaconRefs.current[i] = el;
                }}
              >
                <circle
                  cx={bp.cx}
                  cy={bp.cy}
                  r="18"
                  fill="white"
                  opacity="0.08"
                  style={{ filter: 'blur(10px)' }}
                />
                <circle
                  cx={bp.cx}
                  cy={bp.cy}
                  r="6"
                  fill="white"
                  opacity="0.6"
                  style={{ filter: 'blur(2px)' }}
                />
                <circle cx={bp.cx} cy={bp.cy} r="2.5" fill="#e0d7ff" opacity="1" />
              </g>
            ))}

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

          {/* Idle text */}
          <div
            ref={idleTextRef}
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
                fontFamily: 'monospace',
              }}
            >
              Ciao, Annalisa.
            </h1>
            <p
              style={{
                fontSize: 'clamp(1rem, 2vw, 1.25rem)',
                color: '#94a3b8',
                margin: 0,
                fontFamily: 'monospace',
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
                fontFamily: 'monospace',
              }}
            >
              ↓ scorri per esplorare
            </div>
          </div>

          {/* Suck-in black overlay */}
          <div
            ref={suckOverlayRef}
            style={{
              position: 'absolute',
              inset: 0,
              background: '#000',
              opacity: 0,
              pointerEvents: 'none',
            }}
          />
        </div>

        {/* Splash beats — Wrapped style */}
        {SPLASH_BEATS.map((text, i) => (
          <div
            key={i}
            ref={(el) => {
              splashSectionRefs.current[i] = el;
            }}
            style={{
              height: '100vh',
              background: '#0a0a12',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              zIndex: 3,
            }}
          >
            <div
              ref={(el) => {
                splashTextRefs.current[i] = el;
              }}
              style={{ opacity: 0, textAlign: 'center', padding: '0 2rem' }}
            >
              <p
                style={{
                  fontFamily: 'monospace',
                  color: '#a78bfa',
                  fontSize: 'clamp(2rem, 6vw, 4.5rem)',
                  fontWeight: 700,
                  margin: 0,
                  letterSpacing: '-0.02em',
                }}
              >
                {text}
              </p>
            </div>
          </div>
        ))}

        {/* Idle trigger — transparent spacer, pin holds user at BH view */}
        <div ref={idleSectionRef} style={{ height: '100vh' }} />

        {/* Photo stations */}
        {STATIONS.map((station, i) => (
          <div
            key={station.id}
            ref={(el) => {
              stationSectionRefs.current[i] = el;
            }}
            style={{
              height: '100vh',
              background: 'transparent',
              position: 'relative',
              zIndex: 2,
            }}
          >
            {/* Photo + text container — absolutely positioned in upper area */}
            <div
              ref={(el) => {
                stationPhotoRefs.current[i] = el;
              }}
              style={{
                position: 'absolute',
                top: '8vh',
                left: 0,
                right: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                opacity: 0,
              }}
            >
              {/* Photo frame */}
              <div
                style={{
                  border: '1px solid rgba(124, 58, 237, 0.6)',
                  boxShadow:
                    '0 0 40px rgba(124, 58, 237, 0.4), inset 0 0 20px rgba(124, 58, 237, 0.1)',
                  borderRadius: '2px',
                  overflow: 'hidden',
                }}
              >
                <Image
                  src={station.photo}
                  alt={station.title}
                  width={380}
                  height={250}
                  style={{ objectFit: 'cover', display: 'block' }}
                />
              </div>
              {/* Text below photo */}
              <div
                ref={(el) => {
                  stationTextRefs.current[i] = el;
                }}
                style={{ marginTop: '1.5rem', textAlign: 'center', opacity: 0 }}
              >
                <div
                  style={{
                    fontFamily: 'monospace',
                    color: '#38bdf8',
                    fontSize: '0.75rem',
                    letterSpacing: '0.2em',
                    marginBottom: '0.5rem',
                  }}
                >
                  {station.label}
                </div>
                <h2
                  style={{
                    fontFamily: 'monospace',
                    color: '#a78bfa',
                    fontSize: 'clamp(1.2rem, 3vw, 2rem)',
                    fontWeight: 700,
                    margin: '0 0 1rem',
                    letterSpacing: '0.1em',
                  }}
                >
                  {station.title}
                </h2>
                <p
                  style={{
                    fontFamily: 'monospace',
                    color: '#94a3b8',
                    fontSize: 'clamp(0.85rem, 1.5vw, 1rem)',
                    maxWidth: '500px',
                    lineHeight: 1.7,
                    margin: '0 auto',
                  }}
                >
                  {station.text}
                </p>
              </div>
            </div>
          </div>
        ))}

        {/* Suck-in trigger — transparent (BH visible through, z-index 0) */}
        <div ref={suckSectionRef} style={{ height: '100vh', position: 'relative', zIndex: 0 }} />
      </div>

      {showStart && (
        <div
          ref={commenceRef}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: '#000',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1.5rem',
          }}
        >
          <h1
            className="cominciamo-child"
            style={{
              fontSize: 'clamp(2.5rem, 7vw, 5rem)',
              color: '#a78bfa',
              fontFamily: 'monospace',
              fontWeight: 700,
              margin: 0,
              letterSpacing: '-0.02em',
            }}
          >
            Cominciamo dall&apos;inizio.
          </h1>
          <p
            className="cominciamo-child"
            style={{
              color: '#94a3b8',
              fontFamily: 'monospace',
              margin: 0,
              fontSize: 'clamp(1rem, 2vw, 1.25rem)',
            }}
          >
            Il tuo universo ti attende.
          </p>
          <button
            className="cominciamo-child"
            onClick={() => router.push('/knowledge-graph')}
            style={{
              marginTop: '1rem',
              border: '1px solid #7c3aed',
              background: 'transparent',
              color: '#a78bfa',
              fontFamily: 'monospace',
              fontSize: '1rem',
              letterSpacing: '0.15em',
              padding: '0.75rem 2.5rem',
              cursor: 'pointer',
            }}
          >
            [ INIZIA ]
          </button>
        </div>
      )}
    </>
  );
}
