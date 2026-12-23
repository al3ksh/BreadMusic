// Where the bosses live. On the way to one its kind of building crowds into the skyline, thicker the
// nearer it gets; then the toast runs in through a doorway and the fight is indoors, inside the thing
// itself: a toaster's glowing coils, a kettle's boiler room, an oven under the broiler. The doorway
// passes the toast on the first beat of the fight and again on the first beat after it.
//
// Everything indoors stays dark and dull next to the shots, which are what has to be seen.

import { bayer, beatPulse, cachedCanvas, drawRecord, groundY, hash, put } from './backdrop';
import type { BossId } from './bosses';
import { BEATS_PER_SECTION, BOSS_SECTIONS, ENDLESS_LAP, fightPart, lap, PX_PER_BEAT, sectionKind, TOAST_CENTER, type RunnerWorld } from './engine';
import type { RunnerScene } from './render';
import { mix, rgbOf, type Theme } from './themes';
import { drawText } from './sprites';

type Room = {
  /** Six bands, ceiling to counter. */
  wall: string[];
  /** Fittings, unlit and lit, and the outline they and the doorway share. */
  metal: string;
  shine: string;
  edge: string;
  /** What glows on the beat. */
  hot: string;
  bar: string;
  barTop: string;
  accent: string;
};

const ROOMS: Record<BossId, Room> = {
  toaster: {
    wall: ['#120b0d', '#170d0f', '#1d1011', '#241313', '#2c1615', '#351a17'],
    metal: '#3f2a28',
    shine: '#5c3d38',
    edge: '#0b0708',
    hot: '#d2542a',
      bar: '#2a1518',
    barTop: '#5a2a22',
    accent: '#ffb35c',
  },
  kettle: {
    wall: ['#08131a', '#0a1820', '#0d1e28', '#102631', '#142e3a', '#193844'],
    metal: '#2b4a58',
    shine: '#4a7484',
    edge: '#050c11',
    hot: '#b7dbe4',
      bar: '#12303c',
    barTop: '#285260',
    accent: '#8fe0e8',
  },
  oven: {
    wall: ['#1c0a0c', '#180910', '#140811', '#120812', '#160a14', '#1e0d18'],
    metal: '#34283a',
    shine: '#54425a',
    edge: '#08050a',
    hot: '#b8401f',
      bar: '#24121f',
    barTop: '#4a2036',
    accent: '#ff8a5c',
  },
};

/** Where the room is on screen, or null when it is all sky. The doors move with the counter. */
export function roomSpan(world: RunnerWorld, width: number) {
  const now = Math.floor(world.beat / BEATS_PER_SECTION);
  const doorAt = (section: number) => Math.round(TOAST_CENTER + (section * BEATS_PER_SECTION - world.beat) * PX_PER_BEAT);
  // The door in comes on screen before its section does, and the door out goes after it.
  for (let section = now - BOSS_SECTIONS; section <= now + 1; section += 1) {
    if (fightPart(section) !== 0) continue;
    const from = doorAt(section);
    const to = doorAt(section + BOSS_SECTIONS);
    if (from < width && to > 0) return { section, from, to };
  }
  return null;
}

/** The time of day's colours swapped for the room's, for what is drawn by the same hand in both. */
export function roomTheme(world: RunnerWorld, section: number, theme: Theme): Theme {
  const room = ROOMS[world.bossOrder[lap(section)]?.id ?? 'toaster'];
  return { ...theme, bar: room.bar, barTop: room.barTop, accent: room.accent, label: room.hot, labelRing: mix(room.hot, room.edge, 0.4), glow: room.hot, glowStrength: 0.8 };
}

function wallCanvas(id: BossId, width: number, height: number, furious: boolean) {
  return cachedCanvas(`room:${id}:${width}x${height}:${furious}`, width, height, (image) => {
    // With the boss furious the place itself has gone red.
    const bands = ROOMS[id].wall.map((color) => rgbOf(furious ? mix(color, '#5a1016', 0.4) : color));
    const horizon = groundY(height);
    for (let y = 0; y < height; y += 1) {
      const position = Math.min(1, y / horizon) * (bands.length - 1);
      const band = Math.floor(position);
      for (let x = 0; x < width; x += 1) put(image, x, y, bands[Math.min(bands.length - 1, position - band > bayer(x, y) ? band + 1 : band)]);
    }
  });
}

/** Runs through whatever repeats along a wall, a given distance apart. */
function along(world: RunnerWorld, width: number, every: number, speed: number, paint: (x: number, index: number) => void) {
  const scroll = world.beat * PX_PER_BEAT * speed;
  for (let index = Math.floor(scroll / every) - 1; index * every - scroll < width; index += 1) paint(Math.round(index * every - scroll), index);
}

/** Heating wire wound back and forth over its frames, brightest on the beat. */
function drawCoils(ctx: CanvasRenderingContext2D, scene: RunnerScene, room: Room, pulse: number) {
  const { world, width, height, reducedMotion } = scene;
  const bottom = Math.round(groundY(height) * 0.7);
  const glow = mix(room.wall[3], room.hot, 0.35 + 0.35 * pulse);
  const dim = mix(room.wall[3], room.hot, 0.22 + 0.15 * pulse);
  along(world, width, 34, 0.18, (x) => {
    ctx.fillStyle = room.metal;
    ctx.fillRect(x, 0, 2, bottom + 3);
    ctx.fillRect(x + 25, 0, 2, bottom + 3);
    ctx.fillStyle = room.shine;
    ctx.fillRect(x, 0, 1, bottom + 3);
    ctx.fillRect(x + 25, 0, 1, bottom + 3);
    for (let y = 3, row = 0; y < bottom; y += 4, row += 1) {
      ctx.fillStyle = row % 2 ? dim : glow;
      ctx.fillRect(x + 3, y, 21, 1);
      ctx.fillRect(row % 2 ? x + 3 : x + 23, y, 1, 4);
    }
  });
  // Crumbs sift down between them.
  if (reducedMotion) return;
  ctx.fillStyle = room.shine;
  for (let index = 0; index < 12; index += 1) {
    const fall = (world.songTime * (0.12 + hash(index) * 0.1) + hash(index + 40)) % 1;
    const span = width + 20;
    const x = (hash(index + 80) * span - world.beat * 14) % span;
    ctx.fillRect(Math.round(x < 0 ? x + span : x), Math.round(fall * groundY(height)), 1, 1);
  }
}

/** Pipes with their flanges and wheels, letting off steam. */
function drawPipes(ctx: CanvasRenderingContext2D, scene: RunnerScene, room: Room, pulse: number) {
  const { world, width, height, reducedMotion } = scene;
  const horizon = groundY(height);
  const pipe = (x: number, y: number, w: number, h: number) => {
    const upright = h > w;
    ctx.fillStyle = room.edge;
    ctx.fillRect(x - (upright ? 1 : 0), y - (upright ? 0 : 1), w + (upright ? 2 : 0), h + (upright ? 0 : 2));
    ctx.fillStyle = room.metal;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = room.shine;
    ctx.fillRect(x + (upright ? 1 : 0), y + (upright ? 0 : 1), upright ? 1 : w, upright ? h : 1);
  };
  const high = Math.round(horizon * 0.24);
  const low = Math.round(horizon * 0.56);
  along(world, width, 74, 0.12, (x, index) => pipe(x + 10, hash(index + 5) > 0.5 ? 0 : high, 4, horizon));
  pipe(-4, low, width + 8, 3);
  pipe(-4, high, width + 8, 5);
  along(world, width, 37, 0.12, (x, index) => {
    // Flanges on the high pipe, a wheel on every other one.
    ctx.fillStyle = room.edge;
    ctx.fillRect(x, high - 2, 5, 9);
    ctx.fillStyle = room.shine;
    ctx.fillRect(x + 1, high - 1, 3, 7);
    if (index % 2) {
      ctx.fillStyle = mix(room.wall[4], '#c04a4a', 0.6);
      ctx.fillRect(x - 1, high + 9, 7, 1);
      ctx.fillRect(x - 1, high + 13, 7, 1);
      ctx.fillRect(x - 2, high + 10, 1, 3);
      ctx.fillRect(x + 6, high + 10, 1, 3);
      ctx.fillRect(x + 2, high + 7, 1, 7);
    } else if (!reducedMotion) {
      // One lets go on every other beat.
      const since = (world.beat + index) % 2;
      ctx.fillStyle = room.hot;
      for (let puff = 0; puff < 4; puff += 1) {
        const rise = since * 9 - puff * 3;
        if (rise < 0 || rise > 14) continue;
        ctx.globalAlpha = 0.3 * (1 - rise / 14);
        const size = 2 + Math.floor(rise / 4);
        ctx.fillRect(x + 2 - Math.floor(size / 2) + Math.round(rise * 0.3), high - 4 - Math.round(rise), size, size);
      }
      ctx.globalAlpha = 1;
    }
  });
  ctx.globalAlpha = 0.06 + 0.05 * pulse;
  ctx.fillStyle = room.hot;
  ctx.fillRect(-4, Math.round(horizon * 0.8), width + 8, horizon);
  ctx.globalAlpha = 1;
}

const DISHES = [
  ['..#####..', '.#######.', '#########', '#########'],
  ['.........', '#.......#', '#########', '.#######.'],
  ['...###...', '..#####..', '.#######.', '#########'],
];

/** Racks with supper on them, and the broiler going along the ceiling. */
function drawRacks(ctx: CanvasRenderingContext2D, scene: RunnerScene, room: Room, pulse: number) {
  const { world, width, height, reducedMotion } = scene;
  const horizon = groundY(height);
  for (const [order, share] of [0.4, 0.68].entries()) {
    const y = Math.round(horizon * share);
    along(world, width, 41, 0.1 + order * 0.06, (x, index) => {
      if (hash(index + order * 60 + 700) < 0.35) return;
      const dish = DISHES[Math.floor(hash(index + order * 60 + 750) * DISHES.length)];
      ctx.fillStyle = room.metal;
      dish.forEach((row, line) => [...row].forEach((cell, column) => {
        if (cell === '#') ctx.fillRect(x + column * 2, y - dish.length * 2 + line * 2, 2, 2);
      }));
    });
    ctx.fillStyle = room.shine;
    ctx.fillRect(-4, y, width + 8, 1);
    ctx.fillStyle = room.metal;
    ctx.fillRect(-4, y + 3, width + 8, 1);
    along(world, width, 7, 0.1 + order * 0.06, (x) => ctx.fillRect(x, y, 1, 4));
  }
  const flicker = reducedMotion ? 0 : Math.floor(world.songTime * 9);
  for (let x = 0; x < width; x += 3) {
    const tall = 2 + Math.round(hash(Math.floor(x / 3) + flicker * 17) * 3 + pulse * 2);
    ctx.fillStyle = mix(room.wall[0], room.hot, 0.45);
    ctx.fillRect(x, 0, 3, tall);
    ctx.fillStyle = mix(room.wall[0], room.hot, 0.85);
    ctx.fillRect(x, 0, 2, Math.max(1, tall - 3));
  }
}

const DOOR = 7;

/** One side of the doorway, floor to ceiling. */
function drawDoor(ctx: CanvasRenderingContext2D, room: Room, x: number, height: number) {
  const ground = groundY(height);
  ctx.fillStyle = room.edge;
  ctx.fillRect(x - 1, 0, DOOR + 2, ground);
  ctx.fillStyle = room.metal;
  ctx.fillRect(x, 0, DOOR, ground);
  ctx.fillStyle = room.shine;
  ctx.fillRect(x, 0, 2, ground);
  for (let y = 5; y < ground; y += 9) ctx.fillRect(x + 4, y, 1, 1);
}

/** The room itself, between its doors. `bars` paints the equalizer that runs along both worlds. */
export function drawRoom(ctx: CanvasRenderingContext2D, scene: RunnerScene, span: { section: number; from: number; to: number }, pulse: number, theme: Theme, bars: () => void) {
  const { world, width, height } = scene;
  const id = world.bossOrder[lap(span.section)]?.id;
  if (!id) return;
  const room = ROOMS[id];
  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.max(-4, span.from), -4, Math.min(width + 4, span.to) - Math.max(-4, span.from), height + 8);
  ctx.clip();
  const raging = world.boss?.section === span.section && world.boss.furious && world.boss.downAt === null;
  ctx.drawImage(wallCanvas(id, width, height, raging || lap(span.section) >= ENDLESS_LAP), 0, 0);
  if (id === 'toaster') drawCoils(ctx, scene, room, pulse);
  else if (id === 'kettle') drawPipes(ctx, scene, room, pulse);
  else drawRacks(ctx, scene, room, pulse);
  drawRecord(ctx, scene, theme);
  bars();
  ctx.restore();
  if (span.from > -DOOR - 2) drawDoor(ctx, room, span.from, height);
  if (span.to < width + 2) drawDoor(ctx, room, span.to - DOOR, height);
}

// Roofs for the skyline: '#' is the building, 'o' a light in it.
const ROOFS: Record<BossId, string[]> = {
  toaster: [
    '...#####.......',
    '...#ooo#.......',
    '...#ooo#.......',
    '.#############.',
    '###############',
    '##ooooo#ooooo##',
    '###############',
  ],
  kettle: [
    '......####.....',
    '.....#....#....',
    '.....#....#....',
    '##..########...',
    '###.#########..',
    '.############..',
    '..###########..',
    '...##########..',
  ],
  oven: [
    '..o.......o....',
    '.ooo.....ooo...',
    '.###.....###...',
    '.###.....###...',
    '###############',
    '#o#o#o#o#o#o#o#',
    '###############',
    '#ooooooooooooo#',
    '#ooooooooooooo#',
    '###############',
  ],
};
/** How much of the skyline is the boss's, by how near the fight is. */
const CROWD = { intro: 0.08, verse: 0.12, chorus: 0.2, bridge: 0.32, breakdown: 0.45, drop: 0.65, lair: 0.9, boss: 0 };
const LOT = 22;

/** The boss's part of town, among the ordinary buildings. */
export function drawDistrict(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height, reducedMotion } = scene;
  const horizon = groundY(height);
  const speed = 0.1;
  const pulse = reducedMotion ? 0.4 : beatPulse(world.beat);
  along(world, width, LOT, speed, (x, index) => {
    // Settled by when it came on screen, so nothing standing there ever changes.
    const seenAt = Math.max(0, (index * LOT - width) / (PX_PER_BEAT * speed));
    const section = Math.floor(seenAt / BEATS_PER_SECTION);
    const boss = world.bossOrder[lap(section)];
    if (!boss || hash(index + 2100) >= CROWD[sectionKind(section)]) return;
    const roof = ROOFS[boss.id];
    const tall = Math.round(horizon * (0.2 + 0.2 * hash(index + 2200))) + roof.length;
    const top = horizon - tall;
    const left = x + Math.round(hash(index + 2300) * 5);
    const body = mix(theme.city, theme.windowCool, 0.65);
    const light = mix(theme.windowWarm, theme.accent, 0.3 + 0.4 * pulse);
    const inset = boss.id === 'kettle' ? 3 : 0;
    ctx.fillStyle = body;
    ctx.fillRect(left + inset, top + roof.length, 15 - inset - (inset ? 2 : 0), tall);
    roof.forEach((row, line) => [...row].forEach((cell, column) => {
      if (cell === '.') return;
      ctx.fillStyle = cell === 'o' ? light : body;
      ctx.fillRect(left + column, top + line, 1, 1);
    }));
    if (boss.id !== 'kettle' || reducedMotion) return;
    // Steam off the spout.
    ctx.fillStyle = light;
    for (let puff = 0; puff < 3; puff += 1) {
      const rise = (world.songTime * 0.7 + puff / 3 + hash(index)) % 1;
      ctx.globalAlpha = 0.5 * (1 - rise);
      ctx.fillRect(left - 1 - Math.round(rise * 3), top + 1 - Math.round(rise * 9), 2, 2);
    }
    ctx.globalAlpha = 1;
  });
}

// Mugshots: '#' is the culprit, 'o' its eyes, 'x' its mouth.
const MUGSHOTS: Record<BossId, string[]> = {
  toaster: [
    '..#############..',
    '.##xxxxx#xxxxx##.',
    '#################',
    '###oo#######oo###',
    '####o#######o####',
    '#################',
    '####xxxxxxxxx####',
    '#################',
    '..##.........##..',
  ],
  kettle: [
    '.......###.......',
    '.....#######.....',
    '##..#########....',
    '###.##oo###oo#...',
    '.######o###o##...',
    '..############...',
    '...###xxxxxx##...',
    '...###########...',
    '....#########....',
  ],
  oven: [
    '#################',
    '#x#x#x#####x#x#x#',
    '#################',
    '###oo#######oo###',
    '####o#######o####',
    '##xxxxxxxxxxxxx##',
    '##xxxxxxxxxxxxx##',
    '#################',
    '.##...........##.',
  ],
};
const POSTER_WIDTH = 29;
const POSTER_HEIGHT = 25;

/** Its own face on boards along the last stretch before its door. */
export function drawPosters(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height } = scene;
  const ground = groundY(height);
  const every = 112;
  const speed = 0.35;
  along(world, width, every, speed, (x, index) => {
    // Settled by when it came on screen, like the buildings.
    const section = Math.floor(Math.max(0, (index * every - width) / (PX_PER_BEAT * speed)) / BEATS_PER_SECTION);
    const boss = world.bossOrder[lap(section)];
    if (!boss || sectionKind(section) !== 'lair') return;
    // Kept duller than anything that can hit.
    const paper = mix('#c9b48a', theme.city, 0.5);
    const ink = mix('#2a1c18', theme.city, 0.35);
    const top = ground - POSTER_HEIGHT - 9;
    ctx.fillStyle = ink;
    ctx.fillRect(x + 4, top, 2, ground - top);
    ctx.fillRect(x + POSTER_WIDTH - 6, top, 2, ground - top);
    ctx.fillRect(x - 1, top - 1, POSTER_WIDTH + 2, POSTER_HEIGHT + 2);
    ctx.fillStyle = paper;
    ctx.fillRect(x, top, POSTER_WIDTH, POSTER_HEIGHT);
    drawText(ctx, 'WANTED', x + 3, top + 3, ink, paper);
    MUGSHOTS[boss.id].forEach((row, line) => [...row].forEach((cell, column) => {
      if (cell === '.') return;
      ctx.fillStyle = cell === '#' ? ink : cell === 'o' ? mix('#ff5a3c', theme.city, 0.2) : paper;
      ctx.fillRect(x + 6 + column, top + 12 + line, 1, 1);
    }));
  });
}
