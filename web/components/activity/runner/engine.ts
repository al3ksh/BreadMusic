// Game rules for the Activity runner. Pure state and maths: no DOM, canvas or audio here.
//
// The world is laid out in beats, not pixels. One beat always spans PX_PER_BEAT pixels, so as
// the tempo rises the ground scrolls faster and every obstacle stays locked to the music.
// Each obstacle has a press beat: jumping exactly on it puts the top of the jump over the
// obstacle's centre.
//
// The run is shaped like a song. After a short intro the sections go verse, chorus, breakdown,
// drop and round again: the breakdown trades obstacles for a run of notes and a build, and the
// drop comes back harder; the back half of a breakdown slips obstacles in among the notes. Every
// drop ends in a boss firing on the beat (see bosses.ts). Hits wear it down, and beating it stops the
// song to watch it go, gives back a lost life and turns the rest of its shots into notes. The first
// three times round meet a new boss each and are the song proper. After that the run is endless:
// furious bosses in any order, each with more in it than the last one, a tempo that keeps climbing up
// to a ceiling that can still be played, and every lap a twist or more on the rules. Far enough in
// they turn up two at a time.
// Hits in a row charge fever, a few bars of double points. The first mistake only toasts the bread;
// the second one burns it.
//
// Sections are built from authored eight-beat phrases rather than random gaps, and every press
// is on a beat, so a player keeping count can jump without looking: a phrase plays twice so it
// can be learned, then a twist and a fill. Pans hang from above and must be run
// under, and grills are too long for a plain jump: holding the button past the top of a jump
// turns the fall into a slow float.
//
// The server plays every run again to count its points for itself (see replay.ts), so the same seed and
// the same presses must come to the same score anywhere. Time moves in whole ticks and never in frames,
// nobody outside changes anything read here, and the sums stick to what every browser works out alike:
// + - * / and Math.sqrt, floor, round, min, max and imul. No Math.sin or Math.pow, and no Math.random
// but to come up with a seed when nobody gave one.

import { BOSSES, OPENING, PAIRS, RESTS, SHORT_RESTS, TURN, type Boss, type BossId } from './bosses';
import { columnProfile, isLong, isShot, OBSTACLE_SPRITES, TOAST_HEIGHT, TOAST_WIDTH, type ObstacleKind } from './sprites';

export const PX_PER_BEAT = 56;
export const TOAST_X = 24;
export const TOAST_CENTER = TOAST_X + TOAST_WIDTH / 2;
export const BEATS_PER_SECTION = 32;

const START_BPM = 124;
const BPM_STEP = 2;
// The song proper tops out here.
const SONG_BPM = 172;
// Endless goes up a bigger step each time round to this. Much past it a held jump runs into the next press.
const ENDLESS_STEP = 6;
const MAX_BPM = 196;
// A furious boss drags the whole song along with it.
const RAGE_BPM = 10;

// A quick, heavy arc, so jumps two beats apart still fit at full tempo.
const GRAVITY = 1900;
// Every jump has the same arc, so a press on the beat always peaks over the obstacle.
const JUMP_VELOCITY = 396;
export const AIRTIME = (2 * JUMP_VELOCITY) / GRAVITY;
export const JUMP_HEIGHT = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);

// Holding past the top of a jump caps the fall at this speed, for at most MAX_GLIDE seconds.
const GLIDE_FALL = 28;
const MAX_GLIDE = 1.1;
/** Seconds it takes to fall this far, already going down at some speed. */
function fallTime(speed: number, height: number) {
  return (-speed + Math.sqrt(speed * speed + 2 * GRAVITY * height)) / GRAVITY;
}
// The drop at the end of a full float, by then no higher than a high shot goes over, and its whole time in the air.
const GLIDE_DROP = fallTime(GLIDE_FALL, JUMP_HEIGHT - GLIDE_FALL * MAX_GLIDE);
const GLIDE_AIRTIME = JUMP_VELOCITY / GRAVITY + MAX_GLIDE + GLIDE_DROP;
// A spring throws the toast up fast, and then it hangs up there and drifts for a moment, holding or not.
// The top is as high as a screen 72 pixels tall has room for.
const SPRING_HEIGHT = 47;
const SPRING_VELOCITY = Math.sqrt(2 * GRAVITY * SPRING_HEIGHT);
const HANG_SECONDS = 0.6;
const HANG_FALL = 8.5;
const SPRING_RISE = SPRING_VELOCITY / GRAVITY;
const SPRING_AIRTIME = SPRING_RISE + HANG_SECONDS + fallTime(HANG_FALL, SPRING_HEIGHT - HANG_FALL * HANG_SECONDS);
const SPRING_WIDTH = 14;
// A grill's near edge meets the toast this long after the ideal press, safely off the ground.
const GRILL_LEAD = 0.15;
// Room a pan leaves after the jump before it, enough for a press that is late but still good.
const PAN_MARGIN = 0.09;

const PERFECT_WINDOW = 0.055;
const GOOD_WINDOW = 0.1;
const JUMP_BUFFER = 0.1;
/** The first jump, from wherever the run starts. The beats before it count the player in. */
export const FIRST_PRESS_BEAT = 4;
// Time a player needs between two jumps: the airtime plus a moment on the ground.
const GROUND_TIME = 0.1;
const MIN_GAP_SECONDS = AIRTIME + GROUND_TIME;
/** Time moves in steps of exactly this, whatever the screen does. */
export const TICKS_PER_SECOND = 240;
const TICK = 1 / TICKS_PER_SECOND;
const MAX_FRAME = 0.05;

/** Hits the toast can take before one ends the run, and with butter on it. */
const SPARE_HITS = 1;
const BUTTERED_HITS = 2;
/** Jars of jam the toast can carry. */
export const MAX_JARS = 3;
/** What a hit takes off a boss: one for anything taken on the beat, more for a note while it is winded. */
const COUNTER_DAMAGE = 2;
const JAM_DAMAGE = 2;
/** What a golden shot does when it comes back, instead of the one for being jumped. */
const GOLDEN_DAMAGE = 3;
/** Beats it takes to get there. */
export const RETURN_BEATS = 0.5;
/** Beats a thrown jar is in the air. */
export const JAM_FLIGHT = 1;
/** How much of all it leaves open in a fight a boss can take: the very first one, and all the others. */
const TOUGHNESS: [number, number] = [0.88, 0.9];
/** Endless ones leave less and less over: this much more of it each lap, for so many laps. */
const TOUGHER = 0.01;
const TOUGHER_LAPS = 6;
/** There are always this many hits to spare, however tough it is. */
const SPARE_OPENINGS = 3;
/** After a hit nothing can touch the toast for this long, enough to find the beat again. */
export const HURT_SECONDS = 1.3;

/** Hits in a row that charge fever, and how long it then lasts. */
export const FEVER_CHARGE = 24;
export const FEVER_BEATS = 16;
// Notes stop this many beats into a breakdown; the rest of it is the build into the drop.
const BREAKDOWN_NOTES_UNTIL = 26;
// From this many beats in, a breakdown mixes obstacles and pans in among the notes.
const BREAKDOWN_MIX_FROM = 14;
const BREAKDOWN_JAR_FROM = 18;

/** Boss shots cover the ground this much faster than the scenery, so they read as thrown. */
export const SHOT_SPEED = 1.25;
/** And on a lap of fast ones. */
export const FAST_SHOT_SPEED = 1.5;
/** Points for beating the first boss. Each one after is worth that much more again. */
const BOSS_POINTS = 500;
/** Points for reaching the first boss by the whole road rather than from its door, and so on up. */
const ROAD_POINTS = 250;
/** Jam in hand for whoever starts at the door. The road is worth up to three. */
const DOOR_JARS = 1;
/** What floating over a long one takes off it: they come one at a time, so each has to count for more. */
const LONG_DAMAGE = 2;
/** Until it turns furious a boss keeps this much of itself back, and until its last trick this much. */
export const SECOND_WIND = 0.5;
export const LAST_STAND = 0.12;
/** Beats after the band is back with nothing in them that can hurt: time to enjoy it. */
export const REST_BEATS = 4;
/** Beats a beaten boss is remembered for, even if the next road has begun. */
export const ENCORE_BEATS = 8;
/** How long a beaten boss's last scene takes, and how long everything stands still first. */
export const SCENE_SECONDS = 3.6;
export const HIT_STOP = 0.28;
/** Beats laid out ahead, whatever fits on the screen: enough to fill the widest one, 300 pixels. */
const ROAD_PLAN = 7;
/** And in a fight, where a boss shows some of it off beforehand. */
const FIGHT_PLAN = 16;

export type SectionKind = 'intro' | 'verse' | 'chorus' | 'bridge' | 'breakdown' | 'drop' | 'lair' | 'boss';
// The road to a boss is there to get ready on: jars of jam to pick up along it, then the lair, where
// the boss's own shots come over from behind its door and a pat of butter waits in front of it.
const SONG_CYCLE: SectionKind[] = ['verse', 'chorus', 'bridge', 'breakdown', 'drop', 'lair', 'boss', 'boss', 'boss', 'boss'];
/** Sections a fight lasts. The boss is winded at the end of each, and furious for the back half. */
export const BOSS_SECTIONS = SONG_CYCLE.filter((kind) => kind === 'boss').length;
const PHRASE_BEATS = 8;
const PHRASES_PER_SECTION = BEATS_PER_SECTION / PHRASE_BEATS;
/** The section of a fight it is furious from. */
export const FURIOUS_PART = 2;
/** Beats into a fight at which the boss turns furious: with the breather before that nearly over. */
export const FURIOUS_BEAT = FURIOUS_PART * BEATS_PER_SECTION - 2;
/** Beats into a fight at which its signature comes for the second time: one phrase into the last section. */
export const LAST_TRICK_BEAT = (BOSS_SECTIONS - 1) * BEATS_PER_SECTION + PHRASE_BEATS;

export function sectionKind(section: number): SectionKind {
  return section <= 0 ? 'intro' : SONG_CYCLE[(section - 1) % SONG_CYCLE.length];
}

/** How many times the song has gone round, which sets how busy a section of each kind is. */
export function lap(section: number) {
  return Math.floor(Math.max(0, section - 1) / SONG_CYCLE.length);
}

/** Which section of a fight this is, from 0, or -1 outside one. */
export function fightPart(section: number) {
  return sectionKind(section) === 'boss' ? ((section - 1) % SONG_CYCLE.length) - SONG_CYCLE.indexOf('boss') : -1;
}

/** Whether the boss is out of breath this many beats into a fight. */
export function breather(into: number) {
  return into >= 0 && into % BEATS_PER_SECTION >= BEATS_PER_SECTION - PHRASE_BEATS;
}

/**
 * The beat the band comes back on after a boss goes down on another: a half bar, and far enough off
 * for the counter to coast to a stop on it.
 */
export function comeback(downAt: number) {
  return Math.ceil((downAt + 0.75) / 2) * 2;
}

/** The lap from which there is no end to it: every boss has been met once. */
export const ENDLESS_LAP = BOSSES.length;
/** The first section of the endless laps. */
export const ENDLESS_SECTION = 1 + SONG_CYCLE.length * ENDLESS_LAP;
/** The section the tempo stops climbing at. */
const MAX_SECTION = 1 + SONG_CYCLE.length * (ENDLESS_LAP + (MAX_BPM - SONG_BPM) / ENDLESS_STEP - 1);

export function endless(section: number) {
  return lap(section) >= ENDLESS_LAP;
}

/** The section of a fight the whole song speeds up from. In the endless laps that comes sooner, and then at once. */
function rageFrom(section: number) {
  return Math.max(0, FURIOUS_PART - Math.max(0, lap(section) - ENDLESS_LAP));
}

/** From the fourth endless lap on, every other one has two bosses at the end of it. */
export function twoAtOnce(round: number) {
  const beyond = round - ENDLESS_LAP - 3;
  return beyond >= 0 && beyond % 2 === 0;
}

/** The beat a lap's road starts on. The first one has the intro in front of it. */
export function roadStart(round: number) {
  return round <= 0 ? 0 : (1 + round * SONG_CYCLE.length) * BEATS_PER_SECTION;
}

/** The beat a lap's boss comes in on. */
export function fightStart(round: number) {
  return (1 + round * SONG_CYCLE.length + SONG_CYCLE.indexOf('boss')) * BEATS_PER_SECTION;
}

/** Somewhere a new run can pick up from, and the laps whose bosses were already beaten by then. */
export type Stop = { kind: 'door' | 'road' | 'endless'; beat: number; toasted: number[] };

/**
 * The last stop a run went past, if any: a boss's door, one phrase short of the fight with its
 * butter still to come, or the road on from the last fight. The endless laps only have their start.
 */
export function lastStop(world: Pick<RunnerWorld, 'beat' | 'toasted'>): Stop | null {
  const round = lap(Math.floor(world.beat / BEATS_PER_SECTION));
  const { toasted } = world;
  if (round >= ENDLESS_LAP) return { kind: 'endless', beat: roadStart(ENDLESS_LAP), toasted: toasted.filter((beaten) => beaten < ENDLESS_LAP) };
  const door = fightStart(round) - PHRASE_BEATS;
  // A boss it beat just before burning is still there to be beaten again from its door.
  if (world.beat >= door) return { kind: 'door', beat: door, toasted: toasted.filter((beaten) => beaten < round) };
  return round > 0 ? { kind: 'road', beat: roadStart(round), toasted } : null;
}

/** The stop on this very beat, or null if no run could ever pick up from there. */
export function stopAt(beat: number): Stop | null {
  if (!Number.isInteger(beat)) return null;
  const stop = lastStop({ beat, toasted: [] });
  return stop?.beat === beat ? stop : null;
}

// Toast hitbox, relative to the toast's centre column.
const HIT_HALF_WIDTH = TOAST_WIDTH / 2 - 2;
const NOTE_WIDTH = 6;
const NOTE_LIFT = JUMP_HEIGHT + TOAST_HEIGHT / 2 - 2;
/** How far a note's centre may be from the toast's, up or down, to be caught. */
const NOTE_REACH = 8;
/** The middle of the toast at the top of a jump. Notes higher than this are for a spring, and take a closer catch. */
const JUMP_TOP = JUMP_HEIGHT + TOAST_HEIGHT / 2;
const HIGH_NOTE_REACH = 4;

const SECTION_START = Array.from({ length: MAX_SECTION + 1 }, () => 0);
for (let section = 1; section <= MAX_SECTION; section += 1) {
  SECTION_START[section] = SECTION_START[section - 1] + (BEATS_PER_SECTION * 60) / bpmOfSection(section - 1);
}

function bpmOfSection(section: number) {
  const climb = endless(section) ? ENDLESS_STEP * (lap(section) - ENDLESS_LAP + 1) : 0;
  const part = fightPart(section);
  const rage = part >= 0 && part >= rageFrom(section) ? RAGE_BPM : 0;
  return Math.min(MAX_BPM, Math.min(SONG_BPM, START_BPM + BPM_STEP * Math.max(0, section)) + climb + rage);
}

export function bpmAt(beat: number) {
  return bpmOfSection(Math.floor(beat / BEATS_PER_SECTION));
}

/** Song time in seconds at which a beat sounds. */
export function timeAtBeat(beat: number) {
  const section = Math.min(MAX_SECTION, Math.max(0, Math.floor(beat / BEATS_PER_SECTION)));
  return SECTION_START[section] + ((beat - section * BEATS_PER_SECTION) * 60) / bpmOfSection(section);
}

export function beatAtTime(time: number) {
  let section = MAX_SECTION;
  while (section > 0 && SECTION_START[section] > time) section -= 1;
  return section * BEATS_PER_SECTION + ((time - SECTION_START[section]) * bpmOfSection(section)) / 60;
}

export type Grade = 'perfect' | 'good';

export type RunnerEvent = {
  id: number;
  /** Obstacles are jumped, notes are jumped for, overhead pans are run under, springs are jumped off. */
  type: 'obstacle' | 'note' | 'overhead' | 'spring';
  kind: ObstacleKind | null;
  pressBeat: number;
  /** Beat at which the event's centre passes the toast's centre. */
  centerBeat: number;
  width: number;
  /** How fast it closes in, as a multiple of the scenery. */
  speed: number;
  profile: number[];
  /** Seconds between the ideal press and the take-off that was matched to this event. */
  pressOffset: number | null;
  resolved: boolean;
  collected: boolean;
  /** A note that is something else to pick up. */
  item?: 'jam' | 'butter';
  /** Height of a note's centre, for the ones strung along a float. */
  lift?: number;
  /** One of several shots loaded together and sent one by one. */
  volley?: Volley;
  /** How it comes over, when it is not simply thrown: see the signatures in bosses.ts. */
  way?: 'rain' | 'dark' | 'leap';
  /** The beat a boss sends it on, once the screen has settled which. */
  sentBeat?: number;
  /** Who sends it, in a fight. With two of them on, they take turns. */
  from?: BossId;
  /** Glows, and goes back where it came from when it is jumped right on the beat. */
  golden?: boolean;
};

/** Where in its volley a shot comes, the beat the first of them is jumped on, and whether the boss is in a hurry. */
export type Volley = { first: number; index: number; count: number; quick: boolean };

/**
 * A beaten boss's last scene. Everything stands still for a moment, then the counter coasts on to the
 * beat the band will come back on and waits there. Nothing in it can hurt or be missed.
 */
export type Scene = {
  /** Seconds since the last hit. */
  age: number;
  /** Song time it began at, and the one it waits on. */
  from: number;
  to: number;
  /** How many of the boss's moments have been called out. */
  step: number;
  points: number;
  healed: boolean;
};

/** What an endless lap changes. Each lap draws its own, and later ones draw more at once. */
export type Twist = 'lights' | 'double' | 'dry' | 'fast';
export const TWIST_NAMES: Record<Twist, string> = { lights: 'LIGHTS OUT', double: 'DOUBLE SHOTS', dry: 'NO BUTTER', fast: 'FAST SHOTS' };

/** A shot on its way back to whoever sent it. */
export type Return = { kind: ObstacleKind; to: BossId; from: number; until: number };

export type RunnerCue =
  | { type: 'beat'; beat: number }
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'judge'; grade: Grade | 'offbeat'; points: number; event: RunnerEvent }
  | { type: 'note'; points: number; event: RunnerEvent }
  | { type: 'dodge'; points: number; event: RunnerEvent }
  | { type: 'hurt'; event: RunnerEvent; buttered: boolean }
  | { type: 'butter'; event: RunnerEvent; healed: boolean }
  | { type: 'road'; points: number }
  | { type: 'throw' }
  | { type: 'splat' }
  | { type: 'furious' }
  | { type: 'crash'; event: RunnerEvent }
  | { type: 'section'; section: number; kind: SectionKind }
  | { type: 'fever'; on: boolean }
  | { type: 'spring'; event: RunnerEvent; grade: Grade; points: number }
  | { type: 'reflect'; event: RunnerEvent }
  | { type: 'smash'; to: BossId }
  | { type: 'bossHit' }
  | { type: 'bossDown' }
  | { type: 'fall'; boss: Boss['id']; step: number }
  | { type: 'bossGone'; boss: Boss['id']; points: number; healed: boolean };

export type RunnerBoss = {
  boss: Boss;
  /** Riding on its back, far enough into the endless laps. They share what they can take. */
  partner: Boss | null;
  section: number;
  /** How many bosses came before it. */
  lap: number;
  hits: number;
  maxHits: number;
  /** Song time of the last hit it took, what it had taken before that flurry, and the beat it went down on. */
  hitAt: number;
  hitsBefore: number;
  downAt: number | null;
  furious: boolean;
  /** The beat a jar was thrown at it on, while the jar is in the air, and how many have landed. */
  jamAt: number | null;
  jams: number;
  /** Golden shots on their way back, by the beats they left the toast on and land on. */
  returns: Return[];
};

export type RunnerWorld = {
  /** What everything about the run is drawn from, an unsigned 32-bit integer. */
  seed: number;
  random: () => number;
  /** Ticks played so far, and the seconds of the last frame that did not add up to one. */
  tick: number;
  spill: number;
  /** Every press and release there was, and the tick of the last one. See record(). */
  inputs: number[];
  inputTick: number;
  /** Where the run began: 0, or the stop it picked up from. */
  startBeat: number;
  songTime: number;
  beat: number;
  lift: number;
  velocity: number;
  bufferedUntil: number;
  landedAt: number;
  /** The button is down. */
  pressing: boolean;
  /** The button has been down since take-off, so past the top of the jump the toast floats. */
  holding: boolean;
  glideTime: number;
  /** Seconds left of hanging in the air, once a spring has thrown the toast up. */
  hang: number;
  /** In the air off a spring, from take-off to landing. */
  sprung: boolean;
  events: RunnerEvent[];
  /** Start of the next phrase still to be laid out. */
  nextPhraseBeat: number;
  /** Planning: song time of the last laid out press, and the earliest a next press can come. */
  lastPressTime: number;
  airtime: number;
  freeAt: number;
  phrases: { section: number; set: Phrase[] } | null;
  /** The boss's whole fight, settled when the first of it is laid out. */
  fight: { lap: number; phrases: string[] } | null;
  nextId: number;
  score: number;
  combo: number;
  /** Hits towards the next fever. */
  feverCharge: number;
  /** Beat at which the current fever ends. */
  feverUntil: number;
  /** Hits left before the next one ends the run. */
  spare: number;
  /** Song time until which nothing can touch the toast. */
  hurtUntil: number;
  /** For the results: obstacles and pans met, how many were taken on the beat, longest combo. */
  met: number;
  onBeat: number;
  bestCombo: number;
  jars: number;
  boss: RunnerBoss | null;
  scene: Scene | null;
  /** Who turns up, lap by lap, settled as far ahead as anyone has asked. */
  bossOrder: Boss[];
  /** Who rides on their backs, lap by lap as well: nobody, until far into the endless ones. */
  partners: (Boss | null)[];
  /** What this lap changes: nothing until the endless ones. */
  twists: Twist[];
  /** And every endless lap, settled as far ahead as anyone has asked. */
  twistOrder: Twist[][];
  /** Bosses and twists are drawn apart from the phrases, so it never matters when anyone asks for them. */
  casting: () => number;
  twisting: () => number;
  bossesBeaten: number;
  /** How many of them went down before anything had touched the toast, and whether anything has. */
  flawless: number;
  scratched: boolean;
  /** Which laps they were beaten on, for the road on the results. */
  toasted: number[];
  over: boolean;
};

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function weighted<T>(random: () => number, options: [T, number][]): T {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0);
  let pick = random() * total;
  for (const [value, weight] of options) {
    pick -= weight;
    if (pick < 0) return value;
  }
  return options[options.length - 1][0];
}

export function createWorld(seed = Math.floor(Math.random() * 2 ** 32), from: Stop | null = null): RunnerWorld {
  const startBeat = from?.beat ?? 0;
  const world: RunnerWorld = {
    seed: seed >>> 0,
    random: seeded(seed),
    tick: 0,
    spill: 0,
    inputs: [],
    inputTick: 0,
    startBeat,
    songTime: timeAtBeat(startBeat),
    beat: startBeat,
    lift: 0,
    velocity: 0,
    bufferedUntil: -Infinity,
    landedAt: -Infinity,
    pressing: false,
    holding: false,
    glideTime: 0,
    hang: 0,
    sprung: false,
    events: [],
    nextPhraseBeat: startBeat,
    lastPressTime: -Infinity,
    airtime: AIRTIME,
    freeAt: timeAtBeat(startBeat + FIRST_PRESS_BEAT),
    phrases: null,
    fight: null,
    nextId: 1,
    score: 0,
    combo: 0,
    feverCharge: 0,
    feverUntil: -Infinity,
    spare: SPARE_HITS,
    hurtUntil: -Infinity,
    met: 0,
    onBeat: 0,
    bestCombo: 0,
    jars: from?.kind === 'door' ? DOOR_JARS : 0,
    boss: null,
    scene: null,
    bossOrder: [...BOSSES],
    partners: BOSSES.map(() => null),
    twists: [],
    twistOrder: [],
    casting: seeded(seed ^ 0x5bd1e995),
    twisting: seeded(seed ^ 0x1b873593),
    bossesBeaten: 0,
    flawless: 0,
    // Bosses beaten without a scratch only count on a run that came all the way.
    scratched: from !== null,
    toasted: [...(from?.toasted ?? [])],
    over: false,
  };
  startLap(world, lap(Math.floor(startBeat / BEATS_PER_SECTION)));
  return world;
}

export function multiplier(combo: number) {
  return Math.min(4, 1 + Math.floor(combo / 8));
}

export function inFever(world: RunnerWorld) {
  return world.beat < world.feverUntil;
}

/** Whether the toast has just been hit and is being let through. */
export function hurting(world: RunnerWorld) {
  return world.songTime < world.hurtUntil;
}

/** Share of obstacles and pans taken on the beat, as a whole percentage. */
export function accuracy(world: RunnerWorld) {
  return world.met ? Math.round((100 * world.onBeat) / world.met) : 0;
}

/** How full the fever meter is: charging up between fevers, draining during one. */
export function feverLevel(world: RunnerWorld) {
  if (inFever(world)) return Math.max(0, (world.feverUntil - world.beat) / FEVER_BEATS);
  return world.feverCharge / FEVER_CHARGE;
}

/** Whether a boss is on screen and still standing. */
export function fighting(world: RunnerWorld) {
  return world.boss !== null && world.boss.downAt === null;
}

/** The boss of a lap: each one in turn, then any but the one before, with any other on its back when there are two. */
function bossOf(world: RunnerWorld, round: number) {
  const { bossOrder, partners, casting } = world;
  while (bossOrder.length <= round) {
    const last = bossOrder[bossOrder.length - 1];
    const next = choose(casting, BOSSES.filter((boss) => boss !== last));
    const rider = choose(casting, BOSSES.filter((boss) => boss !== next));
    partners.push(twoAtOnce(bossOrder.length) ? rider : null);
    bossOrder.push(next);
  }
  return bossOrder[round];
}

const TWISTS = Object.keys(TWIST_NAMES) as Twist[];

/** The twists of a lap: one for two laps, two for the next two, then three, and never the same one first twice running. */
function twistsOf(world: RunnerWorld, round: number): Twist[] {
  const { twistOrder, twisting } = world;
  while (twistOrder.length <= round - ENDLESS_LAP) {
    const before = twistOrder[twistOrder.length - 1];
    const drawn = [choose(twisting, TWISTS.filter((twist) => twist !== before?.[0]))];
    const count = Math.min(3, 1 + Math.floor(twistOrder.length / 2));
    while (drawn.length < count) drawn.push(choose(twisting, TWISTS.filter((twist) => !drawn.includes(twist))));
    twistOrder.push(drawn);
  }
  return twistOrder[round - ENDLESS_LAP] ?? [];
}

/** What there is to know at the start of a lap's road: its twists, its boss, and the one after that. */
function startLap(world: RunnerWorld, round: number) {
  world.twists = twistsOf(world, round);
  bossOf(world, round + 1);
}

/** Where a run has got to, for anyone outside the game. Changes a few times a minute at most. */
export type RunnerReport = {
  stage: 'road' | 'boss' | 'endless' | 'over';
  /** Who is being fought, or waits at the end of the road. */
  boss: Boss['id'] | null;
  beaten: number;
  /** Only once it is over. */
  score: number | null;
};

export function reportOf(world: RunnerWorld): RunnerReport {
  const beaten = world.bossesBeaten;
  if (world.over) return { stage: 'over', boss: null, beaten, score: world.score };
  if (world.boss && world.boss.downAt === null) return { stage: 'boss', boss: world.boss.boss.id, beaten, score: null };
  const round = lap(Math.floor(world.beat / BEATS_PER_SECTION));
  // With this lap's boss down, the road that counts is the next one.
  const next = world.boss?.lap === round ? round + 1 : round;
  if (next >= ENDLESS_LAP) return { stage: 'endless', boss: null, beaten, score: null };
  return { stage: 'road', boss: world.bossOrder[next].id, beaten, score: null };
}

/** Hits this close together read as one on the boss's health bar. */
export const FLURRY_SECONDS = 0.8;

/** How many hits a boss will not take yet, for having something left to show. */
export function keptBack({ section, maxHits }: Pick<RunnerBoss, 'section' | 'maxHits'>, beat: number) {
  const into = beat - section * BEATS_PER_SECTION;
  const share = into < FURIOUS_BEAT ? SECOND_WIND : into < LAST_TRICK_BEAT ? LAST_STAND : 0;
  return share && Math.min(maxHits - 1, Math.ceil(maxHits * share));
}

function hitBoss(world: RunnerWorld, cues: RunnerCue[], damage = 1) {
  const boss = world.boss;
  if (!boss || boss.downAt !== null) return;
  if (world.songTime - boss.hitAt > FLURRY_SECONDS) boss.hitsBefore = boss.hits;
  const limit = boss.maxHits - keptBack(boss, world.beat);
  boss.hits = Math.max(boss.hits, Math.min(limit, boss.hits + damage));
  boss.hitAt = world.songTime;
  if (boss.hits < boss.maxHits) {
    cues.push({ type: 'bossHit' });
    return;
  }
  boss.downAt = world.beat;
  boss.returns = [];
  world.bossesBeaten += 1;
  if (!world.scratched) world.flawless += 1;
  world.toasted.push(boss.lap);
  const points = BOSS_POINTS * (boss.lap + 1);
  world.score += points;
  const healed = world.spare < SPARE_HITS;
  if (healed) world.spare = SPARE_HITS;
  world.hurtUntil = -Infinity;
  const back = comeback(world.beat);
  world.scene = { age: 0, from: world.songTime, to: timeAtBeat(back), step: 0, points, healed };
  // Whatever it had already thrown goes with it, or comes down as notes once the band is back. So does
  // the start of the next section when it went down late, so there is always a bar to breathe.
  world.events = world.events.flatMap((event) => {
    if (event.resolved) return [event];
    const soon = event.pressBeat < back + 2;
    const thrown = isShot(event.kind) || (fightPart(Math.floor(event.pressBeat / BEATS_PER_SECTION)) >= 0 && isLong(event.kind));
    if (!soon && (event.type === 'note' || (!thrown && event.pressBeat >= back + REST_BEATS))) return [event];
    const note = { ...event, centerBeat: beatAtTime(timeAtBeat(event.pressBeat) + AIRTIME / 2) };
    // Out of the way at once, even for whoever is halfway through this frame's list.
    event.resolved = true;
    if (soon || event.type === 'overhead') return [];
    return [{ ...note, type: 'note' as const, kind: null, width: NOTE_WIDTH, speed: 1, profile: [], pressOffset: null, way: undefined, volley: undefined, from: undefined, golden: undefined }];
  });
  cues.push({ type: 'bossDown' });
}

function countHit(world: RunnerWorld, cues: RunnerCue[], damage = 1) {
  world.combo += 1;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  if (damage > 0) hitBoss(world, cues, damage);
  if (inFever(world)) return;
  world.feverCharge += 1;
  if (world.feverCharge >= FEVER_CHARGE) {
    world.feverCharge = 0;
    world.feverUntil = world.beat + FEVER_BEATS;
    cues.push({ type: 'fever', on: true });
  }
}

function breakCombo(world: RunnerWorld, cues: RunnerCue[]) {
  world.combo = 0;
  world.feverCharge = 0;
  if (inFever(world)) {
    world.feverUntil = world.beat;
    cues.push({ type: 'fever', on: false });
  }
}

function award(world: RunnerWorld, base: number) {
  const points = base * multiplier(world.combo) * (inFever(world) ? 2 : 1);
  world.score += points;
  return points;
}

export function grounded(world: RunnerWorld) {
  return world.lift <= 0 && world.velocity <= 0;
}

function minGapBeats(beat: number) {
  return (MIN_GAP_SECONDS * bpmAt(beat)) / 60;
}

function pickObstacle(random: () => number, section: number, big: boolean): ObstacleKind {
  if (big) return weighted(random, [['knives', 2], ['eqWide', 3], ['toaster', 1]]);
  if (sectionKind(section) === 'intro') return weighted(random, [['eq', 3], ['knife', 2]]);
  return weighted(random, [['eq', 3], ['knife', 2], ['toaster', 2]]);
}

// Eight-beat phrases, one step per beat, so every press lands on a beat and the run can be
// played by counting: '.' rest, 'o' small obstacle, 'O' big obstacle, 'n' note, 'h' hanging pan,
// 'g' grill, 'G' long grill, 't' a grill with a trail of notes over it, 'j' a jar of jam, 'b' butter,
// 'p' a spring with notes over it that nothing else gets to. A boss adds its own, see bosses.ts. A
// section plays A, A, B, C: the first phrase twice so it can be learned, a twist, then a fill.
// Every phrase fits at full tempo, so nothing is ever dropped from the pattern: presses are at
// least two beats apart and never on the last beat, a pan comes two beats after a press, and a
// grill is followed by five quiet beats and only starts in the first half of a phrase. A spring takes
// four beats from its press to the next one, and never comes in the first half of a section, where a
// boss that went down late may still be in the way.
type PhrasePool = { a: string[]; b: string[]; c: string[] };
type Phrase = { pattern: string; kinds: (ObstacleKind | null)[] };

// Nothing is ever explained in words. The first pan and the first grill come on their own instead,
// early and with room on both sides, and the notes over the grill draw the float it takes.
const FIRST_PAN = 'o...h...';
const FIRST_GRILL = '..t.....';
// The first spring as well, on the second time round. Its notes show how high it goes.
const FIRST_SPRING = '..p.....';

const INTRO: PhrasePool = {
  a: ['o...o...'],
  b: ['o...o.o.', 'o...o.n.'],
  c: ['o.o.o...', 'o.o.n.n.'],
};

// Indexed by lap: pans first turn up in the first chorus and grills in the first drop, then
// everything mixes from the second time round. The last pool is the endless one. Three beats then three then two, as in 'o..o..o.',
// is the busiest it gets off the half notes.
const PHRASES: Record<'verse' | 'chorus' | 'bridge' | 'drop', PhrasePool[]> = {
  verse: [
    {
      a: ['o.o.o...', 'o...o.o.', 'O...o.n.', 'o.o...n.'],
      b: ['o.o.o.o.', 'O...O.n.', 'o..o..o.'],
      c: ['o.o.o.n.', 'n.n.o.o.', 'O.o.o.o.'],
    },
    {
      a: ['o.ho.ho.', 'o.o.h.o.', 'g....o..', 'O.ho.o..'],
      b: ['h.o.h.o.', 'G....n..', 'o..g....'],
      c: ['o.o.o.o.', 'o.ho.ho.', 'G....o..'],
    },
    {
      a: ['o.ho.ho.', 'o..o..o.', 'g....ho.', 'O.hO.ho.'],
      b: ['G....ho.', 'h.o.h.o.', 'O.ho.ho.', 'o.p...o.'],
      c: ['o.o.o.o.', 'O.hO.ho.', 'g....O..', 'p...ho..'],
    },
  ],
  chorus: [
    {
      a: ['o.ho.ho.', 'o.o.h.o.', 'O.ho.o..', 'o...h.o.'],
      b: ['h.o.h.o.', 'o.ho.o..', 'h.h.o.o.'],
      c: ['O.hO.ho.', 'o.o.ho..', 'n.hn.ho.'],
    },
    {
      a: ['h..g....', 'o.ho.ho.', 'g....ho.', 'O.ho.ho.'],
      b: ['G....o..', 'h.h.o.o.', 'o.ho.ho.', 'p...ho..'],
      c: ['h.o.h.o.', 'g....ho.', 'O.hO.ho.'],
    },
    {
      a: ['g....ho.', 'O.hO.ho.', 'o.ho.ho.', 'O.hg....'],
      b: ['G....ho.', 'O.o.O.o.', 'h.h.o.o.', 'O.p...o.'],
      c: ['O.hO.ho.', 'g....ho.', 'h.o.o.o.', 'o.p...o.'],
    },
  ],
  // Off the half notes, with room around the notes.
  bridge: [
    {
      a: ['o..o..n.', 'n.o.n.o.', 'n.n.O...'],
      b: ['o..o..o.', 'n.hn.ho.', 'O..n..o.'],
      c: ['n.o.o.o.', 'o.ho.o..', 'o..o..o.'],
    },
    {
      a: ['o..o..o.', 'g....n..', 'n.ho.ho.'],
      b: ['O..O..n.', 'h.h.n.o.', 'G....n..', 'p...o.n.'],
      c: ['o.o.o.o.', 'g....o..', 'O..o..o.'],
    },
    {
      a: ['O..o..O.', 'g....ho.', 'O.hn.ho.'],
      b: ['G....ho.', 'O..O..o.', 'h.o.h.o.', 'p...o.o.'],
      c: ['o.o.O.o.', 'g....O..', 'O..O..o.'],
    },
  ],
  drop: [
    {
      a: ['g....o..', 'o..g....', 'O.o.O.o.', 'g....ho.'],
      b: ['O.hO.ho.', 'o.o.o.o.', 'G....o..'],
      c: ['o.o.o.o.', 'g....O..', 'h.o.o.o.'],
    },
    {
      a: ['G....o..', 'O.hg....', 'g....O..', 'h.o.o.o.'],
      b: ['O.ho.ho.', 'G....ho.', 'o.o.o.o.', 'O.p...o.'],
      c: ['o.o.o.o.', 'O.hO.ho.', 'g....ho.'],
    },
    {
      a: ['O.hg....', 'G....ho.', 'O.hO.ho.', 'g....O..'],
      b: ['O.O.O.o.', 'G....ho.', 'o.ho.ho.', 'O.hp....'],
      c: ['O.hO.ho.', 'o.o.o.o.', 'g....ho.'],
    },
  ],
};

function choose<T>(random: () => number, options: T[]): T {
  return options[Math.floor(random() * options.length)];
}

function phrasesFor(world: RunnerWorld, section: number): Phrase[] {
  const kind = sectionKind(section);
  const plain = (patterns: string[]) => patterns.map((pattern): Phrase => ({ pattern, kinds: [...pattern].map(() => null) }));
  if (kind === 'lair') {
    const { lair } = bossOf(world, lap(section)).attacks;
    const partner = world.partners[lap(section)];
    // The other one of two has the second word.
    return plain([...(partner ? [lair[0], partner.attacks.lair[2], lair[1]] : lair), '....b...']);
  }
  if (kind === 'boss') {
    const from = fightPart(section) * PHRASES_PER_SECTION;
    return plain(fightOf(world, lap(section)).slice(from, from + PHRASES_PER_SECTION));
  }
  const pool = kind === 'intro' ? INTRO : PHRASES[kind as keyof typeof PHRASES][endless(section) ? 2 : Math.min(1, lap(section))];
  const make = (pattern: string): Phrase => ({
    pattern,
    kinds: [...pattern].map((step) => (step === 'o' || step === 'O' ? pickObstacle(world.random, section, step === 'O') : null)),
  });
  const first = make(choose(world.random, pool.a));
  const last = choose(world.random, pool.c);
  // The last jump of these is for a jar of jam.
  const jar = kind === 'chorus' || kind === 'bridge' || kind === 'drop';
  const twist = kind === 'bridge' && lap(section) === 0 ? FIRST_GRILL : kind === 'verse' && lap(section) === 1 ? FIRST_SPRING : choose(world.random, pool.b);
  const fill = kind === 'verse' && lap(section) === 0 ? FIRST_PAN : jar ? last.replace(/[oOn](?=[^oOn]*$)/, 'j') : last;
  return [first, first, make(twist), make(fill)];
}

/** Where an endless fight has attacks of its own to fill in, which of those are volleys, and which come right after a roar. */
const ATTACK_PHRASES = [1, 2, 4, 9, 10, 12];
const VOLLEY_PHRASES = [4, 12];
const GILDED_PHRASES = [1, 9];
/** With two of them on, what the one on top sends. The rest is the other one's, and so are all the signatures. */
const PARTNER_PHRASES = [1, 4, 7, 9, 12];
/** Shots in the attacks and signatures of the first endless fight. Every lap adds one. */
const ENDLESS_SHOTS = 40;
/** The most that goes into one phrase. */
const FULLEST_PHRASE = 6;

/**
 * A fight from start to finish: it opens, plays, does its signature, then turns furious, goes all out
 * and does it again. The first time a boss is met it always fights the same way, so it can be learned.
 * An endless one makes the rest up as it goes along, with more in it every lap.
 */
function fightOf(world: RunnerWorld, round: number) {
  if (world.fight?.lap === round) return world.fight.phrases;
  const boss = bossOf(world, round);
  const { script, signature, rage } = boss.attacks;
  const phrases = round < ENDLESS_LAP
    ? [OPENING, script[0], script[1], RESTS[0], script[2], ...signature.calm, RESTS[1], TURN, rage[0], rage[1], RESTS[2], rage[2], ...signature.fury, RESTS[3]]
    : endlessFight(world, boss, round);
  world.fight = { lap: round, phrases };
  return phrases;
}

/**
 * What grows from lap to lap: the shots, from four a phrase to six and the later ones first, and the
 * rests, which one after another get cut short. Whoever has a busy signature sends less besides, so
 * who turns up does not decide how hard a lap is.
 */
function endlessFight(world: RunnerWorld, boss: Boss, round: number) {
  const beyond = round - ENDLESS_LAP;
  const { fury } = boss.attacks.signature;
  const partner = world.partners[round];
  const paired = twistsOf(world, round).includes('double');
  const shots = Math.min(FULLEST_PHRASE * ATTACK_PHRASES.length, ENDLESS_SHOTS + beyond - 2 * openings(fury));
  const short = Math.floor((beyond + 1) / 2);
  const rest = (index: number) => (index >= SHORT_RESTS.length - short ? SHORT_RESTS : RESTS)[index];
  const phrases = [OPENING, '', '', rest(0), '', ...fury, rest(1), TURN, '', '', rest(2), '', ...fury, RESTS[3]];
  ATTACK_PHRASES.forEach((at, index) => {
    const riding = partner !== null && PARTNER_PHRASES.includes(at);
    const { attacks } = riding ? partner : boss;
    const pool = VOLLEY_PHRASES.includes(at) ? attacks.volley : paired ? PAIRS : attacks.fury;
    const size = Math.floor((shots + index) / ATTACK_PHRASES.length);
    // Never the same thing twice running, and nobody can slam the counter from up there.
    phrases[at] = choose(world.random, pool.filter((phrase) => openings([phrase]) === size && phrase !== phrases[at - 1] && !(riding && phrase.includes('w'))));
  });
  for (const at of GILDED_PHRASES) phrases[at] = phrases[at].replace(/s(?=[^s]*$)/, '*');
  return phrases;
}

/** All the damage there is to do in a fight, without any jam. */
export function openings(phrases: string[]) {
  const worth: Record<string, number> = { '.': 0, b: 0, n: COUNTER_DAMAGE, v: LONG_DAMAGE, V: LONG_DAMAGE };
  return [...phrases.join('')].reduce((sum, step) => sum + (worth[step] ?? 1), 0);
}

function enterBoss(world: RunnerWorld, section: number) {
  const round = lap(section);
  const furious = endless(section);
  const open = openings(fightOf(world, round));
  const share = TOUGHNESS[round > 0 ? 1 : 0] + TOUGHER * Math.min(TOUGHER_LAPS, Math.max(0, round - ENDLESS_LAP));
  const maxHits = Math.min(open - SPARE_OPENINGS, Math.round(open * share));
  world.boss = { boss: bossOf(world, round), partner: world.partners[round], returns: [], section, lap: round, hits: 0, maxHits, hitAt: -Infinity, hitsBefore: 0, downAt: null, furious, jamAt: null, jams: 0 };
}

/** What a boss does by the beat: turns furious half way, and takes a jar when it stops for breath. */
function bossBeat(world: RunnerWorld, cues: RunnerCue[]) {
  const boss = world.boss;
  if (!boss || boss.downAt !== null) return;
  const beat = Math.floor(world.beat);
  const into = beat - boss.section * BEATS_PER_SECTION;
  if (into === FURIOUS_BEAT) {
    boss.furious = true;
    cues.push({ type: 'furious' });
  }
  if (boss.jamAt !== null && beat >= boss.jamAt + JAM_FLIGHT) {
    boss.jamAt = null;
    boss.jams += 1;
    cues.push({ type: 'splat' });
    hitBoss(world, cues, JAM_DAMAGE);
  } else if (world.jars > 0 && breather(into) && !breather(into - 1)) {
    world.jars -= 1;
    boss.jamAt = beat;
    cues.push({ type: 'throw' });
  }
}

/** Golden shots that have got back to where they came from. */
function landReturns(world: RunnerWorld, cues: RunnerCue[]) {
  const boss = world.boss;
  if (!boss?.returns.length || world.beat < boss.returns[0].until) return;
  const { to } = boss.returns.shift()!;
  cues.push({ type: 'smash', to });
  hitBoss(world, cues, GOLDEN_DAMAGE);
}

/** How fast a boss's shots come on a lap. */
function shotSpeed(world: RunnerWorld, beat: number) {
  return twistsOf(world, lap(Math.floor(beat / BEATS_PER_SECTION))).includes('fast') ? FAST_SHOT_SPEED : SHOT_SPEED;
}

function addEvent(world: RunnerWorld, type: RunnerEvent['type'], kind: ObstacleKind | null, pressBeat: number, extra: Pick<RunnerEvent, 'item' | 'volley' | 'lift' | 'way' | 'from' | 'golden'> = {}) {
  const pressTime = timeAtBeat(pressBeat);
  const image = kind ? OBSTACLE_SPRITES[kind] : null;
  const width = image ? image.width : type === 'spring' ? SPRING_WIDTH : NOTE_WIDTH;
  let centerBeat = beatAtTime(pressTime + AIRTIME / 2);
  // A pan is over the toast on its beat, and a spring under it; a grill starts just after take-off and runs under the float.
  if (type === 'overhead' || type === 'spring' || extra.lift !== undefined) centerBeat = pressBeat;
  else if (isLong(kind)) centerBeat = beatAtTime(pressTime + GRILL_LEAD) + (HIT_HALF_WIDTH + width / 2) / PX_PER_BEAT;
  world.events.push({
    id: world.nextId,
    type,
    kind,
    pressBeat,
    centerBeat,
    width,
    speed: isShot(kind) ? shotSpeed(world, pressBeat) : 1,
    profile: image ? columnProfile(image) : [],
    pressOffset: null,
    resolved: false,
    collected: false,
    ...extra,
  });
  world.nextId += 1;
}

/** Strings notes along the float that starts on a beat, every half beat until it is over the far edge. */
function addTrail(world: RunnerWorld, beat: number) {
  for (const after of [0.5, 1, 1.5, 2]) {
    const floated = timeAtBeat(beat + after) - timeAtBeat(beat) - JUMP_VELOCITY / GRAVITY;
    addEvent(world, 'note', null, beat + after, { lift: NOTE_LIFT - GLIDE_FALL * Math.max(0, floated) });
  }
}

/** Strings notes along the way a spring throws the toast, on every half beat it is up higher than any jump. */
function addArc(world: RunnerWorld, beat: number) {
  for (const after of [0.5, 1, 1.5, 2]) {
    const aired = timeAtBeat(beat + after) - timeAtBeat(beat);
    if (aired > SPRING_RISE + HANG_SECONDS) return;
    const lift = aired < SPRING_RISE ? SPRING_VELOCITY * aired - (GRAVITY * aired * aired) / 2 : SPRING_HEIGHT - HANG_FALL * (aired - SPRING_RISE);
    if (lift < JUMP_HEIGHT + 1.5) continue;
    addEvent(world, 'note', null, beat + after, { lift: Math.max(JUMP_TOP + HIGH_NOTE_REACH + 0.5, lift + TOAST_HEIGHT / 2) });
  }
}

/** Seconds something this wide takes to pass from the toast's front edge to clear of its back. */
function passing(beat: number, width: number, speed = 1) {
  return (HIT_HALF_WIDTH + width / 2) / ((PX_PER_BEAT * speed * bpmAt(beat)) / 60);
}

/** What the capitals and the signatures' own steps are underneath, and how they come over. */
const FANCY: Record<string, { step: string; way?: RunnerEvent['way']; golden?: boolean }> = {
  S: { step: 's' },
  F: { step: 'f' },
  V: { step: 'v' },
  r: { step: 's', way: 'rain' },
  W: { step: 'w', way: 'leap' },
  m: { step: 's', way: 'dark' },
  M: { step: 'f', way: 'dark' },
  '*': { step: 's', golden: true },
};

/** Whether it is the turn of the one on top on this beat, if there is one. They change over phrase by phrase. */
export function partnersTurn(beat: number) {
  const part = fightPart(Math.floor(beat / BEATS_PER_SECTION));
  const phrase = Math.floor((beat % BEATS_PER_SECTION) / PHRASE_BEATS);
  return part < 0 ? phrase === 1 : PARTNER_PHRASES.includes(part * PHRASES_PER_SECTION + phrase);
}

/** Who sends what comes on a beat of a fight, or on the way in: the lap's boss, or the one on its back. */
function senderAt(world: RunnerWorld, beat: number) {
  const round = lap(Math.floor(beat / BEATS_PER_SECTION));
  const boss = bossOf(world, round);
  return (partnersTurn(beat) && world.partners[round]) || boss;
}

/** Lays one phrase step if the toast can make it after what came before, otherwise skips it. */
function placeStep(world: RunnerWorld, mark: string, kind: ObstacleKind | null, beat: number, volley?: Volley) {
  const time = timeAtBeat(beat);
  const sender = senderAt(world, beat);
  const from = sender.id;
  const { step, way, golden } = FANCY[mark] ?? { step: mark };
  const sent = step === 's' || step === 'w' || step === 'v';
  // With the boss beaten the shots still to come are notes, and nothing flies overhead.
  const beaten = world.boss !== null && world.boss.downAt !== null && fightPart(Math.floor(beat / BEATS_PER_SECTION)) >= 0;
  if (beaten && step === 'f') return;
  if (step === 'h' || step === 'f') {
    const overhead = step === 'h' ? 'pan' : sender.high;
    const reach = passing(beat, OBSTACLE_SPRITES[overhead].width, step === 'h' ? 1 : shotSpeed(world, beat));
    // Back on the ground before the pan arrives, or low enough for a high shot, and no jump until it has gone.
    const under = step === 'f' && world.airtime === GLIDE_AIRTIME ? GLIDE_DROP : 0;
    if (time - reach < world.lastPressTime + world.airtime - under + PAN_MARGIN) return;
    addEvent(world, 'overhead', overhead, beat, step === 'h' ? {} : { volley, way, from });
    world.freeAt = Math.max(world.freeAt, time + reach + 0.04);
    return;
  }
  if (time < world.freeAt) return;
  const long = step === 'g' || step === 'G' || step === 't' || (step === 'v' && !beaten);
  // On a lap without butter there is a plain note in its place.
  const dry = step === 'b' && twistsOf(world, lap(Math.floor(beat / BEATS_PER_SECTION))).includes('dry');
  if (step === 'n' || dry || (beaten && sent)) addEvent(world, 'note', null, beat);
  else if (step === 'j') addEvent(world, 'note', null, beat, { item: 'jam' });
  else if (step === 'b') addEvent(world, 'note', null, beat, { item: 'butter' });
  else if (step === 'p') addEvent(world, 'spring', null, beat);
  else if (step === 's') addEvent(world, 'obstacle', sender.low, beat, { volley, way, from, golden });
  else if (step === 'w') addEvent(world, 'obstacle', 'wave', beat, { way, from });
  else if (step === 'v') addEvent(world, 'obstacle', mark === 'V' ? 'flood' : sender.long, beat, { volley, from });
  else if (long) addEvent(world, 'obstacle', step === 'G' ? 'grillLong' : 'grill', beat);
  else addEvent(world, 'obstacle', kind, beat);
  if (step === 't') addTrail(world, beat);
  if (step === 'p') addArc(world, beat);
  world.lastPressTime = time;
  world.airtime = long ? GLIDE_AIRTIME : step === 'p' ? SPRING_AIRTIME : AIRTIME;
  world.freeAt = time + world.airtime + GROUND_TIME;
}

/** A breakdown is a run of notes that turns into a gauntlet, then a few empty beats of build. */
function planBreakdown(world: RunnerWorld, section: number) {
  const start = section * BEATS_PER_SECTION;
  let beat = Math.ceil(Math.max(beatAtTime(world.freeAt), start + 2));
  let jar = false;
  while (beat <= start + BREAKDOWN_NOTES_UNTIL) {
    const due: boolean = !jar && beat >= start + BREAKDOWN_JAR_FROM;
    jar ||= due;
    const step = due ? 'j' : beat < start + BREAKDOWN_MIX_FROM ? 'n' : weighted(world.random, [['n', 3], ['o', 2], ['h', 2]]);
    placeStep(world, step, step === 'o' ? pickObstacle(world.random, section, false) : null, beat);
    let gap = weighted(world.random, [[2, 5], [4, 1], [3, 1]]);
    while (gap < minGapBeats(beat)) gap += 1;
    beat += gap;
  }
  world.nextPhraseBeat = start + BEATS_PER_SECTION;
}

/**
 * Where a step comes among the ones it is shown off with, if any: a volley fills one phrase, and a
 * signature runs over two, with only one of them to a part of the fight.
 */
function volleyOf(phrases: Phrase[], section: number, beat: number): Volley | undefined {
  const start = section * BEATS_PER_SECTION;
  const steps = phrases.map(({ pattern }) => pattern).join('');
  const group = ['SF', 'r', 'V', 'mM'].find((marks) => marks.includes(steps[beat - start]));
  if (!group) return undefined;
  const from = group === 'SF' ? Math.floor((beat - start) / PHRASE_BEATS) * PHRASE_BEATS : 0;
  const to = group === 'SF' ? from + PHRASE_BEATS : steps.length;
  const beats = [...steps].flatMap((step, position) => (position >= from && position < to && group.includes(step) ? [start + position] : []));
  return { first: beats[0], index: beats.indexOf(beat), count: beats.length, quick: endless(section) || fightPart(section) >= FURIOUS_PART };
}

/** Lays out obstacles and notes ahead of the toast. */
function plan(world: RunnerWorld, untilBeat: number) {
  while (world.nextPhraseBeat < untilBeat) {
    const start = world.nextPhraseBeat;
    const section = Math.floor(start / BEATS_PER_SECTION);
    if (sectionKind(section) === 'breakdown') {
      planBreakdown(world, section);
      continue;
    }
    if (world.phrases?.section !== section) world.phrases = { section, set: phrasesFor(world, section) };
    // The first beats of the run stay empty so there is time to find the beat.
    const phrase = world.phrases.set[Math.floor((start - section * BEATS_PER_SECTION) / PHRASE_BEATS)];
    const { set } = world.phrases;
    [...phrase.pattern].forEach((step, position) => {
      const beat = start + position;
      if (step !== '.' && beat >= world.startBeat + FIRST_PRESS_BEAT) placeStep(world, step, phrase.kinds[position], beat, volleyOf(set, section, beat));
    });
    world.nextPhraseBeat = start + PHRASE_BEATS;
  }
}

/** Horizontal distance in pixels from the toast's centre to an event's centre. */
export function eventOffset(world: RunnerWorld, event: RunnerEvent) {
  return (event.centerBeat - world.beat) * PX_PER_BEAT * event.speed;
}

export function noteLift(event: RunnerEvent) {
  return event.lift ?? NOTE_LIFT;
}

function takeOff(world: RunnerWorld, cues: RunnerCue[]) {
  world.velocity = JUMP_VELOCITY;
  world.glideTime = 0;
  world.hang = 0;
  world.sprung = false;
  // Only a jump held from take-off floats; a press while falling is just a buffered jump.
  world.holding = world.pressing;
  world.bufferedUntil = -Infinity;
  cues.push({ type: 'jump' });

  // Match the take-off to the nearest obstacle or spring still waiting for a jump.
  let match: RunnerEvent | null = null;
  let best = GOOD_WINDOW;
  for (const event of world.events) {
    if ((event.type !== 'obstacle' && event.type !== 'spring') || event.resolved || event.pressOffset !== null) continue;
    const offset = world.songTime - timeAtBeat(event.pressBeat);
    if (Math.abs(offset) <= best) {
      best = Math.abs(offset);
      match = event;
    }
  }
  if (!match) return;
  match.pressOffset = world.songTime - timeAtBeat(match.pressBeat);
  if (match.type === 'spring') bounce(world, match, cues);
}

function gradeOf(offset: number): Grade {
  return Math.abs(offset) <= PERFECT_WINDOW ? 'perfect' : 'good';
}

/** Off a spring: up past the top of any jump, then a moment of hanging there. The button has no more say in it. */
function bounce(world: RunnerWorld, event: RunnerEvent, cues: RunnerCue[]) {
  event.resolved = true;
  world.velocity = SPRING_VELOCITY;
  world.holding = false;
  world.hang = HANG_SECONDS;
  world.sprung = true;
  const grade = gradeOf(event.pressOffset!);
  countHit(world, cues);
  cues.push({ type: 'spring', event, grade, points: award(world, grade === 'perfect' ? 10 : 5) });
}

/** Writes an input down as the ticks since the one before it, doubled, and one more for a press. */
function record(world: RunnerWorld, down: boolean) {
  world.inputs.push(2 * (world.tick - world.inputTick) + (down ? 1 : 0));
  world.inputTick = world.tick;
}

export function press(world: RunnerWorld): RunnerCue[] {
  const cues: RunnerCue[] = [];
  if (world.over) return cues;
  record(world, true);
  world.pressing = true;
  if (grounded(world)) takeOff(world, cues);
  // Pressed just before landing: jump the moment the toast touches down.
  else world.bufferedUntil = world.songTime + JUMP_BUFFER;
  return cues;
}

/** Button let go: the float, if any, ends and the toast falls. */
export function release(world: RunnerWorld) {
  if (world.over || (!world.pressing && !world.holding)) return;
  record(world, false);
  world.pressing = false;
  world.holding = false;
}

/** Whether the toast is floating right now, for the trail behind it. */
export function gliding(world: RunnerWorld) {
  return world.holding && !grounded(world) && world.velocity <= -GLIDE_FALL + 1 && world.glideTime > 0 && world.glideTime < MAX_GLIDE;
}

function resolveObstacle(world: RunnerWorld, event: RunnerEvent, cues: RunnerCue[]) {
  event.resolved = true;
  world.met += 1;
  const offset = event.pressOffset;
  if (offset === null) {
    // Cleared, but not on the beat: the toast survives and the combo does not.
    cues.push({ type: 'judge', grade: 'offbeat', points: 0, event });
    breakCombo(world, cues);
    return;
  }
  const grade = gradeOf(offset);
  // Right on the beat a golden one goes back, and does its damage when it gets there.
  const returned = event.golden && event.kind && event.from && grade === 'perfect' && fighting(world);
  world.onBeat += 1;
  countHit(world, cues, returned ? 0 : isLong(event.kind) ? LONG_DAMAGE : 1);
  if (returned) {
    world.boss!.returns.push({ kind: event.kind!, to: event.from!, from: world.beat, until: world.beat + RETURN_BEATS });
    cues.push({ type: 'reflect', event });
  }
  const points = award(world, grade === 'perfect' ? 10 : 5);
  cues.push({ type: 'judge', grade, points, event });
}

/**
 * Pixels an obstacle gives away on each side and on top. A slow obstacle takes longer to pass, which
 * makes the opening the least forgiving part of the run, so the first sections give away more.
 */
function forgiveness(event: RunnerEvent) {
  const section = Math.floor(event.pressBeat / BEATS_PER_SECTION);
  return section === 0 ? 3 : section === 1 ? 2 : 1;
}

/** Whether the toast has butter on it, which takes the next hit for it. */
export function isButtered(world: RunnerWorld) {
  return world.spare > SPARE_HITS;
}

function pickUp(world: RunnerWorld, event: RunnerEvent, cues: RunnerCue[]) {
  if (event.item === 'jam') world.jars = Math.min(MAX_JARS, world.jars + 1);
  if (event.item !== 'butter') return;
  cues.push({ type: 'butter', event, healed: world.spare < SPARE_HITS });
  world.spare = Math.min(BUTTERED_HITS, world.spare + 1);
}

/** Takes a hit. The first one costs the combo and lets the toast run on; the next one ends the run. */
function takeHit(world: RunnerWorld, event: RunnerEvent, cues: RunnerCue[]) {
  // Still shaking off the last hit: this one passes without a word, or a point.
  if (hurting(world)) {
    event.resolved = true;
    return;
  }
  world.met += 1;
  world.scratched = true;
  if (world.spare <= 0) {
    world.over = true;
    cues.push({ type: 'crash', event });
    return;
  }
  event.resolved = true;
  const buttered = isButtered(world);
  world.spare -= 1;
  world.hurtUntil = world.songTime + HURT_SECONDS;
  cues.push({ type: 'hurt', event, buttered });
  breakCombo(world, cues);
}

function collides(world: RunnerWorld, event: RunnerEvent) {
  const spare = forgiveness(event);
  const left = eventOffset(world, event) - event.width / 2;
  if (left >= HIT_HALF_WIDTH) return false;
  for (let column = 0; column < event.width; column += 1) {
    const x = left + column;
    if (x + 1 <= -HIT_HALF_WIDTH + spare || x >= HIT_HALF_WIDTH - spare) continue;
    if (event.profile[column] - spare > world.lift) return true;
  }
  return false;
}

// A pan hangs with its bottom just above a standing toast, and its chain all the way up: any jump under it hits.
const PAN_BOTTOM = TOAST_HEIGHT + 3;
// A shot has nothing over it, so it flies where the top of a jump is: well clear of a standing toast,
// and square in the way of a jumping one.
const HIGH_SHOT_BOTTOM = 30;

/** How far off the counter the bottom of something overhead is. */
export function overheadBottom(kind: ObstacleKind | null) {
  return isShot(kind) ? HIGH_SHOT_BOTTOM : PAN_BOTTOM;
}

function hitsOverhead(world: RunnerWorld, event: RunnerEvent) {
  const offset = eventOffset(world, event);
  if (offset + event.width / 2 <= -HIT_HALF_WIDTH + 1 || offset - event.width / 2 >= HIT_HALF_WIDTH - 1) return false;
  const bottom = overheadBottom(event.kind);
  // Only what is really touched counts, and going over the top of a shot would not be touching it.
  if (isShot(event.kind) && world.lift >= bottom + OBSTACLE_SPRITES[event.kind].height - 1) return false;
  return world.lift + TOAST_HEIGHT - 1 > bottom;
}

function touchesNote(world: RunnerWorld, event: RunnerEvent) {
  const centre = world.lift + TOAST_HEIGHT / 2;
  return Math.abs(eventOffset(world, event)) <= 6 && Math.abs(centre - noteLift(event)) <= (noteLift(event) > JUMP_TOP ? HIGH_NOTE_REACH : NOTE_REACH);
}

/** Moves the song, and the counter with it, and does whatever the beats it passes call for. */
function playTo(world: RunnerWorld, songTime: number, cues: RunnerCue[]) {
  const previousBeat = world.beat;
  world.songTime = songTime;
  world.beat = beatAtTime(world.songTime);
  if (Math.floor(world.beat) > Math.floor(previousBeat)) {
    world.score += 1;
    cues.push({ type: 'beat', beat: Math.floor(world.beat) });
    const section = Math.floor(world.beat / BEATS_PER_SECTION);
    if (section > Math.floor(previousBeat / BEATS_PER_SECTION)) {
      const part = fightPart(section);
      if (section * BEATS_PER_SECTION === roadStart(lap(section))) startLap(world, lap(section));
      if (part < 0 && (!world.boss || world.boss.downAt === null)) world.boss = null;
      else if (part === 0) enterBoss(world, section);
      cues.push({ type: 'section', section, kind: sectionKind(section) });
      if (part === 0 && world.startBeat <= roadStart(lap(section))) {
        const points = ROAD_POINTS * (lap(section) + 1);
        world.score += points;
        cues.push({ type: 'road', points });
      }
    }
    bossBeat(world, cues);
    // One that went down late is remembered a little way into the next road.
    const downAt = world.boss?.downAt ?? null;
    if (downAt !== null && fightPart(section) < 0 && world.beat >= comeback(downAt) + ENCORE_BEATS) world.boss = null;
  }
  if (previousBeat < world.feverUntil && world.beat >= world.feverUntil) cues.push({ type: 'fever', on: false });
}

function fly(world: RunnerWorld, dt: number, cues: RunnerCue[]) {
  if (grounded(world)) return;
  world.velocity -= GRAVITY * dt;
  if (world.hang > 0 && world.velocity < -HANG_FALL) {
    world.velocity = -HANG_FALL;
    world.hang -= dt;
  } else if (world.holding && world.velocity < -GLIDE_FALL && world.glideTime < MAX_GLIDE) {
    world.velocity = -GLIDE_FALL;
    world.glideTime += dt;
  }
  world.lift += world.velocity * dt;
  if (world.lift <= 0) {
    world.lift = 0;
    world.velocity = 0;
    world.sprung = false;
    world.landedAt = world.songTime;
    cues.push({ type: 'land' });
    if (world.songTime <= world.bufferedUntil) takeOff(world, cues);
  }
}

/** The song time of a scene, for the band to come in on. Its own clock, as the world's has stopped. */
export function sceneSongTime({ age, to }: Scene) {
  return to - (SCENE_SECONDS - age);
}

function playScene(world: RunnerWorld, scene: Scene, dt: number, cues: RunnerCue[]) {
  const boss = world.boss!.boss;
  scene.age += dt;
  while (scene.step < boss.fall.length && scene.age >= boss.fall[scene.step]) {
    cues.push({ type: 'fall', boss: boss.id, step: scene.step });
    scene.step += 1;
  }
  const coasting = scene.age - HIT_STOP;
  if (coasting <= 0) return;
  // Slowing evenly from full speed covers half the ground, so it takes twice the time.
  const way = scene.to - scene.from;
  playTo(world, coasting >= 2 * way ? scene.to : scene.from + coasting - (coasting * coasting) / (4 * way), cues);
  fly(world, dt, cues);
  if (scene.age < SCENE_SECONDS) return;
  world.scene = null;
  cues.push({ type: 'bossGone', boss: boss.id, points: scene.points, healed: scene.healed });
}

/** Moves everything on by one tick. */
function advance(world: RunnerWorld, cues: RunnerCue[]) {
  world.tick += 1;
  plan(world, world.beat + (fightPart(Math.floor(world.beat / BEATS_PER_SECTION)) < 0 ? ROAD_PLAN : FIGHT_PLAN));
  if (world.scene) {
    playScene(world, world.scene, TICK, cues);
    return;
  }
  playTo(world, world.songTime + TICK, cues);
  landReturns(world, cues);
  fly(world, TICK, cues);

  for (const event of world.events) {
    if (event.resolved) continue;
    const offset = eventOffset(world, event);
    if (event.type === 'note') {
      if (touchesNote(world, event)) {
        event.resolved = true;
        event.collected = true;
        // Every note a boss leaves open is for hitting back with.
        countHit(world, cues, event.item === 'butter' ? 0 : COUNTER_DAMAGE);
        pickUp(world, event, cues);
        cues.push({ type: 'note', points: award(world, 15), event });
      } else if (offset < -10) {
        event.resolved = true;
      }
      continue;
    }
    if (event.type === 'spring') {
      // Run over without a jump it does no harm, but the run of hits is gone.
      if (world.songTime - timeAtBeat(event.pressBeat) <= GOOD_WINDOW) continue;
      event.resolved = true;
      cues.push({ type: 'judge', grade: 'offbeat', points: 0, event });
      breakCombo(world, cues);
      continue;
    }
    if (event.type === 'overhead') {
      if (hitsOverhead(world, event)) {
        takeHit(world, event, cues);
        if (world.over) return;
        continue;
      }
      if (offset + event.width / 2 < -HIT_HALF_WIDTH) {
        event.resolved = true;
        world.met += 1;
        world.onBeat += 1;
        countHit(world, cues);
        cues.push({ type: 'dodge', points: award(world, 5), event });
      }
      continue;
    }
    if (collides(world, event)) {
      takeHit(world, event, cues);
      if (world.over) return;
      continue;
    }
    if (offset + event.width / 2 < -HIT_HALF_WIDTH) resolveObstacle(world, event, cues);
  }
}

/** Plays whole ticks, for as long as the run lasts. */
export function playTicks(world: RunnerWorld, ticks: number): RunnerCue[] {
  const cues: RunnerCue[] = [];
  for (let left = ticks; left > 0 && !world.over; left -= 1) advance(world, cues);
  world.events = world.events.filter((event) => eventOffset(world, event) > -80);
  return cues;
}

/**
 * Advances the world by a frame: as many ticks as fit in it, with the rest kept for the next one.
 * Long frames are capped so a stall cannot skip an obstacle.
 */
export function step(world: RunnerWorld, frameSeconds: number): RunnerCue[] {
  if (world.over) return [];
  const seconds = world.spill + Math.min(MAX_FRAME, Math.max(0, frameSeconds));
  const ticks = Math.floor(seconds * TICKS_PER_SECOND + 1e-6);
  world.spill = Math.max(0, seconds - ticks * TICK);
  return playTicks(world, ticks);
}
