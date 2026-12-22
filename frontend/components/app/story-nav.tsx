'use client';

import { useEffect, useRef } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';

/** The story's one forward button: "Inizia", "Avanti", "Scopri" all look like this. */
export const STORY_BTN: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.5rem',
  height: '2.75rem',
  padding: '0 clamp(0.8rem, 4vw, 1.5rem)',
  borderRadius: 999,
  border: '1px solid rgba(167, 139, 250, 0.55)',
  background: 'rgba(124, 58, 237, 0.3)',
  backdropFilter: 'blur(6px)',
  color: '#ede9fe',
  fontFamily: 'var(--font-public-sans)',
  fontSize: '0.9375rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
};

const QUIET_BTN: React.CSSProperties = {
  ...STORY_BTN,
  padding: '0 clamp(0.7rem, 3vw, 1.1rem)',
  border: '1px solid rgba(167, 139, 250, 0.25)',
  background: 'rgba(10, 6, 20, 0.6)',
};

/**
 * Indietro / Avanti for every full-screen step of the story (intro, album, Wrapped), always in
 * the same corner. Wheel, arrows, Space and swipe do the same as the buttons.
 */
export function StoryNav({
  onBack,
  onNext,
  nextLabel = 'Avanti',
  paused = false,
}: {
  onBack: () => void;
  onNext: () => void;
  nextLabel?: string;
  /** Ignore gestures, e.g. while a dialog is open on top. */
  paused?: boolean;
}) {
  // One wheel *gesture* = one step. Touchpad inertia keeps firing wheel events for a second or
  // more: stay locked until the wheel has been quiet for a moment. Starts locked, so the scroll
  // that brought her here doesn't also skip this step.
  // The lock lives in a ref: the listeners re-subscribe on every step.
  const wheel = useRef<{ locked: boolean; quiet?: ReturnType<typeof setTimeout> }>({
    locked: true,
  });
  useEffect(() => {
    const w = wheel.current;
    w.quiet = setTimeout(() => {
      w.locked = false;
    }, 400);
    return () => clearTimeout(w.quiet);
  }, []);

  useEffect(() => {
    if (paused) return;
    let touchY = 0;
    const w = wheel.current;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      clearTimeout(w.quiet);
      w.quiet = setTimeout(() => {
        w.locked = false;
      }, 220);
      if (w.locked || Math.abs(e.deltaY) <= 30) return;
      w.locked = true;
      if (e.deltaY > 0) onNext();
      else onBack();
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Charts use the arrows themselves; on a focused photo they must not leave the album.
      if (target?.closest('[role="slider"], [data-own-keys]')) return;
      // Space/Enter on a focused button already activates it: don't navigate twice.
      if (e.code === 'Space' && target?.closest('button')) return;
      const forward = ['ArrowDown', 'ArrowRight', 'PageDown', 'Space'].includes(e.code);
      if (!forward && !['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.code)) return;
      e.preventDefault();
      if (e.repeat) return; // a held key is one step, like a wheel gesture
      if (forward) onNext();
      else onBack();
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0].clientY;
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      const delta = touchY - e.changedTouches[0].clientY;
      if (delta > 50) onNext();
      else if (delta < -50) onBack();
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [onBack, onNext, paused]);

  return (
    <nav
      aria-label="Storia"
      style={{
        position: 'absolute',
        right: 16,
        bottom: 12, // centred on the 36px pills at bottom: 16
        zIndex: 20,
        visibility: paused ? 'hidden' : undefined, // a dialog is open: they would not answer
        display: 'flex',
        gap: 8,
      }}
    >
      <button type="button" onClick={onBack} title="Indietro (←)" style={QUIET_BTN}>
        <CaretLeft size={18} aria-hidden />
        {/* Arrow only on a phone, where the corner controls need the room. */}
        <span className="max-sm:sr-only">Indietro</span>
      </button>
      <button type="button" onClick={onNext} title={`${nextLabel} (→)`} style={STORY_BTN}>
        {nextLabel}
        <CaretRight size={18} aria-hidden />
      </button>
    </nav>
  );
}
