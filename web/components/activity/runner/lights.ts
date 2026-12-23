// LIGHTS OUT, one of the twists of the endless laps: the kitchen goes dark but for a pool of light
// that travels with the toast. It reaches a good two beats down the counter, so there is always time
// for the next jump, and what glows by itself (see drawScene in render.ts) is painted over the dark.

import { bayer, cachedCanvas, groundY, put } from './backdrop';
import { comeback, lap, BEATS_PER_SECTION, FAST_SHOT_SPEED, PX_PER_BEAT, roadStart, SHOT_SPEED, TOAST_CENTER, type RunnerWorld } from './engine';
import type { RunnerScene } from './render';
import { rgbOf } from './themes';

/** Room round the picture for a shaking screen. */
const LAMP_EDGE = 6;
/** Beats of a shot's way that are lit, and pixels over which the light then gives out. */
const LIT_BEATS = 2.1;
const FADE = 50;
/** Most of the way to the edge of a narrow screen, so there is some dusk on that one too. */
const LIT_SHARE = 0.78;
/** From here on up the light climbs along with the toast. */
const CLIMB_FROM = 28;
const CLIMB_MOST = 22;
/** How dark it gets, step by step. Mostly shadow from the third on, and never quite black. */
const DEPTHS = [0, 0.4, 0.72, 0.9];
/** Beats the lights take to go out for good. */
const FLICKER_BEATS = 1.5;
/** Beats after the last boss for its own banner, before the next lap is anybody's business. */
const TOASTED_BEATS = 3;
const NIGHT = '#05040a';

/** The beat a lap's twists show themselves on: as its road starts, or once a boss that went down late has had its moment. */
export function duskStart(world: RunnerWorld) {
  const start = roadStart(lap(Math.floor(world.beat / BEATS_PER_SECTION)));
  const downAt = world.boss?.downAt ?? null;
  return downAt === null ? start : Math.max(start, comeback(downAt) + TOASTED_BEATS);
}

/** How dark it is, from 0 to 1. The light comes back on for a beaten boss. */
export function lightsOut({ world, mode, reducedMotion }: RunnerScene) {
  if (mode === 'idle' || !world.twists.includes('lights')) return 0;
  const round = lap(Math.floor(world.beat / BEATS_PER_SECTION));
  if (world.boss && world.boss.downAt !== null && world.boss.lap === round) return 0;
  const into = world.beat - duskStart(world);
  if (into < 0) return 0;
  if (into >= FLICKER_BEATS) return 1;
  if (reducedMotion) return into / FLICKER_BEATS;
  // Two false starts, like any old bulb.
  return into < 0.25 || (into > 0.75 && into < 1) ? 1 : into < 0.75 ? 0.25 : 0.6;
}

/** Draws the dark, with the pool of light cut out of it. It swells a little on the beat. */
export function drawDark(ctx: CanvasRenderingContext2D, scene: RunnerScene, dark: number, pulse: number) {
  const climb = Math.round(Math.max(0, Math.min(CLIMB_MOST, scene.world.lift - CLIMB_FROM)));
  ctx.globalAlpha = dark;
  ctx.drawImage(lampCanvas(scene, pulse), -LAMP_EDGE, -LAMP_EDGE - climb);
  ctx.globalAlpha = 1;
}

function lampCanvas({ world, width, height, reducedMotion }: RunnerScene, pulse: number) {
  const swell = reducedMotion ? 1 : Math.round(pulse * 3);
  const wide = width + LAMP_EDGE * 2;
  const tall = height + LAMP_EDGE * 2 + CLIMB_MOST;
  // Shots cover more counter in a beat than the counter itself does, and fast ones more still.
  const speed = world.twists.includes('fast') ? FAST_SHOT_SPEED : SHOT_SPEED;
  const lit = Math.min(LIT_BEATS * PX_PER_BEAT * speed, (width - TOAST_CENTER) * LIT_SHARE);
  return cachedCanvas(`lamp:${width}x${height}:${Math.round(lit)}:${swell}`, wide, tall, (image) => {
    const night = rgbOf(NIGHT);
    const middle = groundY(height) - 20;
    const above = Math.min(40, middle * 0.86);
    const grow = 1 + swell * 0.025;
    for (let y = 0; y < tall; y += 1) {
      for (let x = 0; x < wide; x += 1) {
        const across = x - LAMP_EDGE - TOAST_CENTER;
        const up = y - LAMP_EDGE - middle;
        // Long ahead, short behind, and high enough for the top of a jump.
        const dx = across / ((across > 0 ? lit : 40) * grow);
        const dy = up / ((up < 0 ? above : 44) * grow);
        const out = (Math.hypot(dx, dy) - 1) * (lit / FADE);
        const step = Math.max(0, Math.min(1, out + 0.25)) * (DEPTHS.length - 1);
        const level = Math.floor(step);
        const depth = DEPTHS[Math.min(DEPTHS.length - 1, step - level > bayer(x, y) ? level + 1 : level)];
        if (depth <= 0) continue;
        put(image, x, y, night);
        image.data[(y * image.width + x) * 4 + 3] = Math.round(depth * 255);
      }
    }
  });
}
