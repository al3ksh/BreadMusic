// Draws the Activity runner on a low-resolution canvas and keeps the short-lived effects
// (crumbs, sparks, score popups, smoke, screen shake) that react to what the engine reports.
//
// The scene is a kitchen counter in a city: a dithered sky, a vinyl record hanging where the
// moon would be, a skyline, and a row of equalizer bars that bounce with the music. The time of
// day moves on with every section of the song (see themes.ts).
//
// The song's structure shows on screen too: each section announces itself, the breakdown counts
// down into the drop, and fever turns everything gold for as long as it lasts.

import {
  accuracy,
  BEATS_PER_SECTION,
  ENDLESS_LAP,
  ENDLESS_SECTION,
  eventOffset,
  feverLevel,
  fighting,
  gliding,
  hurting,
  inFever,
  lap,
  multiplier,
  noteLift,
  panBottom,
  PX_PER_BEAT,
  sectionKind,
  TOAST_CENTER,
  TOAST_X,
  type RunnerCue,
  type RunnerEvent,
  type RunnerWorld,
  type SectionKind,
} from './engine';
import type { ShotCall } from './audio';
import { beatPulse, cachedCanvas, bayer, drawBars, drawCity, drawRecord, drawStars, groundY, hash, put, skyCanvas } from './backdrop';
import { BOSSES, type BossPose } from './bosses';
import { breadSprite, burntBread, type Bread, type Mood } from './breads';
import { drawDistrict, drawRoom, roomSpan, roomTheme } from './rooms';
import {
  drawOutlined,
  drawSprite,
  drawText,
  isLong,
  isShot,
  NOTE,
  OBSTACLE_SPRITES,
  SHOT_TURNS,
  textWidth,
  TOAST_HEIGHT,
  TOAST_WIDTH,
  TOASTER_SLOTS,
  type ShotKind,
  type Sprite,
} from './sprites';
import { mix, rgbOf, timeOfDay, type Theme } from './themes';

export type RunnerMode = 'idle' | 'running' | 'paused' | 'resuming' | 'over';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  max: number;
  color: string;
  spark: boolean;
  /** Confetti. */
  paper?: boolean;
};
type Popup = { text: string; x: number; y: number; life: number; color: string };

export type RunnerFx = {
  particles: Particle[];
  popups: Popup[];
  shake: number;
  flash: number;
  smoke: number;
  /** Seconds since the run ended. */
  over: number;
};

export type RunnerScene = {
  world: RunnerWorld;
  fx: RunnerFx;
  mode: RunnerMode;
  width: number;
  height: number;
  reducedMotion: boolean;
  /** Beats left before a paused run picks up again. */
  countdown: number;
  newBest: boolean;
  /** Which bread is running, and the name of one this run has just won. */
  bread: Bread;
  unlocked: string | null;
};

const LIP = '#4a456e';
const UNDER_LIP = '#211d35';
const TILE_A = '#17142a';
const TILE_B = '#1b1830';
const GROUT = '#100e1d';
const MARKER = '#a29ce5';
const SHADOW = '#0e0c1a';
const CRUMBS = ['#a8622a', '#d38c45', '#f0c27a'];
const FEVER = '#ffd36b';
const FEVER_HOT = '#ff9a4a';
const FEVER_PALE = '#fff4cf';
/** Where the fever meter ends, and how wide a screen has to be for long names beside it. */
const METER_RIGHT = 44;
const NARROW = 240;
const METER_EMPTY = '#2a2645';
const METER_CHARGE = '#a29ce5';
const SECTION_LABELS: Record<SectionKind, string> = {
  intro: '',
  verse: 'VERSE',
  chorus: 'CHORUS',
  breakdown: 'BREAKDOWN',
  drop: 'DROP!',
  boss: '',
};
/** Beats a section's name stays up once the section starts. */
const BANNER_BEATS = 3;
/** The bar before a boss warns who is behind the door. */
const WARNING_BEATS = 4;
/** The boss lands on this beat of its section, and leaves from this one if it is still standing. */
const BOSS_LANDS = 2;
const BOSS_LEAVES = 30;
/** Screens at least this wide get the big bosses. */
const ROOMY = 200;
const BOSS_RED = '#ff6a4d';
const CONFETTI = ['#ffe3a3', '#ff8fb0', '#9fe3c4', '#a29ce5', '#ffb35c', '#fff1d6'];
/** A run this good is something to grin about. */
const HAPPY_COMBO = 16;
const POPUP_LIFE = 0.75;
/** Popups stop rising here, clear of the fever meter. */
const POPUP_TOP = 11;
/** The results wait until the crash has been seen. */
const RESULTS_DELAY = 0.35;

export function createFx(): RunnerFx {
  return { particles: [], popups: [], shake: 0, flash: 0, smoke: 0, over: 0 };
}

function burst(
  fx: RunnerFx,
  x: number,
  y: number,
  count: number,
  colors: string[],
  spread: number,
  lift: number,
  gravity: number,
  life: number,
  spark = false,
) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = spread * (0.4 + Math.random() * 0.6);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - lift,
      gravity,
      life: life * (0.6 + Math.random() * 0.4),
      max: life,
      color: colors[index % colors.length],
      spark: spark && index % 3 === 0,
    });
  }
}

/** Confetti from the ceiling for a beaten boss, still coming down a few beats later. */
function rain(fx: RunnerFx, width: number) {
  for (let index = 0; index < 90; index += 1) {
    const life = 2.2 + Math.random() * 1.6;
    fx.particles.push({
      x: Math.random() * width,
      y: -2 - Math.random() * 60,
      vx: (Math.random() - 0.5) * 14 - 6,
      vy: 26 + Math.random() * 22,
      gravity: 4,
      life,
      max: life,
      color: CONFETTI[index % CONFETTI.length],
      spark: false,
      paper: true,
    });
  }
}

function toastTop(world: RunnerWorld, height: number, tall = TOAST_HEIGHT) {
  return groundY(height) - tall - Math.round(world.lift);
}

function bossLook(world: RunnerWorld, width: number) {
  return (world.boss?.boss ?? BOSSES[0]).looks[width < ROOMY ? 'small' : 'big'];
}

function bossLeft(world: RunnerWorld, width: number) {
  return width - bossLook(world, width).width - Math.min(14, Math.max(3, Math.round((width - 150) * 0.12)));
}

export function applyCues(fx: RunnerFx, cues: RunnerCue[], world: RunnerWorld, width: number, height: number, reducedMotion = false) {
  const feet = groundY(height);
  for (const cue of cues) {
    switch (cue.type) {
      case 'jump':
        burst(fx, TOAST_CENTER - 2, feet - 1, 5, CRUMBS, 24, 14, 160, 0.4);
        break;
      case 'land':
        burst(fx, TOAST_CENTER, feet - 1, 6, CRUMBS, 30, 16, 180, 0.35);
        // In a drop or in fever every landing thumps the counter.
        if (inFever(world) || sectionKind(Math.floor(world.beat / BEATS_PER_SECTION)) === 'drop') fx.shake = Math.max(fx.shake, 0.18);
        break;
      case 'judge': {
        const y = toastTop(world, height) - 9;
        if (cue.grade === 'perfect') {
          fx.popups.push({ text: 'PERFECT', x: TOAST_CENTER, y, life: POPUP_LIFE, color: '#ffe3a3' });
          burst(fx, TOAST_CENTER, y + 11, 12, ['#ffe3a3', '#ece9ff', '#a29ce5'], 50, 8, 40, 0.5, true);
        } else if (cue.grade === 'good') {
          fx.popups.push({ text: 'GOOD', x: TOAST_CENTER, y, life: POPUP_LIFE, color: '#b7b1f2' });
          burst(fx, TOAST_CENTER, y + 11, 5, ['#b7b1f2', '#8b84d8'], 32, 6, 40, 0.35);
        } else {
          fx.popups.push({ text: 'OFF BEAT', x: TOAST_CENTER, y, life: POPUP_LIFE, color: '#7b7796' });
        }
        break;
      }
      case 'note': {
        const x = TOAST_CENTER + eventOffset(world, cue.event);
        const y = feet - noteLift();
        burst(fx, x, y, 14, ['#ece9ff', '#a29ce5', '#8b84d8'], 54, 4, 30, 0.55, true);
        fx.popups.push({ text: `+${cue.points}`, x, y: y - 11, life: POPUP_LIFE, color: '#ece9ff' });
        break;
      }
      case 'dodge': {
        const y = toastTop(world, height) - 9;
        fx.popups.push({ text: 'NICE', x: TOAST_CENTER, y, life: POPUP_LIFE, color: '#9fe3c4' });
        burst(fx, TOAST_CENTER + 2, feet - 15, 6, ['#9fe3c4', '#ece9ff'], 36, 6, 40, 0.4);
        break;
      }
      case 'fever': {
        if (!cue.on) break;
        const y = toastTop(world, height) - 17;
        // Beside the toast, as the hit that set it off has its own popup overhead.
        fx.popups.push({ text: 'FEVER!', x: TOAST_CENTER + 34, y, life: POPUP_LIFE * 1.6, color: FEVER });
        burst(fx, TOAST_CENTER, y + 14, 22, [FEVER, FEVER_HOT, FEVER_PALE], 72, 10, 30, 0.8, true);
        fx.flash = Math.max(fx.flash, 0.08);
        break;
      }
      case 'beat':
        // The boss comes down hard.
        if (world.boss && cue.beat === world.boss.section * BEATS_PER_SECTION + BOSS_LANDS) {
          const left = bossLeft(world, width);
          const wide = bossLook(world, width).width;
          burst(fx, left + 6, feet - 1, wide / 3, ['#6b6880', '#8a8799'], 50, 16, 120, 0.7);
          burst(fx, left + wide - 6, feet - 1, wide / 3, ['#6b6880', '#8a8799'], 50, 16, 120, 0.7);
          fx.shake = Math.max(fx.shake, wide > 40 ? 0.46 : 0.34);
        }
        break;
      case 'bossHit':
        burst(fx, bossLeft(world, width) + 8, feet - 14, 7, ['#fff1d6', '#ffb35c', BOSS_RED], 46, 14, 120, 0.4, true);
        break;
      case 'bossDown': {
        const { width: wide, height: tall } = bossLook(world, width);
        const x = bossLeft(world, width) + wide / 2;
        burst(fx, x, feet - tall / 2, wide * 0.8, ['#fff1d6', '#ffb35c', BOSS_RED, '#a9adc1'], 90, 40, 150, 0.9, true);
        burst(fx, x, feet - tall / 2 - 2, wide * 0.45, ['#6b6880', '#4a4760', '#8a8799'], 30, 30, -20, 1.3);
        fx.popups.push({ text: `+${cue.points}`, x, y: feet - tall - 20, life: POPUP_LIFE * 2, color: FEVER });
        if (cue.healed) {
          const y = toastTop(world, height) - 17;
          fx.popups.push({ text: 'GOOD AS NEW', x: TOAST_CENTER + 14, y, life: POPUP_LIFE * 2, color: '#9fe3c4' });
          burst(fx, TOAST_CENTER, y + 22, 12, ['#9fe3c4', '#ece9ff'], 40, 12, 20, 0.7, true);
        }
        if (!reducedMotion) rain(fx, width);
        fx.shake = Math.max(fx.shake, 0.36);
        fx.flash = Math.max(fx.flash, 0.16);
        break;
      }
      case 'section':
        // The drop lands with a jolt.
        if (cue.kind === 'drop') {
          fx.shake = Math.max(fx.shake, 0.28);
          fx.flash = Math.max(fx.flash, 0.1);
        }
        break;
      case 'hurt': {
        const y = toastTop(world, height);
        fx.popups.push({ text: 'TOASTED!', x: TOAST_CENTER + 4, y: y - 9, life: POPUP_LIFE * 1.5, color: '#fff1d6' });
        burst(fx, TOAST_CENTER + 3, y + 5, 9, [...CRUMBS, '#ff7a3d'], 48, 26, 180, 0.5);
        burst(fx, TOAST_CENTER, y + 1, 5, ['#6b6880', '#8a8799'], 12, 22, -20, 0.8);
        fx.shake = Math.max(fx.shake, 0.22);
        fx.flash = Math.max(fx.flash, 0.1);
        break;
      }
      case 'crash': {
        const y = toastTop(world, height);
        burst(fx, TOAST_CENTER, y + 2, 14, ['#6b6880', '#4a4760', '#8a8799'], 18, 34, -20, 1.1);
        burst(fx, TOAST_CENTER, y + 6, 10, [...CRUMBS, '#ff7a3d'], 64, 34, 180, 0.65);
        fx.shake = 0.3;
        fx.flash = 0.18;
        break;
      }
      default:
        break;
    }
  }
}

/**
 * Keeps a thin line of smoke rising from the burnt toast while the run is over, and a wisp trailing
 * behind one that has been hit once and is still going.
 */
export function smoulder(fx: RunnerFx, world: RunnerWorld, height: number, dt: number) {
  const every = world.over ? 0.14 : 0.3;
  fx.smoke += dt;
  while (fx.smoke > every) {
    fx.smoke -= every;
    const top = groundY(height) - TOAST_HEIGHT - Math.round(world.over ? 0 : world.lift);
    fx.particles.push({
      x: TOAST_CENTER - 2 + Math.random() * 4,
      y: top + 1,
      vx: world.over ? 3 + Math.random() * 4 : -34 - Math.random() * 10,
      vy: -10 - Math.random() * 6,
      gravity: -4,
      life: 1.4,
      max: 1.4,
      color: Math.random() < 0.5 ? '#4e4a62' : '#3a3750',
      spark: false,
    });
  }
}

export function updateFx(fx: RunnerFx, dt: number) {
  for (const particle of fx.particles) {
    particle.life -= dt;
    particle.vy += particle.gravity * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  fx.particles = fx.particles.filter((particle) => particle.life > 0);
  for (const popup of fx.popups) {
    popup.life -= dt;
    popup.y = Math.max(POPUP_TOP, popup.y - 14 * dt);
  }
  fx.popups = fx.popups.filter((popup) => popup.life > 0);
  fx.shake = Math.max(0, fx.shake - dt);
  fx.flash = Math.max(0, fx.flash - dt);
}

export function clearFx(fx: RunnerFx) {
  fx.particles = [];
  fx.popups = [];
  fx.shake = 0;
  fx.flash = 0;
  fx.smoke = 0;
  fx.over = 0;
}

/** The counter top: a lip that flashes on the beat over a run of tiles whose seams mark the beats. */
function drawCounter(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme, pulse: number, fever: boolean) {
  const { world, width, height, reducedMotion } = scene;
  const beatSeam = mix(GROUT, theme.accent, 0.35);
  const ground = groundY(height);
  const scroll = world.beat * PX_PER_BEAT;
  const bottom = height + 4;

  ctx.fillStyle = TILE_A;
  ctx.fillRect(-4, ground + 2, width + 8, bottom - ground);

  // Courses of tiles, every other one offset by half a tile.
  const tile = PX_PER_BEAT / 4;
  const courses: { top: number; shift: number }[] = [];
  for (let top = ground + 2; top < bottom; top += top === ground + 2 ? 5 : 7) {
    courses.push({ top, shift: courses.length % 2 ? tile / 2 : 0 });
  }
  for (const [courseIndex, course] of courses.entries()) {
    const courseHeight = courseIndex === 0 ? 4 : 6;
    const first = Math.floor((scroll - course.shift) / tile) - 1;
    for (let index = first; (index * tile + course.shift) - scroll < width + tile; index += 1) {
      const x = Math.round(index * tile + course.shift - scroll);
      if (index % 2 === 0) {
        ctx.fillStyle = TILE_B;
        ctx.fillRect(x + 1, course.top, tile - 1, courseHeight);
      }
      ctx.fillStyle = courseIndex === 0 && index % 4 === 0 ? beatSeam : GROUT;
      ctx.fillRect(x, course.top, 1, courseHeight);
    }
    ctx.fillStyle = GROUT;
    ctx.fillRect(-4, course.top + courseHeight, width + 8, 1);
  }

  // The beat seams line up with the spot that reaches the toast on each beat.
  ctx.fillStyle = UNDER_LIP;
  ctx.fillRect(-4, ground + 1, width + 8, 1);
  ctx.fillStyle = fever ? mix(LIP, FEVER, 0.45) : LIP;
  ctx.fillRect(-4, ground, width + 8, 1);
  if (!reducedMotion && scene.mode === 'running' && pulse > 0.05) {
    ctx.globalAlpha = fever ? Math.min(1, pulse * 1.2) : pulse * 0.75;
    ctx.fillStyle = fever ? FEVER_PALE : mix(theme.accent, '#ffffff', 0.4);
    ctx.fillRect(-4, ground, width + 8, 1);
    ctx.globalAlpha = 1;
  }
}

/** Where a boss's shots leave it, across the screen. */
function muzzle(scene: RunnerScene) {
  return bossLeft(scene.world, scene.width) + bossLook(scene.world, scene.width).muzzle.x;
}

/** The beat a shot leaves the boss on, so it can be heard leaving. The same way ahead for all but the long ones. */
function callBeat(world: RunnerWorld, event: RunnerEvent, width: number) {
  // Settled once: turning the phone mid-fight must not send the same shot twice, or never.
  if (event.sentBeat !== undefined) return event.sentBeat;
  const way = bossLeft(world, width) + bossLook(world, width).muzzle.x - TOAST_CENTER;
  // One along the counter gets to the toast over half a beat after its jump, one overhead right on it.
  const beat = isShot(event.kind)
    ? event.pressBeat - Math.max(1, Math.round(way / (PX_PER_BEAT * event.speed) - 0.3))
    : Math.round(event.centerBeat - (way + event.width / 2) / PX_PER_BEAT);
  // Before the fight there is no boss to measure from yet.
  if (world.boss) event.sentBeat = beat;
  return beat;
}

/** Every shot the boss has still to send, for the sound of it. */
export function shotCalls(world: RunnerWorld, width: number): ShotCall[] {
  const boss = world.boss;
  if (!boss || boss.downAt !== null) return [];
  return world.events.flatMap((event) => {
    if (event.resolved || (!isShot(event.kind) && event.kind !== boss.boss.long)) return [];
    const beat = callBeat(world, event, width);
    return beat < world.beat ? [] : [{ beat, shot: isShot(event.kind) ? (event.type === 'overhead' ? ('high' as const) : ('low' as const)) : ('long' as const) }];
  });
}

/** Beats a shot has to fall in with the counter after it leaves. */
const CATCH_UP = 0.75;

/** Where a shot is on its way over: lobbed up out of the boss, then down into its lane. */
function shotFlight(scene: RunnerScene, event: RunnerEvent) {
  const slot = muzzle(scene);
  const look = bossLook(scene.world, scene.width);
  const age = scene.world.beat - callBeat(scene.world, event, scene.width);
  // Not out yet.
  if (age < 0) return null;
  // It leaves on the beat and only then falls in with the counter: early, it hangs over the mouth
  // for a moment, late, it hurries.
  const across = TOAST_CENTER + eventOffset(scene.world, event);
  const early = Math.max(0, across - slot) / (PX_PER_BEAT * event.speed);
  const x = early > 0 ? slot : slot + (across - slot) * Math.min(1, age / CATCH_UP);
  const hop = early > 0 ? 6 * Math.sin((Math.PI * age) / (age + early)) : 0;
  const lane = event.type === 'overhead' ? panBottom() : 0;
  const from = look.muzzle.lift + hop;
  const way = Math.min(1, (slot - x) / ((slot - TOAST_CENTER) * 0.5));
  const lift = from * (1 - way * way) + 22 * way * (1 - way);
  // One that stays up starts from wherever the mouth is; one on the counter comes all the way down.
  return { x, lift: lane ? lane * way + lift * (1 - lane / look.height) : lift };
}

function drawShot(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, kind: ShotKind) {
  const flight = shotFlight(scene, event);
  if (!flight) return;
  const { world, height, reducedMotion } = scene;
  const turn = reducedMotion ? 0 : (Math.floor(world.beat * 4) + event.id) % 4;
  const image = SHOT_TURNS[kind][turn % SHOT_TURNS[kind].length];
  const left = Math.round(flight.x - image.width / 2);
  const top = groundY(height) - image.height - Math.round(flight.lift);
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left + 1, groundY(height), image.width - 2, 1);
  if (!reducedMotion && !event.resolved) {
    // Embers come off it as it goes.
    for (let index = 0; index < 5; index += 1) {
      const drift = (world.songTime * 4 + index / 5) % 1;
      ctx.globalAlpha = (1 - drift) * 0.8;
      ctx.fillStyle = index % 2 ? '#ff9445' : '#ffd9a1';
      ctx.fillRect(left + image.width + Math.round(drift * 12), top + 1 + Math.round(hash(index + event.id) * 7 - drift * 3), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  drawOutlined(ctx, image, left, top);
}

/** Beats the boss takes to settle after a shot. */
const RECOIL = 0.45;
/** Hits left at which it starts to come apart. */
const DESPERATE = 3;

/** The boss: drops in, plays to the beat, winds up and fires, and goes over the edge once beaten. */
function drawBoss(ctx: CanvasRenderingContext2D, scene: RunnerScene, pulse: number) {
  const { world, width, height, mode, reducedMotion } = scene;
  const boss = world.boss;
  if (!boss) return;
  const furious = boss.lap >= ENDLESS_LAP;
  const ground = groundY(height);
  const into = world.beat - boss.section * BEATS_PER_SECTION;
  const look = bossLook(world, width);
  const home = bossLeft(world, width);
  if (boss.downAt !== null) {
    const since = world.beat - boss.downAt;
    if (since > 4) return;
    const image = look.pose({ blink: true, bite: true }, furious);
    const top = ground - image.height + Math.round(-34 * since + 26 * since * since);
    const left = home + Math.round(since * 5);
    // It goes down flickering.
    if (!reducedMotion && since < 1.5 && Math.floor(since * 10) % 2) drawSilhouette(ctx, image, left, top, '#fff1d6');
    else drawOutlined(ctx, image, left, top);
    return;
  }

  // Beats until its next shot leaves, and since the last one did.
  let wait = Infinity;
  let since = Infinity;
  for (const event of world.events) {
    if (!isShot(event.kind) && event.kind !== boss.boss.long) continue;
    const ahead = callBeat(world, event, width) - world.beat;
    if (ahead > 0) wait = Math.min(wait, ahead);
    else since = Math.min(since, -ahead);
  }
  const heat = wait <= 1 ? 1 - wait : 0;
  const landed = into >= BOSS_LANDS;
  const leaving = into > BOSS_LEAVES;
  const struck = world.songTime - boss.hitAt;
  const last = boss.maxHits - boss.hits <= DESPERATE;
  const beat = world.beat - Math.floor(world.beat);
  const { id } = boss.boss;
  const { muzzle: mouth } = look;

  let shiftX = 0;
  let shiftY = 0;
  const pose: BossPose = {};
  if (!landed) shiftY = -Math.round((1 - (into / BOSS_LANDS) ** 2) * (ground + 4));
  if (leaving) shiftX = Math.round((into - BOSS_LEAVES) ** 2 * 14);
  if (landed && !reducedMotion) {
    if (since < RECOIL) {
      // The shot kicks it back.
      pose.bite = true;
      shiftX += Math.round(4 * (1 - since / RECOIL) ** 2);
    } else if (hurting(world) || leaving) {
      // Nothing is funnier than burnt toast.
      pose.bite = beat % 0.5 < 0.25;
      shiftY -= pose.bite ? 2 : 0;
    } else if (into < BOSS_LANDS + 1) {
      // A roar to start with.
      pose.tuck = into < BOSS_LANDS + 0.2;
      pose.bite = !pose.tuck;
    } else if (heat > 0) {
      pose.tuck = heat > 0.4;
      // Trembling with it by the end.
      if (heat > 0.6) shiftX += Math.floor(world.beat * 12) % 2;
    } else {
      // Nothing to throw for a while: it hops from side to side and keeps an eye on the toast.
      shiftY -= Math.round(3 * Math.sin(Math.PI * Math.min(1, beat / 0.6)));
      shiftX += Math.floor(world.beat) % 2 ? 1 : -1;
      pose.blink = Math.floor(world.beat) % 4 === 3 && beat > 0.6;
    }
    // The toaster's lever goes down to load and springs up to fire. The others cannot keep a lid on it.
    if (id === 'toaster') pose.trick = heat > 0.15;
    else pose.trick = since < RECOIL || (heat > 0.3 ? Math.floor(world.beat * 8) % 2 === 0 : beat < 0.3);
    if (struck < 0.12) shiftX += 2;
    if (last && Math.floor(world.beat * 8) % 4 === 0) shiftX += 1;
  }
  const image = look.pose(pose, furious);
  const left = home + shiftX;
  const top = ground - image.height + shiftY;

  if (landed && last && !reducedMotion) {
    // On its last legs, and smoking.
    for (let puff = 0; puff < 6; puff += 1) {
      const rise = (world.songTime * 0.9 + puff / 6) % 1;
      ctx.globalAlpha = (1 - rise) * 0.7;
      ctx.fillStyle = puff % 2 ? '#8a8799' : '#5d5a70';
      const size = rise < 0.5 ? 3 : 2;
      ctx.fillRect(left + Math.round(look.width * (0.28 + hash(puff + 3) * 0.44) + rise * 5), top - Math.round(rise * 18), size, size);
    }
    ctx.globalAlpha = 1;
  }
  // The toaster's slice rises in the slot on the beat before it goes.
  if (id === 'toaster' && heat > 0) drawOutlined(ctx, SHOT_TURNS.slice[0], left + mouth.x - 4, top + 3 - Math.round(heat * 7));
  drawOutlined(ctx, image, left, top);
  ctx.fillStyle = '#fff1d6';
  ctx.globalAlpha = Math.min(1, heat * 0.7 + pulse * 0.25);
  const glowTop = look.glowFromFeet ? ground + shiftY - look.height : top;
  for (const [x, y, w, h] of look.glow) ctx.fillRect(left + x, glowTop + y, w, h);
  ctx.globalAlpha = 1;
  if (landed && since < 0.22 && !reducedMotion) {
    // The flash at the mouth as it fires.
    const x = left + mouth.x;
    const y = ground - mouth.lift;
    const reach = since < 0.1 ? 5 : 3;
    ctx.fillStyle = id === 'kettle' ? '#ffffff' : '#ffd84d';
    ctx.fillRect(x - reach, y, reach * 2 + 1, 1);
    ctx.fillRect(x, y - reach, 1, reach * 2 + 1);
    ctx.fillStyle = '#fff1d6';
    ctx.fillRect(x - 2, y - 2, 5, 5);
  }
  if (struck < 0.12) {
    ctx.globalAlpha = 0.55;
    drawSilhouette(ctx, image, left, top, '#ffffff');
    ctx.globalAlpha = 1;
  }

  // What it has left, over its head.
  if (!landed || leaving || mode === 'idle') return;
  const bar = boss.maxHits * 3 - 1;
  const barLeft = Math.round(home + (look.width - bar) / 2);
  const barTop = ground - look.height - 9;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(barLeft - 1, barTop - 1, bar + 2, 4);
  for (let index = 0; index < boss.maxHits; index += 1) {
    ctx.fillStyle = index < boss.maxHits - boss.hits ? BOSS_RED : METER_EMPTY;
    ctx.fillRect(barLeft + index * 3, barTop, 2, 2);
  }
}

/** A small arrow on the counter where the jump for an obstacle should start. */
function drawMarker(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent) {
  const { world, height } = scene;
  if (event.resolved || event.pressOffset !== null) return;
  const x = Math.round(TOAST_CENTER + (event.pressBeat - world.beat) * PX_PER_BEAT);
  const ground = groundY(height);
  const near = Math.abs(event.pressBeat - world.beat) < 0.12;
  ctx.fillStyle = near ? '#ece9ff' : MARKER;
  ctx.globalAlpha = near ? 1 : 0.6;
  ctx.fillRect(x - 1, ground + 2, 3, 1);
  ctx.fillRect(x, ground + 3, 1, 1);
  if (isLong(event.kind)) {
    // A grill wants the button held: a bar runs from the press to the far end of the grill.
    const end = Math.round(TOAST_CENTER + eventOffset(world, event) + event.width / 2);
    ctx.globalAlpha = near ? 0.9 : 0.45;
    ctx.fillRect(x + 2, ground + 2, Math.max(0, end - x - 2), 1);
    ctx.fillRect(end, ground + 1, 1, 3);
  }
  ctx.globalAlpha = 1;
}

/** A pan hanging on a chain from the top of the screen, swaying a little with the beat. */
function drawOverhead(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, pulse: number) {
  if (isShot(event.kind)) {
    drawShot(ctx, scene, event, event.kind);
    return;
  }
  const { world, height, reducedMotion } = scene;
  const image = OBSTACLE_SPRITES.pan;
  const sway = reducedMotion || event.resolved ? 0 : Math.round(Math.sin(world.beat * Math.PI) * 0.8);
  const centre = Math.round(TOAST_CENTER + eventOffset(world, event));
  const left = centre - Math.floor(image.width / 2) + sway;
  const top = groundY(height) - panBottom() - image.height;
  ctx.fillStyle = '#4a4760';
  for (let y = 0; y < top; y += 2) ctx.fillRect(centre + Math.round((sway * y) / Math.max(1, top)), y, 1, 1);
  drawOutlined(ctx, image, left, top);
  // Its shadow on the counter shows where not to jump.
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left + 2, groundY(height), image.width - 4, 1);
  if (!reducedMotion && pulse > 0.5 && !event.resolved) {
    ctx.globalAlpha = (pulse - 0.5) * 1.4;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(left + 3, top + 6, 3, 1);
    ctx.globalAlpha = 1;
  }
}

/** Steam or fire rolling out of the boss along the counter. */
function drawSpill(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent) {
  const { world, width, height, reducedMotion } = scene;
  if (!event.kind) return;
  const image = OBSTACLE_SPRITES[event.kind];
  const left = Math.round(TOAST_CENTER + eventOffset(world, event) - image.width / 2);
  const ground = groundY(height);
  // None of it shows until it is out.
  const end = Math.min(left + image.width, world.boss && world.boss.downAt === null ? muzzle(scene) + 3 : width);
  if (end <= left) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left - 2, 0, end - left + 2, height);
  ctx.clip();
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left, ground, image.width, 1);
  drawOutlined(ctx, image, left, ground - image.height);
  if (!reducedMotion) {
    // Wisps or sparks come off the top.
    ctx.fillStyle = event.kind === 'steam' ? '#fff8e8' : '#ffd84d';
    for (let column = 3; column < image.width - 2; column += 5) {
      const rise = (world.songTime * 1.8 + hash(column + event.id)) % 1;
      ctx.globalAlpha = (1 - rise) * 0.7;
      ctx.fillRect(left + column + Math.round(rise * 3), ground - image.height - Math.floor(rise * 8), 1, 1);
    }
  }
  ctx.restore();
}

function drawObstacle(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, pulse: number) {
  if (!event.kind) return;
  if (isShot(event.kind)) {
    drawShot(ctx, scene, event, event.kind);
    return;
  }
  if (event.kind === 'steam' || event.kind === 'fire') {
    drawSpill(ctx, scene, event);
    return;
  }
  const image = OBSTACLE_SPRITES[event.kind];
  const left = Math.round(TOAST_CENTER + eventOffset(scene.world, event) - image.width / 2);
  const top = groundY(scene.height) - image.height;
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left, top + image.height, image.width, 1);
  drawOutlined(ctx, image, left, top);
  if (scene.reducedMotion) return;

  if (event.kind === 'toaster') {
    // The slots glow hotter on the beat, and heat rises off them.
    ctx.globalAlpha = pulse * 0.85;
    ctx.fillStyle = '#ffd9a1';
    for (const [x, y] of TOASTER_SLOTS) ctx.fillRect(left + x, top + y, 1, 1);
    const rise = scene.world.beat - Math.floor(scene.world.beat);
    ctx.globalAlpha = (1 - rise) * 0.55;
    ctx.fillStyle = '#ff9445';
    ctx.fillRect(left + 4, top - 1 - Math.floor(rise * 5), 1, 1);
    ctx.fillRect(left + 10, top - 2 - Math.floor(rise * 5), 1, 1);
    ctx.globalAlpha = 1;
  } else if (event.kind === 'grill' || event.kind === 'grillLong') {
    // Coals glow with the beat and heat shimmers up off the bars.
    ctx.globalAlpha = 0.35 + pulse * 0.6;
    ctx.fillStyle = '#ffd9a1';
    for (let column = 3; column < image.width - 2; column += 6) ctx.fillRect(left + column, top + 1, 1, 1);
    const beat = scene.world.beat;
    ctx.fillStyle = '#ff9445';
    for (let column = 4; column < image.width - 2; column += 7) {
      const rise = (beat * 1.5 + column * 0.37) % 1;
      ctx.globalAlpha = (1 - rise) * 0.6;
      ctx.fillRect(left + column + (Math.floor(rise * 6) % 2), top - 1 - Math.floor(rise * 7), 1, 1);
    }
    ctx.globalAlpha = 1;
  } else if ((event.kind === 'eq' || event.kind === 'eqWide') && pulse > 0.2) {
    // Equalizer obstacles light up on the beat, like a meter catching the kick.
    ctx.globalAlpha = (pulse - 0.2) * 0.9;
    ctx.fillStyle = '#ffffff';
    for (let column = 0; column < image.width; column += 4) {
      const topRow = image.rows.findIndex((row) => row[column] !== '.');
      if (topRow >= 0) ctx.fillRect(left + column, top + topRow, 3, 1);
    }
    ctx.globalAlpha = 1;
  }
}

function drawNote(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, pulse: number) {
  if (event.collected) return;
  const { world, height, reducedMotion } = scene;
  const bob = reducedMotion ? 0 : Math.round(Math.sin(world.beat * Math.PI) * 1.2);
  const x = Math.round(TOAST_CENTER + eventOffset(world, event) - NOTE.width / 2);
  const y = Math.round(groundY(height) - noteLift() - NOTE.height / 2 + bob);
  ctx.globalAlpha = event.resolved ? 0.35 : 1;
  drawSprite(ctx, NOTE, x, y);
  if (!event.resolved && !reducedMotion && pulse > 0.6) {
    // A glint that winks on each beat.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + NOTE.width, y - 1, 1, 1);
    ctx.fillStyle = '#a29ce5';
    ctx.fillRect(x + NOTE.width - 1, y - 1, 1, 1);
    ctx.fillRect(x + NOTE.width + 1, y - 1, 1, 1);
    ctx.fillRect(x + NOTE.width, y - 2, 1, 1);
    ctx.fillRect(x + NOTE.width, y, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function blinking(time: number) {
  return time % 3.4 < 0.12;
}

/** How the bread feels about it: grinning on a streak, wide-eyed with trouble close and no life to spare. */
function moodOf(world: RunnerWorld): Mood {
  if (hurting(world)) return 'worried';
  if (inFever(world) || world.combo >= HAPPY_COMBO || (world.boss && world.boss.downAt !== null)) return 'happy';
  if (world.spare > 0 && !fighting(world)) return 'calm';
  const close = world.events.some((event) => {
    if (event.type === 'note' || event.resolved || event.pressOffset !== null) return false;
    const offset = eventOffset(world, event);
    return offset > 0 && offset < PX_PER_BEAT * 1.2;
  });
  return close ? 'worried' : 'calm';
}

function toastSprite(scene: RunnerScene): Sprite {
  const { world, mode, reducedMotion, bread } = scene;
  if (mode === 'over') return burntBread(bread);
  const blink = !reducedMotion && blinking(world.songTime);
  const singed = world.spare <= 0;
  if (mode === 'idle') return breadSprite(bread, 'stand', { blink });
  const look = { mood: moodOf(world), blink, singed };
  if (world.lift > 0) return breadSprite(bread, 'jump', look);
  if (mode !== 'running') return breadSprite(bread, 'stand', look);
  if (world.songTime - world.landedAt < 0.09) return breadSprite(bread, 'squash', look);
  return breadSprite(bread, Math.floor(world.beat * 2) % 2 ? 'runB' : 'runA', look);
}

/** While the toast floats, puffs of steam trail behind it and hold it up. */
function drawGlide(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, height, mode, reducedMotion } = scene;
  if (mode !== 'running' || !gliding(world)) return;
  const top = toastTop(world, height);
  const flap = reducedMotion ? 0 : Math.floor(world.songTime * 12) % 2;
  ctx.fillStyle = '#ece9ff';
  ctx.globalAlpha = 0.8;
  ctx.fillRect(TOAST_X - 2, top + 4 + flap, 2, 1);
  ctx.fillRect(TOAST_X + TOAST_WIDTH, top + 4 + flap, 2, 1);
  for (let index = 0; index < 4; index += 1) {
    const drift = (world.songTime * 3 + index / 4) % 1;
    ctx.globalAlpha = (1 - drift) * 0.5;
    ctx.fillRect(Math.round(TOAST_X - 2 - drift * 22), Math.round(top + TOAST_HEIGHT + drift * 3) - (index % 2), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** In a drop or in fever, streaks rush past across the sky. */
function drawRush(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme, pulse: number, fever: boolean) {
  const { world, width, height, mode, reducedMotion } = scene;
  const section = Math.floor(world.beat / BEATS_PER_SECTION);
  if (mode !== 'running' || reducedMotion || (!fever && sectionKind(section) !== 'drop')) return;
  const horizon = groundY(height);
  const count = Math.min(16, 7 + 3 * Math.floor(Math.max(0, section - 1) / 4));
  ctx.fillStyle = fever ? FEVER_PALE : mix(theme.accent, '#ffffff', 0.3);
  for (let index = 0; index < count; index += 1) {
    const speed = 260 + hash(index + 31) * 220;
    const span = width * 1.6;
    const x = Math.round(width - ((world.songTime * speed + hash(index + 7) * span) % span));
    const y = Math.round(4 + hash(index + 13) * horizon * 0.75);
    const length = 6 + Math.floor(hash(index + 19) * 14);
    ctx.globalAlpha = 0.12 + 0.22 * pulse * hash(index + 3) + 0.06;
    ctx.fillRect(x, y, length, 1);
  }
  ctx.globalAlpha = 1;
}

/** Streaks behind the toast once the combo is paying a multiplier. */
function drawSpeedLines(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, height, mode, reducedMotion } = scene;
  const fever = inFever(world);
  const mult = multiplier(world.combo);
  if (mode !== 'running' || mult < 2 || reducedMotion) return;
  const top = toastTop(world, height);
  const seed = Math.floor(world.beat * 4);
  ctx.fillStyle = fever ? FEVER : mult >= 4 ? '#ffe3a3' : '#a29ce5';
  for (let index = 0; index < (fever ? 6 : mult); index += 1) {
    const y = top + 2 + Math.floor(hash(seed * 3 + index) * 8);
    const length = 3 + Math.floor(hash(seed * 5 + index) * 6);
    ctx.globalAlpha = 0.25 + 0.3 * hash(seed * 7 + index);
    ctx.fillRect(TOAST_X - 2 - length, y, length, 1);
  }
  ctx.globalAlpha = 1;
}

function drawToast(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, height, mode, reducedMotion } = scene;
  const ground = groundY(height);
  const image = toastSprite(scene);

  // A shadow on the counter that shrinks as the toast rises.
  const shadow = Math.max(4, Math.round(10 - world.lift / 6));
  ctx.fillStyle = SHADOW;
  ctx.fillRect(Math.round(TOAST_CENTER - shadow / 2), ground, shadow, 1);

  if (mode === 'running' && !reducedMotion && inFever(world)) {
    // Gold afterimages trail the toast, each where it was a moment ago.
    for (const [ago, shift, alpha] of [[0.08, 10, 0.18], [0.04, 5, 0.35]]) {
      const lift = Math.max(0, world.lift - world.velocity * ago);
      ctx.globalAlpha = alpha;
      drawSilhouette(ctx, image, TOAST_X - shift, ground - image.height - Math.round(lift), ago > 0.05 ? FEVER_HOT : FEVER);
    }
    ctx.globalAlpha = 1;
  }

  const idleBob = mode === 'idle' && !reducedMotion && world.beat - Math.floor(world.beat) < 0.18 ? 1 : 0;
  // Flickers while it cannot be hit again.
  if (mode === 'running' && hurting(world)) ctx.globalAlpha = reducedMotion ? 0.65 : Math.floor(world.songTime * 14) % 2 ? 0.3 : 1;
  drawSprite(ctx, image, TOAST_X, toastTop(world, height, image.height) - idleBob);
  ctx.globalAlpha = 1;
}

function drawSilhouette(ctx: CanvasRenderingContext2D, image: Sprite, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  image.rows.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column += 1) {
      if (row[column] !== '.') ctx.fillRect(Math.round(x) + column, Math.round(y) + rowIndex, 1, 1);
    }
  });
}

/** Glints that come and go around the toast while fever lasts, a new set every sixteenth. */
function drawFeverSparkles(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, height, mode, reducedMotion } = scene;
  if (mode !== 'running' || reducedMotion || !inFever(world)) return;
  const quarter = world.beat * 4;
  const seed = Math.floor(quarter);
  const age = quarter - seed;
  const top = toastTop(world, height);
  for (let index = 0; index < 3; index += 1) {
    const x = TOAST_X - 16 + Math.round(hash(seed * 13 + index) * 30);
    const y = top - 8 + Math.round(hash(seed * 17 + index * 5) * 20);
    ctx.fillStyle = index === 0 ? FEVER_PALE : FEVER;
    ctx.fillRect(x, y, 1, 1);
    if (age < 0.5) {
      ctx.globalAlpha = 0.6;
      ctx.fillRect(x - 1, y, 1, 1);
      ctx.fillRect(x + 1, y, 1, 1);
      ctx.fillRect(x, y - 1, 1, 1);
      ctx.fillRect(x, y + 1, 1, 1);
      ctx.globalAlpha = 1;
    }
  }
}

/** A warm glow dithered down from the top of the sky while fever lasts. */
function feverGlowCanvas(width: number, height: number, level: number) {
  return cachedCanvas(`fever:${width}x${height}:${level}`, width, height, (image) => {
    const rows = Math.round(groundY(height) * 0.35);
    const gold = rgbOf(FEVER_HOT);
    for (let y = 0; y < rows; y += 1) {
      const strength = (level / 4) * (1 - y / rows) ** 1.5 * 0.45;
      for (let x = 0; x < width; x += 1) {
        if (strength > bayer(x + 1, y + 3)) put(image, x, y, gold);
      }
    }
  });
}

/**
 * Fills as on-beat hits build towards fever, two hits a segment. While fever lasts the segments
 * turn gold and drain away beat by beat.
 */
function drawFeverMeter(ctx: CanvasRenderingContext2D, scene: RunnerScene, pulse: number) {
  const { world, mode, reducedMotion } = scene;
  if (mode !== 'running' && mode !== 'paused' && mode !== 'resuming') return;
  const fever = inFever(world);
  const level = feverLevel(world);
  if (!fever && level <= 0) return;
  const segments = 12;
  const filled = fever ? Math.ceil(level * segments) : Math.floor(level * segments);
  const left = 4;
  const top = 4;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(left - 1, top - 1, segments * 3 + 1, 4);
  for (let index = 0; index < segments; index += 1) {
    const lit = index < filled;
    ctx.fillStyle = !lit ? METER_EMPTY : fever ? (pulse > 0.6 && !reducedMotion ? FEVER_PALE : FEVER) : METER_CHARGE;
    ctx.fillRect(left + index * 3, top, 2, 2);
  }
}

/** Names each section for a moment as it starts. The drop gets it in big letters. */
function drawSectionBanner(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, mode, reducedMotion } = scene;
  if (mode !== 'running') return;
  const section = Math.floor(world.beat / BEATS_PER_SECTION);
  let into = world.beat - section * BEATS_PER_SECTION;
  const kind = sectionKind(section);
  const warned = into - (BEATS_PER_SECTION - WARNING_BEATS);
  const coming = warned >= 0 && sectionKind(section + 1) === 'boss' ? world.bossOrder[lap(section + 1)] : undefined;
  if (coming) into = warned;
  const downAt = world.boss?.downAt ?? null;
  const boss = world.boss?.boss.name ?? '';
  // The first lap past the last new boss says so.
  const opening = section === ENDLESS_SECTION;
  const text = coming ? `${coming.name} AHEAD` : downAt !== null ? `${boss} TOASTED!` : opening ? 'ENDLESS!' : kind === 'boss' ? (width < NARROW ? boss : `THE ${boss}`) : SECTION_LABELS[kind];
  if (downAt !== null) into = world.beat - downAt;
  // The warning stays up until the boss's own name takes its place.
  const stays = coming ? WARNING_BEATS : BANNER_BEATS;
  if (!text || into >= stays) return;
  // Blinks out over the last half beat, like the popups.
  if (into > stays - 0.5 && Math.floor(into * 8) % 2) return;
  const scale = coming ? 1 : kind === 'drop' || opening || (kind === 'boss' && downAt === null) ? 2 : 1;
  const textW = textWidth(text) * scale;
  const drop = reducedMotion ? 0 : Math.round(Math.max(0, 1 - into * 4) * 6);
  const x = Math.round((width - textW) / 2);
  const y = 4 - drop;
  const grow = reducedMotion ? 1 : Math.min(1, into * 2);
  // Clear of the fever meter on a narrow screen.
  const rule = Math.max(0, Math.min(Math.round(10 * grow), x - 3 - METER_RIGHT));
  const middle = y + Math.floor((5 * scale) / 2);
  ctx.fillStyle = mix(theme.accent, '#ffffff', 0.2);
  ctx.fillRect(x - 3 - rule, middle, rule, 1);
  ctx.fillRect(x + textW + 2, middle, rule, 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawText(ctx, text, 0, 0, coming || (kind === 'boss' && downAt === null) ? BOSS_RED : kind === 'drop' || kind === 'boss' || opening ? '#ffe3a3' : '#ece9ff');
  ctx.restore();
}

function drawEffects(ctx: CanvasRenderingContext2D, fx: RunnerFx) {
  for (const particle of fx.particles) {
    const x = Math.round(particle.x);
    const y = Math.round(particle.y);
    const alpha = Math.max(0, Math.min(1, particle.life / (particle.max * 0.5)));
    ctx.fillStyle = particle.color;
    if (particle.paper) {
      // Turns over as it falls.
      const flat = Math.floor(particle.life * 7) % 2 === 0;
      ctx.globalAlpha = alpha;
      ctx.fillRect(x, y, flat ? 3 : 1, flat ? 1 : 2);
    } else if (particle.spark) {
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
    ctx.globalAlpha = alpha;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  for (const popup of fx.popups) {
    // Popups blink out during their last moments instead of fading, in keeping with the pixels.
    if (popup.life < 0.2 && Math.floor(popup.life * 30) % 2) continue;
    drawText(ctx, popup.text, popup.x - textWidth(popup.text) / 2, popup.y, popup.color);
  }
}

function countText(beat: number) {
  if (beat >= 4 && beat < 8) return ['3', '2', '1', 'GO'][Math.floor(beat) - 4];
  const section = Math.floor(beat / BEATS_PER_SECTION);
  const into = Math.floor(beat - section * BEATS_PER_SECTION);
  if (sectionKind(section) === 'breakdown' && into >= BEATS_PER_SECTION - 4) return String(BEATS_PER_SECTION - into);
  return null;
}

function resumeText(stoppedAt: number, beat: number) {
  const left = Math.floor(stoppedAt) - Math.floor(beat);
  return left > 0 ? String(left) : 'GO';
}

/** The road to the endless run needs a little more room than the smallest screens have. */
const ROAD_HEIGHT = 13;
const ROAD_MIN_SCREEN = 86;

/** The way to the third boss, the ones met on it, and how far along it the toast got. */
function drawRoad(ctx: CanvasRenderingContext2D, world: RunnerWorld, left: number, top: number, length: number) {
  const at = (beat: number) => Math.round((length * beat) / (ENDLESS_SECTION * BEATS_PER_SECTION));
  const got = at(world.beat);
  ctx.fillStyle = METER_EMPTY;
  ctx.fillRect(left, top + 7, length, 1);
  ctx.fillStyle = FEVER;
  ctx.fillRect(left, top + 7, got, 1);
  for (let round = 0; round < ENDLESS_LAP; round += 1) {
    // Each one stands where its fight ends.
    const x = left + at((1 + ((round + 1) * (ENDLESS_SECTION - 1)) / ENDLESS_LAP) * BEATS_PER_SECTION) - 4;
    const beaten = world.toasted.includes(round);
    ctx.fillStyle = '#0b0a12';
    ctx.fillRect(x - 1, top + 4, 9, 7);
    ctx.fillStyle = beaten ? FEVER : '#5d5a78';
    ctx.fillRect(x, top + 4, 7, 7);
    ctx.fillStyle = beaten ? '#7a4a10' : BOSS_RED;
    ctx.fillRect(x + 1, top + 6, 2, 1);
    ctx.fillRect(x + 4, top + 6, 2, 1);
    ctx.fillStyle = beaten ? '#7a4a10' : '#0b0a12';
    ctx.fillRect(x + 1, top + 8, 5, 1);
  }
  // A crumb of toast over the spot.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(left + got - 2, top, 5, 1);
  ctx.fillRect(left + got - 1, top + 1, 3, 1);
  ctx.fillRect(left + got, top + 2, 1, 1);
}

/** How the run went, set down beside the burnt toast. */
function drawResults(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, fx, width, height, mode, newBest, unlocked, reducedMotion } = scene;
  if (mode !== 'over' || fx.over < RESULTS_DELAY) return;
  const lines: [string, string][] = [
    ['SCORE', String(world.score)],
    ['ON BEAT', `${accuracy(world)}%`],
    ['BEST COMBO', String(world.bestCombo)],
  ];
  const road = world.beat < ENDLESS_SECTION * BEATS_PER_SECTION && height >= ROAD_MIN_SCREEN;
  if (world.bossesBeaten && !road) lines.push(['BOSSES', String(world.bossesBeaten)]);
  const panelWidth = 78;
  const panelHeight = 17 + lines.length * 8 + (road ? ROAD_HEIGHT : 0) + (unlocked ? 9 : 0);
  const clear = TOAST_X + TOAST_WIDTH + 6;
  const left = Math.round(Math.max(clear, (width - panelWidth) / 2));
  const settle = reducedMotion ? 0 : Math.round(5 * Math.max(0, 1 - (fx.over - RESULTS_DELAY) / 0.16));
  const top = Math.round((groundY(height) - panelHeight) * 0.42) + settle;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(left, top, panelWidth, panelHeight);
  ctx.fillStyle = newBest ? FEVER : METER_CHARGE;
  ctx.fillRect(left, top, panelWidth, 1);
  const nearly = world.boss !== null && fighting(world) && world.boss.maxHits - world.boss.hits <= DESPERATE;
  const title = newBest ? 'NEW BEST!' : nearly ? 'SO CLOSE!' : 'BURNT!';
  drawText(ctx, title, left + (panelWidth - textWidth(title)) / 2, top + 5, newBest ? FEVER : '#ff9a4a');
  lines.forEach(([label, value], index) => {
    const y = top + 15 + index * 8;
    drawText(ctx, label, left + 6, y, '#8f8aad');
    drawText(ctx, value, left + panelWidth - 6 - textWidth(value), y, '#ece9ff');
  });
  if (road) drawRoad(ctx, world, left + 6, top + 15 + lines.length * 8, panelWidth - 12);
  if (unlocked) {
    const text = `NEW! ${unlocked}`;
    drawText(ctx, text, left + (panelWidth - textWidth(text)) / 2, top + 16 + lines.length * 8 + (road ? ROAD_HEIGHT : 0), '#9fe3c4');
  }
}

/**
 * Counts the player in over the bar before the first obstacle, and counts the last bar of a
 * breakdown down into the drop, in time with the music.
 */
function drawCountIn(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, mode, countdown } = scene;
  // Coming back from a pause counts in the same way, on the beats that lead up to where it stopped.
  const beat = mode === 'resuming' ? world.beat - countdown : world.beat;
  const text = mode === 'running' ? countText(beat) : mode === 'resuming' ? resumeText(world.beat, beat) : null;
  if (!text) return;
  const fade = beat - Math.floor(beat);
  if (fade > 0.7) return;
  ctx.save();
  ctx.translate(Math.round(width / 2 - textWidth(text)), Math.round(groundY(scene.height) * 0.2));
  ctx.scale(2, 2);
  drawText(ctx, text, 0, 0, text === 'GO' ? '#ffe3a3' : '#ece9ff');
  ctx.restore();
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, fx, width, height, reducedMotion } = scene;
  const pulse = scene.mode === 'running' ? beatPulse(world.beat) : scene.mode === 'idle' ? beatPulse(world.beat) * 0.6 : 0;

  const time = timeOfDay(world.beat, scene.mode !== 'idle');
  const fever = scene.mode === 'running' && inFever(world);
  const glow = () => {
    if (fever) ctx.drawImage(feverGlowCanvas(width, height, reducedMotion ? 2 : 1 + Math.round(pulse * 3)), 0, 0);
  };
  // A fight is indoors, and its doors slide past with the counter.
  const room = scene.mode === 'idle' ? null : roomSpan(world, width);
  const inside = room !== null && room.from <= TOAST_CENTER && room.to > TOAST_CENTER;
  const theme = room && inside ? roomTheme(world, room.section, time.theme) : time.theme;

  ctx.save();
  // The far scenery stays put when the screen shakes.
  if (!room || room.from > 0 || room.to < width) {
    ctx.drawImage(skyCanvas(width, height, time), 0, 0);
    glow();
    drawStars(ctx, scene, time.theme);
    drawRecord(ctx, scene, time.theme);
    drawCity(ctx, scene, time.theme);
    if (scene.mode !== 'idle') drawDistrict(ctx, scene, time.theme);
    drawBars(ctx, scene, time.theme, pulse, fever);
  }
  if (room) {
    const indoors = roomTheme(world, room.section, time.theme);
    drawRoom(ctx, scene, room, pulse, indoors, () => {
      glow();
      drawBars(ctx, scene, indoors, pulse, fever);
    });
  }
  drawRush(ctx, scene, theme, pulse, fever);

  if (fx.shake > 0 && !reducedMotion) {
    const strength = Math.ceil(fx.shake * 8);
    ctx.translate(Math.round((Math.random() - 0.5) * strength), Math.round((Math.random() - 0.5) * strength));
  }
  // Behind the counter, so a beaten one drops out of sight past its edge.
  drawBoss(ctx, scene, pulse);
  drawCounter(ctx, scene, theme, pulse, fever);
  for (const event of world.events) {
    if (event.type === 'obstacle') drawMarker(ctx, scene, event);
  }
  for (const event of world.events) {
    if (event.type === 'obstacle') drawObstacle(ctx, scene, event, pulse);
    else if (event.type === 'overhead') drawOverhead(ctx, scene, event, pulse);
    else drawNote(ctx, scene, event, pulse);
  }
  drawGlide(ctx, scene);
  drawSpeedLines(ctx, scene);
  drawToast(ctx, scene);
  drawFeverSparkles(ctx, scene);
  drawEffects(ctx, fx);
  drawCountIn(ctx, scene);
  drawSectionBanner(ctx, scene, theme);
  drawFeverMeter(ctx, scene, pulse);
  drawResults(ctx, scene);

  if (fx.flash > 0) {
    ctx.globalAlpha = (fx.flash / 0.18) * 0.22;
    ctx.fillStyle = '#ffd7b0';
    ctx.fillRect(-4, -4, width + 8, height + 8);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
