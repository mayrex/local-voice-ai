'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowDown } from '@phosphor-icons/react';
import { BlackHole } from '@/components/app/black-hole';
import { ExperienceControls, markStorySeen } from '@/components/app/experience-controls';
import { JarvisFinale } from '@/components/app/jarvis-finale';
import { LetterExperience } from '@/components/app/letter-experience';
import { PhotoAlbumExperience } from '@/components/app/photo-album';
import { SceneIntro, StoryJourney } from '@/components/app/story-journey';
import { STORY_BTN } from '@/components/app/story-nav';
import { STATIONS, STORY_PHASE_KEY, restartStory } from '@/components/app/story-stations';
import { WrappedTransition } from '@/components/app/wrapped-transition';
import { STORY_MUSIC, startAudio, stopAudio } from '@/lib/audio-manager';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SPLASH_BEATS = ['Ciao, Annalisa.', 'Benvenuta in Jarvis'];

// Scroll length of each station's pinned zoom → photo → hold → zoom-out.
const STATION_PIN = 1400;
// Middle of the hold, where the photo and caption are fully shown.
const STATION_HOLD = STATION_PIN * 0.6;

type Phase = 'entry' | 'intro' | 'album' | 'transition' | 'wrapped' | 'letter' | 'finale';

const BEACON_POSITIONS = [
  { cx: '25%', cy: '32%' },
  { cx: '72%', cy: '20%' },
  { cx: '18%', cy: '68%' },
  { cx: '74%', cy: '66%' },
];

export function EntryExperience() {
  const router = useRouter();
  const [appPhase, setAppPhase] = useState<Phase>('entry');

  // Restore first, then save: on mount the save below runs with 'entry' only after this read.
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(STORY_PHASE_KEY);
      if (saved === 'intro' || saved === 'album' || saved === 'wrapped' || saved === 'letter')
        setAppPhase(saved);
    } catch {
      /* private mode */
    }
  }, []);
  useEffect(() => {
    try {
      if (appPhase === 'entry') window.sessionStorage.removeItem(STORY_PHASE_KEY);
      // A refresh in a transition or in the finale (which needs a click to be heard) lands on the
      // step before it: the album, the letter.
      else if (appPhase !== 'transition' && appPhase !== 'finale')
        window.sessionStorage.setItem(STORY_PHASE_KEY, appPhase);
    } catch {
      /* private mode */
    }
  }, [appPhase]);

  // The last station's pin, so "Indietro" from the intro can return to it.
  const lastStation = useRef<ScrollTrigger | undefined>(undefined);
  const backToStations = () => {
    setAppPhase('entry');
    const st = lastStation.current;
    if (st) window.scrollTo({ top: st.start + STATION_HOLD, behavior: 'instant' });
  };

  // The finale has ended and shows its own way into Jarvis.
  const [finaleOver, setFinaleOver] = useState(false);

  // Which station she has reached (-1 = none yet), for the progress rail.
  const [station, setStation] = useState(-1);

  // The click that leaves also reaches the listener that starts the music (below).
  const leaving = useRef(false);
  const goToJarvis = () => {
    leaving.current = true;
    markStorySeen();
    restartStory();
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
  // Scroll position where "Benvenuta in Jarvis" is fully shown, for the "Inizia" button.
  const secondBeat = useRef<ScrollTrigger | undefined>(undefined);

  // Wraps the canvas alone: dimmed while a photo is up, so the zoomed disk doesn't fight it
  const blackHoleDimRef = useRef<HTMLDivElement>(null);

  // Station beacons — bright points in the BH space
  const beaconRefs = useRef<(SVGGElement | null)[]>([null, null, null, null]);

  // Start audio on first real user-activation event. No `once` — if play()
  // is blocked the listener must stay alive for the next gesture.
  useEffect(() => {
    const tryStart = () => {
      if (!leaving.current) startAudio(STORY_MUSIC);
    };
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

  useGSAP(
    () => {
      // shortcut: read once at mount, a mid-visit OS toggle applies on reload; upgrade to gsap.matchMedia() if needed
      const reduceMotion = prefersReducedMotion();
      // Scroll positions where something is fully on screen, in order (see the snap below).
      const stops: (() => number)[] = [];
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
        if (i === 1) secondBeat.current = tl.scrollTrigger;
        stops.push(() => tl.scrollTrigger!.start + (i === 0 ? 0 : 160));
        tl.to({}, { duration: 0.4 }).to(splashTextRefs.current[i], {
          opacity: 0,
          scale: reduceMotion ? 1 : 1.1,
          ease: 'power2.in',
          duration: 0.3,
        });
      });

      // Idle ScrollTrigger — pins for 800px; reveals BH and starts slow zoom-in
      let idleZoomTween: gsap.core.Tween | null = null;
      const idle = ScrollTrigger.create({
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

      stops.push(() => idle.start + 200);

      // Station ScrollTriggers — background zooms toward beacon → photo dissolves in
      STATIONS.forEach((_, i) => {
        const bp = BEACON_POSITIONS[i];
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stationSectionRefs.current[i],
            start: 'top top',
            end: `+=${STATION_PIN}`,
            pin: true,
            // No catch-up lag: the stations share the black hole layer, and one still finishing
            // would overwrite the zoom of the next. The snap already eases the motion.
            scrub: true,
            // Leaving forward keeps the station lit; scrolling back above it un-lights it.
            onToggle: (self) => setStation(self.isActive || self.direction > 0 ? i : i - 1),
          },
        });
        if (i === STATIONS.length - 1) lastStation.current = tl.scrollTrigger;
        stops.push(() => tl.scrollTrigger!.start + STATION_HOLD);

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
        tl.fromTo(blackHoleDimRef.current, { opacity: 1 }, { opacity: 0.35, duration: 0.3 }, 0.3);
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
          .to(blackHoleDimRef.current, { opacity: 1, duration: 0.3 }, '<')
          .to(beaconRefs.current[i], { opacity: 1, ease: 'power2.out', duration: 0.2 }, '<0.1');
      });

      // After the last station, trigger the finale overlay
      const finale = ScrollTrigger.create({
        trigger: stationSectionRefs.current[STATIONS.length - 1],
        start: 'top top',
        // Just past the last pin: the spacer below keeps enough scroll for this to fire.
        end: `+=${STATION_PIN + 200}`,
        // Not `once`: after "Indietro" from the intro, scrolling past the end opens it again.
        onLeave: () => setAppPhase((p) => (p === 'entry' ? 'intro' : p)),
      });
      stops.push(() => finale.end + 20);

      // One scroll (or arrow, Space, PageDown) carries her to the next stop: the whole distance
      // is ~11.000px, too long to drag through by hand.
      let refreshedAt = 0;
      let current = -1; // index of the stop she is on; -1 until the first one
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onRefresh: () => {
          refreshedAt = Date.now();
        },
        snap: {
          snapTo: (progress, self) => {
            const at = progress * self!.end;
            const points = stops.map((stop) => stop());
            // A resize moves the stops under her: return to the same one, not on to the next.
            if (Date.now() - refreshedAt < 500) {
              return (points[current] ?? gsap.utils.snap(points, at)) / self!.end;
            }
            current =
              self!.direction > 0
                ? points.findIndex((p) => p >= at - 2)
                : points.findLastIndex((p) => p <= at + 2);
            return (points[current] ?? at) / self!.end;
          },
          inertia: false,
          delay: 0.1,
          duration: { min: 0.8, max: 1.4 },
          ease: 'power1.inOut',
        },
      });
    },
    { scope: wrapperRef }
  );

  return (
    // data-story: the text grows with the screen (globals.css); the album has its own measures.
    <main data-story={appPhase === 'album' ? undefined : ''}>
      <div ref={wrapperRef} inert={appPhase !== 'entry'} onClick={() => startAudio(STORY_MUSIC)}>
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
          <div ref={blackHoleDimRef} style={{ position: 'absolute', inset: 0 }}>
            <BlackHole running={appPhase === 'entry'} />
          </div>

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
                Eccoci.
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
              <span aria-hidden>↓ </span>scorri per esplorare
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
              // The greeting is in the static HTML, visible before any script runs.
              style={{ opacity: i === 0 ? 1 : 0, textAlign: 'center', padding: '0 2rem' }}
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
              {/* After "Inizia" lands here, say the story goes on by scrolling. */}
              {i > 0 && (
                <p
                  style={{
                    margin: '1.5rem 0 0',
                    color: '#94a3b8',
                    fontSize: '0.75rem',
                    letterSpacing: '0.15em',
                    textTransform: 'uppercase',
                    fontFamily: 'var(--font-commit-mono)',
                  }}
                >
                  <span aria-hidden>↓ </span>scorri per continuare
                </p>
              )}
            </div>
            {i === 0 && (
              <div
                ref={firstHintRef}
                style={{
                  position: 'absolute',
                  bottom: 'clamp(2rem, 8vh, 5rem)',
                  left: 0,
                  right: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                {/* A click is what lets the browser start the music; scrolling alone can't. */}
                <button
                  type="button"
                  onClick={() => {
                    startAudio(STORY_MUSIC);
                    window.scrollTo({
                      top: (secondBeat.current?.start ?? 0) + 160,
                      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
                    });
                  }}
                  style={STORY_BTN}
                >
                  Inizia
                  <ArrowDown size={16} aria-hidden />
                </button>
                <span
                  style={{
                    color: '#94a3b8',
                    fontSize: '0.75rem',
                    fontFamily: 'var(--font-public-sans)',
                  }}
                >
                  con la musica, oppure scorri
                </span>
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
              // Short section, tall content: while pinned the photo fills the screen, and after
              // the pin only 30vh of empty scroll separates one station from the next.
              height: '30vh',
              background: 'transparent',
              position: 'relative',
              zIndex: 2,
            }}
          >
            {/* Photo + text side by side. Each frame has its photo's own shape, so nobody in a
                group is cut off, and leaves the caption at least 18rem. */}
            <div
              ref={(el) => {
                stationPhotoRefs.current[i] = el;
              }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'clamp(2rem, 4vw, 4rem)',
                padding: '0 clamp(1.5rem, 5vw, 4rem)',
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
                  alt={station.alt}
                  width={Math.round(900 * Math.min(1, station.ratio))}
                  height={Math.round(900 / Math.max(1, station.ratio))}
                  style={{
                    objectFit: 'cover',
                    display: 'block',
                    width:
                      station.ratio > 1
                        ? `min(75rem, 54vw, calc(66vh * ${station.ratio}))`
                        : 'min(30rem, 40vw, calc(70vh * 0.8))',
                    height: 'auto',
                    aspectRatio: station.ratio,
                  }}
                />
              </div>
              {/* Text below photo */}
              <div
                ref={(el) => {
                  stationTextRefs.current[i] = el;
                }}
                style={{
                  maxWidth: '26rem',
                  minWidth: 'min(18rem, 30vw)',
                  textAlign: 'left',
                  // The zoomed disk lands behind the caption: a dark plate keeps it legible.
                  background: 'rgba(5, 3, 12, 0.78)',
                  padding: '1.25rem 1.5rem',
                  borderRadius: 12,
                }}
              >
                <h2
                  style={{
                    fontFamily: 'var(--font-public-sans)',
                    color: '#a78bfa',
                    fontSize: 'clamp(1.2rem, 3vw, 2rem)',
                    fontWeight: 700,
                    margin: '0 0 1rem',
                    letterSpacing: '-0.01em',
                  }}
                >
                  {station.title}
                </h2>
                <p
                  style={{
                    fontFamily: 'var(--font-public-sans)',
                    color: '#94a3b8',
                    fontSize: 'clamp(0.85rem, 1.5vw, 1rem)',
                    lineHeight: 1.7,
                    margin: 0,
                  }}
                >
                  {station.text}
                </p>
              </div>
            </div>
          </div>
        ))}

        {/* Spacer: scroll room past the last pin so the finale trigger (pin + 200px) can fire.
            Without it the page ends before onLeave and the story never moves on. */}
        <div style={{ height: 'calc(70vh + 600px)', background: '#000' }} />
      </div>

      {appPhase === 'entry' && station >= 0 && (
        <div
          style={{
            position: 'fixed',
            right: 'clamp(1rem, 2vw, 1.5rem)',
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 4,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            padding: '0.875rem 0.625rem',
            borderRadius: 999,
            background: 'rgba(5, 3, 12, 0.78)', // readable over the disk, like the caption
          }}
        >
          {STATIONS.map((s, i) => (
            <span
              key={s.id}
              aria-hidden
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: i <= station ? '#a78bfa' : 'transparent',
                border: '1px solid rgba(167, 139, 250, 0.5)',
                transition: 'background 0.3s',
              }}
            />
          ))}
          <span
            style={{
              marginTop: 4,
              fontFamily: 'var(--font-public-sans)',
              fontSize: '0.75rem',
              color: '#94a3b8',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span className="sr-only">Tappa </span>
            {station + 1}/{STATIONS.length}
          </span>
        </div>
      )}
      {appPhase === 'intro' && (
        <SceneIntro onNext={() => setAppPhase('album')} onBack={backToStations} />
      )}
      {appPhase === 'album' && (
        <PhotoAlbumExperience
          onContinue={() => setAppPhase('transition')}
          onBack={() => setAppPhase('intro')}
        />
      )}
      {appPhase === 'transition' && <WrappedTransition onComplete={() => setAppPhase('wrapped')} />}
      {appPhase === 'wrapped' && (
        <StoryJourney
          onComplete={() => setAppPhase('letter')}
          onBack={() => setAppPhase('album')}
        />
      )}
      {appPhase === 'letter' && (
        <LetterExperience
          onBack={() => setAppPhase('wrapped')}
          onFinish={() => setAppPhase('finale')}
        />
      )}
      {appPhase === 'finale' && (
        <JarvisFinale onOver={() => setFinaleOver(true)} onEnter={goToJarvis} />
      )}
      <ExperienceControls onSkip={goToJarvis} showSkip={!finaleOver} />
    </main>
  );
}
