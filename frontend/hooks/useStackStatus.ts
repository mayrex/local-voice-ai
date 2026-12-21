'use client';

import { useSyncExternalStore } from 'react';
import { getBackendUrl } from '@/lib/utils';

export interface StackChild {
  name: string;
  ready: boolean;
  running: boolean;
  restarts: number;
  /** Download progress, e.g. "1.2 GB" — present while a model is downloading. */
  detail?: string;
}

export interface StackStatus {
  /** False until the first definite answer: render a neutral "connecting" state, not a guess. */
  checked: boolean;
  ready: boolean;
  /** False when /api/status cannot be reached: the backend is down, not starting. */
  reachable: boolean;
  children: StackChild[];
  wakeWord: boolean;
  /** Polls again now (the "Riprova" button); resolves when the answer is in. */
  retry: () => Promise<void>;
}

const STARTING_POLL_MS = 2000;
const DOWN_POLL_MS = 5000;
const STEADY_POLL_MS = 10000;
// Consecutive failed polls before saying "non risponde": one dropped request is not an outage.
const FAILURES_BEFORE_DOWN = 3;

type Snapshot = Omit<StackStatus, 'retry'>;

// One poller shared by every component (topbar dot, /voice button), so they never disagree.
let snapshot: Snapshot = {
  checked: false,
  ready: false,
  reachable: true,
  children: [],
  wakeWord: false,
};
let failures = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let inflight = false; // a retry during a request must not start a second loop

async function poll() {
  if (inflight) return;
  inflight = true;
  clearTimeout(timer);
  try {
    const res = await fetch(getBackendUrl('/api/status'), { cache: 'no-store' });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    failures = 0;
    snapshot = {
      checked: true,
      ready: !!data.ready,
      reachable: true,
      children: data.children ?? [],
      wakeWord: !!data.wake_word,
    };
  } catch {
    failures++;
    if (failures >= FAILURES_BEFORE_DOWN) {
      snapshot = { checked: true, ready: false, reachable: false, children: [], wakeWord: false };
    }
  }
  inflight = false;
  listeners.forEach((l) => l());
  if (listeners.size === 0) return;
  // Fast while unsure or starting, slower while down (it recovers by itself), slow once ready.
  const delay = !snapshot.reachable
    ? DOWN_POLL_MS
    : snapshot.ready
      ? STEADY_POLL_MS
      : STARTING_POLL_MS;
  timer = setTimeout(poll, delay);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) poll();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) clearTimeout(timer);
  };
}

/**
 * Backend status from /api/status: fast polling while the supervisor starts its children
 * (the first boot downloads model weights), slow afterwards so a backend that goes down shows up.
 */
export function useStackStatus(): StackStatus {
  const status = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot
  );
  return { ...status, retry: poll };
}
