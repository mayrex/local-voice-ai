'use client';

import { useSyncExternalStore } from 'react';

// Developer mode shows the technical sections (Memoria, Agenti, Grafo…) and details such as
// config variable names. Off by default: Annalisa sees the story, Voce and the Universo.
const KEY = 'jarvis:dev-mode';
const EVENT = 'jarvis:dev-mode-change';

function read() {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false; // private mode
  }
}

export function setDevMode(on: boolean) {
  try {
    if (on) window.localStorage.setItem(KEY, '1');
    else window.localStorage.removeItem(KEY);
  } catch {
    /* private mode: the toggle just won't persist */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange); // other windows
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useDevMode(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
