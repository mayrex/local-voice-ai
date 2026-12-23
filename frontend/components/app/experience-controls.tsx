'use client';

import { useEffect, useRef, useState } from 'react';
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import {
  STORY_MUSIC,
  isMusicMuted,
  isMusicPlaying,
  onMusicChange,
  setMusicMuted,
  startAudio,
} from '@/lib/audio-manager';
import { cn } from '@/lib/utils';

const STORY_SEEN_KEY = 'jarvis:story-seen';

export function markStorySeen() {
  try {
    window.localStorage.setItem(STORY_SEEN_KEY, '1');
  } catch {
    /* private mode */
  }
}

function hasSeenStory() {
  try {
    return window.localStorage.getItem(STORY_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

const pill: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.5rem',
  height: 36,
  padding: '0 0.875rem',
  borderRadius: 999,
  border: '1px solid rgba(167, 139, 250, 0.35)',
  background: 'rgba(10, 6, 20, 0.72)',
  backdropFilter: 'blur(8px)',
  color: '#ddd6fe',
  fontFamily: 'var(--font-public-sans)',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
};

/**
 * Persistent corner controls for the gift story: music on/off and a way out.
 * The story is long and scroll-locked; on a second visit "Vai a Jarvis" is the expected path.
 */
export function ExperienceControls({
  onSkip,
  showSkip = true,
}: {
  onSkip: () => void;
  /** Off at the end of the finale, whose "Entra in Jarvis" goes to the same place. */
  showSkip?: boolean;
}) {
  // "On" only when she can actually hear it: scrolling alone never starts audio in a browser.
  const [on, setOn] = useState(false);
  const [seen, setSeen] = useState(false);
  // First visit: skipping ends the whole gift, so it takes a second, explicit click.
  const [confirming, setConfirming] = useState(false);
  const stayRef = useRef<HTMLButtonElement>(null);
  // The skip button is replaced by the question: keep keyboard focus on the safe answer.
  useEffect(() => {
    if (confirming) stayRef.current?.focus();
  }, [confirming]);

  useEffect(() => {
    const sync = () => setOn(isMusicPlaying() && !isMusicMuted());
    sync();
    setSeen(hasSeenStory());
    return onMusicChange(sync);
  }, []);

  return (
    <div
      // On a phone the question needs the full width: one row above Indietro / Avanti.
      // Out of sight while a photo of the album is in her hands (the dialog makes them inert) and
      // while the screen is black before the finale.
      className={cn(
        'fixed bottom-4 left-4 [body:has(#album-caption,[data-blackout])_&]:invisible',
        confirming && 'max-sm:right-4 max-sm:bottom-17'
      )}
      style={{
        // Bottom-left of the shared control row: the album's "Continua" and the Wrapped arrows
        // take bottom-right, and the Wrapped slides keep their content above this row.
        zIndex: 150,
        display: 'flex',
        gap: 8,
      }}
    >
      <button
        type="button"
        style={{ ...pill, width: 36, padding: 0, justifyContent: 'center' }}
        aria-label={on ? 'Disattiva la musica' : 'Attiva la musica'}
        title={on ? 'Disattiva la musica' : 'Attiva la musica'}
        onClick={(e) => {
          // The wrapper's click also starts the music; this button decides on its own.
          e.stopPropagation();
          if (on) {
            setMusicMuted(true);
          } else {
            setMusicMuted(false);
            startAudio(STORY_MUSIC); // no-op when already playing (it was only muted)
          }
        }}
      >
        {on ? <SpeakerHigh size={16} aria-hidden /> : <SpeakerSlash size={16} aria-hidden />}
      </button>
      {!showSkip ? null : confirming ? (
        <div
          role="group"
          aria-label="Saltare la storia?"
          style={{
            ...pill,
            height: 'auto',
            minHeight: 36,
            padding: '4px 0.875rem',
            borderRadius: 18,
            flexWrap: 'wrap',
            cursor: 'default',
          }}
        >
          <span style={{ fontWeight: 500 }}>
            Saltare la storia? La ritrovi nell’Universo dei Ricordi.
          </span>
          <button
            ref={stayRef}
            type="button"
            style={{ ...pill, height: 28, padding: '0 0.75rem', background: 'transparent' }}
            onClick={(e) => {
              e.stopPropagation();
              setConfirming(false);
            }}
          >
            Resta
          </button>
          <button
            type="button"
            style={{
              ...pill,
              height: 28,
              padding: '0 0.75rem',
              background: 'rgba(124, 58, 237, 0.5)',
            }}
            onClick={(e) => {
              e.stopPropagation();
              markStorySeen();
              onSkip();
            }}
          >
            Salta
          </button>
        </div>
      ) : (
        <button
          type="button"
          style={pill}
          onClick={(e) => {
            e.stopPropagation();
            if (!seen) return setConfirming(true);
            markStorySeen();
            onSkip();
          }}
        >
          {seen ? (
            <span>
              <span className="max-sm:sr-only">Vai a </span>Jarvis
            </span>
          ) : (
            <span>
              Salta<span className="max-sm:sr-only"> la storia</span>
            </span>
          )}
        </button>
      )}
    </div>
  );
}
