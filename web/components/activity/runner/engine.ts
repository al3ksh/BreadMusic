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
// drop ends in a boss firing on the beat (see bosses.ts). Hits wear it down, and beating it gives
// back a lost life and turns the rest of its shots into notes. The first three times round meet a new
// boss each and are the song proper. After that the run is endless: busier phrases, furious bosses in
// any order and a tempo that keeps climbing, up to a ceiling that can still be played.
// Hits in a row charge fever, a few bars of double points. The first mistake only toasts the bread;
// the second one burns it.
//
// Sections are built from authored eight-beat phrases rather than random gaps, and every press
// is on a beat, so a player keeping count can jump without looking: a phrase plays twice so it
// can be learned, then a twist and a fill. Pans hang from above and must be run
// under, and grills are too long for a plain jump: holding the button past the top of a jump
// turns the fall into a slow float.

import { BOSSES, type Boss } from './bosses';
import { columnProfile, isLong, isShot, OBSTACLE_SPRITES, TOAST_HEIGHT, TOAST_WIDTH, type ObstacleKind } from './sprites';

export const PX_PER_BEAT = 56;
export const TOAST_X = 24;
export const TOAST_CENTER = TOAST_X + TOAST_WIDTH / 2;
export const BEATS_PER_SECTION = 32;

const START_BPM = 124;
const BPM_STEP = 6;
// The song proper tops out here.
const SONG_BPM = 172;
// Endless goes up a step each time round to this. Much past it a held jump runs into the next press.
const MAX_BPM = 196;

// A quick, heavy arc, so jumps two beats apart still fit at full tempo.
const GRAVITY = 1900;
// Every jump has the same arc, so a press on the beat always peaks over the obstacle.
const JUMP_VELOCITY = 396;
export const AIRTIME = (2 * JUMP_VELOCITY) / GRAVITY;
export const JUMP_HEIGHT = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);

// Holding past the top of a jump caps the fall at this speed, for at most MAX_GLIDE seconds.
const GLIDE_FALL = 28;
const MAX_GLIDE = 1.1;
// Air time of a full float, from take-off back to the ground.
const GLIDE_AIRTIME = (() => {
  const apex = JUMP_VELOCITY / GRAVITY;
  const lowest = JUMP_HEIGHT - GLIDE_FALL * MAX_GLIDE;
  const fall = (-GLIDE_FALL + Math.sqrt(GLIDE_FALL * GLIDE_FALL + 2 * GRAVITY * lowest)) / GRAVITY;
  return apex + MAX_GLIDE + fall;
})();
// A grill's near edge meets the toast this long after the ideal press, safely off the ground.
const GRILL_LEAD = 0.15;
// Room a pan leaves after the jump before it, enough for a press that is late but still good.
const PAN_MARGIN = 0.09;

const PERFECT_WINDOW = 0.055;
const GOOD_WINDOW = 0.1;
const JUMP_BUFFER = 0.1;
const FIRST_PRESS_BEAT = 4;
// Time a player needs between two jumps: the airtime plus a moment on the ground.
const GROUND_TIME = 0.1;
const MIN_GAP_SECONDS = AIRTIME + GROUND_TIME;
const SUBSTEP = 1 / 240;
const MAX_FRAME = 0.05;

/** Hits the toast can take before one ends the run. */
const SPARE_HITS = 1;
/** After a hit nothing can touch the toast for this long, enough to find the beat again. */
export const HURT_SECONDS = 1.3;

/** Hits in a row that charge fever, and how long it then lasts. */
export const FEVER_CHARGE = 24;
export const FEVER_BEATS = 16;
// Notes stop this many beats into a breakdown; the rest of it is the build into the drop.
const BREAKDOWN_NOTES_UNTIL = 26;
// From this many beats in, a breakdown mixes obstacles and pans in among the notes.
const BREAKDOWN_MIX_FROM = 14;

/** Boss shots cover the ground this much faster than the scenery, so they read as thrown. */
export const SHOT_SPEED = 1.25;
/** Points for beating the first boss. Each one after is worth that much more again. */
const BOSS_POINTS = 250;
/** Beats after a boss goes down with nothing in them that can hurt: time to enjoy it. */
export const REST_BEATS = 4;

export type SectionKind = 'intro' | 'verse' | 'chorus' | 'breakdown' | 'drop' | 'boss';
const SONG_CYCLE: SectionKind[] = ['verse', 'chorus', 'breakdown', 'drop', 'boss'];

export function sectionKind(section: number): SectionKind {
  return section <= 0 ? 'intro' : SONG_CYCLE[(section - 1) % SONG_CYCLE.length];
}

/** How many times the song has gone round, which sets how busy a section of each kind is. */
export function lap(section: number) {
  return Math.floor(Math.max(0, section - 1) / SONG_CYCLE.length);
}

/** The lap from which there is no end to it: every boss has been met once. */
export const ENDLESS_LAP = BOSSES.length;
/** The first section of the endless laps. */
export const ENDLESS_SECTION = 1 + SONG_CYCLE.length * ENDLESS_LAP;
/** The section the tempo stops climbing at. */
const MAX_SECTION = 1 + SONG_CYCLE.length * (ENDLESS_LAP + (MAX_BPM - SONG_BPM) / BPM_STEP - 1);

export function endless(section: number) {
  return lap(section) >= ENDLESS_LAP;
}

// Toast hitbox, relative to the toast's centre column.
const HIT_HALF_WIDTH = TOAST_WIDTH / 2 - 2;
const NOTE_WIDTH = 6;
const NOTE_LIFT = JUMP_HEIGHT + TOAST_HEIGHT / 2 - 2;

const SECTION_START = Array.from({ length: MAX_SECTION + 1 }, () => 0);
for (let section = 1; section <= MAX_SECTION; section += 1) {
  SECTION_START[section] = SECTION_START[section - 1] + (BEATS_PER_SECTION * 60) / bpmOfSection(section - 1);
}

function bpmOfSection(section: number) {
  const climb = endless(section) ? BPM_STEP * (lap(section) - ENDLESS_LAP + 1) : 0;
  return Math.min(MAX_BPM, Math.min(SONG_BPM, START_BPM + BPM_STEP * Math.max(0, section)) + climb);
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
  /** Obstacles are jumped, notes are jumped for, overhead pans are run under. */
  type: 'obstacle' | 'note' | 'overhead';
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
  /** The beat a boss sends it on, once the screen has settled which. */
  sentBeat?: number;
};

export type RunnerCue =
  | { type: 'beat'; beat: number }
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'judge'; grade: Grade | 'offbeat'; points: number; event: RunnerEvent }
  | { type: 'note'; points: number; event: RunnerEvent }
  | { type: 'dodge'; points: number; event: RunnerEvent }
  | { type: 'hurt'; event: RunnerEvent }
  | { type: 'crash'; event: RunnerEvent }
  | { type: 'section'; section: number; kind: SectionKind }
  | { type: 'fever'; on: boolean }
  | { type: 'bossHit' }
  | { type: 'bossDown'; points: number; healed: boolean };

export type RunnerBoss = {
  boss: Boss;
  section: number;
  /** How many bosses came before it. */
  lap: number;
  hits: number;
  maxHits: number;
  /** Song time of the last hit it took, and the beat it went down on. */
  hitAt: number;
  downAt: number | null;
};

export type RunnerWorld = {
  random: () => number;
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
  events: RunnerEvent[];
  /** Start of the next phrase still to be laid out. */
  nextPhraseBeat: number;
  /** Planning: song time of the last laid out press, and the earliest a next press can come. */
  lastPressTime: number;
  airtime: number;
  freeAt: number;
  phrases: { section: number; set: Phrase[] } | null;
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
  boss: RunnerBoss | null;
  /** Who turns up, lap by lap, settled as far ahead as anyone has asked. */
  bossOrder: Boss[];
  bossesBeaten: number;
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

export function createWorld(seed = Math.floor(Math.random() * 2 ** 32)): RunnerWorld {
  return {
    random: seeded(seed),
    songTime: 0,
    beat: 0,
    lift: 0,
    velocity: 0,
    bufferedUntil: -Infinity,
    landedAt: -Infinity,
    pressing: false,
    holding: false,
    glideTime: 0,
    events: [],
    nextPhraseBeat: 0,
    lastPressTime: -Infinity,
    airtime: AIRTIME,
    freeAt: timeAtBeat(FIRST_PRESS_BEAT),
    phrases: null,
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
    boss: null,
    bossOrder: [...BOSSES],
    bossesBeaten: 0,
    toasted: [],
    over: false,
  };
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

/** The boss of a lap: each one in turn, then any but the one before. */
function bossOf(world: RunnerWorld, round: number) {
  while (world.bossOrder.length <= round) {
    const last = world.bossOrder[world.bossOrder.length - 1];
    world.bossOrder.push(choose(world.random, BOSSES.filter((boss) => boss !== last)));
  }
  return world.bossOrder[round];
}

function hitBoss(world: RunnerWorld, cues: RunnerCue[]) {
  const boss = world.boss;
  if (!boss || boss.downAt !== null) return;
  boss.hits += 1;
  boss.hitAt = world.songTime;
  if (boss.hits < boss.maxHits) {
    cues.push({ type: 'bossHit' });
    return;
  }
  boss.downAt = world.beat;
  world.bossesBeaten += 1;
  world.toasted.push(boss.lap);
  const points = BOSS_POINTS * (boss.lap + 1);
  world.score += points;
  const healed = world.spare < SPARE_HITS;
  if (healed) world.spare = SPARE_HITS;
  // Whatever it had already thrown goes with it, or comes down as notes. So does the start of the
  // next section when it went down late, so there is always a bar to breathe.
  world.events = world.events.flatMap((event) => {
    const thrown = isShot(event.kind) || event.kind === boss.boss.long;
    if (event.resolved || event.type === 'note' || (!thrown && event.pressBeat >= world.beat + REST_BEATS)) return [event];
    const note = { ...event, centerBeat: beatAtTime(timeAtBeat(event.pressBeat) + AIRTIME / 2) };
    // Out of the way at once, even for whoever is halfway through this frame's list.
    event.resolved = true;
    if (event.type === 'overhead' || event.pressBeat < world.beat + 1) return [];
    return [{ ...note, type: 'note' as const, kind: null, width: NOTE_WIDTH, speed: 1, profile: [], pressOffset: null }];
  });
  cues.push({ type: 'bossDown', points, healed });
}

function countHit(world: RunnerWorld, cues: RunnerCue[]) {
  world.combo += 1;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  hitBoss(world, cues);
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
// 'g' grill, 'G' long grill. A boss adds 's' low shot, 'f' high shot and 'v' long one. A section
// plays A, A, B, C: the first phrase twice so it can be learned, a twist, then a fill.
// Every phrase fits at full tempo, so nothing is ever dropped from the pattern: presses are at
// least two beats apart and never on the last beat, a pan comes two beats after a press, and a
// grill is followed by five quiet beats and only starts in the first half of a phrase.
type PhrasePool = { a: string[]; b: string[]; c: string[] };
type Phrase = { pattern: string; kinds: (ObstacleKind | null)[] };

const INTRO: PhrasePool = {
  a: ['o...o...'],
  b: ['o...o.o.', 'o...o.n.'],
  c: ['o.o.o...', 'o.o.n.n.'],
};

// Indexed by lap: pans first turn up in the first chorus and grills in the first drop, then
// everything mixes from the second time round. The last pool is the endless one. Three beats then three then two, as in 'o..o..o.',
// is the busiest it gets off the half notes.
const PHRASES: Record<'verse' | 'chorus' | 'drop', PhrasePool[]> = {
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
      b: ['G....ho.', 'h.o.h.o.', 'O.ho.ho.'],
      c: ['o.o.o.o.', 'O.hO.ho.', 'g....O..'],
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
      b: ['G....o..', 'h.h.o.o.', 'o.ho.ho.'],
      c: ['h.o.h.o.', 'g....ho.', 'O.hO.ho.'],
    },
    {
      a: ['g....ho.', 'O.hO.ho.', 'o.ho.ho.', 'O.hg....'],
      b: ['G....ho.', 'O.o.O.o.', 'h.h.o.o.'],
      c: ['O.hO.ho.', 'g....ho.', 'h.o.o.o.'],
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
      b: ['O.ho.ho.', 'G....ho.', 'o.o.o.o.'],
      c: ['o.o.o.o.', 'O.hO.ho.', 'g....ho.'],
    },
    {
      a: ['O.hg....', 'G....ho.', 'O.hO.ho.', 'g....O..'],
      b: ['O.O.O.o.', 'G....ho.', 'o.ho.ho.'],
      c: ['O.hO.ho.', 'o.o.o.o.', 'g....ho.'],
    },
  ],
};

function choose<T>(random: () => number, options: T[]): T {
  return options[Math.floor(random() * options.length)];
}

function phrasesFor(world: RunnerWorld, section: number): Phrase[] {
  const kind = sectionKind(section);
  if (kind === 'boss') {
    const set = choose(world.random, bossOf(world, lap(section)).sets[endless(section) ? 1 : 0]);
    return set.map((pattern) => ({ pattern, kinds: [...pattern].map(() => null) }));
  }
  const pool = kind === 'intro' ? INTRO : PHRASES[kind as 'verse' | 'chorus' | 'drop'][endless(section) ? 2 : Math.min(1, lap(section))];
  const make = (pattern: string): Phrase => ({
    pattern,
    kinds: [...pattern].map((step) => (step === 'o' || step === 'O' ? pickObstacle(world.random, section, step === 'O') : null)),
  });
  const first = make(choose(world.random, pool.a));
  return [first, first, make(choose(world.random, pool.b)), make(choose(world.random, pool.c))];
}

function addEvent(world: RunnerWorld, type: RunnerEvent['type'], kind: ObstacleKind | null, pressBeat: number) {
  const pressTime = timeAtBeat(pressBeat);
  const image = kind ? OBSTACLE_SPRITES[kind] : null;
  const width = image ? image.width : NOTE_WIDTH;
  let centerBeat = beatAtTime(pressTime + AIRTIME / 2);
  // A pan is over the toast on its beat; a grill starts just after take-off and runs under the float.
  if (type === 'overhead') centerBeat = pressBeat;
  else if (isLong(kind)) centerBeat = beatAtTime(pressTime + GRILL_LEAD) + (HIT_HALF_WIDTH + width / 2) / PX_PER_BEAT;
  world.events.push({
    id: world.nextId,
    type,
    kind,
    pressBeat,
    centerBeat,
    width,
    speed: isShot(kind) ? SHOT_SPEED : 1,
    profile: image ? columnProfile(image) : [],
    pressOffset: null,
    resolved: false,
    collected: false,
  });
  world.nextId += 1;
}

/** Seconds something this wide takes to pass from the toast's front edge to clear of its back. */
function passing(beat: number, width: number, speed = 1) {
  return (HIT_HALF_WIDTH + width / 2) / ((PX_PER_BEAT * speed * bpmAt(beat)) / 60);
}

/** Lays one phrase step if the toast can make it after what came before, otherwise skips it. */
function placeStep(world: RunnerWorld, step: string, kind: ObstacleKind | null, beat: number) {
  const time = timeAtBeat(beat);
  const boss = bossOf(world, lap(Math.floor(beat / BEATS_PER_SECTION)));
  // With the boss beaten the shots still to come are notes, and nothing flies overhead.
  const beaten = world.boss !== null && world.boss.downAt !== null;
  if (beaten && step === 'f') return;
  if (step === 'h' || step === 'f') {
    const overhead = step === 'h' ? 'pan' : boss.high;
    const reach = passing(beat, OBSTACLE_SPRITES[overhead].width, step === 'h' ? 1 : SHOT_SPEED);
    // Back on the ground before the pan arrives, and no jump until it has gone.
    if (time - reach < world.lastPressTime + world.airtime + PAN_MARGIN) return;
    addEvent(world, 'overhead', overhead, beat);
    world.freeAt = Math.max(world.freeAt, time + reach + 0.04);
    return;
  }
  if (time < world.freeAt) return;
  const long = step === 'g' || step === 'G' || (step === 'v' && !beaten);
  if (step === 'n' || (beaten && (step === 's' || step === 'v'))) addEvent(world, 'note', null, beat);
  else if (step === 's') addEvent(world, 'obstacle', boss.low, beat);
  else if (step === 'v') addEvent(world, 'obstacle', boss.long, beat);
  else if (long) addEvent(world, 'obstacle', step === 'g' ? 'grill' : 'grillLong', beat);
  else addEvent(world, 'obstacle', kind, beat);
  world.lastPressTime = time;
  world.airtime = long ? GLIDE_AIRTIME : AIRTIME;
  world.freeAt = time + world.airtime + GROUND_TIME;
}

/** A breakdown is a run of notes that turns into a gauntlet, then a few empty beats of build. */
function planBreakdown(world: RunnerWorld, section: number) {
  const start = section * BEATS_PER_SECTION;
  let beat = Math.ceil(Math.max(beatAtTime(world.freeAt), start + 2));
  while (beat <= start + BREAKDOWN_NOTES_UNTIL) {
    const step = beat < start + BREAKDOWN_MIX_FROM ? 'n' : weighted(world.random, [['n', 3], ['o', 2], ['h', 2]]);
    placeStep(world, step, step === 'o' ? pickObstacle(world.random, section, false) : null, beat);
    let gap = weighted(world.random, [[2, 5], [4, 1], [3, 1]]);
    while (gap < minGapBeats(beat)) gap += 1;
    beat += gap;
  }
  world.nextPhraseBeat = start + BEATS_PER_SECTION;
}

/** Lays out obstacles and notes ahead of the toast, far enough to fill the visible width. */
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
    const phrase = world.phrases.set[Math.floor((start - section * BEATS_PER_SECTION) / 8)];
    [...phrase.pattern].forEach((step, position) => {
      const beat = start + position;
      if (step !== '.' && beat >= FIRST_PRESS_BEAT) placeStep(world, step, phrase.kinds[position], beat);
    });
    world.nextPhraseBeat = start + 8;
  }
}

/** Horizontal distance in pixels from the toast's centre to an event's centre. */
export function eventOffset(world: RunnerWorld, event: RunnerEvent) {
  return (event.centerBeat - world.beat) * PX_PER_BEAT * event.speed;
}

export function noteLift() {
  return NOTE_LIFT;
}

function takeOff(world: RunnerWorld, cues: RunnerCue[]) {
  world.velocity = JUMP_VELOCITY;
  world.glideTime = 0;
  // Only a jump held from take-off floats; a press while falling is just a buffered jump.
  world.holding = world.pressing;
  world.bufferedUntil = -Infinity;
  cues.push({ type: 'jump' });

  // Match the take-off to the nearest obstacle still waiting for a jump.
  let match: RunnerEvent | null = null;
  let best = GOOD_WINDOW;
  for (const event of world.events) {
    if (event.type !== 'obstacle' || event.resolved || event.pressOffset !== null) continue;
    const offset = world.songTime - timeAtBeat(event.pressBeat);
    if (Math.abs(offset) <= best) {
      best = Math.abs(offset);
      match = event;
    }
  }
  if (match) match.pressOffset = world.songTime - timeAtBeat(match.pressBeat);
}

export function press(world: RunnerWorld): RunnerCue[] {
  const cues: RunnerCue[] = [];
  if (world.over) return cues;
  world.pressing = true;
  if (grounded(world)) takeOff(world, cues);
  // Pressed just before landing: jump the moment the toast touches down.
  else world.bufferedUntil = world.songTime + JUMP_BUFFER;
  return cues;
}

/** Button let go: the float, if any, ends and the toast falls. */
export function release(world: RunnerWorld) {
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
  const grade: Grade = Math.abs(offset) <= PERFECT_WINDOW ? 'perfect' : 'good';
  world.onBeat += 1;
  countHit(world, cues);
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

/** Takes a hit. The first one costs the combo and lets the toast run on; the next one ends the run. */
function takeHit(world: RunnerWorld, event: RunnerEvent, cues: RunnerCue[]) {
  // Still shaking off the last hit: this one passes without a word, or a point.
  if (hurting(world)) {
    event.resolved = true;
    return;
  }
  world.met += 1;
  if (world.spare <= 0) {
    world.over = true;
    cues.push({ type: 'crash', event });
    return;
  }
  event.resolved = true;
  world.spare -= 1;
  world.hurtUntil = world.songTime + HURT_SECONDS;
  cues.push({ type: 'hurt', event });
  breakCombo(world, cues);
}

function collides(world: RunnerWorld, event: RunnerEvent) {
  const spare = forgiveness(event);
  const left = eventOffset(world, event) - event.width / 2;
  for (let column = 0; column < event.width; column += 1) {
    const x = left + column;
    if (x + 1 <= -HIT_HALF_WIDTH + spare || x >= HIT_HALF_WIDTH - spare) continue;
    if (event.profile[column] - spare > world.lift) return true;
  }
  return false;
}

// A pan hangs with its bottom just above a standing toast: any jump under it hits.
const PAN_BOTTOM = TOAST_HEIGHT + 3;

export function panBottom() {
  return PAN_BOTTOM;
}

function hitsOverhead(world: RunnerWorld, event: RunnerEvent) {
  const offset = eventOffset(world, event);
  if (offset + event.width / 2 <= -HIT_HALF_WIDTH + 1 || offset - event.width / 2 >= HIT_HALF_WIDTH - 1) return false;
  return world.lift + TOAST_HEIGHT - 1 > PAN_BOTTOM;
}

function touchesNote(world: RunnerWorld, event: RunnerEvent) {
  const centre = world.lift + TOAST_HEIGHT / 2;
  return Math.abs(eventOffset(world, event)) <= 6 && Math.abs(centre - NOTE_LIFT) <= 8;
}

function substep(world: RunnerWorld, dt: number, cues: RunnerCue[]) {
  const previousBeat = world.beat;
  world.songTime += dt;
  world.beat = beatAtTime(world.songTime);
  if (Math.floor(world.beat) > Math.floor(previousBeat)) {
    world.score += 1;
    cues.push({ type: 'beat', beat: Math.floor(world.beat) });
    const section = Math.floor(world.beat / BEATS_PER_SECTION);
    if (section > Math.floor(previousBeat / BEATS_PER_SECTION)) {
      const kind = sectionKind(section);
      const round = lap(section);
      const boss = bossOf(world, round);
      world.boss = kind === 'boss' ? { boss, section, lap: round, hits: 0, maxHits: boss.hits[endless(section) ? 1 : 0], hitAt: -Infinity, downAt: null } : null;
      cues.push({ type: 'section', section, kind });
    }
  }
  if (previousBeat < world.feverUntil && world.beat >= world.feverUntil) cues.push({ type: 'fever', on: false });

  if (!grounded(world)) {
    world.velocity -= GRAVITY * dt;
    if (world.holding && world.velocity < -GLIDE_FALL && world.glideTime < MAX_GLIDE) {
      world.velocity = -GLIDE_FALL;
      world.glideTime += dt;
    }
    world.lift += world.velocity * dt;
    if (world.lift <= 0) {
      world.lift = 0;
      world.velocity = 0;
      world.landedAt = world.songTime;
      cues.push({ type: 'land' });
      if (world.songTime <= world.bufferedUntil) takeOff(world, cues);
    }
  }

  for (const event of world.events) {
    if (event.resolved) continue;
    const offset = eventOffset(world, event);
    if (event.type === 'note') {
      if (touchesNote(world, event)) {
        event.resolved = true;
        event.collected = true;
        countHit(world, cues);
        cues.push({ type: 'note', points: award(world, 15), event });
      } else if (offset < -10) {
        event.resolved = true;
      }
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

/** Advances the world by a frame. Long frames are capped so a stall cannot skip an obstacle. */
export function step(world: RunnerWorld, frameSeconds: number, viewWidth: number): RunnerCue[] {
  const cues: RunnerCue[] = [];
  if (world.over) return cues;
  plan(world, world.beat + (viewWidth - TOAST_X) / PX_PER_BEAT + 2);

  let remaining = Math.min(MAX_FRAME, Math.max(0, frameSeconds));
  while (remaining > 1e-9 && !world.over) {
    const dt = Math.min(SUBSTEP, remaining);
    substep(world, dt, cues);
    remaining -= dt;
  }
  world.events = world.events.filter((event) => eventOffset(world, event) > -80);
  return cues;
}
