// How the bosses go. The song stops, the counter coasts to a standstill and there is nothing to do
// but watch: the toaster shoots itself through the ceiling, the kettle flies about like a balloon
// somebody let go of, and the oven goes out, thinks about it, and blows up.
//
// The engine keeps the time (see Scene in engine.ts) and calls out each boss's moments (`fall` in
// bosses.ts). This draws them, straight from the age of the scene.

import { groundY, hash } from './backdrop';
import type { BossLook } from './bosses';
import { comeback, HIT_STOP, PX_PER_BEAT, SCENE_SECONDS, TOAST_X, type RunnerWorld } from './engine';
import type { RunnerScene } from './render';
import { BUN, BURNERS, drawOutlined, drawSilhouette, flat, LID, TOAST_WIDTH, turns, type Sprite } from './sprites';

const SMOKE = ['#8a8799', '#5d5a70', '#4a4760'];
const STEAM = ['#ffffff', '#dfeef0', '#b9cdd6'];
/** Beats what is left of a boss stays in sight. */
const WRECK_BEATS = 2;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** How far between two moments of the scene it is, 0 to 1. */
const between = (age: number, from: number, to: number) => clamp((age - from) / (to - from));

/** Back and forth, a pixel at a time, as often as it says. */
function shiver(age: number, reach: number) {
  return Math.floor(age * 24) % 2 ? Math.round(reach) : -Math.round(reach);
}

function puffs(ctx: CanvasRenderingContext2D, colors: string[], count: number, place: (index: number) => { x: number; y: number; age: number } | null) {
  for (let index = 0; index < count; index += 1) {
    const puff = place(index);
    if (!puff || puff.age < 0 || puff.age > 1) continue;
    const size = puff.age < 0.35 ? 4 : puff.age < 0.7 ? 3 : 2;
    ctx.globalAlpha = (1 - puff.age) * 0.85;
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(Math.round(puff.x - size / 2), Math.round(puff.y - size / 2), size, size);
  }
  ctx.globalAlpha = 1;
}

/** Sinks out of sight behind the counter, going past with it. */
function drawWreck(ctx: CanvasRenderingContext2D, image: Sprite, left: number, ground: number, since: number) {
  if (since > WRECK_BEATS) return;
  const sunk = Math.round(image.height * clamp((since - 0.5) / 1.3) ** 2);
  const x = Math.round(left - since * PX_PER_BEAT);
  drawOutlined(ctx, image, x, ground - image.height + sunk);
  puffs(ctx, SMOKE, 6, (index) => {
    const age = (since * 0.8 + index / 6) % 1;
    return { x: x + image.width * (0.25 + hash(index + 5) * 0.5) + age * 4, y: ground - image.height + sunk - age * 20, age };
  });
}

function drawToasterFall(ctx: CanvasRenderingContext2D, scene: RunnerScene, look: BossLook, home: number, age: number, since: number) {
  const ground = groundY(scene.height);
  const center = home + look.width / 2;
  const [launch, ceiling] = scene.world.boss!.boss.fall.slice(3);
  if (age >= ceiling && since < WRECK_BEATS) {
    // The hole it left, with the night in it, and what still trickles out.
    const x = Math.round(center - since * PX_PER_BEAT);
    const half = Math.round(look.width * 0.5);
    const deep = Math.min(22, Math.round(ground * 0.2));
    const torn = (row: number, wider: number) => {
      const reach = Math.round(half * (1 - (row / deep) ** 2)) + wider - Math.floor(hash(row + 3) * 4);
      if (reach > 0) ctx.fillRect(x - reach, row, reach * 2 - Math.floor(hash(row + 9) * 3), 1);
    };
    ctx.fillStyle = '#d8d4e6';
    for (let row = 0; row <= deep; row += 1) torn(row, 2);
    ctx.fillStyle = '#141033';
    for (let row = 0; row < deep - 1; row += 1) torn(row, 0);
    ctx.fillStyle = '#ffffff';
    for (let star = 0; star < 5; star += 1) ctx.fillRect(x + Math.round((hash(star + 50) - 0.5) * half), Math.round(8 + hash(star + 70) * (deep - 11)), 1, 1);
    ctx.fillStyle = '#8a8799';
    for (let index = 0; index < 5; index += 1) {
      const drop = ((age + since * 0.4) * 1.3 + hash(index)) % 1;
      ctx.fillRect(x + Math.round((hash(index + 20) - 0.5) * half * 1.6), Math.round(6 + drop * drop * (ground - 6)), 1, 1);
    }
  }
  const wreck = turns(look.pose({ blink: true, bite: true }, false))[2];
  if (since > 0) {
    drawWreck(ctx, wreck, home, ground, since);
    return;
  }
  if (age < launch) {
    // Jammed: three fits, each worse than the last, then it ducks.
    const fit = [0.28, 0.75, 1.15].findLastIndex((start) => age >= start);
    const calm = fit >= 0 ? clamp((age - [0.28, 0.75, 1.15][fit]) / 0.36) : 1;
    const ducking = age > launch - 0.16;
    const shaking = calm < 1 && !ducking;
    const image = look.pose({ tuck: ducking || (shaking && Math.floor(age * 12) % 2 === 0), bite: shaking, trick: !shaking || Math.floor(age * 14) % 2 === 0, blink: ducking }, true);
    const left = home + (shaking ? shiver(age, fit + 1) : 0);
    const top = ground - image.height - (shaking ? Math.round(Math.abs(Math.sin(calm * Math.PI * 2)) * (fit + 1) * 2) : 0);
    puffs(ctx, SMOKE, 9, (index) => {
      const rise = (age * 1.4 + index / 9) % 1;
      return { x: home + look.width * (0.25 + hash(index) * 0.5) + rise * 5, y: top - rise * 22, age: fit < 0 ? 2 : rise };
    });
    drawOutlined(ctx, image, left, top);
    return;
  }
  // Up, with everything it has got.
  const up = between(age, launch, ceiling);
  puffs(ctx, ['#ffd84d', '#ff9445', ...SMOKE], 16, (index) => {
    const born = launch + (index / 16) * (ceiling - launch);
    return { x: center + (hash(index + 7) - 0.5) * 16, y: ground - 4 - (index / 16) * ground + (age - born) * 10, age: (age - born) / 0.8 };
  });
  if (up < 1) {
    const image = look.pose({ bite: true }, true);
    drawOutlined(ctx, image, home, ground - image.height - Math.round(up * up * (ground + 6)));
    return;
  }
  // And down again, upside down.
  const down = between(age, SCENE_SECONDS - 0.26, SCENE_SECONDS);
  if (down > 0) drawOutlined(ctx, turns(look.pose({ bite: true }, true))[2], home, Math.round(-wreck.height + down * down * ground));
}

/** How close the toaster is to coming back down, 0 to 1, for its shadow on the counter. */
export function comingDown({ boss, scene }: RunnerWorld) {
  if (!scene || boss?.boss.id !== 'toaster') return 0;
  return between(scene.age, boss.boss.fall[6], SCENE_SECONDS);
}

/** Where on the screen the kettle comes down, across: well past the toast. */
export const FLOP = 0.52 + 0.34 * Math.cos(Math.PI * 4.4);

/** Where the kettle has got to on its way round the room. */
function balloon(scene: RunnerScene, look: BossLook, home: number, age: number) {
  const [, , off, , , out] = scene.world.boss!.boss.fall;
  const ground = groundY(scene.height);
  const way = between(age, off, out);
  // Faster and faster loops, as there is less and less of it.
  const turn = way ** 1.25 * Math.PI * 4.4;
  const loop = {
    x: scene.width * (0.52 + 0.34 * Math.cos(turn)),
    y: ground * (0.47 - 0.27 * Math.sin(turn * 1.5)),
  };
  const from = { x: home + look.width / 2, y: ground - look.height / 2 };
  const leaving = clamp(way * 6);
  return { x: from.x + (loop.x - from.x) * leaving, y: from.y + (loop.y - from.y) * leaving, turn, way };
}

function drawKettleFall(ctx: CanvasRenderingContext2D, scene: RunnerScene, look: BossLook, home: number, age: number, since: number) {
  const ground = groundY(scene.height);
  const boss = scene.world.boss!.boss;
  const [hiss, lid, off, , , out] = boss.fall;
  const small = boss.looks.small;
  const rest = balloon(scene, look, home, out);
  if (since > 0) {
    drawWreck(ctx, flat(small.pose({ blink: true }, false)), rest.x - small.width / 2, ground, since);
    return;
  }
  if (age >= lid) {
    // The lid goes its own way.
    const t = age - lid;
    const spin = turns(LID)[Math.floor(t * 10) % 4];
    drawOutlined(ctx, spin, home + look.width * 0.3 - t * 26, ground - look.height - t * 150 + t * t * 130);
  }
  if (age < off) {
    const fit = between(age, hiss, off);
    const image = look.pose({ bite: age >= lid, trick: Math.floor(age * 16) % 2 === 0, tuck: fit > 0.3 && age < lid }, true);
    const left = home + (fit > 0 ? shiver(age, 1 + fit * 1.5) : 0);
    puffs(ctx, STEAM, 14, (index) => {
      const rise = (age * 2.2 + index / 14) % 1;
      const side = index % 2 ? 1 : -1;
      return { x: home + look.width * 0.5 + side * (4 + rise * 20 * fit), y: ground - look.height + 4 - rise * 26 * fit, age: fit > 0 ? rise : 2 };
    });
    drawOutlined(ctx, image, left, ground - image.height);
    return;
  }
  // Round and round, blowing steam behind it, and smaller all the time.
  puffs(ctx, STEAM, 64, (index) => {
    const ago = index * 0.009;
    if (age - ago < off) return null;
    const { x, y } = balloon(scene, look, home, Math.min(out, age - ago));
    return { x: x + (hash(index) - 0.5) * 5, y: y + (hash(index + 40) - 0.5) * 5 + ago * 8, age: age - ago > out ? 2 : ago / 0.58 };
  });
  const { x, y, turn, way } = balloon(scene, look, home, Math.min(age, out));
  const size = way < 0.45 ? look : small;
  const pose = size.pose({ bite: Math.floor(age * 9) % 2 === 0, trick: true }, way < 0.45);
  if (age < out) {
    const image = turns(pose)[Math.floor((turn / Math.PI) * 2) % 4];
    drawOutlined(ctx, image, x - image.width / 2, y - image.height / 2);
    return;
  }
  // Out of puff, it hangs there for a moment and drops.
  const image = small.pose({ blink: true, tuck: true }, false);
  const drop = between(age, out + 0.14, SCENE_SECONDS);
  const top = y - image.height / 2;
  drawOutlined(ctx, image, x - image.width / 2, top + (ground - image.height - top) * drop * drop);
}

function drawOvenFall(ctx: CanvasRenderingContext2D, scene: RunnerScene, look: BossLook, home: number, age: number, since: number) {
  const ground = groundY(scene.height);
  const center = home + look.width / 2;
  if (since > 0 || age >= SCENE_SECONDS) {
    // What was in there all along, on its way past in time with the band.
    const x = center - since * PX_PER_BEAT;
    const passes = (center - (TOAST_X + TOAST_WIDTH / 2)) / PX_PER_BEAT;
    const lift = 4 + 24 * Math.abs(Math.cos(Math.PI * (since - passes)));
    if (x > -10) drawOutlined(ctx, BUN, x - BUN.width / 2, ground - lift - BUN.height);
    puffs(ctx, SMOKE, 18, (index) => ({
      x: center - since * PX_PER_BEAT + (hash(index) - 0.5) * look.width * (1 + since * 0.5),
      y: ground - hash(index + 30) * look.height - since * 9,
      age: since / 2.6 + hash(index + 60) * 0.3,
    }));
    return;
  }
  const [first, second, third, swells] = scene.world.boss!.boss.fall;
  const dark = clamp((age - first) / (third - first));
  const swell = between(age, swells, SCENE_SECONDS);
  const shut = age >= third && age < swells;
  const image = look.pose({ blink: shut && age > third + 0.35, bite: swell > 0.5, tuck: swell > 0 && swell < 0.5 }, age < third || swell > 0);
  const left = home + (swell > 0 ? shiver(age, 1 + swell * 2) : 0);
  const top = ground - image.height;
  if (swell > 0) {
    // Something wants out.
    const reach = Math.round(swell * 3);
    const hot = Math.floor(age * (8 + swell * 16)) % 2 ? '#fff1d6' : '#ff6a4d';
    for (const [dx, dy] of [[-reach, 0], [reach, 0], [0, -reach], [-reach, -reach], [reach, -reach]]) drawSilhouette(ctx, image, left + dx, top + dy, hot);
  }
  drawOutlined(ctx, image, left, top);
  ctx.globalAlpha = swell > 0 ? 0.25 + swell * 0.5 : dark * 0.5;
  drawSilhouette(ctx, image, left, top, swell > 0 ? '#ff9445' : '#0b0a12');
  ctx.globalAlpha = 1;
  // One burner after another gives up.
  [first, second, third].forEach((out, index) => {
    const x = Math.round(center + (index - 1) * look.width * 0.3);
    const foot = ground - look.height - 2;
    if (age < out) drawOutlined(ctx, BURNERS.hot, x - 3, foot - BURNERS.hot.height + (Math.floor(age * 10 + index) % 2));
    else puffs(ctx, SMOKE, 4, (puff) => ({ x: x + puff, y: foot - (age - out) * 16 - puff * 2, age: (age - out) / 0.8 + puff * 0.06 }));
  });
}

/** A beaten boss, from the hit that did it until there is nothing left of it. */
export function drawFall(ctx: CanvasRenderingContext2D, scene: RunnerScene, look: BossLook, home: number) {
  const { world, height, reducedMotion } = scene;
  const boss = world.boss;
  if (!boss || boss.downAt === null) return;
  const ground = groundY(height);
  const age = world.scene?.age ?? SCENE_SECONDS;
  const since = world.scene ? 0 : Math.max(0.001, world.beat - comeback(boss.downAt));
  if (age < HIT_STOP) {
    // Everything stops on the hit, and there is only the boss.
    ctx.fillStyle = '#0b0a12';
    ctx.globalAlpha = 0.6;
    ctx.fillRect(-4, -4, scene.width + 8, height + 8);
    ctx.globalAlpha = 1;
    const image = look.pose({ blink: true, bite: true }, true);
    if (reducedMotion) drawOutlined(ctx, image, home, ground - image.height);
    else drawSilhouette(ctx, image, home, ground - image.height, '#fff1d6');
    return;
  }
  if (reducedMotion) {
    // It simply sinks, and nothing flies about.
    if (since > 0) return;
    const image = look.pose({ blink: true }, false);
    drawOutlined(ctx, image, home, ground - image.height + Math.round(image.height * between(age, 0.8, SCENE_SECONDS) ** 2));
    return;
  }
  if (boss.boss.id === 'toaster') drawToasterFall(ctx, scene, look, home, age, since);
  else if (boss.boss.id === 'kettle') drawKettleFall(ctx, scene, look, home, age, since);
  else drawOvenFall(ctx, scene, look, home, age, since);
}

/** Seconds the one on its back takes to come off it and drop behind the counter. */
const TUMBLE = 1.1;

/** The one that was riding on it loses its hold, goes head over heels past the toast's side and is gone. */
export function drawTumble(ctx: CanvasRenderingContext2D, scene: RunnerScene, look: BossLook, home: number, foot: number) {
  const { world, height, reducedMotion } = scene;
  if (!world.scene) return;
  const { age } = world.scene;
  const image = look.pose({ blink: true, bite: true }, age < HIT_STOP);
  const top = foot - image.height;
  if (age < HIT_STOP) {
    if (reducedMotion) drawOutlined(ctx, image, home, top);
    else drawSilhouette(ctx, image, home, top, '#fff1d6');
    return;
  }
  const t = age - HIT_STOP;
  if (reducedMotion) {
    drawOutlined(ctx, image, home, top + Math.round((height - top) * between(age, 0.8, SCENE_SECONDS) ** 2));
    return;
  }
  if (t > TUMBLE) return;
  // Up a little first, so it can be seen coming off.
  const drop = -70 * t + ((groundY(height) - top + 4 + 70 * TUMBLE) / TUMBLE ** 2) * t * t;
  const spun = turns(image)[Math.floor(t * 7) % 4];
  puffs(ctx, SMOKE, 6, (index) => {
    const ago = index * 0.05;
    const at = t - ago;
    if (at < 0) return null;
    return { x: home + look.width / 2 - at * 34, y: top + image.height / 2 - 70 * at + ((groundY(height) - top + 4 + 70 * TUMBLE) / TUMBLE ** 2) * at * at, age: index / 6 };
  });
  drawOutlined(ctx, spun, home - t * 34 + (image.width - spun.width) / 2, top + drop + (image.height - spun.height) / 2);
}

/** Bars that close in on the scene, to say there is nothing to do but watch. */
export function drawLetterbox(ctx: CanvasRenderingContext2D, { world, width, height }: RunnerScene) {
  if (!world.scene) return;
  const { age } = world.scene;
  const shut = Math.min(between(age, HIT_STOP, HIT_STOP + 0.25), 1 - between(age, SCENE_SECONDS - 0.15, SCENE_SECONDS));
  const deep = Math.round(shut * Math.min(8, height * 0.07));
  if (deep <= 0) return;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(-4, -4, width + 8, deep + 4);
  ctx.fillRect(-4, height - deep, width + 8, deep + 4);
}
