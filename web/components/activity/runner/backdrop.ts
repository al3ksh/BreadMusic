// The scenery behind the counter: a dithered sky for the time of day, a record for a moon, the city
// and the equalizer along the horizon. Also the few helpers every backdrop is painted with.

import { multiplier, PX_PER_BEAT } from './engine';
import type { RunnerScene } from './render';
import { mix, rgbOf, THEMES, TRANSITION_STEPS, type Theme, type TimeOfDay } from './themes';

const FEVER = '#ffd36b';
const STAR = '#3a3656';
const STAR_LIT = '#b7b1f2';
const RECORD = '#0d0c15';
const RECORD_GROOVE = '#17152a';
const RECORD_RIM = '#302b4d';
const RECORD_SHEEN = '#3a3560';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function hash(value: number) {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Taller views show more of the counter's front as well as more sky. */
export function groundY(height: number) {
  return height - 10 - Math.round(Math.max(0, height - 96) * 0.25);
}

/** How hard the current beat hits, from 1 on the beat fading towards 0. */
export function beatPulse(beat: number) {
  return Math.exp(-(beat - Math.floor(beat)) * 4);
}

export function bayer(x: number, y: number) {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

// Backdrops only change with the size of the view and the time of day, so each one is painted
// once and kept. Only a few dozen are ever alive at a time.
const backdrops = new Map<string, HTMLCanvasElement>();

export function cachedCanvas(key: string, width: number, height: number, paint: (image: ImageData) => void) {
  const found = backdrops.get(key);
  if (found) return found;
  if (backdrops.size > 64) backdrops.clear();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(width, height);
    paint(image);
    ctx.putImageData(image, 0, 0);
  }
  backdrops.set(key, canvas);
  return canvas;
}

export function put(image: ImageData, x: number, y: number, color: number[]) {
  const offset = (y * image.width + x) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
  image.data[offset + 3] = 255;
}

/**
 * The sky, with ordered dithering between bands the way old consoles faked gradients. While the
 * time of day changes, the next sky dissolves in through the same kind of pattern, a step a beat.
 */
export function skyCanvas(width: number, height: number, time: TimeOfDay) {
  const key = `sky:${width}x${height}:${time.from}:${time.to}:${time.step}`;
  return cachedCanvas(key, width, height, (image) => {
    const from = THEMES[time.from].sky.map(rgbOf);
    const to = THEMES[time.to].sky.map(rgbOf);
    const reveal = time.step / TRANSITION_STEPS;
    const horizon = groundY(height);
    for (let y = 0; y < height; y += 1) {
      const position = Math.min(1, y / horizon) * (from.length - 1);
      const band = Math.floor(position);
      const blend = position - band;
      for (let x = 0; x < width; x += 1) {
        const stops = bayer(x + 2, y + 1) < reveal ? to : from;
        put(image, x, y, stops[Math.min(stops.length - 1, blend > bayer(x, y) ? band + 1 : band)]);
      }
    }
  });
}

export function recordShape(width: number, height: number) {
  const horizon = groundY(height);
  const radius = Math.max(12, Math.min(30, Math.round(horizon * 0.3)));
  return {
    radius,
    x: width - radius - Math.max(10, Math.round(width * 0.12)),
    y: Math.round(horizon * 0.4),
  };
}

const HALO = 4;

function recordCanvas(radius: number, theme: Theme) {
  const size = (radius + HALO) * 2 + 1;
  const key = `record:${radius}:${theme.label}:${theme.labelRing}:${theme.glow}:${theme.glowStrength.toFixed(2)}`;
  return cachedCanvas(key, size, size, (image) => {
    const centre = radius + HALO;
    const label = radius * 0.34;
    const colors = {
      body: rgbOf(RECORD),
      groove: rgbOf(RECORD_GROOVE),
      rim: rgbOf(RECORD_RIM),
      label: rgbOf(theme.label),
      ring: rgbOf(theme.labelRing),
      glow: rgbOf(theme.glow),
    };
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const distance = Math.hypot(x - centre, y - centre);
        if (distance > radius + 0.3) {
          // By day the record stands in for the sun, with a dithered halo round it.
          const falloff = 1 - (distance - radius) / HALO;
          if (falloff > 0 && theme.glowStrength * falloff * 0.7 > bayer(x, y)) put(image, x, y, colors.glow);
          continue;
        }
        let color: number[];
        if (distance > radius - 0.7) color = colors.rim;
        else if (distance <= 1.2) color = colors.body;
        else if (distance <= label - 1) color = colors.label;
        else if (distance <= label) color = colors.ring;
        else color = Math.floor(distance) % 2 === 0 ? colors.groove : colors.body;
        put(image, x, y, color);
      }
    }
  });
}

/** A vinyl record where the moon would be. Light catches its grooves as it spins with the beat. */
export function drawRecord(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height, reducedMotion } = scene;
  const { radius, x, y } = recordShape(width, height);
  ctx.drawImage(recordCanvas(radius, theme), x - radius - HALO, y - radius - HALO);
  const angle = reducedMotion ? -0.7 : -0.7 + (world.beat * Math.PI) / 4;
  ctx.fillStyle = RECORD_SHEEN;
  for (const side of [angle, angle + Math.PI]) {
    for (let ring = Math.ceil(radius * 0.42); ring <= radius - 2; ring += 1) {
      if (ring % 2 === 1) continue;
      const step = 1 / ring;
      for (let turn = -0.2; turn <= 0.2; turn += step) {
        ctx.fillRect(Math.round(x + Math.cos(side + turn) * ring), Math.round(y + Math.sin(side + turn) * ring), 1, 1);
      }
    }
  }
  // A mark on the label shows the spin even where the grooves are hidden.
  const mark = radius * 0.2;
  ctx.fillStyle = mix(theme.label, '#ffffff', 0.6);
  ctx.fillRect(Math.round(x + Math.cos(angle) * mark), Math.round(y + Math.sin(angle) * mark), 1, 1);
}

/** Far-off pixels drifting slowly; a few catch the beat as it passes. */
export function drawStars(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height, reducedMotion } = scene;
  if (theme.stars <= 0) return;
  ctx.globalAlpha = theme.stars;
  const skyBottom = Math.round(groundY(height) * 0.55);
  const cell = 11;
  const scroll = world.beat * PX_PER_BEAT * 0.04;
  for (let index = Math.floor(scroll / cell); index * cell - scroll < width; index += 1) {
    if (hash(index + 300) < 0.45) continue;
    const x = Math.round(index * cell - scroll + hash(index + 400) * (cell - 2));
    const y = 2 + Math.round(hash(index + 500) * (skyBottom - 2));
    const lit = !reducedMotion && (Math.floor(world.beat) + index) % 9 === 0;
    ctx.fillStyle = lit ? STAR_LIT : STAR;
    ctx.fillRect(x, y, 1, 1);
    if (lit && hash(index + 600) > 0.5) {
      ctx.fillStyle = STAR;
      ctx.fillRect(x - 1, y, 1, 1);
      ctx.fillRect(x + 1, y, 1, 1);
      ctx.fillRect(x, y - 1, 1, 1);
      ctx.fillRect(x, y + 1, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawCity(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height } = scene;
  const horizon = groundY(height);
  const tallest = Math.round(horizon * 0.46);
  const cell = 9;
  const scroll = world.beat * PX_PER_BEAT * 0.1;
  for (let index = Math.floor(scroll / cell) - 1; index * cell - scroll < width; index += 1) {
    if (hash(index + 900) < 0.16) continue;
    const left = Math.round(index * cell - scroll);
    const buildingWidth = 6 + Math.floor(hash(index + 1000) * 4);
    const district = 0.55 + 0.45 * hash(Math.floor(index / 4) + 1200);
    const buildingHeight = Math.round(tallest * (0.3 + 0.7 * hash(index + 1100) * district));
    const top = horizon - buildingHeight;
    ctx.fillStyle = theme.city;
    ctx.fillRect(left, top, buildingWidth, buildingHeight);
    if (buildingHeight > tallest * 0.7 && hash(index + 1300) > 0.5) {
      ctx.fillRect(left + Math.floor(buildingWidth / 2), top - 3, 1, 3);
    }
    for (let row = 2; row < buildingHeight - 3; row += 3) {
      for (let column = 1; column < buildingWidth - 1; column += 2) {
        const light = hash(index * 97 + row * 13 + column * 7);
        if (light < 1 - theme.windows) continue;
        ctx.fillStyle = light > 1 - theme.windows / 4 ? theme.windowWarm : theme.windowCool;
        ctx.fillRect(left + column, top + row, 1, 1);
      }
    }
  }
}

/** Equalizer bars along the horizon, bouncing with the kick. */
export function drawBars(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme, pulse: number, fever: boolean) {
  const { world, width, height, reducedMotion } = scene;
  const horizon = groundY(height);
  const scroll = world.beat * PX_PER_BEAT * 0.3;
  const first = Math.floor(scroll / 4);
  const tallest = Math.max(8, Math.floor(horizon * 0.3));
  // The bars kick harder as the combo climbs.
  const kick = Math.min(0.3, 0.1 * (multiplier(world.combo) - 1));
  const bounce = reducedMotion ? 0.85 : fever ? 0.6 + 0.55 * pulse : 0.7 - kick * 0.3 + (0.3 + kick) * pulse;
  const lit = fever ? FEVER : theme.accent;
  const cap = fever ? mix(theme.barTop, FEVER, 0.6) : theme.barTop;
  for (let index = first; index * 4 - scroll < width; index += 1) {
    const x = Math.round(index * 4 - scroll);
    const base = 2 + Math.round((hash(index) * 0.55 + hash(Math.floor(index / 3) + 50) * 0.45) * tallest);
    const barHeight = Math.max(2, Math.round(base * bounce));
    for (let row = 0; row < barHeight; row += 2) {
      const top = row + 2 >= barHeight;
      ctx.fillStyle = top ? (pulse > 0.75 && !reducedMotion ? lit : cap) : theme.bar;
      ctx.fillRect(x, horizon - 2 - row, 3, 1);
    }
  }
}
