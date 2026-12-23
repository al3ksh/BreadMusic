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
  BOSS_SECTIONS,
  breather,
  comeback,
  ENDLESS_LAP,
  ENDLESS_SECTION,
  eventOffset,
  feverLevel,
  fighting,
  fightPart,
  fightStart,
  FIRST_PRESS_BEAT,
  FLURRY_SECONDS,
  FURIOUS_BEAT,
  gliding,
  HIT_STOP,
  hurting,
  inFever,
  isButtered,
  JAM_FLIGHT,
  keptBack,
  lap,
  multiplier,
  noteLift,
  overheadBottom,
  PX_PER_BEAT,
  roadStart,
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
import { BOSSES, type Boss, type BossPose } from './bosses';
import { breadSprite, burntBread, type Bread, type Mood } from './breads';
import { comingDown, drawFall, drawLetterbox, FLOP } from './finale';
import { drawDistrict, drawPosters, drawRoom, roomSpan, roomTheme } from './rooms';
import {
  BUTTER,
  COUNTER_NOTE,
  BURNERS,
  drawOutlined,
  drawSilhouette,
  drawSprite,
  drawText,
  isLong,
  isShot,
  JAM,
  LOOSE_TOAST,
  NOTE,
  OBSTACLE_SPRITES,
  RIMMED,
  SHOT_TURNS,
  SOOT,
  textWidth,
  TOAST_HEIGHT,
  TOAST_WIDTH,
  TOASTER_SLOTS,
  turns,
  type ShotKind,
  type Sprite,
} from './sprites';
import { BIG_LEAP_BEATS, dropBeat, FALL_BEATS, LIES_BEATS, POP_BEATS, popBeat, shown, signBeat, signLit, whistleBeats } from './signatures';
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
  /** Something bigger than a crumb, and the height it bounces at. */
  image?: Sprite;
  floor?: number;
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
  /** The furthest beat any run before this one got to. */
  far: number;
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
const BUTTERY = ['#ffd84d', '#fff2a8', '#f2c14e'];
const SECTION_LABELS: Record<SectionKind, string> = {
  intro: '',
  verse: 'VERSE',
  chorus: 'CHORUS',
  bridge: 'BRIDGE',
  breakdown: 'BREAKDOWN',
  drop: 'DROP!',
  lair: '',
  boss: '',
};
/** Beats a section's name stays up once the section starts. */
const BANNER_BEATS = 3;
/** The bar before a boss warns who is behind the door. */
const WARNING_BEATS = 4;
/** The boss lands on this beat of the fight, and leaves from this one if it is still standing. */
const BOSS_LANDS = 2;
const BOSS_LEAVES = BOSS_SECTIONS * BEATS_PER_SECTION - 2;
/** Beats a slam spends in the air. */
const LEAP_BEATS = 1.25;
/** What has to be stayed under is marked in this, all through the game. */
const STAY = '#74d4ff';
const JAMMED = ['#b3245c', '#f0709c', '#7d1440'];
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

/** Gold thrown from one place to another, there in a fraction of a second. */
function strike(fx: RunnerFx, x: number, y: number, toX: number, toY: number) {
  for (let index = 0; index < 12; index += 1) {
    const life = 0.16 + index * 0.012;
    fx.particles.push({ x, y, vx: (toX - x) / life, vy: (toY - y) / life, gravity: 0, life, max: life, color: index % 3 ? FEVER : FEVER_PALE, spark: index % 2 === 0 });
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

/** Toast from the ceiling: the toaster had a lot in it. */
function toastRain(fx: RunnerFx, width: number, floor: number) {
  for (let index = 0; index < 16; index += 1) {
    const life = 2.4 + Math.random() * 1.4;
    fx.particles.push({ x: Math.random() * width * 1.2, y: -8 - index * 9, vx: -18 - Math.random() * 20, vy: 60, gravity: 190, life, max: life, color: FEVER, spark: false, image: LOOSE_TOAST, floor });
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
        const y = feet - noteLift(cue.event);
        burst(fx, x, y, 14, ['#ece9ff', '#a29ce5', '#8b84d8'], 54, 4, 30, 0.55, true);
        if (cue.event.item === 'butter') break;
        const jam = cue.event.item === 'jam';
        if (jam) burst(fx, x, y, 8, JAMMED, 40, 10, 60, 0.5);
        fx.popups.push({ text: jam ? 'JAM!' : `+${cue.points}`, x, y: y - 11, life: POPUP_LIFE, color: jam ? '#f0709c' : '#ece9ff' });
        // Caught while the boss is winded, it goes straight back at it.
        if (fighting(world) && !jam) strike(fx, x, y, bossLeft(world, width) + 10, feet - bossLook(world, width).height * 0.5);
        break;
      }
      case 'butter': {
        const y = toastTop(world, height) - 9;
        fx.popups.push({ text: 'BUTTERED!', x: TOAST_CENTER + 8, y: Math.max(y, POPUP_TOP + 12), life: POPUP_LIFE * 2, color: '#fff2a8' });
        burst(fx, TOAST_CENTER, y + 12, 18, BUTTERY, 52, 12, 60, 0.8, true);
        break;
      }
      case 'road':
        fx.popups.push({ text: `ALL THE WAY +${cue.points}`, x: TOAST_CENTER + 26, y: toastTop(world, height) - 17, life: POPUP_LIFE * 2, color: FEVER });
        break;
      case 'splat': {
        const x = bossLeft(world, width) + bossLook(world, width).width * 0.4;
        const y = feet - bossLook(world, width).height * 0.6;
        burst(fx, x, y, 26, JAMMED, 70, 26, 200, 0.8);
        fx.popups.push({ text: 'SPLAT!', x, y: y - 22, life: POPUP_LIFE * 1.3, color: '#f0709c' });
        fx.shake = Math.max(fx.shake, 0.2);
        break;
      }
      case 'furious': {
        const { width: wide, height: tall } = bossLook(world, width);
        burst(fx, bossLeft(world, width) + wide / 2, feet - tall, 26, [BOSS_RED, '#ffb35c', '#fff1d6'], 80, 34, 60, 0.9, true);
        fx.shake = Math.max(fx.shake, 0.5);
        fx.flash = Math.max(fx.flash, 0.14);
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
        } else if (fighting(world)) {
          for (const event of world.events) {
            if (event.resolved) continue;
            if (event.kind === 'wave' && event.sentBeat === cue.beat) {
              // So does every slam, and harder from off the top of the screen.
              const left = bossLeft(world, width);
              const far = event.way === 'leap';
              burst(fx, left + 4, feet - 1, far ? 24 : 12, ['#6b6880', '#8a8799', '#ff9445'], far ? 80 : 56, 16, 120, 0.5);
              if (far) burst(fx, left + bossLook(world, width).width - 4, feet - 1, 16, ['#6b6880', '#8a8799'], 70, 20, 120, 0.6);
              fx.shake = Math.max(fx.shake, far ? 0.5 : 0.3);
            } else if (event.way === 'rain' && event.pressBeat - LIES_BEATS === cue.beat) {
              burst(fx, TOAST_CENTER + eventOffset(world, event), feet - 1, 7, CRUMBS, 34, 14, 160, 0.4);
            }
          }
        }
        break;
      case 'bossHit':
        burst(fx, bossLeft(world, width) + 8, feet - 14, 7, ['#fff1d6', '#ffb35c', BOSS_RED], 46, 14, 120, 0.4, true);
        break;
      case 'bossDown':
        // Nothing moves but the clock (see finale.ts): what was in the air can hang there.
        fx.shake = 0;
        fx.flash = 0;
        fx.popups = [];
        burst(fx, bossLeft(world, width) + 6, feet - bossLook(world, width).height / 2, 16, ['#fff1d6', '#ffb35c', BOSS_RED], 90, 20, 120, 0.7, true);
        break;
      case 'fall': {
        const { width: wide, height: tall } = bossLook(world, width);
        const left = bossLeft(world, width);
        const x = left + wide / 2;
        if (cue.boss === 'toaster') {
          if (cue.step < 3) {
            burst(fx, x, feet - tall, 5 + cue.step * 4, ['#ffd84d', '#ff9445', ...CRUMBS], 50 + cue.step * 16, 30, 160, 0.5, true);
            fx.shake = Math.max(fx.shake, 0.12 + cue.step * 0.05);
          } else if (cue.step === 3) {
            burst(fx, x, feet - 2, 26, ['#ffd84d', '#ff9445', '#8a8799', '#5d5a70'], 80, 10, 40, 0.9);
            fx.shake = Math.max(fx.shake, 0.3);
          } else if (cue.step === 4) {
            burst(fx, x, 3, 34, ['#8a8799', '#5d5a70', '#4a4760', '#d8d4e6'], 70, -20, 220, 1.1);
            fx.shake = Math.max(fx.shake, 0.55);
          } else if (cue.step === 5) {
            // One slice comes back early.
            fx.particles.push({ x: x - 5, y: 6, vx: -16, vy: 20, gravity: 230, life: 2.4, max: 2.4, color: FEVER, spark: false, image: LOOSE_TOAST, floor: feet });
          }
        } else if (cue.boss === 'kettle') {
          if (cue.step === 1) burst(fx, x, feet - tall, 22, ['#ffffff', '#dfeef0', '#b9cdd6'], 70, 50, 60, 0.8);
          if (cue.step < 3) fx.shake = Math.max(fx.shake, cue.step === 1 ? 0.3 : 0.14);
        } else if (cue.step < 3) {
          burst(fx, x + (cue.step - 1) * wide * 0.3, feet - tall - 5, 6, ['#8a8799', '#5d5a70'], 14, 16, -10, 0.7);
        } else {
          fx.shake = Math.max(fx.shake, 0.9);
        }
        break;
      }
      case 'bossGone': {
        const { width: wide, height: tall } = bossLook(world, width);
        const x = bossLeft(world, width) + wide / 2;
        const loud = cue.boss === 'oven' ? 2.2 : cue.boss === 'toaster' ? 1.2 : 0.6;
        // Where it ended up: the kettle not where it started.
        const spot = cue.boss === 'kettle' ? width * FLOP : x;
        burst(fx, spot, cue.boss === 'oven' ? feet - tall / 2 : feet - 4, wide * loud, ['#fff1d6', '#ffb35c', BOSS_RED, '#a9adc1'], 70 + loud * 30, 40, 150, 0.9, true);
        burst(fx, spot, feet - 6, wide * 0.5 * loud, ['#6b6880', '#4a4760', '#8a8799'], 20 + loud * 16, 30, -20, 1.3);
        if (cue.boss === 'toaster' && !reducedMotion) toastRain(fx, width, feet);
        fx.popups.push({ text: `+${cue.points}`, x, y: feet - tall - 20, life: POPUP_LIFE * 2, color: FEVER });
        if (cue.healed) {
          const y = toastTop(world, height) - 17;
          fx.popups.push({ text: 'GOOD AS NEW', x: TOAST_CENTER + 14, y, life: POPUP_LIFE * 2, color: '#9fe3c4' });
          burst(fx, TOAST_CENTER, y + 22, 12, ['#9fe3c4', '#ece9ff'], 40, 12, 20, 0.7, true);
        }
        if (!reducedMotion) rain(fx, width);
        fx.shake = Math.max(fx.shake, cue.boss === 'oven' ? 0.7 : 0.45);
        fx.flash = Math.max(fx.flash, cue.boss === 'oven' ? 0.3 : 0.16);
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
        fx.popups.push({ text: cue.buttered ? 'BUTTER GONE!' : 'TOASTED!', x: TOAST_CENTER + (cue.buttered ? 14 : 4), y: y - 9, life: POPUP_LIFE * 1.5, color: '#fff1d6' });
        if (cue.buttered) burst(fx, TOAST_CENTER, y + 2, 14, BUTTERY, 60, 24, 180, 0.6);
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
    if (particle.floor !== undefined && particle.y > particle.floor && particle.vy > 0) {
      particle.y = particle.floor;
      particle.vy *= -0.45;
    }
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

/** Shots on the way to a boss come over from somewhere behind its door, not from the boss. */
function fromLair(event: RunnerEvent) {
  return fightPart(Math.floor(event.pressBeat / BEATS_PER_SECTION)) < 0;
}

/** Beats there always are between a shot leaving and its jump, however close the boss stands. */
const SHOT_NOTICE = 2;
/** The beat the first shot of the run that is not to be jumped comes on, on the way to the first boss. */
const FIRST_HIGH = fightStart(0) - BEATS_PER_SECTION + BOSSES[0].attacks.lair.join('').indexOf('f');

/** Whether a boss sends it, rather than it standing on the counter. */
function isSent(event: RunnerEvent, boss: Boss) {
  return isShot(event.kind) || event.kind === boss.long || event.kind === 'flood';
}

/** The beat a shot leaves the boss on, so it can be heard leaving. The same way ahead for all but the long ones. */
function callBeat(world: RunnerWorld, event: RunnerEvent, width: number) {
  // Settled once: turning the phone mid-fight must not send the same shot twice, or never.
  if (event.sentBeat !== undefined) return event.sentBeat;
  // One that falls from the ceiling comes down when it comes down, however wide the screen is.
  if (event.way === 'rain') return dropBeat(event);
  const away = fromLair(event);
  const way = (away ? width : bossLeft(world, width) + bossLook(world, width).muzzle.x) - TOAST_CENTER;
  // One along the counter gets to the toast over half a beat after its jump, one overhead right on it.
  const beat = isShot(event.kind)
    ? event.pressBeat - Math.max(SHOT_NOTICE, Math.round(way / (PX_PER_BEAT * event.speed) - 0.3))
    : Math.min(event.pressBeat - SHOT_NOTICE, Math.round(event.centerBeat - (way + event.width / 2) / PX_PER_BEAT));
  // Before the fight there is no boss to measure from yet.
  if (world.boss || away) event.sentBeat = beat;
  return beat;
}

/** When a shot in a volley is loaded: one every half beat, all of them up before the first one goes. */
function loadBeat(sent: number, event: RunnerEvent) {
  const { first, index, count } = event.volley!;
  return sent - (event.pressBeat - first) - 0.5 - (count - index) / 2;
}

/** Every shot still to be sent, for the sound of it. */
export function shotCalls(world: RunnerWorld, width: number): ShotCall[] {
  const boss = world.boss?.downAt === null ? world.boss.boss : world.boss ? null : world.bossOrder[lap(Math.floor(world.beat / BEATS_PER_SECTION))];
  if (!boss) return [];
  return world.events.flatMap((event) => {
    if (event.resolved || !isSent(event, boss) || (!world.boss && !fromLair(event))) return [];
    const beat = callBeat(world, event, width);
    const step = event.volley?.index;
    const later = (calls: ShotCall[]) => calls.filter((call) => call.beat >= world.beat);
    // The signatures sound like nothing else (see signatures.ts).
    if (event.way === 'rain') return later([{ beat: popBeat(event), shot: 'pop', step }, { beat: event.pressBeat - LIES_BEATS, shot: 'drop' }]);
    if (event.way === 'leap') return later([{ beat: beat - BIG_LEAP_BEATS, shot: 'leap' }, { beat, shot: 'slam' }]);
    if (event.way === 'dark') return later([{ beat: signBeat(event), shot: event.type === 'overhead' ? 'signCold' : 'signHot', step }, { beat, shot: 'dark' }]);
    if (event.kind === 'flood') return later([...whistleBeats(event, beat).map((at, index): ShotCall => ({ beat: at, shot: 'whistle', step: index })), { beat, shot: 'long' }]);
    const shot: ShotCall['shot'] = event.kind === 'wave' ? 'slam' : !isShot(event.kind) ? 'long' : event.type === 'overhead' ? 'high' : 'low';
    const calls: ShotCall[] = [{ beat, shot }];
    if (event.volley) calls.push({ beat: loadBeat(beat, event), shot: 'load', step });
    return later(calls);
  });
}

/** How high the oven's fly while they could still be either. */
const MIDDLE_LANE = 14;
/** Beats a shot has to fall in with the counter after it leaves. */
const CATCH_UP = 0.75;

/** Where a loaded shot waits, in a fan over the boss's head. */
function hover(scene: RunnerScene, { index, count }: { index: number; count: number }) {
  const { world, width, height } = scene;
  const look = bossLook(world, width);
  const spread = index - (count - 1) / 2;
  const step = Math.min(13, (look.width + 6) / count);
  const bob = scene.reducedMotion ? 0 : Math.sin((world.beat + index * 0.25) * Math.PI) * 1.5;
  const lift = Math.min(groundY(height) - 12, look.height + 6 - Math.abs(spread) * 3) + bob;
  return { x: bossLeft(world, width) + look.width / 2 + spread * step, lift };
}

/** Where a shot is on its way over: lobbed up out of the boss, then down into its lane. */
function shotFlight(scene: RunnerScene, event: RunnerEvent) {
  const { world, width } = scene;
  const across = TOAST_CENTER + eventOffset(world, event);
  const own = event.type === 'overhead' ? overheadBottom(event.kind) : 0;
  // One of the oven's keeps to the middle until it has to choose.
  const lane = MIDDLE_LANE + (own - MIDDLE_LANE) * shown(world, event);
  if (fromLair(event)) return { x: across, lift: lane };
  // Whatever was on its way as the boss went down.
  if (!world.boss) return null;
  if (event.way === 'rain') {
    const top = groundY(scene.height) + 12;
    const popped = (world.beat - popBeat(event)) / POP_BEATS;
    if (popped < 0) return null;
    if (popped < 1) return { x: muzzle(scene), lift: bossLook(world, width).muzzle.lift + popped * top };
    const fallen = (world.beat - dropBeat(event)) / FALL_BEATS;
    // Down it comes over the spot it is going to lie on, and hops once as it lands.
    return fallen < 0 ? null : { x: across, lift: fallen < 1 ? top * (1 - fallen * fallen) : fallen < 1.3 ? 3 * Math.sin((Math.PI * (fallen - 1)) / 0.3) : 0 };
  }
  const sent = callBeat(world, event, width);
  const age = world.beat - sent;
  // Not out yet.
  if (age < 0 && (!event.volley || event.way || world.beat < loadBeat(sent, event))) return null;
  const loaded = event.volley && !event.way && hover(scene, event.volley);
  if (age < 0 && loaded) return loaded;
  const look = bossLook(world, width);
  const slot = loaded ? loaded.x : event.kind === 'wave' ? bossLeft(world, width) + 4 : muzzle(scene);
  // It leaves on the beat and only then falls in with the counter: early, it hangs over the mouth
  // for a moment, late, it hurries.
  const early = Math.max(0, across - slot) / (PX_PER_BEAT * event.speed);
  const x = early > 0 ? slot : slot + (across - slot) * Math.min(1, age / CATCH_UP);
  if (event.kind === 'wave') return { x, lift: 0 };
  const way = Math.max(0, Math.min(1, (slot - x) / ((slot - TOAST_CENTER) * 0.5)));
  if (loaded) return { x, lift: lane + (loaded.lift - lane) * (1 - way * way) };
  // The longer the wait, the higher it is tossed, so it is in plain sight all the while.
  const hop = early > 0 ? Math.min(14, 6 * Math.max(1, 1.6 * (age + early))) * Math.sin((Math.PI * age) / (age + early)) : 0;
  const from = look.muzzle.lift + hop;
  return { x, lift: from * (1 - way * way) + lane * way * way + 22 * way * (1 - way) };
}

/** Wings, so what flies overhead looks like it means to stay there. */
function drawWings(ctx: CanvasRenderingContext2D, left: number, top: number, wide: number, up: boolean) {
  for (const side of [-1, 1]) {
    for (let feather = 0; feather < 4; feather += 1) {
      const x = side < 0 ? left - 1 - feather : left + wide + feather;
      const y = top + 4 + (up ? -feather : Math.floor(feather / 2));
      ctx.fillStyle = '#0b0a12';
      ctx.fillRect(x, y - 1, 1, 5 - feather);
      ctx.fillStyle = feather % 2 ? STAY : '#e2f5ff';
      ctx.fillRect(x, y, 1, 3 - Math.min(2, feather));
    }
  }
}

/** The very first shot that is not to be jumped says so in words, to whoever has never been past it. */
export function sayStayDown({ pressBeat, resolved }: RunnerEvent, far: number) {
  return pressBeat === FIRST_HIGH && far <= FIRST_HIGH && !resolved;
}

function drawShot(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, kind: ShotKind) {
  const flight = shotFlight(scene, event);
  if (!flight) return;
  const { world, height, reducedMotion } = scene;
  const turn = reducedMotion ? 0 : (Math.floor(world.beat * 4) + event.id) % 4;
  const secret = shown(world, event) <= 0;
  const image = secret ? SOOT : SHOT_TURNS[kind][turn % SHOT_TURNS[kind].length];
  const left = Math.round(flight.x - image.width / 2);
  const top = groundY(height) - image.height - Math.round(flight.lift);
  const high = event.type === 'overhead';
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left + 1, groundY(height), image.width - 2, 1);
  if (!reducedMotion && !event.resolved) {
    // Embers come off it as it goes.
    for (let index = 0; index < 5; index += 1) {
      const drift = (world.songTime * 4 + index / 5) % 1;
      ctx.globalAlpha = (1 - drift) * 0.8;
      ctx.fillStyle = secret ? (index % 2 ? '#8a8799' : '#d8d4e6') : high ? (index % 2 ? STAY : '#e2f5ff') : index % 2 ? '#ff9445' : '#ffd9a1';
      ctx.fillRect(left + image.width + Math.round(drift * 12), top + 1 + Math.round(hash(index + event.id) * 7 - drift * 3), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  if (high && !secret) drawWings(ctx, left, top, image.width, reducedMotion || Math.floor(world.beat * 4) % 2 === 0);
  drawOutlined(ctx, image, left, top);
  if (sayStayDown(event, scene.far)) {
    const text = 'STAY DOWN';
    const x = Math.round(left + image.width / 2 - textWidth(text) / 2);
    ctx.fillStyle = '#0b0a12';
    ctx.fillRect(x - 2, top - 10, textWidth(text) + 4, 9);
    drawText(ctx, text, x, top - 8, '#e2f5ff');
  }
}

/** Beats the boss takes to settle after a shot. */
const RECOIL = 0.45;
/** Whether there is so little left of it that it starts to come apart. */
function desperate({ hits, maxHits }: { hits: number; maxHits: number }) {
  return (maxHits - hits) / maxHits <= 0.15;
}

/** A burner over the oven's head for one of the shots to come, with what to do about it underneath. */
function drawSign(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, center: number, top: number) {
  const { world, width, reducedMotion } = scene;
  const { index, count } = event.volley!;
  const high = event.type === 'overhead';
  const image = high ? BURNERS.cold : BURNERS.hot;
  const step = 10;
  const row = (count - 1) * step;
  const middle = Math.min(center, width - 7 - row / 2);
  const x = Math.round(middle - row / 2 + index * step - 3);
  const age = world.beat - signBeat(event);
  const y = Math.max(1, top - image.height - 8) - (age < 0.2 && !reducedMotion ? 2 : 0);
  const foot = y + image.height + 1;
  if (age < 0.12) drawSilhouette(ctx, image, x, y, '#ffffff');
  else drawOutlined(ctx, image, x, y);
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(x, foot, 7, 5);
  ctx.fillStyle = high ? STAY : '#ffd84d';
  if (high) {
    ctx.fillRect(x + 1, foot + 2, 5, 1);
  } else {
    ctx.fillRect(x + 3, foot + 1, 1, 3);
    ctx.fillRect(x + 2, foot + 2, 3, 1);
  }
}

/** Under a boss that has gone off the top of the screen: where it is going to come down. */
function drawLeapShadow(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, height } = scene;
  let near = comingDown(world);
  for (const event of fighting(world) ? world.events : []) {
    if (event.way !== 'leap') continue;
    const up = 1 - (callBeat(world, event, width) - world.beat) / BIG_LEAP_BEATS;
    if (up >= 0.12 && up <= 1) near = up;
  }
  if (near <= 0) return;
  const look = bossLook(world, width);
  const reach = Math.round(look.width * (0.2 + 0.3 * near));
  const center = Math.round(bossLeft(world, width) + look.width / 2);
  ctx.fillStyle = '#0b0a12';
  ctx.globalAlpha = 0.5 + 0.5 * near;
  ctx.fillRect(center - reach, groundY(height), reach * 2, 2);
  ctx.fillRect(center - reach + 3, groundY(height) + 2, reach * 2 - 6, 1);
  ctx.globalAlpha = 1;
}

/** The kitchen steams up for as long as the kettle is boiling over. */
function drawFog(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, height, reducedMotion } = scene;
  if (!fighting(world)) return;
  let thick = 0;
  for (const event of world.events) {
    if (event.kind !== 'flood') continue;
    const into = world.beat - callBeat(world, event, width);
    const left = event.centerBeat + 1.5 - world.beat;
    thick = Math.max(thick, Math.min(1, into / 1.5, left / 1.5));
  }
  if (thick <= 0) return;
  const ground = groundY(height);
  ctx.fillStyle = '#dcebec';
  for (const [layer, reach] of [0.55, 0.36, 0.2].entries()) {
    ctx.globalAlpha = thick * 0.13;
    for (let x = -4; x < width + 4; x += 4) {
      const drift = reducedMotion ? 0 : world.songTime * (1.2 + layer * 0.7);
      const swell = Math.sin(x * 0.06 + layer * 2 + drift) + Math.sin(x * 0.027 - drift * 0.6);
      const tall = Math.round(ground * reach + swell * 3);
      ctx.fillRect(x, ground - tall, 4, tall);
    }
  }
  ctx.globalAlpha = 1;
}

/** The boss: drops in, plays to the beat, winds up and fires, and goes over the edge once beaten. */
function drawBoss(ctx: CanvasRenderingContext2D, scene: RunnerScene, pulse: number) {
  const { world, width, height, mode, reducedMotion } = scene;
  const boss = world.boss;
  if (!boss) return;
  const { furious } = boss;
  const ground = groundY(height);
  const into = world.beat - boss.section * BEATS_PER_SECTION;
  const look = bossLook(world, width);
  const home = bossLeft(world, width);
  if (boss.downAt !== null) {
    drawFall(ctx, scene, look, home);
    return;
  }

  // Beats until its next shot leaves, and since the last one did.
  let wait = Infinity;
  let since = Infinity;
  let slam = Infinity;
  let loading = false;
  let leap = LEAP_BEATS;
  let lobbed = false;
  let boiling = false;
  const signs: RunnerEvent[] = [];
  for (const event of world.events) {
    if (!isSent(event, boss.boss) || fromLair(event)) continue;
    // A slice of the rain has left it as soon as it goes up.
    const sent = event.way === 'rain' ? popBeat(event) : callBeat(world, event, width);
    const ahead = sent - world.beat;
    if (event.way === 'leap') leap = BIG_LEAP_BEATS;
    if (event.way === 'dark' && signLit(event, sent, world.beat)) signs.push(event);
    if (event.kind === 'flood' && ahead > 0 && world.beat >= (whistleBeats(event, sent)[0] ?? Infinity)) boiling = true;
    if (ahead > 0 && event.volley && !event.way && event.kind !== 'flood' && world.beat >= loadBeat(sent, event)) loading = true;
    if (ahead > 0 && ahead < wait) {
      wait = ahead;
      lobbed = !event.volley && event.kind !== 'wave';
    }
    if (ahead > 0 && event.kind === 'wave') slam = Math.min(slam, ahead);
    if (ahead <= 0) since = Math.min(since, -ahead);
  }
  const heat = wait <= 1 ? 1 - wait : 0;
  const landed = into >= BOSS_LANDS;
  const leaving = into > BOSS_LEAVES;
  const struck = world.songTime - boss.hitAt;
  const last = desperate(boss);
  const beat = world.beat - Math.floor(world.beat);
  const { id } = boss.boss;
  const { muzzle: mouth } = look;
  const roaring = into >= FURIOUS_BEAT && into < FURIOUS_BEAT + 2;
  const winded = landed && !leaving && breather(into) && !roaring && !loading && !boiling && !signs.length && wait > 1 && since > RECOIL;

  let shiftX = 0;
  let shiftY = 0;
  const pose: BossPose = {};
  if (!landed) shiftY = -Math.round((1 - (into / BOSS_LANDS) ** 2) * (ground + 4));
  if (leaving) shiftX = Math.round((into - BOSS_LEAVES) ** 2 * 14);
  if (landed && !reducedMotion) {
    if (roaring) {
      pose.bite = true;
      shiftX += Math.floor(world.beat * 12) % 2 ? 1 : -1;
      shiftY -= Math.round(4 * Math.abs(Math.sin((into - FURIOUS_BEAT) * Math.PI)));
    } else if (leap === BIG_LEAP_BEATS && slam < leap) {
      // Clean off the top of the screen. Only its shadow says where it is.
      const up = 1 - slam / leap;
      pose.tuck = up < 0.12;
      pose.bite = !pose.tuck;
      const rise = Math.max(0, Math.min(1, (up - 0.12) / 0.26));
      const fall = Math.max(0, (up - 0.88) / 0.12);
      shiftY -= Math.round((1 - (1 - rise) ** 2) * (1 - fall ** 2) * (ground + 6));
    } else if (boiling) {
      // About to go over, and shaking with it.
      pose.bite = Math.floor(world.beat * 2) % 2 === 0;
      shiftX += Math.floor(world.beat * 12) % 2 ? 1 : -1;
      shiftY -= Math.floor(world.beat * 6) % 2;
    } else if (slam < LEAP_BEATS) {
      // Up, over the beat, and down on it.
      const up = 1 - slam / LEAP_BEATS;
      pose.tuck = up < 0.15;
      pose.bite = up > 0.6;
      shiftY -= Math.round(Math.sin(Math.PI * up ** 0.8) * Math.min(26, ground - look.height));
    } else if (winded) {
      // Bent double and panting, eyes shut.
      pose.tuck = true;
      pose.blink = true;
      pose.bite = beat < 0.5;
      shiftY += beat < 0.5 ? 1 : 0;
    } else if (since < RECOIL) {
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
    else if (boiling) pose.trick = Math.floor(world.beat * 8) % 2 === 0;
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
  if (id === 'toaster' && heat > 0 && lobbed) drawOutlined(ctx, SHOT_TURNS.slice[0], left + mouth.x - 4, top + 3 - Math.round(heat * 7));
  drawOutlined(ctx, image, left, top);
  ctx.fillStyle = '#fff1d6';
  ctx.globalAlpha = Math.min(1, heat * 0.7 + pulse * 0.25);
  const glowTop = look.glowFromFeet ? ground + shiftY - look.height : top;
  for (const [x, y, w, h] of look.glow) ctx.fillRect(left + x, glowTop + y, w, h);
  ctx.globalAlpha = 1;
  if (boiling && !reducedMotion) {
    // Steam out of the spout, more of it with every whistle.
    for (let puff = 0; puff < 12; puff += 1) {
      const rise = (world.songTime * 2.4 + puff / 12) % 1;
      const size = rise < 0.5 ? 3 : 2;
      ctx.globalAlpha = (1 - rise) * 0.8;
      ctx.fillStyle = puff % 2 ? '#ffffff' : '#cfe3e6';
      ctx.fillRect(left + mouth.x - Math.round(rise * 16 + hash(puff) * 4), ground - mouth.lift - Math.round(rise * 14 - hash(puff + 9) * 5), size, size);
    }
    ctx.globalAlpha = 1;
  }
  for (const event of signs) drawSign(ctx, scene, event, left + look.width / 2, ground - look.height);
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

  // Jam does not come off.
  for (let stain = 0; stain < boss.jams; stain += 1) {
    const x = left + Math.round(look.width * [0.34, 0.6, 0.2][stain % 3]);
    const y = top + Math.round(look.height * [0.42, 0.3, 0.66][stain % 3]);
    ctx.fillStyle = JAMMED[0];
    ctx.fillRect(x - 3, y, 7, 3);
    ctx.fillRect(x - 2, y - 1, 5, 5);
    ctx.fillRect(x - 2, y + 4, 1, 2);
    ctx.fillRect(x + 1, y + 4, 1, 4);
    ctx.fillStyle = JAMMED[1];
    ctx.fillRect(x - 1, y, 2, 1);
  }
  if (winded && !reducedMotion) {
    // Seeing stars.
    for (let star = 0; star < 3; star += 1) {
      const turn = world.beat * 2.2 + (star * Math.PI * 2) / 3;
      const x = Math.round(left + look.width / 2 + Math.cos(turn) * look.width * 0.32);
      const y = Math.round(top - 4 + Math.sin(turn) * 2);
      ctx.fillStyle = Math.sin(turn) > 0 ? FEVER : '#a8873a';
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
}

/** A jar of jam on its way from the toast to the boss. */
function drawThrownJam(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, height } = scene;
  const boss = world.boss;
  if (!boss || boss.jamAt === null || boss.downAt !== null) return;
  const way = Math.max(0, Math.min(1, (world.beat - boss.jamAt) / JAM_FLIGHT));
  const look = bossLook(world, width);
  const to = bossLeft(world, width) + look.width * 0.4;
  const lift = 16 + (look.height * 0.6 - 16) * way + Math.sin(Math.PI * way) * Math.min(22, groundY(height) - look.height * 0.6 - 12);
  drawOutlined(ctx, JAM, TOAST_CENTER + (to - TOAST_CENTER) * way - JAM.width / 2, groundY(height) - lift - JAM.height / 2);
}

/** What the boss has left, along the bottom of the screen with its name, the way big fights do it. */
function drawBossBar(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height, mode, reducedMotion } = scene;
  const boss = world.boss;
  if (!boss || boss.downAt !== null || (mode !== 'running' && mode !== 'paused' && mode !== 'resuming')) return;
  const into = world.beat - boss.section * BEATS_PER_SECTION;
  if (into < BOSS_LANDS || into > BOSS_LEAVES) return;
  const name = boss.boss.name;
  const left = 5;
  const top = height - 7;
  const barLeft = left + textWidth(name) + 4;
  const full = width - barLeft - 5;
  // It fills as the boss lands.
  const filled = reducedMotion ? 1 : Math.min(1, (into - BOSS_LANDS) / 1.5);
  const share = (hits: number) => Math.round((full * filled * (boss.maxHits - hits)) / boss.maxHits);
  const kept = keptBack(boss, world.beat);
  const remains = share(boss.hits);
  const age = world.songTime - boss.hitAt;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(-4, top - 1, width + 8, height - top + 5);
  drawText(ctx, name, left, top, boss.furious ? BOSS_RED : '#ece9ff');
  ctx.fillStyle = mix(theme.accent, '#0b0a12', 0.55);
  ctx.fillRect(barLeft - 1, top, full + 2, 5);
  ctx.fillStyle = '#1a1226';
  ctx.fillRect(barLeft, top + 1, full, 3);
  // The last flurry hangs on, pale, before it drains away.
  if (age < FLURRY_SECONDS) {
    const chunk = share(boss.hitsBefore) - remains;
    ctx.fillStyle = '#ffe3a3';
    ctx.fillRect(barLeft + remains, top + 1, Math.round(chunk * Math.min(1, (FLURRY_SECONDS - age) / 0.3)), 3);
  }
  ctx.fillStyle = age < 0.08 ? '#ffffff' : BOSS_RED;
  ctx.fillRect(barLeft, top + 1, remains, 3);
  ctx.fillStyle = age < 0.08 ? '#ffffff' : '#ff9c80';
  ctx.fillRect(barLeft, top + 1, remains, 1);
  // What it keeps back for later.
  if (kept && filled >= 1) {
    ctx.fillStyle = '#0b0a12';
    ctx.fillRect(barLeft + share(boss.maxHits - kept), top, 1, 5);
  }
}

/** A flat bar on the counter, in the colour of what flies overhead: feet on the ground here. */
function drawStay(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent) {
  const { world, height } = scene;
  if (event.resolved || shown(world, event) <= 0 || (isShot(event.kind) && !fromLair(event) && !world.boss)) return;
  const x = Math.round(TOAST_CENTER + (event.pressBeat - world.beat) * PX_PER_BEAT);
  const ground = groundY(height);
  const near = Math.abs(event.pressBeat - world.beat) < 0.3;
  ctx.fillStyle = near ? '#e2f5ff' : STAY;
  ctx.globalAlpha = near ? 1 : 0.7;
  ctx.fillRect(x - 6, ground + 2, 13, 1);
  ctx.fillRect(x - 6, ground + 1, 1, 1);
  ctx.fillRect(x + 6, ground + 1, 1, 1);
  ctx.globalAlpha = 1;
}

/** A small arrow on the counter where the jump for an obstacle should start. */
function drawMarker(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent) {
  const { world, height } = scene;
  if (event.resolved || event.pressOffset !== null || shown(world, event) <= 0) return;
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
  const rim = RIMMED.pan ?? image;
  const sway = reducedMotion || event.resolved ? 0 : Math.round(Math.sin(world.beat * Math.PI) * 0.8);
  const centre = Math.round(TOAST_CENTER + eventOffset(world, event));
  const left = centre - Math.floor(image.width / 2) + sway;
  const top = groundY(height) - overheadBottom('pan') - image.height;
  ctx.fillStyle = '#4a4760';
  for (let y = 0; y < top; y += 2) ctx.fillRect(centre + Math.round((sway * y) / Math.max(1, top)), y, 1, 1);
  drawOutlined(ctx, rim, left - 1, top - 1);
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
  const ground = groundY(height);
  let left = Math.round(TOAST_CENTER + eventOffset(world, event) - image.width / 2);
  // None of it shows until it is out.
  let end = left + image.width;
  if (world.boss?.downAt === null) {
    const mouth = muzzle(scene) + 3;
    end = Math.min(end, mouth);
    // Close by, the first of it licks out of the boss as it is called and waits for the counter to catch up.
    const out = Math.min(1, (world.beat - callBeat(world, event, width)) / 0.5);
    if (out > 0 && !fromLair(event)) left = Math.min(left, mouth - Math.round(12 * out));
  } else end = Math.min(end, width);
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
    ctx.fillStyle = event.kind !== 'fire' ? '#fff8e8' : '#ffd84d';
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
  if (event.kind === 'steam' || event.kind === 'flood' || event.kind === 'fire') {
    drawSpill(ctx, scene, event);
    return;
  }
  const image = OBSTACLE_SPRITES[event.kind];
  const left = Math.round(TOAST_CENTER + eventOffset(scene.world, event) - image.width / 2);
  const top = groundY(scene.height) - image.height;
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left, top + image.height, image.width, 1);
  const rim = RIMMED[event.kind];
  if (rim) drawOutlined(ctx, rim, left - 1, top - 1);
  else drawOutlined(ctx, image, left, top);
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
  const image = event.item === 'jam' ? JAM : event.item === 'butter' ? BUTTER : fighting(world) && !fromLair(event) ? COUNTER_NOTE : NOTE;
  const x = Math.round(TOAST_CENTER + eventOffset(world, event) - image.width / 2);
  const y = Math.round(groundY(height) - noteLift(event) - image.height / 2 + bob);
  if (event.item && !event.resolved) {
    // Something worth having: rays turn slowly behind it.
    ctx.fillStyle = event.item === 'jam' ? '#f0709c' : '#fff2a8';
    for (let ray = 0; ray < 8; ray += 1) {
      const turn = (ray * Math.PI) / 4 + (reducedMotion ? 0 : world.beat * 0.4);
      const from = image.width / 2 + 3;
      for (let step = 0; step < 3 + pulse * 2; step += 1) {
        ctx.globalAlpha = 0.55 - step * 0.1;
        ctx.fillRect(Math.round(x + image.width / 2 + Math.cos(turn) * (from + step)), Math.round(y + image.height / 2 + Math.sin(turn) * (from + step)), 1, 1);
      }
    }
  }
  ctx.globalAlpha = event.resolved ? 0.35 : 1;
  if (image === NOTE) drawSprite(ctx, image, x, y);
  else drawOutlined(ctx, image, x, y);
  if (!event.resolved && !reducedMotion && pulse > 0.6) {
    // A glint that winks on each beat.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + image.width, y - 1, 1, 1);
    ctx.fillStyle = '#a29ce5';
    ctx.fillRect(x + image.width - 1, y - 1, 1, 1);
    ctx.fillRect(x + image.width + 1, y - 1, 1, 1);
    ctx.fillRect(x + image.width, y - 2, 1, 1);
    ctx.fillRect(x + image.width, y, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function blinking(time: number) {
  return time % 3.4 < 0.12;
}

/** How the bread feels about it: grinning on a streak, wide-eyed with trouble close and no life to spare. */
function moodOf(world: RunnerWorld): Mood {
  if (hurting(world) || world.scene) return 'worried';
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
  // Skids to a stop with the counter and stands there watching.
  const { scene: last } = world;
  if (mode !== 'running' || (last && (last.age < HIT_STOP || last.to - world.songTime < 0.06))) return breadSprite(bread, 'stand', look);
  if (!last && world.songTime - world.landedAt < 0.09) return breadSprite(bread, 'squash', look);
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
  const count = Math.min(16, 7 + 3 * lap(section));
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
  if (mode !== 'running' || world.scene || mult < 2 || reducedMotion) return;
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

  if (mode === 'running' && !reducedMotion && !world.scene && inFever(world)) {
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
  const top = toastTop(world, height, image.height) - idleBob;
  drawSprite(ctx, image, TOAST_X, top);
  if (mode !== 'idle' && isButtered(world)) {
    // A pat of butter riding on top.
    ctx.fillStyle = '#4a2914';
    ctx.fillRect(TOAST_X + 2, top - 2, 8, 3);
    ctx.fillStyle = BUTTERY[0];
    ctx.fillRect(TOAST_X + 3, top - 1, 6, 2);
    ctx.fillRect(TOAST_X + 8, top + 1, 1, 2);
    ctx.fillStyle = BUTTERY[1];
    ctx.fillRect(TOAST_X + 3, top - 1, 4, 1);
  }
  ctx.globalAlpha = 1;
}

/** A glint that runs over something shiny, one corner after another. */
function drawShine(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, height, mode, reducedMotion, bread } = scene;
  if (!bread.shiny || mode === 'over' || reducedMotion) return;
  const turn = Math.floor(world.beat / 2);
  const age = world.beat - turn * 2;
  if (age > 0.7) return;
  const [dx, dy] = [[9, 1], [1, 3], [10, 7], [3, 0]][turn % 4];
  const x = TOAST_X + dx;
  const y = toastTop(world, height) + dy;
  const reach = age > 0.15 && age < 0.5 ? 2 : 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - reach, y, reach * 2 + 1, 1);
  ctx.fillRect(x, y - reach, 1, reach * 2 + 1);
}

/** Glints that come and go around the toast while fever lasts, a new set every sixteenth. */
function drawFeverSparkles(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, height, mode, reducedMotion } = scene;
  if (mode !== 'running' || reducedMotion || world.scene || !inFever(world)) return;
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
  // The jam it carries, under the meter.
  for (let jar = 0; jar < world.jars; jar += 1) {
    const x = 4 + jar * 6;
    ctx.fillStyle = '#0b0a12';
    ctx.fillRect(x - 1, 8, 6, 7);
    ctx.fillStyle = '#e6e9f5';
    ctx.fillRect(x, 9, 4, 1);
    ctx.fillStyle = JAMMED[0];
    ctx.fillRect(x, 11, 4, 3);
    ctx.fillStyle = JAMMED[1];
    ctx.fillRect(x, 11, 1, 2);
  }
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
  if (mode !== 'running' || world.scene) return;
  const section = Math.floor(world.beat / BEATS_PER_SECTION);
  let into = world.beat - section * BEATS_PER_SECTION;
  const kind = sectionKind(section);
  const warned = into - (BEATS_PER_SECTION - WARNING_BEATS);
  const coming = warned >= 0 && fightPart(section + 1) === 0 ? world.bossOrder[lap(section + 1)] : undefined;
  if (coming) into = warned;
  // Said once the band is back, over whatever section that is.
  const downAt = world.boss?.downAt ?? null;
  const gone = downAt === null ? Infinity : world.beat - comeback(downAt);
  const toasted = gone < BANNER_BEATS;
  const boss = world.boss?.boss.name ?? '';
  // The first lap past the last new boss says so.
  const opening = section === ENDLESS_SECTION;
  const part = fightPart(section);
  const raging = world.boss && downAt === null ? world.beat - world.boss.section * BEATS_PER_SECTION - FURIOUS_BEAT : -1;
  const furious = raging >= 0 && raging < BANNER_BEATS;
  const named = part === 0 ? (width < NARROW ? boss : `THE ${boss}`) : furious ? 'FURIOUS!' : '';
  const turf = kind === 'lair' ? `${world.bossOrder[lap(section)]?.name} TURF` : SECTION_LABELS[kind];
  const text = coming ? `${coming.name} AHEAD` : toasted ? `${boss} TOASTED!` : opening ? 'ENDLESS!' : kind === 'boss' ? (downAt === null ? named : '') : turf;
  if (toasted && !coming) into = gone;
  else if (furious) into = raging;
  // The warning stays up until the boss's own name takes its place.
  const stays = coming ? WARNING_BEATS : BANNER_BEATS;
  if (!text || into >= stays) return;
  // Blinks out over the last half beat, like the popups.
  if (into > stays - 0.5 && Math.floor(into * 8) % 2) return;
  const scale = coming ? 1 : toasted ? (width < NARROW ? 1 : 2) : kind === 'drop' || opening || kind === 'boss' ? 2 : 1;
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
  drawText(ctx, text, 0, 0, toasted && !coming ? '#ffe3a3' : coming || kind === 'lair' || kind === 'boss' ? BOSS_RED : kind === 'drop' || opening ? '#ffe3a3' : '#ece9ff');
  ctx.restore();
}

function drawEffects(ctx: CanvasRenderingContext2D, fx: RunnerFx) {
  for (const particle of fx.particles) {
    const x = Math.round(particle.x);
    const y = Math.round(particle.y);
    const alpha = Math.max(0, Math.min(1, particle.life / (particle.max * 0.5)));
    ctx.fillStyle = particle.color;
    if (particle.image) {
      ctx.globalAlpha = 1;
      const image = turns(particle.image)[Math.floor(particle.life * 5 + particle.max * 9) % 4];
      if (particle.life > 0.4 || Math.floor(particle.life * 20) % 2) drawOutlined(ctx, image, x - image.width / 2, y - image.height);
      continue;
    }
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

export function countText(beat: number, startBeat = 0) {
  if (beat < startBeat + FIRST_PRESS_BEAT) return resumeText(startBeat + FIRST_PRESS_BEAT - 1, beat);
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

/** A boss's face the size of a full stop: grey while it stands, gold once beaten. */
function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, beaten: boolean) {
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(x - 1, y, 9, 7);
  ctx.fillStyle = beaten ? FEVER : '#5d5a78';
  ctx.fillRect(x, y, 7, 7);
  ctx.fillStyle = beaten ? '#7a4a10' : BOSS_RED;
  ctx.fillRect(x + 1, y + 2, 2, 1);
  ctx.fillRect(x + 4, y + 2, 2, 1);
  ctx.fillStyle = beaten ? '#7a4a10' : '#0b0a12';
  ctx.fillRect(x + 1, y + 4, 5, 1);
}

/** Whether a beat is on the road rather than in a fight. */
function onRoad(beat: number) {
  return fightPart(Math.floor(beat / BEATS_PER_SECTION)) < 0;
}

/** Along the bottom edge, where a boss's health goes later: how far it still is to its door, and the furthest anyone got. */
function drawProgress(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height, mode, far } = scene;
  if ((mode !== 'running' && mode !== 'paused' && mode !== 'resuming') || world.scene || !onRoad(world.beat)) return;
  const round = lap(Math.floor(world.beat / BEATS_PER_SECTION));
  const from = roadStart(round);
  const to = fightStart(round);
  const left = 5;
  const top = height - 5;
  const length = width - left - 14;
  const at = (beat: number) => Math.round((length * (beat - from)) / (to - from));
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(left - 1, top - 1, length + 2, 4);
  ctx.fillStyle = METER_EMPTY;
  ctx.fillRect(left, top, length, 2);
  ctx.fillStyle = mix(theme.accent, '#ffffff', 0.2);
  ctx.fillRect(left, top, at(world.beat), 2);
  if (far > from && far < to) {
    ctx.fillStyle = '#0b0a12';
    ctx.fillRect(left + at(far) - 1, top - 2, 3, 5);
    ctx.fillStyle = FEVER;
    ctx.fillRect(left + at(far), top - 2, 1, 4);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(left + at(world.beat) - 1, top - 1, 2, 4);
  drawFace(ctx, left + length + 1, height - 8, false);
}

/** A line across the road at the furthest any run has got, behind everything that matters. */
function drawFurthest(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, height, mode, far } = scene;
  if (mode === 'idle' || far <= world.startBeat || !onRoad(far)) return;
  const x = Math.round(TOAST_CENTER + (far - world.beat) * PX_PER_BEAT);
  const text = 'BEST';
  if (x < -10 || x > width + 10) return;
  const ground = groundY(height);
  const top = Math.max(18, ground - 46);
  ctx.fillStyle = FEVER;
  ctx.globalAlpha = 0.7;
  for (let y = top + 8; y < ground; y += 3) ctx.fillRect(x, y, 1, 2);
  ctx.globalAlpha = 1;
  drawText(ctx, text, x - Math.floor(textWidth(text) / 2), top, FEVER);
}

/** Says so when a run goes past the furthest one so far. Not in a fight, which has enough going on. */
export function passedFurthest(fx: RunnerFx, world: RunnerWorld, height: number) {
  if (!onRoad(world.beat)) return;
  fx.popups.push({ text: 'FURTHEST YET!', x: TOAST_CENTER + 18, y: toastTop(world, height) - 17, life: POPUP_LIFE * 2, color: FEVER });
}

/** The way to the third boss, the ones met on it, and how far along it the toast got. */
function drawRoad(ctx: CanvasRenderingContext2D, world: RunnerWorld, left: number, top: number, length: number) {
  const at = (beat: number) => Math.round((length * beat) / (ENDLESS_SECTION * BEATS_PER_SECTION));
  const got = at(world.beat);
  const began = at(world.startBeat);
  ctx.fillStyle = METER_EMPTY;
  ctx.fillRect(left, top + 7, length, 1);
  // What an earlier run covered is there, only fainter.
  ctx.fillStyle = mix(METER_EMPTY, FEVER, 0.4);
  ctx.fillRect(left, top + 7, began, 1);
  ctx.fillStyle = FEVER;
  ctx.fillRect(left + began, top + 7, got - began, 1);
  for (let round = 0; round < ENDLESS_LAP; round += 1) {
    // Each one stands where its fight ends.
    const x = left + at((1 + ((round + 1) * (ENDLESS_SECTION - 1)) / ENDLESS_LAP) * BEATS_PER_SECTION) - 4;
    drawFace(ctx, x, top + 4, world.toasted.includes(round));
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
  const nearly = world.boss !== null && fighting(world) && desperate(world.boss);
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
  const text = mode === 'running' ? countText(beat, world.startBeat) : mode === 'resuming' ? resumeText(world.beat, beat) : null;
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
  const pulse = world.scene ? 0 : scene.mode === 'running' ? beatPulse(world.beat) : scene.mode === 'idle' ? beatPulse(world.beat) * 0.6 : 0;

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
    if (scene.mode !== 'idle') drawPosters(ctx, scene, time.theme);
  }
  if (room) {
    const indoors = roomTheme(world, room.section, time.theme);
    drawRoom(ctx, scene, room, pulse, indoors, () => {
      glow();
      drawBars(ctx, scene, indoors, pulse, fever);
    });
  }
  if (!world.scene) drawRush(ctx, scene, theme, pulse, fever);
  drawFog(ctx, scene);

  if (fx.shake > 0 && !reducedMotion) {
    const strength = Math.ceil(fx.shake * 8);
    ctx.translate(Math.round((Math.random() - 0.5) * strength), Math.round((Math.random() - 0.5) * strength));
  }
  // Behind the counter, so a beaten one drops out of sight past its edge.
  drawBoss(ctx, scene, pulse);
  drawFurthest(ctx, scene);
  drawCounter(ctx, scene, theme, pulse, fever);
  drawLeapShadow(ctx, scene);
  // Nothing on the counter while a boss goes: there is only one thing to look at.
  const events = world.scene ? [] : world.events;
  for (const event of events) {
    if (event.type === 'obstacle') drawMarker(ctx, scene, event);
    else if (event.type === 'overhead') drawStay(ctx, scene, event);
  }
  for (const event of events) {
    if (event.type === 'obstacle') drawObstacle(ctx, scene, event, pulse);
    else if (event.type === 'overhead') drawOverhead(ctx, scene, event, pulse);
    else drawNote(ctx, scene, event, pulse);
  }
  drawThrownJam(ctx, scene);
  drawGlide(ctx, scene);
  drawSpeedLines(ctx, scene);
  drawToast(ctx, scene);
  drawShine(ctx, scene);
  drawFeverSparkles(ctx, scene);
  drawEffects(ctx, fx);
  drawLetterbox(ctx, scene);
  drawBossBar(ctx, scene, theme);
  drawProgress(ctx, scene, theme);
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
