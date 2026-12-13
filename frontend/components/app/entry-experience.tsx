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

  // Live canvas black hole
  const bhCanvasRef = useRef<HTMLCanvasElement>(null);

  // Section triggers
  const idleSectionRef = useRef<HTMLDivElement>(null);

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

  // Canvas black hole animation loop
  useEffect(() => {
    const canvas = bhCanvasRef.current as HTMLCanvasElement;
    if (!canvas) return;

    const TAU = Math.PI * 2;
    const TILT = 0.36; // vertical compression simulates perspective

    function mkRng(seed: number) {
      let s = seed;
      return () => {
        s ^= s << 13;
        s ^= s >> 17;
        s ^= s << 5;
        return (s >>> 0) / 0x100000000;
      };
    }

    const R0 = mkRng(42);
    const SS = Array.from({ length: 70 }, () => ({
      x: R0(),
      y: R0(),
      r: 0.8 + R0() * 1.4,
      op: 0.2 + R0() * 0.5,
    }));
    const ST = Array.from({ length: 15 }, () => ({
      x: R0(),
      y: R0(),
      r: 1.5 + R0() * 1.5,
      op: 0.35 + R0() * 0.4,
      freq: (1 + Math.round(R0() * 3)) / 10,
      ph: R0() * TAU,
    }));

    function mkBoil(sv: number, R: number, n = 80): [number, number][] {
      const rr = mkRng(sv);
      return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU;
        const d = (rr() - 0.5) * 2.5;
        return [Math.cos(a) * (R + d), Math.sin(a) * (R + d)] as [number, number];
      });
    }

    let boilPts: [number, number][][] = [];
    let boilR = 0;

    function resize() {
      const c = bhCanvasRef.current;
      if (!c) return;
      c.width = window.innerWidth;
      c.height = window.innerHeight;
      boilR = 0;
    }
    resize();
    window.addEventListener('resize', resize);

    const ctx = canvas.getContext('2d')!;
    let rafId: number;
    let t0 = 0;

    // Draw an elliptical annulus sector (tilted disk)
    const diskSlice = (rx: number, a0: number, a1: number, fill: string, alpha: number) => {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rx * TILT, 0, a0, a1);
      ctx.ellipse(0, 0, rx * 0.46, rx * 0.46 * TILT, 0, a1, a0, true);
      ctx.closePath();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    function frame(ts: number) {
      if (!t0) t0 = ts;
      const t = (ts - t0) / 1000;
      const W = canvas.width;
      const H = canvas.height;
      const sc = Math.min(W / 1920, H / 1080);
      const BHR = 150 * sc;
      const cx = W / 2;
      const cy = H / 2;
      const puls = 0.88 + 0.12 * Math.sin((TAU * t) / 8);
      const dOuter = BHR * 2.5;

      if (Math.abs(BHR - boilR) > 1) {
        boilR = BHR;
        boilPts = [mkBoil(11, BHR), mkBoil(37, BHR), mkBoil(73, BHR)];
      }
      const bp = boilPts[Math.floor(t * 12) % 3] ?? boilPts[0];

      // 1. Background
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);

      // 2. Stars
      for (const s of SS) {
        const sx = s.x * W;
        const sy = s.y * H;
        if (Math.hypot(sx - cx, sy - cy) < BHR + 15) continue;
        ctx.globalAlpha = s.op;
        ctx.fillStyle = '#e0d7ff';
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, TAU);
        ctx.fill();
      }
      for (const s of ST) {
        const sx = s.x * W;
        const sy = s.y * H;
        if (Math.hypot(sx - cx, sy - cy) < BHR + 20) continue;
        ctx.globalAlpha = s.op * (0.5 + 0.5 * Math.sin(TAU * s.freq * t + s.ph));
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 3. Outer glow (soft purple haze)
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#1e0a4a';
      ctx.beginPath();
      ctx.arc(cx, cy, BHR + 220 * sc, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#2d0a6e';
      ctx.beginPath();
      ctx.arc(cx, cy, BHR + 90 * sc, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#3b0066';
      ctx.beginPath();
      ctx.arc(cx, cy, BHR + 35 * sc, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 4. Back of disk (top half of tilted ellipse = far side, behind BH)
      ctx.save();
      ctx.translate(cx, cy);
      diskSlice(dOuter, Math.PI, TAU, '#3b0f72', 0.48 * puls);
      diskSlice(dOuter * 0.78, Math.PI * 1.1, TAU * 0.95, '#5b21b6', 0.22 * puls);
      ctx.restore();

      // 5. BH black circle (covers back of disk)
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, BHR, 0, TAU);
      ctx.fill();

      // 6. Photon ring — thin bright ellipse just outside BH shadow
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = 0.75 * puls;
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, BHR + 2 * sc, (BHR + 2 * sc) * TILT, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();

      // 7. Front of disk (bottom half = near side, in front of BH)
      ctx.save();
      ctx.translate(cx, cy);
      // Base front disk
      diskSlice(dOuter, 0, Math.PI, '#7c3aed', 0.62 * puls);
      // Bright Doppler crescent (left-bottom = approaching material)
      diskSlice(dOuter * 0.72, Math.PI * 0.55, Math.PI * 0.9, '#a855f7', 0.72 * puls);
      // Hotspot
      diskSlice(dOuter * 0.58, Math.PI * 0.6, Math.PI * 0.82, '#d946ef', 0.78 * puls);
      // Peak — white-hot core
      diskSlice(dOuter * 0.52, Math.PI * 0.63, Math.PI * 0.78, '#f0d0ff', 0.6 * puls);
      ctx.restore();

      // 8. BH boiling outline
      if (bp) {
        ctx.strokeStyle = '#1a0030';
        ctx.lineWidth = 6 * sc;
        ctx.beginPath();
        ctx.moveTo(cx + bp[0][0], cy + bp[0][1]);
        for (let i = 1; i < bp.length; i++) ctx.lineTo(cx + bp[i][0], cy + bp[i][1]);
        ctx.closePath();
        ctx.stroke();
      }

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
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

      // Video loops continuously — camera zoom is pure CSS transform via GSAP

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

      // Idle ScrollTrigger — pins for 800px; reveals BH and starts slow zoom-in
      let idleZoomTween: gsap.core.Tween | null = null;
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
          // Slow continuous zoom while idling — gives the feeling of drifting closer
          idleZoomTween = gsap.to(blackHoleLayerRef.current, {
            scale: 1.08,
            duration: 6,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
          });
        },
        onLeaveBack: () => {
          idleZoomTween?.kill();
          gsap.to(blackHoleLayerRef.current, { opacity: 0, scale: 1, duration: 0.4 });
          gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.3 });
        },
        onLeave: () => {
          idleZoomTween?.kill();
          gsap.set(blackHoleLayerRef.current, { scale: 1 });
          gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 0, duration: 0.4 });
        },
        onEnterBack: () => {
          gsap.to([idleTextRef.current, scrollHintRef.current], { opacity: 1, duration: 0.4 });
        },
      });

      // Station ScrollTriggers — background zooms toward beacon → photo dissolves in
      STATIONS.forEach((_, i) => {
        const bp = BEACON_POSITIONS[i];
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stationSectionRefs.current[i],
            start: 'top top',
            end: '+=1200',
            pin: true,
            scrub: 1,
          },
        });

        // Phase A (0 → 0.5): entire BH layer zooms toward beacon position
        tl.to(
          blackHoleLayerRef.current,
          { scale: 2.5, transformOrigin: `${bp.cx} ${bp.cy}`, ease: 'power2.in', duration: 0.5 },
          0
        );
        // beacon fades as you "arrive"
        tl.to(beaconRefs.current[i], { opacity: 0, ease: 'power2.in', duration: 0.3 }, 0.2);

        // Phase B (0.4 → 0.7): photo + text dissolve in
        tl.fromTo(
          stationPhotoRefs.current[i],
          { opacity: 0 },
          { opacity: 1, ease: 'power2.out', duration: 0.3 },
          0.4
        ).fromTo(
          stationTextRefs.current[i],
          { y: 15 },
          { y: 0, ease: 'power2.out', duration: 0.25 },
          0.52
        );

        // Phase C: hold
        tl.to({}, { duration: 0.1 });

        // Phase D: fade out photo + text, zoom back out, restore beacon
        tl.to([stationPhotoRefs.current[i], stationTextRefs.current[i]], {
          opacity: 0,
          ease: 'power2.in',
          duration: 0.3,
        })
          .to(blackHoleLayerRef.current, { scale: 1, ease: 'power2.out', duration: 0.3 }, '<0.1')
          .to(beaconRefs.current[i], { opacity: 1, ease: 'power2.out', duration: 0.2 }, '<0.1');
      });

      // After the last station, trigger the finale overlay
      ScrollTrigger.create({
        trigger: stationSectionRefs.current[STATIONS.length - 1],
        start: 'top top',
        end: '+=1200',
        onLeave: () => setShowStart(true),
        once: true,
      });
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
            background: '#000',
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

          {/* Live canvas black hole */}
          <canvas
            ref={bhCanvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          />

          {/* Station beacons — overlay on top of video */}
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
                color: '#64748b',
                fontSize: '0.75rem',
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                fontFamily: 'monospace',
              }}
            >
              ↓ scorri per esplorare
            </div>
          </div>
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
              background: '#000',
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
                  width={180}
                  height={120}
                  style={{ objectFit: 'cover', display: 'block', width: '180px', height: '120px' }}
                />
              </div>
              {/* Text below photo */}
              <div
                ref={(el) => {
                  stationTextRefs.current[i] = el;
                }}
                style={{ marginTop: '1.5rem', textAlign: 'center' }}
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
