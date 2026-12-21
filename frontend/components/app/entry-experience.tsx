'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ExperienceControls, markStorySeen } from '@/components/app/experience-controls';
import { PhotoAlbumExperience } from '@/components/app/photo-album';
import { SceneIntro, StoryJourney } from '@/components/app/story-journey';
import { WrappedTransition } from '@/components/app/wrapped-transition';
import { startAudio, stopAudio } from '@/lib/audio-manager';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SPLASH_BEATS = ['Ciao, Annalisa.', 'Benvenuta in Jarvis'];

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
    text: 'Quando ci siamo conosciuti eravamo molto shy baka...',
    photo: '/experience/photos/photo_1_2026-12-13_10-16-43.jpg',
  },
  {
    id: 2,
    label: '> SCHEDA 02',
    title: 'LE CONNESSIONI',
    text: 'Abbiamo conosciuto tante persone, tra cui il nostro fantastico gruppo di amici',
    photo: '/experience/photos/photo_2_2026-12-13_10-16-43.jpg',
  },
  {
    id: 3,
    label: '> SCHEDA 03',
    title: 'I PROGETTI',
    text: 'Negli anni abbiamo fatto tante cose. Siamo i più forti afammock',
    photo: '/experience/photos/photo_3_2026-12-13_10-16-43.jpg',
  },
  {
    id: 4,
    label: '> SCHEDA 04',
    title: 'IL FUTURO',
    text: 'In futuro saremo ingegneri che lavoreranno in F1 (te aerodinamica io struttura) CALMA',
    photo: '/experience/photos/photo_4_2026-12-13_10-16-43.jpg',
  },
];

export function EntryExperience() {
  const router = useRouter();
  const [appPhase, setAppPhase] = useState<'entry' | 'intro' | 'album' | 'transition' | 'wrapped'>(
    'entry'
  );

  const goToJarvis = () => {
    markStorySeen();
    stopAudio();
    router.push('/voice');
  };

  // Leaving the story by any route (back button, sidebar link) ends its soundtrack.
  useEffect(() => () => stopAudio(), []);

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

  // Station refs (array, populated via callback refs in JSX)
  const stationSectionRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const stationPhotoRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const stationTextRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);

  // Splash beats
  const splashSectionRefs = useRef<(HTMLDivElement | null)[]>([null, null]);
  const splashTextRefs = useRef<(HTMLDivElement | null)[]>([null, null]);
  const firstHintRef = useRef<HTMLDivElement>(null);

  // Station beacons — bright points in the BH space
  const beaconRefs = useRef<(SVGGElement | null)[]>([null, null, null, null]);

  // Start audio on first real user-activation event. No `once` — if play()
  // is blocked the listener must stay alive for the next gesture.
  useEffect(() => {
    const tryStart = () => startAudio('/music/milk-cassette-x.mp3');
    document.addEventListener('click', tryStart);
    document.addEventListener('keydown', tryStart);
    document.addEventListener('touchstart', tryStart);
    return () => {
      document.removeEventListener('click', tryStart);
      document.removeEventListener('keydown', tryStart);
      document.removeEventListener('touchstart', tryStart);
    };
  }, []);

  // Refresh ScrollTrigger on resize
  useEffect(() => {
    const onResize = () => ScrollTrigger.refresh();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Canvas black hole animation loop — runs only while the scroll home is on screen;
  // the overlays (intro/album/wrapped) cover it, so the last frame just stays painted.
  useEffect(() => {
    const canvas = bhCanvasRef.current as HTMLCanvasElement;
    if (!canvas || appPhase !== 'entry') return;
    const reduceMotion = prefersReducedMotion();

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
    let dpr = 1;
    let rafId = 0;

    function resize() {
      const c = bhCanvasRef.current;
      if (!c) return;
      // Backing store at device resolution (capped at 2x for fill-rate); drawing stays in CSS px.
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(window.innerWidth * dpr);
      c.height = Math.round(window.innerHeight * dpr);
      boilR = 0;
      // Resizing clears the canvas: a static (reduced-motion) frame must be repainted.
      if (reduceMotion) rafId = requestAnimationFrame(frame);
    }

    const ctx = canvas.getContext('2d')!;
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
      const W = canvas.width / dpr;
      const H = canvas.height / dpr;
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
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

      // Reduced motion: one static frame, no pulsing/boiling loop.
      if (!reduceMotion) rafId = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener('resize', resize);
    if (!reduceMotion) rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [appPhase]);

  useGSAP(
    () => {
      // shortcut: read once at mount, a mid-visit OS toggle applies on reload; upgrade to gsap.matchMedia() if needed
      const reduceMotion = prefersReducedMotion();
      gsap.set([idleTextRef.current, scrollHintRef.current], { opacity: 0 });

      // Splash beats — scroll-driven Wrapped style
      splashSectionRefs.current.forEach((el, i) => {
        const tl = gsap.timeline({
          scrollTrigger: { trigger: el, start: 'top top', end: '+=400', pin: true, scrub: 1 },
        });
        if (i === 0) {
          // First paint shows the greeting; scrolling only takes it away.
          gsap.set(splashTextRefs.current[i], { opacity: 1, scale: 1 });
          gsap.to(firstHintRef.current, {
            opacity: 0,
            scrollTrigger: { trigger: el, start: 'top top', end: '+=120', scrub: true },
          });
        } else {
          tl.fromTo(
            splashTextRefs.current[i],
            { opacity: 0, scale: reduceMotion ? 1 : 0.8 },
            { opacity: 1, scale: 1, ease: 'power2.out', duration: 0.3 }
          );
        }
        tl.to({}, { duration: 0.4 }).to(splashTextRefs.current[i], {
          opacity: 0,
          scale: reduceMotion ? 1 : 1.1,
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
            overwrite: true,
            opacity: 1,
            duration: 0.6,
            delay: 0.4,
          });
          // Slow continuous zoom while idling — gives the feeling of drifting closer
          if (reduceMotion) return;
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
          gsap.to([idleTextRef.current, scrollHintRef.current], {
            overwrite: true,
            opacity: 0,
            duration: 0.3,
          });
        },
        onLeave: () => {
          idleZoomTween?.kill();
          gsap.set(blackHoleLayerRef.current, { scale: 1 });
          gsap.to([idleTextRef.current, scrollHintRef.current], {
            overwrite: true,
            opacity: 0,
            duration: 0.4,
          });
        },
        onEnterBack: () => {
          gsap.to([idleTextRef.current, scrollHintRef.current], {
            overwrite: true,
            opacity: 1,
            duration: 0.4,
          });
        },
      });

      // Station ScrollTriggers — background zooms toward beacon → photo dissolves in
      STATIONS.forEach((_, i) => {
        const bp = BEACON_POSITIONS[i];
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stationSectionRefs.current[i],
            start: 'top top',
            end: '+=1800',
            pin: true,
            scrub: 1,
          },
        });

        // Phase A (0 → 0.5): entire BH layer zooms toward beacon position
        tl.to(
          blackHoleLayerRef.current,
          {
            // Big scroll-linked zooms are a vestibular trigger: keep the layer still under reduced motion
            scale: reduceMotion ? 1 : 2.5,
            transformOrigin: `${bp.cx} ${bp.cy}`,
            ease: 'power2.in',
            duration: 0.5,
          },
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

        // Phase C: hold — long enough to read the caption at a normal scroll pace
        tl.to({}, { duration: 0.6 });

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
        end: '+=2400',
        onLeave: () => setAppPhase('intro'),
        once: true,
      });
    },
    { scope: wrapperRef }
  );

  return (
    <>
      <div
        ref={wrapperRef}
        inert={appPhase !== 'entry'}
        onClick={() => startAudio('/music/milk-cassette-x.mp3')}
      >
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
              // Title above the black hole, hint below it: no text over the bright disk
              justifyContent: 'space-between',
              padding: 'clamp(4rem, 13vh, 9rem) 2rem clamp(2rem, 8vh, 5rem)',
              textAlign: 'center',
              pointerEvents: 'none',
              textShadow: '0 0 24px #000, 0 0 8px #000',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h1
                style={{
                  fontSize: 'clamp(2.5rem, 7vw, 5rem)',
                  fontWeight: 900,
                  color: '#a78bfa',
                  margin: 0,
                  letterSpacing: '-0.02em',
                  fontFamily: 'var(--font-public-sans)',
                }}
              >
                Ciao, Annalisa.
              </h1>
              <p
                style={{
                  fontSize: 'clamp(1rem, 2vw, 1.25rem)',
                  color: '#94a3b8',
                  margin: 0,
                  fontFamily: 'var(--font-public-sans)',
                }}
              >
                Jarvis ti aspetta
              </p>
            </div>
            <div
              ref={scrollHintRef}
              style={{
                color: '#94a3b8',
                fontSize: '0.75rem',
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                fontFamily: 'var(--font-commit-mono)',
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
                  fontFamily: 'var(--font-public-sans)',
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
            {i === 0 && (
              <div
                ref={firstHintRef}
                style={{
                  position: 'absolute',
                  bottom: 'clamp(2rem, 8vh, 5rem)',
                  left: 0,
                  right: 0,
                  textAlign: 'center',
                  color: '#94a3b8',
                  fontSize: '0.75rem',
                  letterSpacing: '0.15em',
                  textTransform: 'uppercase',
                  fontFamily: 'var(--font-commit-mono)',
                }}
              >
                ↓ scorri per iniziare
              </div>
            )}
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
                  width={540}
                  height={360}
                  style={{
                    objectFit: 'cover',
                    display: 'block',
                    width: 'min(540px, 70vw, calc(46vh * 1.5))',
                    height: 'auto',
                    aspectRatio: '3 / 2',
                  }}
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
                    fontFamily: 'var(--font-commit-mono)',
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
                    fontFamily: 'var(--font-public-sans)',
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
                    fontFamily: 'var(--font-public-sans)',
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

        {/* Spacer — scroll room for the finale trigger (end: +=2400, past the 1800px last pin).
            Without it the scroll ends ~1200px into the trigger, onLeave never fires. */}
        <div style={{ height: '1200px', background: '#000' }} />
      </div>

      {appPhase === 'intro' && <SceneIntro onNext={() => setAppPhase('album')} />}
      {appPhase === 'album' && (
        <PhotoAlbumExperience onContinue={() => setAppPhase('transition')} />
      )}
      {appPhase === 'transition' && <WrappedTransition onComplete={() => setAppPhase('wrapped')} />}
      {appPhase === 'wrapped' && <StoryJourney onComplete={goToJarvis} />}
      <ExperienceControls onSkip={goToJarvis} />
    </>
  );
}
