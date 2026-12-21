'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';

// Photos 05–20 are test placeholders (public/experience/photos/prova/) until the real ones are chosen.
const ALBUM_PHOTOS = [
  '/experience/photos/photo_1_2026-12-13_10-16-43.jpg',
  '/experience/photos/photo_2_2026-12-13_10-16-43.jpg',
  '/experience/photos/photo_3_2026-12-13_10-16-43.jpg',
  '/experience/photos/photo_4_2026-12-13_10-16-43.jpg',
  ...Array.from(
    { length: 16 },
    (_, i) => `/experience/photos/prova/prova_${String(i + 5).padStart(2, '0')}.jpg`
  ),
].map((src, i) => ({ n: i + 1, src }));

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

export function PhotoAlbumExperience({ onContinue }: { onContinue: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Cards deal from center
      gsap.from(cardRefs.current, {
        x: 0,
        y: 0,
        scale: 0.3,
        opacity: 0,
        duration: 0.6,
        stagger: { each: 0.04, from: 'start' },
        ease: 'back.out(1.5)',
        delay: 0.1,
      });
      gsap.from('.alb-header', { opacity: 0, y: -10, duration: 0.5 });
      gsap.from('.alb-btn', { opacity: 0, duration: 0.5, delay: 1.2 });
    }, containerRef);
    return () => ctx.revert();
  }, []);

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
        <div
          style={{
            fontFamily: 'var(--font-public-sans)',
            fontWeight: 600,
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
            fontSize: 'clamp(0.6rem,1.2vw,0.75rem)',
            color: 'rgba(255,255,255,0.4)',
            marginBottom: '0.3rem',
          }}
        >
          DAL PRINCIPIO
        </div>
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
          <div
            key={n}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            onClick={() => setLightbox(i)}
            onMouseEnter={() => {
              setHoveredCard(i);
              gsap.to(cardRefs.current[i], {
                scale: 1.12,
                y: -10,
                rotation: 0,
                duration: 0.2,
                ease: 'power2.out',
                boxShadow: CARD_SHADOW_HOVER,
              });
            }}
            onMouseLeave={() => {
              setHoveredCard(null);
              gsap.to(cardRefs.current[i], {
                scale: 1,
                y: 0,
                rotation: CARD_ROTATIONS[i],
                duration: 0.25,
                ease: 'power2.out',
                boxShadow: CARD_SHADOW,
              });
            }}
            style={{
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
              alt={`Foto ${n}`}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                background: '#1a1a22',
              }}
            />
          </div>
        ))}
      </div>

      {/* Continua button */}
      <button
        className="alb-btn"
        onClick={onContinue}
        style={{
          position: 'absolute',
          bottom: 'clamp(1rem,3vh,2rem)',
          right: 'clamp(1rem,3vw,2rem)',
          fontFamily: 'var(--font-public-sans)',
          fontWeight: 700,
          fontSize: 'clamp(0.8rem,1.5vw,0.95rem)',
          letterSpacing: '0.2em',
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

      {/* Lightbox */}
      {lightbox !== null && (
        <div
          onClick={() => setLightbox(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 200,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'zoom-out',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ALBUM_PHOTOS[lightbox].src}
            alt={`Foto ${ALBUM_PHOTOS[lightbox].n}`}
            style={{
              maxWidth: '90vw',
              maxHeight: '90vh',
              objectFit: 'contain',
              borderRadius: '2px',
              boxShadow: '0 0 60px rgba(199,125,255,0.3)',
            }}
          />
        </div>
      )}
    </div>
  );
}
