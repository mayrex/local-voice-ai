// Singleton audio player with crossfade support.
// Usage:
//   startAudio('/music/milk-cassette-x.mp3')   — first song, fades in
//   transitionTo('/music/next-song.mp3')        — crossfade to new track

let current: HTMLAudioElement | null = null;

export const STORY_MUSIC = '/music/milk-cassette-x.mp3';

// Mute is a user preference (kept across visits); it mutes without stopping, so unmuting
// resumes the same track at the same point.
const MUTE_KEY = 'jarvis:music-muted';
let muted = typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === '1';
// During a call with Jarvis the music drops to a fifth.
let duck = 1;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function isMusicMuted() {
  return muted;
}

/** True once a track is actually playing: the browser blocks play() until a click or key press. */
export function isMusicPlaying() {
  return current !== null;
}

export function setMusicMuted(value: boolean) {
  muted = value;
  if (current) current.muted = value;
  try {
    window.localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* private mode: preference just isn't persisted */
  }
  notify();
}

/** Called on mute changes and when playback starts or stops. */
export function onMusicChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function duckMusic(on: boolean) {
  const next = on ? 0.2 : 1;
  if (current) current.volume = Math.min(1, (current.volume / duck) * next);
  duck = next;
}

function fadeVolume(
  el: HTMLAudioElement,
  from: number,
  to: number,
  duration: number,
  onDone?: () => void
) {
  const steps = 40;
  const interval = (duration * 1000) / steps;
  const delta = (to - from) / steps;
  let step = 0;
  el.volume = Math.max(0, Math.min(1, from)) * duck;
  const id = setInterval(() => {
    step++;
    el.volume = Math.max(0, Math.min(1, from + delta * step)) * duck;
    if (step >= steps) {
      clearInterval(id);
      onDone?.();
    }
  }, interval);
}

let starting = false; // guard against parallel attempts while play() is in-flight
let pending: (() => void) | null = null;

function flushPending() {
  if (!pending) return;
  const fn = pending;
  pending = null;
  document.removeEventListener('click', flushPending);
  document.removeEventListener('keydown', flushPending);
  document.removeEventListener('touchend', flushPending);
  fn();
}

export function startAudio(src: string, targetVolume = 0.6, fadeDuration = 2) {
  if (current || starting) return;
  starting = true;
  const audio = new Audio(src);
  audio.loop = true;
  audio.volume = 0;
  audio.muted = muted;
  audio
    .play()
    .then(() => {
      current = audio;
      starting = false;
      pending = null;
      fadeVolume(audio, 0, targetVolume, fadeDuration);
      notify();
    })
    .catch(() => {
      // wheel/scroll is not a Chrome user-activation event — queue retry on next real gesture
      starting = false;
      pending = () => startAudio(src, targetVolume, fadeDuration);
      document.addEventListener('click', flushPending, { once: true });
      document.addEventListener('keydown', flushPending, { once: true });
      document.addEventListener('touchend', flushPending, { once: true });
    });
}

export function transitionTo(newSrc: string, targetVolume = 0.6, fadeDuration = 1.5) {
  const old = current;
  const next = new Audio(newSrc);
  next.loop = true;
  next.volume = 0;
  next.muted = muted;
  next
    .play()
    .then(() => {
      current = next;
      fadeVolume(next, 0, targetVolume, fadeDuration);
      if (old) fadeVolume(old, old.volume / duck, 0, fadeDuration, () => old.pause());
    })
    .catch(() => {});
}

export function stopAudio(fadeDuration = 1) {
  if (!current) return;
  const old = current;
  current = null;
  notify();
  fadeVolume(old, old.volume / duck, 0, fadeDuration, () => old.pause());
}
