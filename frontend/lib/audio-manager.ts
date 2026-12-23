// Singleton audio player with fades.
// Usage:
//   startAudio('/music/milk-cassette-x.mp3')   — first song, fades in

let current: HTMLAudioElement | null = null;

export const STORY_MUSIC = '/music/milk-cassette-x.mp3';
export const FINALE_MUSIC = '/music/back-in-black.mp3';

// Mute is a user preference (kept across visits); it mutes without stopping, so unmuting
// resumes the same track at the same point.
const MUTE_KEY = 'jarvis:music-muted';
let muted = typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === '1';
// During a call with Jarvis, or a video of the album, the music drops to a fifth.
let duck = 1;
const duckers = new Set<string>();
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

/** `who` keeps the reasons apart: a video that ends must not raise the music during a call. */
export function duckMusic(on: boolean, who = 'call') {
  if (on) duckers.add(who);
  else duckers.delete(who);
  const next = duckers.size > 0 ? 0.2 : 1;
  if (current) current.volume = Math.min(1, (current.volume / duck) * next);
  duck = next;
}

// The fade in progress on each track: a new one replaces it, or both would write the volume.
const fades = new WeakMap<HTMLAudioElement, ReturnType<typeof setInterval>>();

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
  clearInterval(fades.get(el));
  const id = setInterval(() => {
    step++;
    el.volume = Math.max(0, Math.min(1, from + delta * step)) * duck;
    if (step >= steps) {
      clearInterval(id);
      onDone?.();
    }
  }, interval);
  fades.set(el, id);
}

let starting = false; // guard against parallel attempts while play() is in-flight
let attempt = 0; // a start overtaken by stopAudio() must not come back later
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

export function startAudio(src: string, targetVolume = 0.6, fadeDuration = 2, from = 0) {
  if (current || starting) return;
  starting = true;
  const mine = ++attempt;
  const audio = new Audio(src);
  audio.currentTime = from; // before loading, it is where the track will start
  audio.loop = true;
  audio.volume = 0;
  audio.muted = muted;
  audio
    .play()
    .then(() => {
      if (mine !== attempt) return audio.pause();
      current = audio;
      starting = false;
      pending = null;
      fadeVolume(audio, 0, targetVolume, fadeDuration);
      notify();
    })
    .catch(() => {
      if (mine !== attempt) return;
      // wheel/scroll is not a Chrome user-activation event — queue retry on next real gesture
      starting = false;
      pending = () => startAudio(src, targetVolume, fadeDuration, from);
      document.addEventListener('click', flushPending, { once: true });
      document.addEventListener('keydown', flushPending, { once: true });
      document.addEventListener('touchend', flushPending, { once: true });
    });
}

export function stopAudio(fadeDuration = 1) {
  attempt++;
  starting = false;
  pending = null;
  if (!current) return;
  const old = current;
  current = null;
  notify();
  fadeVolume(old, old.volume / duck, 0, fadeDuration, () => old.pause());
}

/** Changes song at once: the old one fades under the new one, which starts at `from` seconds. */
export function switchAudio(src: string, volume: number, from = 0) {
  stopAudio();
  startAudio(src, volume, 0.05, from);
}

/** Where the song is, in seconds; null when nothing plays. */
export function musicTime() {
  return current?.currentTime ?? null;
}

/** Brings the song to another volume, e.g. under a voice and back. */
export function fadeMusic(to: number, duration: number) {
  if (current) fadeVolume(current, current.volume / duck, to, duration);
}
