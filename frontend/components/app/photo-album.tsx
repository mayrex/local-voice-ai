'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { CaretLeft, CaretRight, X } from '@phosphor-icons/react';
import { STATIONS } from '@/components/app/story-stations';
import { Modal } from '@/components/shared/modal';

// Photos 05–20 are test placeholders (public/experience/photos/prova/) until the real ones are chosen.
const ALBUM_PHOTOS = [
  ...STATIONS.map((s) => ({ src: s.photo, alt: s.alt })),
  ...Array.from({ length: 16 }, (_, i) => ({
    src: `/experience/photos/prova/prova_${String(i + 5).padStart(2, '0')}.jpg`,
    alt: 'Foto di prova',
  })),
].map((p, i) => ({ n: i + 1, ...p }));

// Desktop-only layout: every polaroid must fit on one screen, so card size is derived from the
// grid box (container query units) instead of the column width.
const COLS = 7;
const ROWS = Math.ceil(ALBUM_PHOTOS.length / COLS);
const GAP = 'clamp(10px, 1.6vw, 28px)';
const POLAROID_RATIO = 0.82; // width / height, classic instant-film card
const CARD_HEIGHT = `min((100cqh - ${ROWS - 1} * ${GAP}) / ${ROWS}, (100cqw - ${COLS - 1} * ${GAP}) / ${COLS} / ${POLAROID_RATIO})`;
const CARD_SHADOW = '0 6px 18px rgba(0,0,0,0.55), 0 0 24px rgba(199,125,255,0.12)';
const CARD_SHADOW_HOVER = '0 18px 40px rgba(0,0,0,0.6), 0 0 36px rgba(199,125,255,0.45)';

// Deterministic rotation −3° to +3°, no Math.random() at render time
const CARD_ROTATIONS = ALBUM_PHOTOS.map((_, i) => {
  const v = ((i * 137 + 42) % 100) / 100;
  return (v - 0.5) * 6;
});

const LIGHTBOX_BTN: React.CSSProperties = {
  width: 44,
  height: 44,
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,0.25)',
  background: 'rgba(15,10,25,0.7)',
  color: '#fff',
  cursor: 'pointer',
};

export function PhotoAlbumExperience({
  onContinue,
  onBack,
}: {
  onContinue: () => void;
  onBack: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      // Cards land one after another, in reading order
      gsap.from(cardRefs.current, {
        scale: reduceMotion ? 1 : 0.6,
        opacity: 0,
        duration: reduceMotion ? 0.3 : 0.5,
        stagger: { each: reduceMotion ? 0 : 0.04, from: 'start' },
        ease: 'power3.out',
        delay: 0.1,
      });
      gsap.from('.alb-header', { opacity: 0, y: -10, duration: 0.5 });
      gsap.from('.alb-btn', { opacity: 0, duration: 0.5, delay: 1.2 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const lift = (i: number) => {
    setHoveredCard(i);
    gsap.to(cardRefs.current[i], {
      scale: 1.12,
      y: -10,
      rotation: 0,
      duration: 0.2,
      ease: 'power2.out',
      boxShadow: CARD_SHADOW_HOVER,
    });
  };
  const settle = (i: number) => {
    setHoveredCard(null);
    gsap.to(cardRefs.current[i], {
      scale: 1,
      y: 0,
      rotation: CARD_ROTATIONS[i],
      duration: 0.25,
      ease: 'power2.out',
      boxShadow: CARD_SHADOW,
    });
  };

  const total = ALBUM_PHOTOS.length;
  const step = (delta: number) =>
    setLightbox((cur) => (cur === null ? cur : (cur + delta + total) % total));

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        background: '#09090f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        // Bottom padding keeps the polaroids clear of the "Continua" button
        padding: 'clamp(1rem,3vw,2rem) clamp(1rem,3vw,2rem) clamp(5rem,11vh,7rem)',
        overflow: 'hidden',
        zIndex: 100,
      }}
    >
      {/* Background glows */}
      <div
        style={{
          position: 'absolute',
          top: '-20%',
          right: '-20%',
          width: '60vw',
          height: '60vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #c77dff0d 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-20%',
          left: '-20%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, #e879f90a 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Header */}
      <div
        className="alb-header"
        style={{
          alignSelf: 'flex-start',
          marginBottom: 'clamp(0.5rem,1.5vh,1rem)',
        }}
      >
        <h2
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 900,
            fontSize: 'clamp(1.8rem,5vw,3.2rem)',
            color: '#ffffff',
            lineHeight: 1,
            letterSpacing: '-0.03em',
            margin: 0,
          }}
        >
          Le prime foto.
        </h2>
      </div>

      {/* Polaroid grid — sized to the remaining viewport so all photos are visible at once */}
      <div
        style={{
          containerType: 'size',
          flex: 1,
          minHeight: 0,
          width: '100%',
          display: 'grid',
          gridTemplateColumns: `repeat(${COLS}, auto)`,
          gap: GAP,
          justifyContent: 'center',
          alignContent: 'center',
        }}
      >
        {ALBUM_PHOTOS.map(({ n, src }, i) => (
          <button
            type="button"
            key={n}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            aria-label={`Apri la foto ${n} di ${total}`}
            onClick={() => setLightbox(i)}
            onMouseEnter={() => lift(i)}
            onMouseLeave={() => settle(i)}
            onFocus={() => lift(i)}
            onBlur={() => settle(i)}
            style={{
              border: 'none',
              display: 'block',
              ['--h' as string]: CARD_HEIGHT,
              height: 'var(--h)',
              aspectRatio: String(POLAROID_RATIO),
              transform: `rotate(${CARD_ROTATIONS[i]}deg)`,
              // Instant-film frame: thin even border, thick bottom strip (sized off card height,
              // since % padding would resolve against the auto-sized grid column)
              background: '#f3efe6',
              padding: 'calc(var(--h) * 0.045) calc(var(--h) * 0.045) calc(var(--h) * 0.16)',
              boxShadow: CARD_SHADOW,
              borderRadius: '2px',
              cursor: 'zoom-in',
              position: 'relative',
              zIndex: hoveredCard === i ? 10 : 1,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                background: '#1a1a22',
              }}
            />
          </button>
        ))}
      </div>

      {/* Indietro + Continua */}
      <div
        className="alb-btn"
        style={{
          position: 'absolute',
          bottom: 'clamp(1rem,3vh,2rem)',
          right: 'clamp(1rem,3vw,2rem)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          zIndex: 20,
        }}
      >
        <button
          type="button"
          onClick={onBack}
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 600,
            fontSize: 'clamp(0.8rem,1.5vw,0.95rem)',
            color: '#c4b5fd',
            background: 'transparent',
            border: 'none',
            padding: '0.85rem 1rem',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          ← Indietro
        </button>
        <button
          type="button"
          onClick={onContinue}
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 700,
            fontSize: 'clamp(0.8rem,1.5vw,0.95rem)',
            letterSpacing: '0.04em',
            color: '#fff',
            background: 'transparent',
            border: '1px solid rgba(255,255,255,0.35)',
            padding: '0.85rem 2.5rem',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            zIndex: 20,
          }}
        >
          Continua →
        </button>
      </div>

      {/* Lightbox */}
      {lightbox !== null && (
        <Modal
          onClose={() => setLightbox(null)}
          labelledBy="album-lightbox-count"
          dismissOnBackdrop
          className="w-fit max-w-none overflow-visible backdrop:bg-black/85 backdrop:backdrop-blur-none"
        >
          <div
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') step(1);
              if (e.key === 'ArrowLeft') step(-1);
            }}
            style={{ display: 'flex', alignItems: 'center', gap: 16 }}
          >
            <button
              type="button"
              aria-label="Foto precedente"
              onClick={() => step(-1)}
              style={LIGHTBOX_BTN}
            >
              <CaretLeft size={22} aria-hidden />
            </button>
            <figure style={{ margin: 0, textAlign: 'center' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ALBUM_PHOTOS[lightbox].src}
                alt={ALBUM_PHOTOS[lightbox].alt}
                style={{
                  maxWidth: 'calc(100vw - 180px)',
                  maxHeight: 'calc(100vh - 120px)',
                  objectFit: 'contain',
                  borderRadius: '2px',
                  boxShadow: '0 0 60px rgba(199,125,255,0.3)',
                  display: 'block',
                }}
              />
              <figcaption
                id="album-lightbox-count"
                style={{
                  marginTop: 12,
                  color: '#cbd5e1',
                  fontFamily: 'var(--font-commit-mono)',
                  fontSize: '0.8125rem',
                  letterSpacing: '0.1em',
                }}
              >
                {ALBUM_PHOTOS[lightbox].n} / {total}
              </figcaption>
            </figure>
            <button
              type="button"
              aria-label="Foto successiva"
              onClick={() => step(1)}
              style={LIGHTBOX_BTN}
            >
              <CaretRight size={22} aria-hidden />
            </button>
          </div>
          <button
            type="button"
            aria-label="Chiudi"
            autoFocus
            onClick={() => setLightbox(null)}
            style={{ ...LIGHTBOX_BTN, position: 'fixed', top: 16, right: 16 }}
          >
            <X size={20} aria-hidden />
          </button>
        </Modal>
      )}
    </div>
  );
}
