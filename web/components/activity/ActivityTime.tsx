'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

export type SongTime = {
  get: () => number;
  set: (ms: number) => void;
  subscribe: (listener: () => void) => () => void;
};

/** Where the song is, for whoever subscribes, without rendering the whole player for it. */
export function createSongTime(): SongTime {
  let current = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(ms) {
      if (ms === current) return;
      current = ms;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** Draws what moves with the song. `held` is where a dragged knob is, which goes first. */
export function ActivityTime({ time, held, children }: { time: SongTime; held: number | null; children: (ms: number) => ReactNode }) {
  const now = useSyncExternalStore(time.subscribe, time.get, () => 0);
  return children(held ?? now);
}
