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
  beatAtTime,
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
  TWIST_NAMES,
  type RunnerCue,
  type RunnerEvent,
  type RunnerWorld,
  type SectionKind,
  type Twist,
} from './engine';
import type { ShotCall } from './audio';
import { beatPulse, cachedCanvas, bayer, drawBars, drawCity, drawRecord, drawStars, groundY, hash, put, skyCanvas } from './backdrop';
import { BOSSES, type Boss, type BossId, type BossLook, type BossPose } from './bosses';
import { breadSprite, burntBread, type Bread, type Mood } from './breads';
import { comingDown, drawFall, drawLetterbox, drawTumble, FLOP } from './finale';
import { drawDark, duskStart, lightsOut } from './lights';
import { drawDistrict, drawPosters, drawRoom, roomSpan, roomTheme } from './rooms';
import {
  BUTTER,
  COUNTER_NOTE,
  BURNERS,
  CROWNS,
  drawOutlined,
  drawSilhouette,
  drawSprite,
  drawText,
  embersOf,
  goldenTurns,
  isLong,
  isShot,
  JAM,
  LOOSE_TOAST,
  NOTE,
  OBSTACLE_SPRITES,
  RIMMED,
  SHOT_TURNS,
  SOOT,
  SPRING_HIGH,
  SPRING_LOW,
  SPRINGS,
  stretched,
  textWidth,
  TOAST_HEIGHT,
  TOAST_WIDTH,
  TOASTER_SLOTS,
  turns,
  TWIST_BADGES,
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
/** `top` is as high as it may rise, for one that has another over it. */
type Popup = { text: string; x: number; y: number; life: number; color: string; top?: number };

export type RunnerFx = {
  particles: Particle[];
  popups: Popup[];
  shake: number;
  flash: number;
  smoke: number;
  /** Seconds since the run ended. */
  over: number;
  /** Song time of the last jump off a spring. */
  sprungAt: number;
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
/** Anything that only ever helps. */
const MINT = '#9fe3c4';
const JAMMED = ['#b3245c', '#f0709c', '#7d1440'];
/** Screens at least this wide get the big bosses. */
const ROOMY = 200;
const BOSS_RED = '#ff6a4d';
const GILDED = [FEVER_PALE, '#ffe680', '#f6b61c'];
const CONFETTI = ['#ffe3a3', '#ff8fb0', '#9fe3c4', '#a29ce5', '#ffb35c', '#fff1d6'];
/** A run this good is something to grin about. */
const HAPPY_COMBO = 16;
const POPUP_LIFE = 0.75;
/** Popups stop rising here, clear of the fever meter. */
const POPUP_TOP = 11;
/** The results wait until the crash has been seen. */
const RESULTS_DELAY = 0.35;

export function createFx(): RunnerFx {
  return { particles: [], popups: [], shake: 0, flash: 0, smoke: 0, over: 0, sprungAt: -Infinity };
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

/** How far down from the top of a boss the feet of one riding on it are: on the slots, the lid, the hob. */
const SADDLE: Record<BossId, { small: number; big: number }> = {
  toaster: { small: 2, big: 3 },
  kettle: { small: 5, big: 11 },
  oven: { small: 3, big: 5 },
};

/** The one on the other's back: always the small one, or there would be no room over it. */
function riderSeat(world: RunnerWorld, width: number) {
  const { boss, partner } = world.boss!;
  const under = bossLook(world, width);
  const look = partner!.looks.small;
  const lift = under.height - SADDLE[boss.id][width < ROOMY ? 'small' : 'big'];
  return { look, left: bossLeft(world, width) + Math.round((under.width - look.width) / 2), lift };
}

/** How high a boss reaches, with whoever is on its back. */
function bossHeight(world: RunnerWorld, width: number) {
  if (!world.boss?.partner) return bossLook(world, width).height;
  const { look, lift } = riderSeat(world, width);
  return lift + look.height;
}

/** The middle of one of them, for what is thrown back at it. */
function bossMiddle(world: RunnerWorld, width: number, id: BossId) {
  if (world.boss?.partner?.id === id) {
    const { look, left, lift } = riderSeat(world, width);
    return { x: left + look.width * 0.45, lift: lift + look.height * 0.5 };
  }
  const look = bossLook(world, width);
  return { x: bossLeft(world, width) + look.width * 0.4, lift: look.height * 0.5 };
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
        // One after another off a spring: only the last one is still worth reading. Up there it goes to the side of the toast.
        fx.popups = fx.popups.filter((popup) => !popup.text.startsWith('+'));
        const high = y < POPUP_TOP + 16;
        fx.popups.push({ text: jam ? 'JAM!' : `+${cue.points}`, x: high ? x + 25 : x, y: y - (high ? 3 : 11), life: POPUP_LIFE, color: jam ? '#f0709c' : '#ece9ff' });
        // Caught while the boss is winded, it goes straight back at it.
        if (fighting(world) && !jam) strike(fx, x, y, bossLeft(world, width) + 10, feet - bossLook(world, width).height * 0.5);
        break;
      }
      case 'butter': {
        const y = toastTop(world, height) - 9;
        fx.popups.push({ text: 'BUTTERED!', x: TOAST_CENTER + 8, y: Math.max(y, POPUP_TOP + 12), life: POPUP_LIFE * 2, color: '#fff2a8', top: POPUP_TOP + 9 });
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
        const { width: wide } = bossLook(world, width);
        burst(fx, bossLeft(world, width) + wide / 2, feet - bossHeight(world, width), 26, [BOSS_RED, '#ffb35c', '#fff1d6'], 80, 34, 60, 0.9, true);
        fx.shake = Math.max(fx.shake, 0.5);
        fx.flash = Math.max(fx.flash, 0.14);
        break;
      }
      case 'dodge': {
        const y = toastTop(world, height) - 9;
        // Two shots close together make one of it.
        fx.popups = fx.popups.filter((popup) => popup.text !== 'NICE');
        fx.popups.push({ text: 'NICE', x: TOAST_CENTER, y, life: POPUP_LIFE, color: '#9fe3c4' });
        burst(fx, TOAST_CENTER + 2, feet - 15, 6, ['#9fe3c4', '#ece9ff'], 36, 6, 40, 0.4);
        break;
      }
      case 'spring': {
        fx.sprungAt = world.songTime;
        burst(fx, TOAST_CENTER, feet - 5, cue.grade === 'perfect' ? 18 : 12, [MINT, '#ece9ff', '#5fc49a'], 60, 30, 130, 0.55, true);
        // Low down, as the toast is already on its way out of the top of the picture.
        fx.popups.push({ text: 'BOING!', x: TOAST_CENTER + 24, y: feet - 20, life: POPUP_LIFE * 1.3, color: MINT });
        break;
      }
      case 'reflect': {
        const y = toastTop(world, height) - 9;
        // A line under the PERFECT it comes with, and to the side of it.
        fx.popups.push({ text: 'RETURNED!', x: TOAST_CENTER + 34, y: Math.max(y, POPUP_TOP) + 9, life: POPUP_LIFE * 1.5, color: '#ffe680', top: POPUP_TOP + 9 });
        burst(fx, TOAST_CENTER - 2, feet - RETURN_LIFT, 20, GILDED, 84, 12, 60, 0.45, true);
        break;
      }
      case 'smash': {
        const { x, lift } = bossMiddle(world, width, cue.to);
        burst(fx, x, feet - lift, 26, [...GILDED, '#ffffff'], 96, 18, 140, 0.6, true);
        burst(fx, x, feet - lift, 8, [BOSS_RED, '#8a8799'], 60, 34, 220, 0.8);
        fx.shake = Math.max(fx.shake, 0.24);
        break;
      }
      case 'fever': {
        if (!cue.on) break;
        const y = toastTop(world, height) - 17;
        // Beside the toast, as the hit that set it off has its own popup overhead. On a low screen
        // that is under a RETURNED! or the points of a note, which may well be there too.
        const top = height < CROWDED_SCREEN ? POPUP_TOP + 18 : POPUP_TOP;
        fx.popups.push({ text: 'FEVER!', x: TOAST_CENTER + 34, y: Math.max(top, y), life: POPUP_LIFE * 1.6, color: FEVER, top });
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
        // Under the names of the next lap's twists, which take up most of a narrow screen.
        const top = width < NARROW ? 33 : POPUP_TOP;
        fx.popups.push({ text: `+${cue.points}`, x, y: Math.max(top, feet - tall - 20), life: POPUP_LIFE * 2, color: FEVER, top });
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
    popup.y = Math.max(popup.top ?? POPUP_TOP, popup.y - 14 * dt);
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
  fx.sprungAt = -Infinity;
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

/** Whether it comes from the boss on the other one's back. */
function fromRider({ boss }: RunnerWorld, { from }: RunnerEvent) {
  return Boolean(boss?.partner) && boss?.partner?.id === from;
}

/** Who sends a shot. */
function senderOf(world: RunnerWorld, event: RunnerEvent) {
  if (world.boss) return fromRider(world, event) ? world.boss.partner! : world.boss.boss;
  return world.bossOrder[lap(Math.floor(event.pressBeat / BEATS_PER_SECTION))];
}

/** Where a boss's shots leave it. What runs along the counter always comes out at the bottom. */
function muzzle(world: RunnerWorld, width: number, event: RunnerEvent) {
  if (fromRider(world, event) && isShot(event.kind)) {
    const { look, left, lift } = riderSeat(world, width);
    return { x: left + look.muzzle.x, lift: lift + look.muzzle.lift };
  }
  const look = bossLook(world, width);
  return { x: bossLeft(world, width) + look.muzzle.x, lift: look.muzzle.lift };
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
function isSent(world: RunnerWorld, event: RunnerEvent) {
  return isShot(event.kind) || event.kind === 'flood' || (event.kind !== null && event.kind === senderOf(world, event)?.long);
}

/** The beat a shot leaves the boss on, so it can be heard leaving. The same way ahead for all but the long ones. */
function callBeat(world: RunnerWorld, event: RunnerEvent, width: number) {
  // Settled once: turning the phone mid-fight must not send the same shot twice, or never.
  if (event.sentBeat !== undefined) return event.sentBeat;
  // One that falls from the ceiling comes down when it comes down, however wide the screen is.
  if (event.way === 'rain') return dropBeat(event);
  const away = fromLair(event);
  const way = (away ? width : muzzle(world, width, event).x) - TOAST_CENTER;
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
  if (world.boss && world.boss.downAt !== null) return [];
  return world.events.flatMap((event) => {
    if (event.resolved || !isSent(world, event) || (!world.boss && !fromLair(event))) return [];
    const beat = callBeat(world, event, width);
    const step = event.volley?.index;
    const from = senderOf(world, event)?.id;
    const later = (calls: ShotCall[]) => calls.filter((call) => call.beat >= world.beat).map((call) => ({ ...call, from }));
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
  const lift = Math.min(groundY(height) - 12, bossHeight(world, width) + 6) - Math.abs(spread) * 3 + bob;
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
    const mouth = muzzle(world, width, event);
    if (popped < 1) return { x: mouth.x, lift: mouth.lift + popped * top };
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
  const mouth = muzzle(world, width, event);
  const slot = loaded ? loaded.x : event.kind === 'wave' ? bossLeft(world, width) + 4 : mouth.x;
  // It leaves on the beat and only then falls in with the counter: early, it hangs over the mouth
  // for a moment, late, it hurries.
  const early = Math.max(0, across - slot) / (PX_PER_BEAT * event.speed);
  const x = early > 0 ? slot : slot + (across - slot) * Math.min(1, age / CATCH_UP);
  if (event.kind === 'wave') return { x, lift: 0 };
  const way = Math.max(0, Math.min(1, (slot - x) / ((slot - TOAST_CENTER) * 0.5)));
  if (loaded) return { x, lift: lane + (loaded.lift - lane) * (1 - way * way) };
  // The longer the wait, the higher it is tossed, so it is in plain sight all the while.
  const hop = early > 0 ? Math.min(14, 6 * Math.max(1, 1.6 * (age + early))) * Math.sin((Math.PI * age) / (age + early)) : 0;
  // From up on the other one's back there is less room over it.
  const from = mouth.lift + Math.min(hop, Math.max(0, groundY(scene.height) - 13 - mouth.lift));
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

/** A soft ball of gold light, dithered. */
function glowBall(radius: number) {
  const size = radius * 2 + 1;
  return cachedCanvas(`glow:${radius}`, size, size, (image) => {
    const gold = rgbOf(FEVER);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const near = 1 - Math.hypot(x - radius, y - radius) / radius;
        if (near > 0 && near * 1.2 > bayer(x, y)) put(image, x, y, gold);
      }
    }
  });
}

function twinkle(ctx: CanvasRenderingContext2D, x: number, y: number, reach: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x - reach, y, reach * 2 + 1, 1);
  ctx.fillRect(x, y - reach, 1, reach * 2 + 1);
}

/** The light round something golden, and the shimmer it leaves behind once it is moving. */
function drawGilding(ctx: CanvasRenderingContext2D, scene: RunnerScene, x: number, y: number, moving: boolean, seed: number) {
  const { world, reducedMotion } = scene;
  const ball = glowBall(reducedMotion ? 10 : 9 + Math.round(beatPulse(world.beat * 2) * 3));
  ctx.globalAlpha = 0.5;
  ctx.drawImage(ball, Math.round(x - ball.width / 2), Math.round(y - ball.height / 2));
  ctx.globalAlpha = 1;
  if (reducedMotion) return;
  if (moving) {
    for (let index = 0; index < 14; index += 1) {
      const drift = (world.songTime * 2.6 + index / 14) % 1;
      const size = drift < 0.35 ? 2 : 1;
      ctx.globalAlpha = 1 - drift;
      ctx.fillStyle = GILDED[index % 3];
      ctx.fillRect(Math.round(x + 4 + drift * 26), Math.round(y - 4 + hash(index + seed) * 8 + Math.sin(drift * 6 + index) * 1.5), size, size);
    }
    ctx.globalAlpha = 1;
  }
  // Glints on its rim, somewhere else every sixteenth.
  const quarter = world.beat * 4;
  const turn = Math.floor(quarter);
  for (let index = 0; index < 2; index += 1) {
    const angle = hash(turn * 7 + index * 3 + seed) * Math.PI * 2;
    twinkle(ctx, Math.round(x + Math.cos(angle) * 6), Math.round(y + Math.sin(angle) * 6), quarter - turn < 0.5 ? 2 : 1, '#ffffff');
  }
}

/** How high off the counter a golden shot is met, on its way back. */
const RETURN_LIFT = 7;

/** Golden shots going home. */
function drawReturns(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, height, reducedMotion } = scene;
  if (!world.boss || world.boss.downAt !== null) return;
  for (const { kind, to, from, until } of world.boss.returns) {
    if (world.beat < from || world.beat > until || !isShot(kind)) continue;
    const target = bossMiddle(world, width, to);
    const way = (world.beat - from) / (until - from);
    const at = (along: number) => ({
      x: TOAST_CENTER + (target.x - TOAST_CENTER) * along,
      y: groundY(height) - (RETURN_LIFT + (target.lift - RETURN_LIFT) * along + 12 * Math.sin(Math.PI * along)),
    });
    const ball = glowBall(9);
    // A streak of light behind it: it goes back a good deal faster than it came.
    for (let ghost = reducedMotion ? 0 : 9; ghost > 0; ghost -= 1) {
      const { x, y } = at(Math.max(0, way - ghost * 0.035));
      const size = Math.max(1, 6 - Math.floor(ghost * 0.6));
      ctx.globalAlpha = 0.75 - ghost * 0.07;
      ctx.fillStyle = GILDED[Math.min(2, Math.floor(ghost / 3))];
      ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    }
    const { x, y } = at(way);
    ctx.globalAlpha = 0.7;
    ctx.drawImage(ball, Math.round(x - ball.width / 2), Math.round(y - ball.height / 2));
    ctx.globalAlpha = 1;
    const faces = goldenTurns(kind);
    const image = faces[(reducedMotion ? 0 : Math.floor(way * 8)) % faces.length];
    drawOutlined(ctx, image, x - image.width / 2, y - image.height / 2);
  }
}

function drawShot(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, kind: ShotKind) {
  const flight = shotFlight(scene, event);
  if (!flight) return;
  const { world, height, reducedMotion } = scene;
  const turn = reducedMotion ? 0 : (Math.floor(world.beat * 4) + event.id) % 4;
  const secret = shown(world, event) <= 0;
  const golden = Boolean(event.golden) && !secret;
  const image = secret ? SOOT : (golden ? goldenTurns(kind) : SHOT_TURNS[kind])[turn % SHOT_TURNS[kind].length];
  const left = Math.round(flight.x - image.width / 2);
  const top = groundY(height) - image.height - Math.round(flight.lift);
  const high = event.type === 'overhead';
  ctx.fillStyle = SHADOW;
  ctx.fillRect(left + 1, groundY(height), image.width - 2, 1);
  if (golden) drawGilding(ctx, scene, left + image.width / 2, top + image.height / 2, world.beat > callBeat(world, event, scene.width) || fromLair(event), event.id);
  else if (!reducedMotion && !event.resolved) {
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

/**
 * Two bosses reach the top of the lowest screens, along with whatever they hold up over their heads.
 * The signs of the lap's twists make way for that, once the names have been up there.
 */
function crowded({ world, height }: RunnerScene) {
  return height < CROWDED_SCREEN && fighting(world) && world.boss?.partner != null && world.beat >= world.boss.section * BEATS_PER_SECTION + BANNER_BEATS;
}

/** Where the signs of the lap's twists end on the right: in the corner, or beside the fever meter. */
function badgesRight(scene: RunnerScene) {
  return crowded(scene) ? METER_RIGHT + 1 + scene.world.twists.length * BADGE_STEP : scene.width - 3;
}

/** How much of the corner they take. */
function badgesWidth(scene: RunnerScene) {
  const { twists, scene: ending } = scene.world;
  return twists.length && !ending && !crowded(scene) ? twists.length * BADGE_STEP + 3 : 0;
}

/** A burner over the oven's head for one of the shots to come, with what to do about it underneath. */
function drawSign(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent, center: number, top: number) {
  const { world, width, reducedMotion } = scene;
  const { index, count } = event.volley!;
  const high = event.type === 'overhead';
  const image = high ? BURNERS.cold : BURNERS.hot;
  const step = 10;
  const row = (count - 1) * step;
  const age = world.beat - signBeat(event);
  const y = Math.max(1, top - image.height - 8) - (age < 0.2 && !reducedMotion ? 2 : 0);
  // Two bosses high there is no room under the twists in the corner, so they go beside them.
  const middle = Math.min(center, width - 7 - row / 2 - (y < BADGE_STEP + 3 ? badgesWidth(scene) : 0));
  const x = Math.round(middle - row / 2 + index * step - 3);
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
  // In the dark a shadow is nothing to go by, so there it burns.
  ctx.fillStyle = lightsOut(scene) > 0 ? BOSS_RED : '#0b0a12';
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

/** What a boss has on its mind: how long until its next shot leaves, and since the last one did, in beats. */
type Temper = {
  wait: number;
  since: number;
  slam: number;
  leap: number;
  /** The next one is a shot it throws by hand, rather than a volley or a slam. */
  lobbed: boolean;
  golden: boolean;
  loading: boolean;
  boiling: boolean;
  signs: RunnerEvent[];
};

function temperOf({ world, width }: RunnerScene, who: Boss): Temper {
  const temper: Temper = { wait: Infinity, since: Infinity, slam: Infinity, leap: LEAP_BEATS, lobbed: false, golden: false, loading: false, boiling: false, signs: [] };
  for (const event of world.events) {
    if (!isSent(world, event) || fromLair(event) || senderOf(world, event) !== who) continue;
    // A slice of the rain has left it as soon as it goes up.
    const sent = event.way === 'rain' ? popBeat(event) : callBeat(world, event, width);
    const ahead = sent - world.beat;
    if (event.way === 'leap') temper.leap = BIG_LEAP_BEATS;
    if (event.way === 'dark' && signLit(event, sent, world.beat)) temper.signs.push(event);
    if (event.kind === 'flood' && ahead > 0 && world.beat >= (whistleBeats(event, sent)[0] ?? Infinity)) temper.boiling = true;
    if (ahead > 0 && event.volley && !event.way && event.kind !== 'flood' && world.beat >= loadBeat(sent, event)) temper.loading = true;
    if (ahead > 0 && ahead < temper.wait) {
      temper.wait = ahead;
      temper.lobbed = !event.volley && event.kind !== 'wave';
      temper.golden = Boolean(event.golden);
    }
    if (ahead > 0 && event.kind === 'wave') temper.slam = Math.min(temper.slam, ahead);
    if (ahead <= 0) temper.since = Math.min(temper.since, -ahead);
  }
  return temper;
}

/** Whether it is doing something about a shot, or just has. */
function busy({ wait, since, loading, boiling, signs }: Temper) {
  return loading || boiling || signs.length > 0 || wait <= 1 || since <= RECOIL;
}

type Act = { pose: BossPose; x: number; y: number; heat: number };

/** How it moves to all that. `height` is what a slam has to stay under. */
function actOf(scene: RunnerScene, who: Boss, temper: Temper, winded: boolean, height: number): Act {
  const { world, reducedMotion } = scene;
  const boss = world.boss!;
  const { wait, since, slam, leap, boiling } = temper;
  const into = world.beat - boss.section * BEATS_PER_SECTION;
  const heat = wait <= 1 ? 1 - wait : 0;
  const act: Act = { pose: {}, x: 0, y: 0, heat };
  if (into < BOSS_LANDS || reducedMotion) return act;
  const { pose } = act;
  const ground = groundY(scene.height);
  const beat = world.beat - Math.floor(world.beat);
  if (into >= FURIOUS_BEAT && into < FURIOUS_BEAT + 2) {
    pose.bite = true;
    act.x += Math.floor(world.beat * 12) % 2 ? 1 : -1;
    act.y -= Math.round(4 * Math.abs(Math.sin((into - FURIOUS_BEAT) * Math.PI)));
  } else if (leap === BIG_LEAP_BEATS && slam < leap) {
    // Clean off the top of the screen. Only its shadow says where it is.
    const up = 1 - slam / leap;
    pose.tuck = up < 0.12;
    pose.bite = !pose.tuck;
    const rise = Math.max(0, Math.min(1, (up - 0.12) / 0.26));
    const fall = Math.max(0, (up - 0.88) / 0.12);
    act.y -= Math.round((1 - (1 - rise) ** 2) * (1 - fall ** 2) * (ground + 6));
  } else if (boiling) {
    // About to go over, and shaking with it.
    pose.bite = Math.floor(world.beat * 2) % 2 === 0;
    act.x += Math.floor(world.beat * 12) % 2 ? 1 : -1;
    act.y -= Math.floor(world.beat * 6) % 2;
  } else if (slam < LEAP_BEATS) {
    // Up, over the beat, and down on it.
    const up = 1 - slam / LEAP_BEATS;
    pose.tuck = up < 0.15;
    pose.bite = up > 0.6;
    act.y -= Math.round(Math.sin(Math.PI * up ** 0.8) * Math.min(26, ground - height));
  } else if (winded) {
    // Bent double and panting, eyes shut.
    pose.tuck = true;
    pose.blink = true;
    pose.bite = beat < 0.5;
    act.y += beat < 0.5 ? 1 : 0;
  } else if (since < RECOIL) {
    // The shot kicks it back.
    pose.bite = true;
    act.x += Math.round(4 * (1 - since / RECOIL) ** 2);
  } else if (hurting(world) || into > BOSS_LEAVES) {
    // Nothing is funnier than burnt toast.
    pose.bite = beat % 0.5 < 0.25;
    act.y -= pose.bite ? 2 : 0;
  } else if (into < BOSS_LANDS + 1) {
    // A roar to start with.
    pose.tuck = into < BOSS_LANDS + 0.2;
    pose.bite = !pose.tuck;
  } else if (heat > 0) {
    pose.tuck = heat > 0.4;
    // Trembling with it by the end.
    if (heat > 0.6) act.x += Math.floor(world.beat * 12) % 2;
  } else {
    // Nothing to throw for a while: it hops from side to side and keeps an eye on the toast.
    act.y -= Math.round((who === boss.partner ? 2 : 3) * Math.sin(Math.PI * Math.min(1, beat / 0.6)));
    act.x += Math.floor(world.beat) % 2 ? 1 : -1;
    pose.blink = Math.floor(world.beat) % 4 === 3 && beat > 0.6;
  }
  // The toaster's lever goes down to load and springs up to fire. The others cannot keep a lid on it.
  if (who.id === 'toaster') pose.trick = heat > 0.15;
  else if (boiling) pose.trick = Math.floor(world.beat * 8) % 2 === 0;
  else pose.trick = since < RECOIL || (heat > 0.3 ? Math.floor(world.beat * 8) % 2 === 0 : beat < 0.3);
  return act;
}

/** Paints now, and again over the dark when the lights are out. */
type Shine = (paint: () => void) => void;

/** One boss in one place, with everything about it that lights up, steams or flashes. `foot` is what it stands on. */
function drawBody(ctx: CanvasRenderingContext2D, scene: RunnerScene, who: Boss, look: BossLook, { pose, heat }: Act, temper: Temper, hot: boolean, left: number, foot: number, rest: number, pulse: number, shine: Shine) {
  const { world, reducedMotion } = scene;
  const boss = world.boss!;
  const { muzzle: mouth } = look;
  const { since, lobbed, golden, boiling } = temper;
  const landed = world.beat - boss.section * BEATS_PER_SECTION >= BOSS_LANDS;
  const image = look.pose(pose, hot);
  const top = foot - image.height;
  // The toaster's slice rises in the slot on the beat before it goes.
  if (who.id === 'toaster' && heat > 0 && lobbed) {
    const rise = () => drawOutlined(ctx, (golden ? goldenTurns('slice') : SHOT_TURNS.slice)[0], left + mouth.x - 4, top + 3 - Math.round(heat * 7));
    if (golden) shine(rise);
    else rise();
  }
  drawOutlined(ctx, image, left, top);
  const glowTop = look.glowFromFeet ? foot - look.height : top;
  shine(() => {
    drawSprite(ctx, embersOf(look.pose(pose, false)), left, top);
    ctx.fillStyle = '#fff1d6';
    ctx.globalAlpha = Math.min(1, heat * 0.7 + pulse * 0.25);
    for (const [x, y, w, h] of look.glow) ctx.fillRect(left + x, glowTop + y, w, h);
    ctx.globalAlpha = 1;
  });
  if (golden && heat > 0 && !reducedMotion) {
    // What is coming shines out of it before it is thrown.
    shine(() => {
      const ball = glowBall(4 + Math.round(heat * 6));
      ctx.globalAlpha = 0.8;
      ctx.drawImage(ball, Math.round(left + mouth.x - ball.width / 2), Math.round(rest - mouth.lift - ball.height / 2));
      ctx.globalAlpha = 1;
      if (heat > 0.4) twinkle(ctx, left + mouth.x, rest - mouth.lift, Math.floor(world.beat * 8) % 2 ? 4 : 2, '#ffffff');
    });
  }
  if (boiling && !reducedMotion) {
    // Steam out of the spout, more of it with every whistle.
    shine(() => {
      for (let puff = 0; puff < 12; puff += 1) {
        const rise = (world.songTime * 2.4 + puff / 12) % 1;
        const size = rise < 0.5 ? 3 : 2;
        ctx.globalAlpha = (1 - rise) * 0.8;
        ctx.fillStyle = puff % 2 ? '#ffffff' : '#cfe3e6';
        ctx.fillRect(left + mouth.x - Math.round(rise * 16 + hash(puff) * 4), rest - mouth.lift - Math.round(rise * 14 - hash(puff + 9) * 5), size, size);
      }
      ctx.globalAlpha = 1;
    });
  }
  if (landed && since < 0.22 && !reducedMotion) {
    // The flash at the mouth as it fires.
    shine(() => {
      const x = left + mouth.x;
      const y = rest - mouth.lift;
      twinkle(ctx, x, y, since < 0.1 ? 5 : 3, who.id === 'kettle' ? '#ffffff' : '#ffd84d');
      ctx.fillStyle = '#fff1d6';
      ctx.fillRect(x - 2, y - 2, 5, 5);
    });
  }
  if (world.songTime - boss.hitAt < 0.12) {
    ctx.globalAlpha = 0.55;
    drawSilhouette(ctx, image, left, top, '#ffffff');
    ctx.globalAlpha = 1;
  }
  return top;
}

// Where an old hand has split, from its top left corner as a share of its size: runs of pixels, down and across.
const CRACKS = ['1,1 2,2 2,3 3,4 4,4 5,5', '4,0 3,1 3,2 2,3 1,3 1,4 0,5', '0,0 1,1 2,1 3,2 3,3']
  .map((run) => run.split(' ').map((spot) => spot.split(',').map(Number)));
const CRACK_SPOTS = [[0.1, 0.62], [0.72, 0.34], [0.46, 0.24]];

/** The endless ones show how often they have been round: embers first, then cracks, then a crown with more and more in it. */
function drawAge(ctx: CanvasRenderingContext2D, scene: RunnerScene, look: BossLook, left: number, top: number, crest: { x: number; y: number }) {
  const { world, reducedMotion } = scene;
  const rank = world.boss!.lap - ENDLESS_LAP;
  if (rank >= 2) {
    for (const [index, crack] of CRACKS.slice(0, rank - 1).entries()) {
      const x = left + Math.round(look.width * CRACK_SPOTS[index][0]);
      const y = top + Math.round(look.height * CRACK_SPOTS[index][1]);
      for (const [dx, dy] of crack) {
        ctx.fillStyle = '#2a160a';
        ctx.fillRect(x + dx - 1, y + dy, 3, 1);
      }
      ctx.fillStyle = reducedMotion || beatPulse(world.beat) > 0.4 ? '#ffe680' : '#ff9445';
      for (const [dx, dy] of crack) ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
  if (rank >= 1 && !reducedMotion) {
    for (let ember = 0; ember < Math.min(14, 4 + rank * 2); ember += 1) {
      const rise = (world.songTime * (0.5 + hash(ember + 11) * 0.4) + hash(ember)) % 1;
      ctx.globalAlpha = 1 - rise;
      ctx.fillStyle = rise < 0.4 ? '#ffd84d' : '#ff7a3d';
      ctx.fillRect(left + Math.round(hash(ember + 60) * look.width + Math.sin(rise * 5 + ember) * 3), Math.round(top + look.height * 0.5 - rise * (look.height * 0.5 + 14)), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  if (rank >= 3) {
    const crown = CROWNS[Math.min(CROWNS.length - 1, rank - 3)];
    drawOutlined(ctx, crown, crest.x - crown.width / 2, crest.y - crown.height + 1);
  }
}

/** The boss: drops in, plays to the beat, winds up and fires, and goes over the edge once beaten. With another on its back, by turns. */
function drawBoss(ctx: CanvasRenderingContext2D, scene: RunnerScene, pulse: number, shine: Shine) {
  const { world, width, height, reducedMotion } = scene;
  const boss = world.boss;
  if (!boss) return;
  const { furious, partner } = boss;
  const ground = groundY(height);
  const into = world.beat - boss.section * BEATS_PER_SECTION;
  const look = bossLook(world, width);
  const home = bossLeft(world, width);
  const seat = partner && riderSeat(world, width);
  if (boss.downAt !== null) {
    drawFall(ctx, scene, look, home);
    if (seat) drawTumble(ctx, scene, seat.look, seat.left, ground - seat.lift);
    return;
  }

  const landed = into >= BOSS_LANDS;
  const leaving = into > BOSS_LEAVES;
  const roaring = into >= FURIOUS_BEAT && into < FURIOUS_BEAT + 2;
  const temper = temperOf(scene, boss.boss);
  const riding = partner && temperOf(scene, partner);
  const winded = landed && !leaving && breather(into) && !roaring && !busy(temper) && !(riding && busy(riding));
  const stack = bossHeight(world, width);

  let shiftX = 0;
  let shiftY = 0;
  if (!landed) shiftY = -Math.round((1 - (into / BOSS_LANDS) ** 2) * (ground + 4 + stack - look.height));
  if (leaving) shiftX = Math.round((into - BOSS_LEAVES) ** 2 * 14);
  if (landed && !reducedMotion) {
    if (world.songTime - boss.hitAt < 0.12) shiftX += 2;
    if (desperate(boss) && Math.floor(world.beat * 8) % 4 === 0) shiftX += 1;
  }
  const act = actOf(scene, boss.boss, temper, winded, stack);
  const top = ground + shiftY + act.y - look.pose(act.pose, false).height;
  const left = home + shiftX + act.x;
  // Of two, the one whose turn it is runs hot and the other keeps its own colours.
  const turn = partner && riding ? turnOf(temper, riding) : 0;
  const crest = { x: left + look.width / 2, y: top };

  if (landed && desperate(boss) && !reducedMotion) {
    // On its last legs, and smoking.
    const rim = ground + shiftY + act.y - stack;
    for (let puff = 0; puff < 6; puff += 1) {
      const rise = (world.songTime * 0.9 + puff / 6) % 1;
      ctx.globalAlpha = (1 - rise) * 0.7;
      ctx.fillStyle = puff % 2 ? '#8a8799' : '#5d5a70';
      const size = rise < 0.5 ? 3 : 2;
      ctx.fillRect(left + Math.round(look.width * (0.28 + hash(puff + 3) * 0.44) + rise * 5), rim - Math.round(rise * 18), size, size);
    }
    ctx.globalAlpha = 1;
  }
  drawBody(ctx, scene, boss.boss, look, act, temper, furious && turn <= 0, left, ground + shiftY + act.y, ground, pulse, shine);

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
  if (partner && riding && seat) {
    const ride = actOf(scene, partner, riding, winded, stack);
    // Its feet go where the back under it goes, whatever that is up to.
    const under = top + (look.height - seat.lift);
    const x = seat.left + shiftX + Math.round(act.x / 2) + ride.x;
    crest.y = drawBody(ctx, scene, partner, seat.look, ride, riding, furious && turn >= 0, x, under + Math.min(0, ride.y), ground - seat.lift, pulse, shine);
    crest.x = x + seat.look.width / 2;
  }
  if (boss.lap > ENDLESS_LAP) drawAge(ctx, scene, look, left, top, crest);
  for (const event of [...temper.signs, ...(riding?.signs ?? [])]) shine(() => drawSign(ctx, scene, event, home + look.width / 2, ground - stack));
  if (winded && !reducedMotion) {
    // Seeing stars.
    for (let star = 0; star < 3; star += 1) {
      const angle = world.beat * 2.2 + (star * Math.PI * 2) / 3;
      const x = Math.round(crest.x + Math.cos(angle) * look.width * 0.32);
      const y = Math.round(crest.y - 4 + Math.sin(angle) * 2);
      ctx.fillStyle = Math.sin(angle) > 0 ? FEVER : '#a8873a';
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
}

/** Whose turn it is: below 0 the one underneath, above 0 the one on top, 0 for both or neither. */
function turnOf(under: Temper, over: Temper) {
  const soon = Math.min(under.wait, over.wait);
  // Whoever has just fired is still at it.
  if (under.since <= RECOIL && over.since > RECOIL) return -1;
  if (over.since <= RECOIL && under.since > RECOIL) return 1;
  if (busy(under) !== busy(over)) return busy(under) ? -1 : 1;
  if (soon > TURN_BEATS) return 0;
  return under.wait < over.wait ? -1 : 1;
}
/** Beats ahead of a shot from which it is clear which of two is going to throw it. */
const TURN_BEATS = 3;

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

/** Both their names when there are two of them, tighter where there is little room. */
function bossName({ boss, partner }: { boss: Boss; partner: Boss | null }, width: number) {
  return partner ? [boss.name, partner.name].join(width < NARROW ? '+' : ' + ') : boss.name;
}

/** What the boss has left, along the bottom of the screen with its name, the way big fights do it. */
function drawBossBar(ctx: CanvasRenderingContext2D, scene: RunnerScene, theme: Theme) {
  const { world, width, height, mode, reducedMotion } = scene;
  const boss = world.boss;
  if (!boss || boss.downAt !== null || (mode !== 'running' && mode !== 'paused' && mode !== 'resuming')) return;
  const into = world.beat - boss.section * BEATS_PER_SECTION;
  if (into < BOSS_LANDS || into > BOSS_LEAVES) return;
  const name = bossName(boss, width);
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
  const kind = event.type === 'spring' ? MINT : event.golden ? FEVER : null;
  ctx.fillStyle = near ? '#ece9ff' : kind ?? MARKER;
  if (kind) {
    // A wider arrow for the ones it pays to be exact about.
    ctx.fillRect(x - 2, ground + 1, 5, 1);
    if (near) ctx.fillStyle = '#ffffff';
  }
  ctx.globalAlpha = near || kind ? 1 : 0.6;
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

/** From the one on top it comes down on the counter first. */
function drawPour(ctx: CanvasRenderingContext2D, scene: RunnerScene, { kind }: RunnerEvent, x: number, out: number) {
  const { world, width, height, reducedMotion } = scene;
  const { look, left, lift } = riderSeat(world, width);
  const mouth = { x: left + look.muzzle.x, y: groundY(height) - lift - look.muzzle.lift };
  const tall = Math.round((groundY(height) - mouth.y) * out);
  const colors = kind === 'fire' ? ['#ff9445', '#ffd84d'] : ['#dfeef0', '#ffffff'];
  for (let y = 0; y < tall; y += 1) {
    // Bends over to where the rest of it starts.
    const reach = Math.round((x - mouth.x) * Math.min(1, (y / 14) ** 2)) - 4;
    const flow = reducedMotion ? 0 : Math.floor(world.songTime * 30);
    ctx.fillStyle = colors[Math.floor((y - flow) / 2) & 1];
    ctx.fillRect(mouth.x + reach + ((y - flow) & 2 ? 1 : 0), mouth.y + y, 3, 1);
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
    const mouth = muzzle(world, width, event).x + 3;
    end = Math.min(end, mouth);
    // Close by, the first of it licks out of the boss as it is called and waits for the counter to catch up.
    const out = Math.min(1, (world.beat - callBeat(world, event, width)) / 0.5);
    if (out > 0 && !fromLair(event)) left = Math.min(left, mouth - Math.round(12 * out));
    if (out > 0 && end >= mouth && fromRider(world, event) && !fromLair(event)) drawPour(ctx, scene, event, mouth - 3, out);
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

/** The pad on its coil: wound down until it is jumped off, then up and trembling. */
function drawSpring(ctx: CanvasRenderingContext2D, scene: RunnerScene, event: RunnerEvent) {
  const { world, fx, height, reducedMotion } = scene;
  const x = Math.round(TOAST_CENTER + eventOffset(world, event));
  const ground = groundY(height);
  // It is the one just jumped off if it was close by at the time.
  const age = world.songTime - fx.sprungAt;
  const sprung = age >= 0 && Math.abs(event.pressBeat - beatAtTime(fx.sprungAt)) < 0.6;
  const gone = !sprung && event.pressBeat < world.beat - 0.3;
  const wobble = reducedMotion ? 0 : Math.cos(age * 42) * Math.exp(-age * 7) * 5;
  const tall = sprung ? Math.min(SPRING_HIGH, SPRING_HIGH - 4 - wobble) : SPRING_LOW;
  const image = SPRINGS[Math.max(0, Math.round(tall) - SPRING_LOW)];
  ctx.fillStyle = SHADOW;
  ctx.fillRect(x - image.width / 2, ground, image.width, 1);
  ctx.globalAlpha = gone ? 0.5 : 1;
  drawOutlined(ctx, image, x - image.width / 2, ground - image.height);
  ctx.globalAlpha = 1;
  if (sprung || gone) return;
  // Arrows going up over it, so there is no doubt which way it sends whoever jumps.
  for (let arrow = 0; arrow < 3; arrow += 1) {
    const rise = reducedMotion ? arrow / 3 : (world.beat + arrow / 3) % 1;
    const y = ground - SPRING_LOW - 5 - Math.round(rise * 16);
    ctx.globalAlpha = Math.min(1, (1 - rise) * 1.6);
    for (const [fill, drop] of [['#0b0a12', 1], [rise < 0.35 ? '#c4f5dd' : MINT, 0]] as const) {
      ctx.fillStyle = fill;
      for (let step = 0; step < 4; step += 1) {
        ctx.fillRect(x - 1 - step, y + step + drop, 1, 2);
        ctx.fillRect(x + step, y + step + drop, 1, 2);
      }
    }
  }
  ctx.globalAlpha = 1;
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
  // Off a spring it goes up faster than its own crust.
  const pulled = world.velocity > 0 && world.songTime - scene.fx.sprungAt < 0.2 && !reducedMotion;
  if (world.lift > 0) return pulled ? stretched(breadSprite(bread, 'jump', look)) : breadSprite(bread, 'jump', look);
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
  // See-through while the toast is up behind it, off a spring on a low screen.
  ctx.globalAlpha = toastTop(world, scene.height) < top + 5 ? 0.35 : 1;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(left - 1, top - 1, segments * 3 + 1, 4);
  for (let index = 0; index < segments; index += 1) {
    const lit = index < filled;
    ctx.fillStyle = !lit ? METER_EMPTY : fever ? (pulse > 0.6 && !reducedMotion ? FEVER_PALE : FEVER) : METER_CHARGE;
    ctx.fillRect(left + index * 3, top, 2, 2);
  }
  ctx.globalAlpha = 1;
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
  const boss = world.boss ? bossName(world.boss, width) : '';
  // The first lap past the last new boss says so.
  const opening = section === ENDLESS_SECTION;
  const part = fightPart(section);
  const raging = world.boss && downAt === null ? world.beat - world.boss.section * BEATS_PER_SECTION - FURIOUS_BEAT : -1;
  const furious = raging >= 0 && raging < BANNER_BEATS;
  const named = part === 0 ? (width < NARROW ? boss : `THE ${boss}`) : furious ? 'FURIOUS!' : '';
  // The start of any other endless lap says what is different about it instead (see drawTwists).
  const renewed = world.twists.length > 0 && section > ENDLESS_SECTION && section * BEATS_PER_SECTION === roadStart(lap(section));
  const turf = renewed ? '' : kind === 'lair' ? `${world.bossOrder[lap(section)]?.name} TURF` : SECTION_LABELS[kind];
  const text = coming ? `${coming.name} AHEAD` : toasted ? (world.boss?.partner ? 'BOTH TOASTED!' : `${boss} TOASTED!`) : opening ? 'ENDLESS!' : kind === 'boss' ? (downAt === null ? named : '') : turf;
  if (toasted && !coming) into = gone;
  else if (furious) into = raging;
  // The warning stays up until the boss's own name takes its place.
  const stays = coming ? WARNING_BEATS : BANNER_BEATS;
  if (!text || into >= stays) return;
  // Blinks out over the last half beat, like the popups.
  if (into > stays - 0.5 && Math.floor(into * 8) % 2) return;
  // Two names only come big where that still leaves the corners free.
  const room = (width - textWidth(text) * 2) / 2 > METER_RIGHT + 4 || !world.boss?.partner;
  const scale = coming || !room ? 1 : toasted ? (width < NARROW ? 1 : 2) : kind === 'drop' || opening || kind === 'boss' ? 2 : 1;
  const textW = textWidth(text) * scale;
  const drop = reducedMotion ? 0 : Math.round(Math.max(0, 1 - into * 4) * 6);
  const middleX = crowded(scene) ? (badgesRight(scene) + bossLeft(world, width)) / 2 : width / 2;
  const x = Math.round(middleX - textW / 2);
  const y = 4 - drop;
  const grow = reducedMotion ? 1 : Math.min(1, into * 2);
  // Clear of the fever meter on a narrow screen.
  const rule = Math.max(0, Math.min(Math.round(10 * grow), x - 3 - (crowded(scene) ? badgesRight(scene) : METER_RIGHT)));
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

const BADGE_STEP = 9;
/** Below this many pixels of height two bosses fill the picture to the top. */
const CROWDED_SCREEN = 96;
/** Beats the names of a lap's twists stay up. */
const TWIST_BEATS = 5;

/** The names on one line, or on two of about the same length. */
function twistLines(twists: Twist[], fits: (text: string) => boolean) {
  const names = twists.map((twist) => TWIST_NAMES[twist]);
  const whole = names.join(' + ');
  if (names.length < 2 || fits(whole)) return [whole];
  const splits = names.slice(1).map((_, at) => [`${names.slice(0, at + 1).join(' + ')} +`, names.slice(at + 1).join(' + ')]);
  return splits.reduce((best, lines) => (Math.max(...lines.map(textWidth)) < Math.max(...best.map(textWidth)) ? lines : best));
}

/** What this lap does differently: in words as its road starts, and as small signs in the corner all the way. */
function drawTwists(ctx: CanvasRenderingContext2D, scene: RunnerScene) {
  const { world, width, height, mode, reducedMotion } = scene;
  const { twists } = world;
  if (!twists.length || world.scene || (mode !== 'running' && mode !== 'paused' && mode !== 'resuming')) return;
  const into = world.beat - duskStart(world);
  twists.forEach((twist, index) => {
    const x = badgesRight(scene) - (twists.length - index) * BADGE_STEP;
    ctx.fillStyle = '#0b0a12';
    ctx.fillRect(x, 3, BADGE_STEP, BADGE_STEP);
    // Each jumps into place in turn.
    const hop = reducedMotion || into < 0 ? 0 : Math.round(3 * Math.max(0, Math.sin(Math.PI * Math.min(1, (into - index * 0.5) * 2))));
    drawSprite(ctx, TWIST_BADGES[twist], x + 1, 4 + hop);
  });
  if (mode !== 'running' || into < 0 || into >= TWIST_BEATS) return;
  if (into > TWIST_BEATS - 0.5 && Math.floor(into * 8) % 2) return;
  const scale = width < NARROW ? 1 : 2;
  const counting = countText(world.beat, world.startBeat) !== null && world.beat < world.startBeat + BEATS_PER_SECTION;
  // On a narrow screen to the right of the toast, who is already jumping by then.
  const left = width < NARROW && !counting ? TOAST_CENTER + 15 : 0;
  const middle = Math.round((left + width) / 2);
  const lines = twistLines(twists, (text) => textWidth(text) * scale <= width - left - 4);
  const opening = Math.floor(duskStart(world) / BEATS_PER_SECTION) === ENDLESS_SECTION;
  const widest = Math.max(...lines.map((text) => textWidth(text) * scale));
  const clear = middle - widest / 2 > METER_RIGHT + 3 && middle + widest / 2 < width - badgesWidth(scene) - 3;
  // Under whatever is up there already: the count, ENDLESS! or only the corners.
  let y = counting ? countTop(height) + 15 : opening ? 19 : clear ? 4 : 17;
  for (const [index, text] of lines.entries()) {
    const slide = reducedMotion ? 0 : Math.round(Math.max(0, 1 - (into - index * 0.25) * 3) * 10) * (index % 2 && !left ? 1 : -1);
    ctx.save();
    ctx.translate(Math.round(middle - (textWidth(text) * scale) / 2) + slide, y);
    ctx.scale(scale, scale);
    drawText(ctx, text, 0, 0, '#ffb35c');
    ctx.restore();
    y += 5 * scale + 3;
  }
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

/** Under ENDLESS! on the lowest screens, where a run can start with both. */
function countTop(height: number) {
  return Math.max(17, Math.round(groundY(height) * 0.2));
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
  ctx.translate(Math.round(width / 2 - textWidth(text)), countTop(scene.height));
  ctx.scale(2, 2);
  drawText(ctx, text, 0, 0, text === 'GO' ? '#ffe3a3' : '#ece9ff');
  ctx.restore();
}

/** Shots that give off light: the golden ones, and any that waits over its sender's head or has only just been thrown. */
function glows({ world, width }: RunnerScene, event: RunnerEvent) {
  if (event.resolved || shown(world, event) <= 0) return false;
  return Boolean(event.golden) || (!event.way && !fromLair(event) && world.beat < callBeat(world, event, width) + 1.2);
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
  // With the lights out the scenery goes first, and what is left of the light falls on the counter.
  const dark = lightsOut(scene);
  if (dark > 0) {
    // On a narrow screen nearly all of the counter is lit, so there the scenery has to say it.
    ctx.globalAlpha = dark * (width < NARROW ? 0.64 : 0.5);
    ctx.fillStyle = '#05040a';
    ctx.fillRect(-4, -4, width + 8, height + 8);
    ctx.globalAlpha = 1;
  }
  // What glows is drawn where it stands, and then once more on top of the dark.
  const glowing: (() => void)[] = [];
  const shine: Shine = (paint) => {
    paint();
    if (dark > 0) glowing.push(paint);
  };

  if (fx.shake > 0 && !reducedMotion) {
    const strength = Math.ceil(fx.shake * 8);
    ctx.translate(Math.round((Math.random() - 0.5) * strength), Math.round((Math.random() - 0.5) * strength));
  }
  // Behind the counter, so a beaten one drops out of sight past its edge.
  drawBoss(ctx, scene, pulse, shine);
  drawFurthest(ctx, scene);
  drawCounter(ctx, scene, theme, pulse, fever);
  shine(() => drawLeapShadow(ctx, scene));
  // Nothing on the counter while a boss goes: there is only one thing to look at.
  const events = world.scene ? [] : world.events;
  for (const event of events) {
    if (event.type === 'obstacle' || event.type === 'spring') drawMarker(ctx, scene, event);
    else if (event.type === 'overhead') drawStay(ctx, scene, event);
  }
  for (const event of events) {
    if (event.type === 'obstacle') drawObstacle(ctx, scene, event, pulse);
    else if (event.type === 'overhead') drawOverhead(ctx, scene, event, pulse);
    else if (event.type === 'spring') drawSpring(ctx, scene, event);
    else drawNote(ctx, scene, event, pulse);
    if (dark > 0 && isShot(event.kind) && glows(scene, event)) glowing.push(() => drawOverhead(ctx, scene, event, pulse));
  }
  drawThrownJam(ctx, scene);
  drawGlide(ctx, scene);
  drawSpeedLines(ctx, scene);
  drawToast(ctx, scene);
  drawShine(ctx, scene);
  drawFeverSparkles(ctx, scene);
  if (dark > 0) drawDark(ctx, scene, dark, pulse);
  for (const paint of glowing) paint();
  drawReturns(ctx, scene);
  drawEffects(ctx, fx);
  drawLetterbox(ctx, scene);
  drawBossBar(ctx, scene, theme);
  drawProgress(ctx, scene, theme);
  drawCountIn(ctx, scene);
  drawSectionBanner(ctx, scene, theme);
  drawTwists(ctx, scene);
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
