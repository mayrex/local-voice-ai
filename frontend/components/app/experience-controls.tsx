'use client';

import { useEffect, useState } from 'react';
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { isMusicMuted, onMusicMutedChange, setMusicMuted } from '@/lib/audio-manager';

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
export function ExperienceControls({ onSkip }: { onSkip: () => void }) {
  const [muted, setMuted] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    setMuted(isMusicMuted());
    setSeen(hasSeenStory());
    return onMusicMutedChange(setMuted);
  }, []);

  return (
    <div
      style={{
        position: 'fixed',
        // Bottom-left is the one corner no phase uses: slides put labels top-right, the album
        // its "Continua" bottom-right, and the Wrapped arrows sit on the side edges.
        bottom: 16,
        left: 16,
        zIndex: 150,
        display: 'flex',
        gap: 8,
      }}
    >
      <button
        type="button"
        style={{ ...pill, width: 36, padding: 0, justifyContent: 'center' }}
        aria-label={muted ? 'Attiva la musica' : 'Disattiva la musica'}
        aria-pressed={muted}
        title={muted ? 'Attiva la musica' : 'Disattiva la musica'}
        onClick={(e) => {
          // The wrapper's click starts the music; toggling must not also count as that gesture.
          e.stopPropagation();
          setMusicMuted(!muted);
        }}
      >
        {muted ? <SpeakerSlash size={16} aria-hidden /> : <SpeakerHigh size={16} aria-hidden />}
      </button>
      <button
        type="button"
        style={pill}
        onClick={(e) => {
          e.stopPropagation();
          markStorySeen();
          onSkip();
        }}
      >
        {seen ? 'Vai a Jarvis' : 'Salta la storia'}
      </button>
    </div>
  );
}
