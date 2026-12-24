// What the night looks like at each stop on the way down the page, and how one turns into the next.
// Sections carry data-scene="..."; the sky blends towards a section's look while it comes into view.

export type SceneId = 'hero' | 'show' | 'queue' | 'lyrics' | 'features' | 'try' | 'sweep' | 'arcade' | 'questions' | 'dawn';

type Rgb = [number, number, number];

export type Look = {
  /** The sky from top to bottom. */
  sky: [Rgb, Rgb, Rgb];
  stars: number;
  moonX: number;
  moonY: number;
  moon: number;
  /** The staff: how high it runs (share of the view), how much it swings and how visible it is. */
  staffY: number;
  swing: number;
  staff: number;
  notes: number;
  /** How tall the equaliser stands behind it all. */
  meter: number;
  /** The slice that travels along: place, size (share of the shorter side) and turn. */
  x: number;
  y: number;
  size: number;
  turn: number;
  slice: number;
};

const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const sky = (top: string, middle: string, bottom: string): Look['sky'] => [rgb(top), rgb(middle), rgb(bottom)];

const HERO: Look = {
  sky: sky('#0a1138', '#1d2a72', '#5b3796'),
  stars: 1, moonX: 0.6, moonY: 0.2, moon: 1,
  staffY: 0.4, swing: 0.075, staff: 1, notes: 1, meter: 1,
  x: 0.845, y: 0.45, size: 0.39, turn: 0.1, slice: 1,
};

const WIDE: Record<SceneId, Look> = {
  hero: HERO,
  show: { ...HERO, sky: sky('#0a1138', '#182360', '#38307f'), moonX: 0.94, moonY: 0.1, staffY: 0.78, swing: 0.05, staff: 0.4, notes: 0.35, meter: 0.7, x: 0.045, y: 0.5, size: 0.115, turn: 0.7 },
  queue: { ...HERO, sky: sky('#0b1240', '#222a78', '#4c3190'), moonX: 0.965, moonY: 0.1, staffY: 0.84, swing: 0.04, staff: 0.45, notes: 0.5, meter: 0.8, x: 0.045, y: 0.8, size: 0.13, turn: -0.5 },
  lyrics: { ...HERO, sky: sky('#060a28', '#0e1444', '#2a2168'), stars: 0.75, moonX: 0.84, moonY: 0.2, staffY: 0.86, swing: 0.03, staff: 0.35, notes: 0, meter: 0.45, x: 0.85, y: 0.58, size: 0.26, turn: 0.35 },
  features: { ...HERO, sky: sky('#0b1240', '#1f2a74', '#4a3390'), moonX: 0.74, moonY: 0.13, staffY: 0.92, swing: 0.02, staff: 0, notes: 0, meter: 0.5, x: 0.96, y: 0.14, size: 0.12, turn: 1.1 },
  try: { ...HERO, sky: sky('#070b2a', '#0f153f', '#1d1d58'), stars: 0.5, moonX: 0.06, moonY: 0.1, moon: 0.4, staffY: 0.95, swing: 0.01, staff: 0, notes: 0, meter: 0.25, x: 1.12, y: 0.3, size: 0.12, turn: 1.6 },
  sweep: { ...HERO, sky: sky('#0a1138', '#29297c', '#6b3a94'), moonX: 0.885, moonY: 0.18, staffY: 0.66, swing: 0.07, staff: 1, notes: 0.8, meter: 1, x: 0.5, y: 0.63, size: 0.36, turn: 6.28 },
  arcade: { ...HERO, sky: sky('#0c0a2b', '#211956', '#472a72'), moonX: 0.86, moonY: 0.13, staffY: 0.66, swing: 0, staff: 1, notes: 0, meter: 1, turn: 6.28 },
  questions: { ...HERO, sky: sky('#0a0f36', '#1c2260', '#46358e'), moonX: 0.92, moonY: 0.14, staffY: 0.88, swing: 0.03, staff: 0.4, notes: 0.3, meter: 0.4, slice: 0 },
  dawn: { ...HERO, sky: sky('#2b2a7c', '#a8508c', '#ffae68'), stars: 0.12, moonX: 0.95, moonY: -0.2, moon: 0, staffY: 0.8, swing: 0.05, staff: 0.75, notes: 0.8, meter: 0.5, slice: 0 },
};

const NARROW: Partial<Record<SceneId, Partial<Look>>> = {
  hero: { x: 0.68, y: 0.235, size: 0.46, moonX: 0.2, moonY: 0.17, staffY: 0.38, swing: 0.05 },
  show: { x: 0.9, y: 0.12, size: 0.17, staff: 0.25, moon: 0 },
  queue: { x: 0.92, y: 0.08, size: 0.17, staff: 0.25, moon: 0 },
  lyrics: { x: 0.8, y: 0.8, size: 0.26, moon: 0 },
  features: { x: 1.2, y: 0.5, size: 0.14, moon: 0 },
  try: { moon: 0 },
  sweep: { x: 0.5, y: 0.52, size: 0.5, moonX: 0.9, moonY: 0.045 },
  arcade: { moonX: 0.9, moonY: 0.045, moon: 0 },
  questions: { moonX: 0.8, moonY: 0.68 },
};

export function lookOf(id: SceneId, narrow: boolean): Look {
  return narrow && NARROW[id] ? { ...WIDE[id], ...NARROW[id] } : WIDE[id];
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (from: number, to: number, at: number) => from + (to - from) * at;
export const smooth = (value: number) => {
  const at = clamp(value);
  return at * at * (3 - 2 * at);
};

export function blend(from: Look, to: Look, at: number): Look {
  if (at <= 0) return from;
  if (at >= 1) return to;
  const out = { ...from };
  for (const key of Object.keys(from) as (keyof Look)[]) {
    if (key === 'sky') out.sky = from.sky.map((stop, index) => stop.map((part, channel) => lerp(part, to.sky[index][channel], at))) as Look['sky'];
    else out[key] = lerp(from[key], to[key], at);
  }
  return out;
}

/** A made-up song: how loud band `place` (0 low to 1 high) is at `time` seconds. The page is silent, so this only has to look right. */
export function loudness(place: number, time: number) {
  const beat = time * 1.7;
  const kick = Math.exp(-(beat % 1) * 3.4) * (1 - place) ** 1.4;
  const snare = Math.exp(-((beat + 1) % 2) * 3) * Math.max(0, 1 - Math.abs(place - 0.55) * 2.6);
  const hats = Math.exp(-((beat * 2) % 1) * 5) * place ** 2 * 0.6;
  const drift = 0.5 + 0.5 * Math.sin(time * 0.9 + place * 9) * Math.sin(time * 0.37 + place * 4.3);
  return clamp(0.2 + drift * 0.42 + kick * 0.5 + snare * 0.36 + hats * 0.4);
}
