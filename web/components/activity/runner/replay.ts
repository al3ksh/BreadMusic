// Plays a run again from its seed and what was pressed, to find out what it was really worth. The
// server does this with every score it is sent, so nothing in a record is taken on trust here.

import { createWorld, playTicks, press, release, stopAt, TICKS_PER_SECOND, type RunnerWorld } from './engine';

/** The longest run there can be, an hour of it, and the most it can have been pressed in that time. */
export const MAX_TICKS = 60 * 60 * TICKS_PER_SECOND;
export const MAX_INPUTS = 40000;

export type RunRecord = {
  /** The beat of the stop it began at, or null for the very start. */
  from: number | null;
  /** One number each: twice the ticks since the one before it, and one more for a press. */
  inputs: number[];
  /** How long it lasted, up to and including the tick it burnt on. */
  ticks: number;
};

export type Replay =
  | { ok: true; score: number; bosses: number; combo: number; seconds: number }
  | { ok: false; reason: 'stop' | 'inputs' | 'length' | 'unfinished' };

export function recordOf(world: RunnerWorld): RunRecord {
  return { from: world.startBeat === 0 ? null : world.startBeat, inputs: [...world.inputs], ticks: world.tick };
}

/** Whether these could all have been pressed in a run of this length, before the tick that ended it. */
function possible(inputs: unknown, ticks: number): inputs is number[] {
  if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) return false;
  let at = 0;
  for (const input of inputs) {
    if (!Number.isInteger(input) || input < 0) return false;
    at += Math.floor(input / 2);
    if (at >= ticks) return false;
  }
  return true;
}

/** Plays a record out. Only a run that burnt exactly where the record ends counts for anything. */
export function replay(seed: number, record: RunRecord): Replay {
  const { from, inputs, ticks } = record;
  const stop = from === null ? null : stopAt(from);
  if (from !== null && !stop) return { ok: false, reason: 'stop' };
  if (!Number.isInteger(ticks) || ticks <= 0 || ticks > MAX_TICKS) return { ok: false, reason: 'length' };
  if (!possible(inputs, ticks)) return { ok: false, reason: 'inputs' };
  const world = createWorld(seed, stop);
  for (const input of inputs) {
    playTicks(world, Math.floor(input / 2));
    if (world.over) return { ok: false, reason: 'unfinished' };
    if (input % 2) press(world);
    else release(world);
  }
  playTicks(world, ticks - world.tick);
  if (!world.over || world.tick !== ticks) return { ok: false, reason: 'unfinished' };
  return { ok: true, score: world.score, bosses: world.bossesBeaten, combo: world.bestCombo, seconds: ticks / TICKS_PER_SECOND };
}
