// When things happen in the bosses' signature attacks: a rain of slices, a boil-over, and an order
// shown on burners and played back. The picture and the sound both read the beats off here, so what
// is seen is what is heard. All of them fall on quarter beats.

import type { RunnerEvent, RunnerWorld } from './engine';

/** Beats a slice takes to fall, and how long it lies on the counter before its jump. */
export const FALL_BEATS = 1;
export const LIES_BEATS = 1;
/** Beats a slice out of a rain takes to leave the top of the screen. */
export const POP_BEATS = 0.5;

/** The beat a slice of the rain is shot up out of the toaster. All of them go up before the first comes down. */
export function popBeat({ volley, pressBeat }: RunnerEvent) {
  return volley ? volley.first - 4 + volley.index * (volley.quick ? 0.25 : 0.5) : pressBeat - 4;
}

/** The beat it starts to come down on. */
export function dropBeat(event: RunnerEvent) {
  return event.pressBeat - LIES_BEATS - FALL_BEATS;
}

/** Beats in the air for a slam that starts off the top of the screen. */
export const BIG_LEAP_BEATS = 2.25;

/** The kettle whistles this many times, each higher, before it boils over. */
export const WHISTLES = 4;
export function whistleBeats({ volley }: RunnerEvent, sent: number) {
  if (!volley || volley.index > 0) return [];
  const every = volley.quick ? 0.5 : 1;
  return Array.from({ length: WHISTLES }, (_, index) => sent - (WHISTLES - index) * every);
}

/** The beat a burner lights for one of the oven's. */
export function signBeat({ volley, pressBeat }: RunnerEvent) {
  return volley ? volley.first - (volley.quick ? 7 : 8) + volley.index * (volley.quick ? 0.5 : 1) : pressBeat - 8;
}

/** Its burner stays lit until it is thrown. In a hurry they all go out as soon as the last has been seen. */
export function signLit(event: RunnerEvent, sent: number, beat: number) {
  const { volley } = event;
  if (!volley || beat < signBeat(event)) return false;
  return beat < (volley.quick ? volley.first - 7 + (volley.count - 1) * 0.5 + 0.75 : sent);
}

/** How far along one of the oven's is to showing what it is: 0 while it could be either, 1 once in its lane. */
export function shown(world: RunnerWorld, event: RunnerEvent) {
  if (event.way !== 'dark') return 1;
  return Math.max(0, Math.min(1, (world.beat - event.pressBeat + 1.25) / 0.5));
}
