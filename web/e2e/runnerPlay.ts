import { expect, type Frame, type Page } from '@playwright/test';
import { createWorld, press, release, step, timeAtBeat } from '../components/activity/runner/engine';
import { isLong } from '../components/activity/runner/sprites';

/** The beat a run gets to that hits more than enough in a row to win the buttered bread. */
export const GOOD_RUN = 80;

/** When to hold the jump, in seconds into a run, to get as far as a beat without a scratch. */
export function jumpsUntil(seed: number, beat: number) {
  const world = createWorld(seed);
  const jumps = new Map<number, [number, number]>();
  while (world.beat < beat) {
    for (const event of world.events) {
      if (jumps.has(event.id) || event.type === 'overhead' || event.lift !== undefined || event.pressBeat >= beat) continue;
      const at = timeAtBeat(event.pressBeat);
      jumps.set(event.id, [at, at + (isLong(event.kind) ? 1.2 : 0.08)]);
    }
    for (const [from, to] of jumps.values()) {
      if (from <= world.songTime && from > world.songTime - 1 / 60) press(world);
      if (to <= world.songTime && to > world.songTime - 1 / 60) release(world);
    }
    step(world, 1 / 60);
  }
  expect(world.scratched).toBe(false);
  return [...jumps.values()];
}

/**
 * Starts a run that is the same every time and plays it without a scratch up to a beat, after which
 * it is left to burn. For a page whose clock is already installed.
 */
export async function playRun(frame: Frame | Page, beat: number) {
  await frame.evaluate((jumps) => {
    // Only now: Next's own dev client cannot do without real ones while it loads.
    Math.random = () => 0.25;
    // Fewer frames to draw, and still two for every sixteenth.
    window.requestAnimationFrame = (callback) => window.setTimeout(() => callback(performance.now()), 40);
    const key = (type: string) => document.querySelector('.activity-runner')?.dispatchEvent(new KeyboardEvent(type, { code: 'Space', bubbles: true }));
    key('keydown');
    key('keyup');
    for (const [from, to] of jumps) {
      window.setTimeout(() => key('keydown'), from * 1000);
      window.setTimeout(() => key('keyup'), to * 1000);
    }
  }, jumpsUntil(0.25 * 2 ** 32, beat));
}
