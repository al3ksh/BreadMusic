// Generated from web/components/activity/runner/replay.ts by `npm run build:runner`. Do not edit.
/* eslint-disable */
'use strict';

const modules = {
'./replay'(exports, require) {
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_INPUTS = exports.MAX_TICKS = void 0;
exports.recordOf = recordOf;
exports.replay = replay;
const engine_1 = require("./engine");
exports.MAX_TICKS = 60 * 60 * engine_1.TICKS_PER_SECOND;
exports.MAX_INPUTS = 40000;
function recordOf(world) {
    return { from: world.startBeat === 0 ? null : world.startBeat, inputs: [...world.inputs], ticks: world.tick };
}
function possible(inputs, ticks) {
    if (!Array.isArray(inputs) || inputs.length > exports.MAX_INPUTS)
        return false;
    let at = 0;
    for (const input of inputs) {
        if (!Number.isInteger(input) || input < 0)
            return false;
        at += Math.floor(input / 2);
        if (at >= ticks)
            return false;
    }
    return true;
}
function replay(seed, record) {
    const { from, inputs, ticks } = record;
    const stop = from === null ? null : (0, engine_1.stopAt)(from);
    if (from !== null && !stop)
        return { ok: false, reason: 'stop' };
    if (!Number.isInteger(ticks) || ticks <= 0 || ticks > exports.MAX_TICKS)
        return { ok: false, reason: 'length' };
    if (!possible(inputs, ticks))
        return { ok: false, reason: 'inputs' };
    const world = (0, engine_1.createWorld)(seed, stop);
    for (const input of inputs) {
        (0, engine_1.playTicks)(world, Math.floor(input / 2));
        if (world.over)
            return { ok: false, reason: 'unfinished' };
        if (input % 2)
            (0, engine_1.press)(world);
        else
            (0, engine_1.release)(world);
    }
    (0, engine_1.playTicks)(world, ticks - world.tick);
    if (!world.over || world.tick !== ticks)
        return { ok: false, reason: 'unfinished' };
    return { ok: true, score: world.score, bosses: world.bossesBeaten, combo: world.bestCombo, seconds: ticks / engine_1.TICKS_PER_SECOND };
}
},

'./engine'(exports, require) {
Object.defineProperty(exports, "__esModule", { value: true });
exports.FLURRY_SECONDS = exports.TWIST_NAMES = exports.ENDLESS_SECTION = exports.ENDLESS_LAP = exports.LAST_TRICK_BEAT = exports.FURIOUS_BEAT = exports.FURIOUS_PART = exports.BOSS_SECTIONS = exports.HIT_STOP = exports.SCENE_SECONDS = exports.ENCORE_BEATS = exports.REST_BEATS = exports.LAST_STAND = exports.SECOND_WIND = exports.FAST_SHOT_SPEED = exports.SHOT_SPEED = exports.FEVER_BEATS = exports.FEVER_CHARGE = exports.HURT_SECONDS = exports.JAM_FLIGHT = exports.RETURN_BEATS = exports.MAX_JARS = exports.TICKS_PER_SECOND = exports.FIRST_PRESS_BEAT = exports.JUMP_HEIGHT = exports.AIRTIME = exports.BEATS_PER_SECTION = exports.TOAST_CENTER = exports.TOAST_X = exports.PX_PER_BEAT = void 0;
exports.sectionKind = sectionKind;
exports.lap = lap;
exports.fightPart = fightPart;
exports.breather = breather;
exports.comeback = comeback;
exports.endless = endless;
exports.twoAtOnce = twoAtOnce;
exports.roadStart = roadStart;
exports.fightStart = fightStart;
exports.lastStop = lastStop;
exports.stopAt = stopAt;
exports.bpmAt = bpmAt;
exports.timeAtBeat = timeAtBeat;
exports.beatAtTime = beatAtTime;
exports.createWorld = createWorld;
exports.multiplier = multiplier;
exports.inFever = inFever;
exports.hurting = hurting;
exports.accuracy = accuracy;
exports.feverLevel = feverLevel;
exports.fighting = fighting;
exports.reportOf = reportOf;
exports.keptBack = keptBack;
exports.grounded = grounded;
exports.openings = openings;
exports.partnersTurn = partnersTurn;
exports.eventOffset = eventOffset;
exports.noteLift = noteLift;
exports.press = press;
exports.release = release;
exports.gliding = gliding;
exports.isButtered = isButtered;
exports.overheadBottom = overheadBottom;
exports.sceneSongTime = sceneSongTime;
exports.playTicks = playTicks;
exports.step = step;
const bosses_1 = require("./bosses");
const sprites_1 = require("./sprites");
exports.PX_PER_BEAT = 56;
exports.TOAST_X = 24;
exports.TOAST_CENTER = exports.TOAST_X + sprites_1.TOAST_WIDTH / 2;
exports.BEATS_PER_SECTION = 32;
const START_BPM = 124;
const BPM_STEP = 2;
const SONG_BPM = 172;
const ENDLESS_STEP = 6;
const MAX_BPM = 196;
const RAGE_BPM = 10;
const GRAVITY = 1900;
const JUMP_VELOCITY = 396;
exports.AIRTIME = (2 * JUMP_VELOCITY) / GRAVITY;
exports.JUMP_HEIGHT = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);
const GLIDE_FALL = 28;
const MAX_GLIDE = 1.1;
function fallTime(speed, height) {
    return (-speed + Math.sqrt(speed * speed + 2 * GRAVITY * height)) / GRAVITY;
}
const GLIDE_DROP = fallTime(GLIDE_FALL, exports.JUMP_HEIGHT - GLIDE_FALL * MAX_GLIDE);
const GLIDE_AIRTIME = JUMP_VELOCITY / GRAVITY + MAX_GLIDE + GLIDE_DROP;
const SPRING_HEIGHT = 47;
const SPRING_VELOCITY = Math.sqrt(2 * GRAVITY * SPRING_HEIGHT);
const HANG_SECONDS = 0.6;
const HANG_FALL = 8.5;
const SPRING_RISE = SPRING_VELOCITY / GRAVITY;
const SPRING_AIRTIME = SPRING_RISE + HANG_SECONDS + fallTime(HANG_FALL, SPRING_HEIGHT - HANG_FALL * HANG_SECONDS);
const SPRING_WIDTH = 14;
const GRILL_LEAD = 0.15;
const PAN_MARGIN = 0.09;
const PERFECT_WINDOW = 0.055;
const GOOD_WINDOW = 0.1;
const JUMP_BUFFER = 0.1;
exports.FIRST_PRESS_BEAT = 4;
const GROUND_TIME = 0.1;
const MIN_GAP_SECONDS = exports.AIRTIME + GROUND_TIME;
exports.TICKS_PER_SECOND = 240;
const TICK = 1 / exports.TICKS_PER_SECOND;
const MAX_FRAME = 0.05;
const SPARE_HITS = 1;
const BUTTERED_HITS = 2;
exports.MAX_JARS = 3;
const COUNTER_DAMAGE = 2;
const JAM_DAMAGE = 2;
const GOLDEN_DAMAGE = 3;
exports.RETURN_BEATS = 0.5;
exports.JAM_FLIGHT = 1;
const TOUGHNESS = [0.88, 0.9];
const TOUGHER = 0.01;
const TOUGHER_LAPS = 6;
const SPARE_OPENINGS = 3;
exports.HURT_SECONDS = 1.3;
exports.FEVER_CHARGE = 24;
exports.FEVER_BEATS = 16;
const BREAKDOWN_NOTES_UNTIL = 26;
const BREAKDOWN_MIX_FROM = 14;
const BREAKDOWN_JAR_FROM = 18;
exports.SHOT_SPEED = 1.25;
exports.FAST_SHOT_SPEED = 1.5;
const BOSS_POINTS = 500;
const ROAD_POINTS = 250;
const DOOR_JARS = 1;
const LONG_DAMAGE = 2;
exports.SECOND_WIND = 0.5;
exports.LAST_STAND = 0.12;
exports.REST_BEATS = 4;
exports.ENCORE_BEATS = 8;
exports.SCENE_SECONDS = 3.6;
exports.HIT_STOP = 0.28;
const ROAD_PLAN = 7;
const FIGHT_PLAN = 16;
const SONG_CYCLE = ['verse', 'chorus', 'bridge', 'breakdown', 'drop', 'lair', 'boss', 'boss', 'boss', 'boss'];
exports.BOSS_SECTIONS = SONG_CYCLE.filter((kind) => kind === 'boss').length;
const PHRASE_BEATS = 8;
const PHRASES_PER_SECTION = exports.BEATS_PER_SECTION / PHRASE_BEATS;
exports.FURIOUS_PART = 2;
exports.FURIOUS_BEAT = exports.FURIOUS_PART * exports.BEATS_PER_SECTION - 2;
exports.LAST_TRICK_BEAT = (exports.BOSS_SECTIONS - 1) * exports.BEATS_PER_SECTION + PHRASE_BEATS;
function sectionKind(section) {
    return section <= 0 ? 'intro' : SONG_CYCLE[(section - 1) % SONG_CYCLE.length];
}
function lap(section) {
    return Math.floor(Math.max(0, section - 1) / SONG_CYCLE.length);
}
function fightPart(section) {
    return sectionKind(section) === 'boss' ? ((section - 1) % SONG_CYCLE.length) - SONG_CYCLE.indexOf('boss') : -1;
}
function breather(into) {
    return into >= 0 && into % exports.BEATS_PER_SECTION >= exports.BEATS_PER_SECTION - PHRASE_BEATS;
}
function comeback(downAt) {
    return Math.ceil((downAt + 0.75) / 2) * 2;
}
exports.ENDLESS_LAP = bosses_1.BOSSES.length;
exports.ENDLESS_SECTION = 1 + SONG_CYCLE.length * exports.ENDLESS_LAP;
const MAX_SECTION = 1 + SONG_CYCLE.length * (exports.ENDLESS_LAP + (MAX_BPM - SONG_BPM) / ENDLESS_STEP - 1);
function endless(section) {
    return lap(section) >= exports.ENDLESS_LAP;
}
function rageFrom(section) {
    return Math.max(0, exports.FURIOUS_PART - Math.max(0, lap(section) - exports.ENDLESS_LAP));
}
function twoAtOnce(round) {
    const beyond = round - exports.ENDLESS_LAP - 3;
    return beyond >= 0 && beyond % 2 === 0;
}
function roadStart(round) {
    return round <= 0 ? 0 : (1 + round * SONG_CYCLE.length) * exports.BEATS_PER_SECTION;
}
function fightStart(round) {
    return (1 + round * SONG_CYCLE.length + SONG_CYCLE.indexOf('boss')) * exports.BEATS_PER_SECTION;
}
function lastStop(world) {
    const round = lap(Math.floor(world.beat / exports.BEATS_PER_SECTION));
    const { toasted } = world;
    if (round >= exports.ENDLESS_LAP)
        return { kind: 'endless', beat: roadStart(exports.ENDLESS_LAP), toasted: toasted.filter((beaten) => beaten < exports.ENDLESS_LAP) };
    const door = fightStart(round) - PHRASE_BEATS;
    if (world.beat >= door)
        return { kind: 'door', beat: door, toasted: toasted.filter((beaten) => beaten < round) };
    return round > 0 ? { kind: 'road', beat: roadStart(round), toasted } : null;
}
function stopAt(beat) {
    if (!Number.isInteger(beat))
        return null;
    const stop = lastStop({ beat, toasted: [] });
    return stop?.beat === beat ? stop : null;
}
const HIT_HALF_WIDTH = sprites_1.TOAST_WIDTH / 2 - 2;
const NOTE_WIDTH = 6;
const NOTE_LIFT = exports.JUMP_HEIGHT + sprites_1.TOAST_HEIGHT / 2 - 2;
const NOTE_REACH = 8;
const JUMP_TOP = exports.JUMP_HEIGHT + sprites_1.TOAST_HEIGHT / 2;
const HIGH_NOTE_REACH = 4;
const SECTION_START = Array.from({ length: MAX_SECTION + 1 }, () => 0);
for (let section = 1; section <= MAX_SECTION; section += 1) {
    SECTION_START[section] = SECTION_START[section - 1] + (exports.BEATS_PER_SECTION * 60) / bpmOfSection(section - 1);
}
function bpmOfSection(section) {
    const climb = endless(section) ? ENDLESS_STEP * (lap(section) - exports.ENDLESS_LAP + 1) : 0;
    const part = fightPart(section);
    const rage = part >= 0 && part >= rageFrom(section) ? RAGE_BPM : 0;
    return Math.min(MAX_BPM, Math.min(SONG_BPM, START_BPM + BPM_STEP * Math.max(0, section)) + climb + rage);
}
function bpmAt(beat) {
    return bpmOfSection(Math.floor(beat / exports.BEATS_PER_SECTION));
}
function timeAtBeat(beat) {
    const section = Math.min(MAX_SECTION, Math.max(0, Math.floor(beat / exports.BEATS_PER_SECTION)));
    return SECTION_START[section] + ((beat - section * exports.BEATS_PER_SECTION) * 60) / bpmOfSection(section);
}
function beatAtTime(time) {
    let section = MAX_SECTION;
    while (section > 0 && SECTION_START[section] > time)
        section -= 1;
    return section * exports.BEATS_PER_SECTION + ((time - SECTION_START[section]) * bpmOfSection(section)) / 60;
}
exports.TWIST_NAMES = { lights: 'LIGHTS OUT', double: 'DOUBLE SHOTS', dry: 'NO BUTTER', fast: 'FAST SHOTS' };
function seeded(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}
function weighted(random, options) {
    const total = options.reduce((sum, [, weight]) => sum + weight, 0);
    let pick = random() * total;
    for (const [value, weight] of options) {
        pick -= weight;
        if (pick < 0)
            return value;
    }
    return options[options.length - 1][0];
}
function createWorld(seed = Math.floor(Math.random() * 2 ** 32), from = null) {
    const startBeat = from?.beat ?? 0;
    const world = {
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
        airtime: exports.AIRTIME,
        freeAt: timeAtBeat(startBeat + exports.FIRST_PRESS_BEAT),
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
        bossOrder: [...bosses_1.BOSSES],
        partners: bosses_1.BOSSES.map(() => null),
        twists: [],
        twistOrder: [],
        casting: seeded(seed ^ 0x5bd1e995),
        twisting: seeded(seed ^ 0x1b873593),
        bossesBeaten: 0,
        flawless: 0,
        scratched: from !== null,
        toasted: [...(from?.toasted ?? [])],
        over: false,
    };
    startLap(world, lap(Math.floor(startBeat / exports.BEATS_PER_SECTION)));
    return world;
}
function multiplier(combo) {
    return Math.min(4, 1 + Math.floor(combo / 8));
}
function inFever(world) {
    return world.beat < world.feverUntil;
}
function hurting(world) {
    return world.songTime < world.hurtUntil;
}
function accuracy(world) {
    return world.met ? Math.round((100 * world.onBeat) / world.met) : 0;
}
function feverLevel(world) {
    if (inFever(world))
        return Math.max(0, (world.feverUntil - world.beat) / exports.FEVER_BEATS);
    return world.feverCharge / exports.FEVER_CHARGE;
}
function fighting(world) {
    return world.boss !== null && world.boss.downAt === null;
}
function bossOf(world, round) {
    const { bossOrder, partners, casting } = world;
    while (bossOrder.length <= round) {
        const last = bossOrder[bossOrder.length - 1];
        const next = choose(casting, bosses_1.BOSSES.filter((boss) => boss !== last));
        const rider = choose(casting, bosses_1.BOSSES.filter((boss) => boss !== next));
        partners.push(twoAtOnce(bossOrder.length) ? rider : null);
        bossOrder.push(next);
    }
    return bossOrder[round];
}
const TWISTS = Object.keys(exports.TWIST_NAMES);
function twistsOf(world, round) {
    const { twistOrder, twisting } = world;
    while (twistOrder.length <= round - exports.ENDLESS_LAP) {
        const before = twistOrder[twistOrder.length - 1];
        const drawn = [choose(twisting, TWISTS.filter((twist) => twist !== before?.[0]))];
        const count = Math.min(3, 1 + Math.floor(twistOrder.length / 2));
        while (drawn.length < count)
            drawn.push(choose(twisting, TWISTS.filter((twist) => !drawn.includes(twist))));
        twistOrder.push(drawn);
    }
    return twistOrder[round - exports.ENDLESS_LAP] ?? [];
}
function startLap(world, round) {
    world.twists = twistsOf(world, round);
    bossOf(world, round + 1);
}
function reportOf(world) {
    const beaten = world.bossesBeaten;
    if (world.over)
        return { stage: 'over', boss: null, beaten, score: world.score };
    if (world.boss && world.boss.downAt === null)
        return { stage: 'boss', boss: world.boss.boss.id, beaten, score: null };
    const round = lap(Math.floor(world.beat / exports.BEATS_PER_SECTION));
    const next = world.boss?.lap === round ? round + 1 : round;
    if (next >= exports.ENDLESS_LAP)
        return { stage: 'endless', boss: null, beaten, score: null };
    return { stage: 'road', boss: world.bossOrder[next].id, beaten, score: null };
}
exports.FLURRY_SECONDS = 0.8;
function keptBack({ section, maxHits }, beat) {
    const into = beat - section * exports.BEATS_PER_SECTION;
    const share = into < exports.FURIOUS_BEAT ? exports.SECOND_WIND : into < exports.LAST_TRICK_BEAT ? exports.LAST_STAND : 0;
    return share && Math.min(maxHits - 1, Math.ceil(maxHits * share));
}
function hitBoss(world, cues, damage = 1) {
    const boss = world.boss;
    if (!boss || boss.downAt !== null)
        return;
    if (world.songTime - boss.hitAt > exports.FLURRY_SECONDS)
        boss.hitsBefore = boss.hits;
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
    if (!world.scratched)
        world.flawless += 1;
    world.toasted.push(boss.lap);
    const points = BOSS_POINTS * (boss.lap + 1);
    world.score += points;
    const healed = world.spare < SPARE_HITS;
    if (healed)
        world.spare = SPARE_HITS;
    world.hurtUntil = -Infinity;
    const back = comeback(world.beat);
    world.scene = { age: 0, from: world.songTime, to: timeAtBeat(back), step: 0, points, healed };
    world.events = world.events.flatMap((event) => {
        if (event.resolved)
            return [event];
        const soon = event.pressBeat < back + 2;
        const thrown = (0, sprites_1.isShot)(event.kind) || (fightPart(Math.floor(event.pressBeat / exports.BEATS_PER_SECTION)) >= 0 && (0, sprites_1.isLong)(event.kind));
        if (!soon && (event.type === 'note' || (!thrown && event.pressBeat >= back + exports.REST_BEATS)))
            return [event];
        const note = { ...event, centerBeat: beatAtTime(timeAtBeat(event.pressBeat) + exports.AIRTIME / 2) };
        event.resolved = true;
        if (soon || event.type === 'overhead')
            return [];
        return [{ ...note, type: 'note', kind: null, width: NOTE_WIDTH, speed: 1, profile: [], pressOffset: null, way: undefined, volley: undefined, from: undefined, golden: undefined }];
    });
    cues.push({ type: 'bossDown' });
}
function countHit(world, cues, damage = 1) {
    world.combo += 1;
    world.bestCombo = Math.max(world.bestCombo, world.combo);
    if (damage > 0)
        hitBoss(world, cues, damage);
    if (inFever(world))
        return;
    world.feverCharge += 1;
    if (world.feverCharge >= exports.FEVER_CHARGE) {
        world.feverCharge = 0;
        world.feverUntil = world.beat + exports.FEVER_BEATS;
        cues.push({ type: 'fever', on: true });
    }
}
function breakCombo(world, cues) {
    world.combo = 0;
    world.feverCharge = 0;
    if (inFever(world)) {
        world.feverUntil = world.beat;
        cues.push({ type: 'fever', on: false });
    }
}
function award(world, base) {
    const points = base * multiplier(world.combo) * (inFever(world) ? 2 : 1);
    world.score += points;
    return points;
}
function grounded(world) {
    return world.lift <= 0 && world.velocity <= 0;
}
function minGapBeats(beat) {
    return (MIN_GAP_SECONDS * bpmAt(beat)) / 60;
}
function pickObstacle(random, section, big) {
    if (big)
        return weighted(random, [['knives', 2], ['eqWide', 3], ['toaster', 1]]);
    if (sectionKind(section) === 'intro')
        return weighted(random, [['eq', 3], ['knife', 2]]);
    return weighted(random, [['eq', 3], ['knife', 2], ['toaster', 2]]);
}
const FIRST_PAN = 'o...h...';
const FIRST_GRILL = '..t.....';
const FIRST_SPRING = '..p.....';
const INTRO = {
    a: ['o...o...'],
    b: ['o...o.o.', 'o...o.n.'],
    c: ['o.o.o...', 'o.o.n.n.'],
};
const PHRASES = {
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
function choose(random, options) {
    return options[Math.floor(random() * options.length)];
}
function phrasesFor(world, section) {
    const kind = sectionKind(section);
    const plain = (patterns) => patterns.map((pattern) => ({ pattern, kinds: [...pattern].map(() => null) }));
    if (kind === 'lair') {
        const { lair } = bossOf(world, lap(section)).attacks;
        const partner = world.partners[lap(section)];
        return plain([...(partner ? [lair[0], partner.attacks.lair[2], lair[1]] : lair), '....b...']);
    }
    if (kind === 'boss') {
        const from = fightPart(section) * PHRASES_PER_SECTION;
        return plain(fightOf(world, lap(section)).slice(from, from + PHRASES_PER_SECTION));
    }
    const pool = kind === 'intro' ? INTRO : PHRASES[kind][endless(section) ? 2 : Math.min(1, lap(section))];
    const make = (pattern) => ({
        pattern,
        kinds: [...pattern].map((step) => (step === 'o' || step === 'O' ? pickObstacle(world.random, section, step === 'O') : null)),
    });
    const first = make(choose(world.random, pool.a));
    const last = choose(world.random, pool.c);
    const jar = kind === 'chorus' || kind === 'bridge' || kind === 'drop';
    const twist = kind === 'bridge' && lap(section) === 0 ? FIRST_GRILL : kind === 'verse' && lap(section) === 1 ? FIRST_SPRING : choose(world.random, pool.b);
    const fill = kind === 'verse' && lap(section) === 0 ? FIRST_PAN : jar ? last.replace(/[oOn](?=[^oOn]*$)/, 'j') : last;
    return [first, first, make(twist), make(fill)];
}
const ATTACK_PHRASES = [1, 2, 4, 9, 10, 12];
const VOLLEY_PHRASES = [4, 12];
const GILDED_PHRASES = [1, 9];
const PARTNER_PHRASES = [1, 4, 7, 9, 12];
const ENDLESS_SHOTS = 40;
const FULLEST_PHRASE = 6;
function fightOf(world, round) {
    if (world.fight?.lap === round)
        return world.fight.phrases;
    const boss = bossOf(world, round);
    const { script, signature, rage } = boss.attacks;
    const phrases = round < exports.ENDLESS_LAP
        ? [bosses_1.OPENING, script[0], script[1], bosses_1.RESTS[0], script[2], ...signature.calm, bosses_1.RESTS[1], bosses_1.TURN, rage[0], rage[1], bosses_1.RESTS[2], rage[2], ...signature.fury, bosses_1.RESTS[3]]
        : endlessFight(world, boss, round);
    world.fight = { lap: round, phrases };
    return phrases;
}
function endlessFight(world, boss, round) {
    const beyond = round - exports.ENDLESS_LAP;
    const { fury } = boss.attacks.signature;
    const partner = world.partners[round];
    const paired = twistsOf(world, round).includes('double');
    const shots = Math.min(FULLEST_PHRASE * ATTACK_PHRASES.length, ENDLESS_SHOTS + beyond - 2 * openings(fury));
    const short = Math.floor((beyond + 1) / 2);
    const rest = (index) => (index >= bosses_1.SHORT_RESTS.length - short ? bosses_1.SHORT_RESTS : bosses_1.RESTS)[index];
    const phrases = [bosses_1.OPENING, '', '', rest(0), '', ...fury, rest(1), bosses_1.TURN, '', '', rest(2), '', ...fury, bosses_1.RESTS[3]];
    ATTACK_PHRASES.forEach((at, index) => {
        const riding = partner !== null && PARTNER_PHRASES.includes(at);
        const { attacks } = riding ? partner : boss;
        const pool = VOLLEY_PHRASES.includes(at) ? attacks.volley : paired ? bosses_1.PAIRS : attacks.fury;
        const size = Math.floor((shots + index) / ATTACK_PHRASES.length);
        phrases[at] = choose(world.random, pool.filter((phrase) => openings([phrase]) === size && phrase !== phrases[at - 1] && !(riding && phrase.includes('w'))));
    });
    for (const at of GILDED_PHRASES)
        phrases[at] = phrases[at].replace(/s(?=[^s]*$)/, '*');
    return phrases;
}
function openings(phrases) {
    const worth = { '.': 0, b: 0, n: COUNTER_DAMAGE, v: LONG_DAMAGE, V: LONG_DAMAGE };
    return [...phrases.join('')].reduce((sum, step) => sum + (worth[step] ?? 1), 0);
}
function enterBoss(world, section) {
    const round = lap(section);
    const furious = endless(section);
    const open = openings(fightOf(world, round));
    const share = TOUGHNESS[round > 0 ? 1 : 0] + TOUGHER * Math.min(TOUGHER_LAPS, Math.max(0, round - exports.ENDLESS_LAP));
    const maxHits = Math.min(open - SPARE_OPENINGS, Math.round(open * share));
    world.boss = { boss: bossOf(world, round), partner: world.partners[round], returns: [], section, lap: round, hits: 0, maxHits, hitAt: -Infinity, hitsBefore: 0, downAt: null, furious, jamAt: null, jams: 0 };
}
function bossBeat(world, cues) {
    const boss = world.boss;
    if (!boss || boss.downAt !== null)
        return;
    const beat = Math.floor(world.beat);
    const into = beat - boss.section * exports.BEATS_PER_SECTION;
    if (into === exports.FURIOUS_BEAT) {
        boss.furious = true;
        cues.push({ type: 'furious' });
    }
    if (boss.jamAt !== null && beat >= boss.jamAt + exports.JAM_FLIGHT) {
        boss.jamAt = null;
        boss.jams += 1;
        cues.push({ type: 'splat' });
        hitBoss(world, cues, JAM_DAMAGE);
    }
    else if (world.jars > 0 && breather(into) && !breather(into - 1)) {
        world.jars -= 1;
        boss.jamAt = beat;
        cues.push({ type: 'throw' });
    }
}
function landReturns(world, cues) {
    const boss = world.boss;
    if (!boss?.returns.length || world.beat < boss.returns[0].until)
        return;
    const { to } = boss.returns.shift();
    cues.push({ type: 'smash', to });
    hitBoss(world, cues, GOLDEN_DAMAGE);
}
function shotSpeed(world, beat) {
    return twistsOf(world, lap(Math.floor(beat / exports.BEATS_PER_SECTION))).includes('fast') ? exports.FAST_SHOT_SPEED : exports.SHOT_SPEED;
}
function addEvent(world, type, kind, pressBeat, extra = {}) {
    const pressTime = timeAtBeat(pressBeat);
    const image = kind ? sprites_1.OBSTACLE_SPRITES[kind] : null;
    const width = image ? image.width : type === 'spring' ? SPRING_WIDTH : NOTE_WIDTH;
    let centerBeat = beatAtTime(pressTime + exports.AIRTIME / 2);
    if (type === 'overhead' || type === 'spring' || extra.lift !== undefined)
        centerBeat = pressBeat;
    else if ((0, sprites_1.isLong)(kind))
        centerBeat = beatAtTime(pressTime + GRILL_LEAD) + (HIT_HALF_WIDTH + width / 2) / exports.PX_PER_BEAT;
    world.events.push({
        id: world.nextId,
        type,
        kind,
        pressBeat,
        centerBeat,
        width,
        speed: (0, sprites_1.isShot)(kind) ? shotSpeed(world, pressBeat) : 1,
        profile: image ? (0, sprites_1.columnProfile)(image) : [],
        pressOffset: null,
        resolved: false,
        collected: false,
        ...extra,
    });
    world.nextId += 1;
}
function addTrail(world, beat) {
    for (const after of [0.5, 1, 1.5, 2]) {
        const floated = timeAtBeat(beat + after) - timeAtBeat(beat) - JUMP_VELOCITY / GRAVITY;
        addEvent(world, 'note', null, beat + after, { lift: NOTE_LIFT - GLIDE_FALL * Math.max(0, floated) });
    }
}
function addArc(world, beat) {
    for (const after of [0.5, 1, 1.5, 2]) {
        const aired = timeAtBeat(beat + after) - timeAtBeat(beat);
        if (aired > SPRING_RISE + HANG_SECONDS)
            return;
        const lift = aired < SPRING_RISE ? SPRING_VELOCITY * aired - (GRAVITY * aired * aired) / 2 : SPRING_HEIGHT - HANG_FALL * (aired - SPRING_RISE);
        if (lift < exports.JUMP_HEIGHT + 1.5)
            continue;
        addEvent(world, 'note', null, beat + after, { lift: Math.max(JUMP_TOP + HIGH_NOTE_REACH + 0.5, lift + sprites_1.TOAST_HEIGHT / 2) });
    }
}
function passing(beat, width, speed = 1) {
    return (HIT_HALF_WIDTH + width / 2) / ((exports.PX_PER_BEAT * speed * bpmAt(beat)) / 60);
}
const FANCY = {
    S: { step: 's' },
    F: { step: 'f' },
    V: { step: 'v' },
    r: { step: 's', way: 'rain' },
    W: { step: 'w', way: 'leap' },
    m: { step: 's', way: 'dark' },
    M: { step: 'f', way: 'dark' },
    '*': { step: 's', golden: true },
};
function partnersTurn(beat) {
    const part = fightPart(Math.floor(beat / exports.BEATS_PER_SECTION));
    const phrase = Math.floor((beat % exports.BEATS_PER_SECTION) / PHRASE_BEATS);
    return part < 0 ? phrase === 1 : PARTNER_PHRASES.includes(part * PHRASES_PER_SECTION + phrase);
}
function senderAt(world, beat) {
    const round = lap(Math.floor(beat / exports.BEATS_PER_SECTION));
    const boss = bossOf(world, round);
    return (partnersTurn(beat) && world.partners[round]) || boss;
}
function placeStep(world, mark, kind, beat, volley) {
    const time = timeAtBeat(beat);
    const sender = senderAt(world, beat);
    const from = sender.id;
    const { step, way, golden } = FANCY[mark] ?? { step: mark };
    const sent = step === 's' || step === 'w' || step === 'v';
    const beaten = world.boss !== null && world.boss.downAt !== null && fightPart(Math.floor(beat / exports.BEATS_PER_SECTION)) >= 0;
    if (beaten && step === 'f')
        return;
    if (step === 'h' || step === 'f') {
        const overhead = step === 'h' ? 'pan' : sender.high;
        const reach = passing(beat, sprites_1.OBSTACLE_SPRITES[overhead].width, step === 'h' ? 1 : shotSpeed(world, beat));
        const under = step === 'f' && world.airtime === GLIDE_AIRTIME ? GLIDE_DROP : 0;
        if (time - reach < world.lastPressTime + world.airtime - under + PAN_MARGIN)
            return;
        addEvent(world, 'overhead', overhead, beat, step === 'h' ? {} : { volley, way, from });
        world.freeAt = Math.max(world.freeAt, time + reach + 0.04);
        return;
    }
    if (time < world.freeAt)
        return;
    const long = step === 'g' || step === 'G' || step === 't' || (step === 'v' && !beaten);
    const dry = step === 'b' && twistsOf(world, lap(Math.floor(beat / exports.BEATS_PER_SECTION))).includes('dry');
    if (step === 'n' || dry || (beaten && sent))
        addEvent(world, 'note', null, beat);
    else if (step === 'j')
        addEvent(world, 'note', null, beat, { item: 'jam' });
    else if (step === 'b')
        addEvent(world, 'note', null, beat, { item: 'butter' });
    else if (step === 'p')
        addEvent(world, 'spring', null, beat);
    else if (step === 's')
        addEvent(world, 'obstacle', sender.low, beat, { volley, way, from, golden });
    else if (step === 'w')
        addEvent(world, 'obstacle', 'wave', beat, { way, from });
    else if (step === 'v')
        addEvent(world, 'obstacle', mark === 'V' ? 'flood' : sender.long, beat, { volley, from });
    else if (long)
        addEvent(world, 'obstacle', step === 'G' ? 'grillLong' : 'grill', beat);
    else
        addEvent(world, 'obstacle', kind, beat);
    if (step === 't')
        addTrail(world, beat);
    if (step === 'p')
        addArc(world, beat);
    world.lastPressTime = time;
    world.airtime = long ? GLIDE_AIRTIME : step === 'p' ? SPRING_AIRTIME : exports.AIRTIME;
    world.freeAt = time + world.airtime + GROUND_TIME;
}
function planBreakdown(world, section) {
    const start = section * exports.BEATS_PER_SECTION;
    let beat = Math.ceil(Math.max(beatAtTime(world.freeAt), start + 2));
    let jar = false;
    while (beat <= start + BREAKDOWN_NOTES_UNTIL) {
        const due = !jar && beat >= start + BREAKDOWN_JAR_FROM;
        jar ||= due;
        const step = due ? 'j' : beat < start + BREAKDOWN_MIX_FROM ? 'n' : weighted(world.random, [['n', 3], ['o', 2], ['h', 2]]);
        placeStep(world, step, step === 'o' ? pickObstacle(world.random, section, false) : null, beat);
        let gap = weighted(world.random, [[2, 5], [4, 1], [3, 1]]);
        while (gap < minGapBeats(beat))
            gap += 1;
        beat += gap;
    }
    world.nextPhraseBeat = start + exports.BEATS_PER_SECTION;
}
function volleyOf(phrases, section, beat) {
    const start = section * exports.BEATS_PER_SECTION;
    const steps = phrases.map(({ pattern }) => pattern).join('');
    const group = ['SF', 'r', 'V', 'mM'].find((marks) => marks.includes(steps[beat - start]));
    if (!group)
        return undefined;
    const from = group === 'SF' ? Math.floor((beat - start) / PHRASE_BEATS) * PHRASE_BEATS : 0;
    const to = group === 'SF' ? from + PHRASE_BEATS : steps.length;
    const beats = [...steps].flatMap((step, position) => (position >= from && position < to && group.includes(step) ? [start + position] : []));
    return { first: beats[0], index: beats.indexOf(beat), count: beats.length, quick: endless(section) || fightPart(section) >= exports.FURIOUS_PART };
}
function plan(world, untilBeat) {
    while (world.nextPhraseBeat < untilBeat) {
        const start = world.nextPhraseBeat;
        const section = Math.floor(start / exports.BEATS_PER_SECTION);
        if (sectionKind(section) === 'breakdown') {
            planBreakdown(world, section);
            continue;
        }
        if (world.phrases?.section !== section)
            world.phrases = { section, set: phrasesFor(world, section) };
        const phrase = world.phrases.set[Math.floor((start - section * exports.BEATS_PER_SECTION) / PHRASE_BEATS)];
        const { set } = world.phrases;
        [...phrase.pattern].forEach((step, position) => {
            const beat = start + position;
            if (step !== '.' && beat >= world.startBeat + exports.FIRST_PRESS_BEAT)
                placeStep(world, step, phrase.kinds[position], beat, volleyOf(set, section, beat));
        });
        world.nextPhraseBeat = start + PHRASE_BEATS;
    }
}
function eventOffset(world, event) {
    return (event.centerBeat - world.beat) * exports.PX_PER_BEAT * event.speed;
}
function noteLift(event) {
    return event.lift ?? NOTE_LIFT;
}
function takeOff(world, cues) {
    world.velocity = JUMP_VELOCITY;
    world.glideTime = 0;
    world.hang = 0;
    world.sprung = false;
    world.holding = world.pressing;
    world.bufferedUntil = -Infinity;
    cues.push({ type: 'jump' });
    let match = null;
    let best = GOOD_WINDOW;
    for (const event of world.events) {
        if ((event.type !== 'obstacle' && event.type !== 'spring') || event.resolved || event.pressOffset !== null)
            continue;
        const offset = world.songTime - timeAtBeat(event.pressBeat);
        if (Math.abs(offset) <= best) {
            best = Math.abs(offset);
            match = event;
        }
    }
    if (!match)
        return;
    match.pressOffset = world.songTime - timeAtBeat(match.pressBeat);
    if (match.type === 'spring')
        bounce(world, match, cues);
}
function gradeOf(offset) {
    return Math.abs(offset) <= PERFECT_WINDOW ? 'perfect' : 'good';
}
function bounce(world, event, cues) {
    event.resolved = true;
    world.velocity = SPRING_VELOCITY;
    world.holding = false;
    world.hang = HANG_SECONDS;
    world.sprung = true;
    const grade = gradeOf(event.pressOffset);
    countHit(world, cues);
    cues.push({ type: 'spring', event, grade, points: award(world, grade === 'perfect' ? 10 : 5) });
}
function record(world, down) {
    world.inputs.push(2 * (world.tick - world.inputTick) + (down ? 1 : 0));
    world.inputTick = world.tick;
}
function press(world) {
    const cues = [];
    if (world.over)
        return cues;
    record(world, true);
    world.pressing = true;
    if (grounded(world))
        takeOff(world, cues);
    else
        world.bufferedUntil = world.songTime + JUMP_BUFFER;
    return cues;
}
function release(world) {
    if (world.over || (!world.pressing && !world.holding))
        return;
    record(world, false);
    world.pressing = false;
    world.holding = false;
}
function gliding(world) {
    return world.holding && !grounded(world) && world.velocity <= -GLIDE_FALL + 1 && world.glideTime > 0 && world.glideTime < MAX_GLIDE;
}
function resolveObstacle(world, event, cues) {
    event.resolved = true;
    world.met += 1;
    const offset = event.pressOffset;
    if (offset === null) {
        cues.push({ type: 'judge', grade: 'offbeat', points: 0, event });
        breakCombo(world, cues);
        return;
    }
    const grade = gradeOf(offset);
    const returned = event.golden && event.kind && event.from && grade === 'perfect' && fighting(world);
    world.onBeat += 1;
    countHit(world, cues, returned ? 0 : (0, sprites_1.isLong)(event.kind) ? LONG_DAMAGE : 1);
    if (returned) {
        world.boss.returns.push({ kind: event.kind, to: event.from, from: world.beat, until: world.beat + exports.RETURN_BEATS });
        cues.push({ type: 'reflect', event });
    }
    const points = award(world, grade === 'perfect' ? 10 : 5);
    cues.push({ type: 'judge', grade, points, event });
}
function forgiveness(event) {
    const section = Math.floor(event.pressBeat / exports.BEATS_PER_SECTION);
    return section === 0 ? 3 : section === 1 ? 2 : 1;
}
function isButtered(world) {
    return world.spare > SPARE_HITS;
}
function pickUp(world, event, cues) {
    if (event.item === 'jam')
        world.jars = Math.min(exports.MAX_JARS, world.jars + 1);
    if (event.item !== 'butter')
        return;
    cues.push({ type: 'butter', event, healed: world.spare < SPARE_HITS });
    world.spare = Math.min(BUTTERED_HITS, world.spare + 1);
}
function takeHit(world, event, cues) {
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
    world.hurtUntil = world.songTime + exports.HURT_SECONDS;
    cues.push({ type: 'hurt', event, buttered });
    breakCombo(world, cues);
}
function collides(world, event) {
    const spare = forgiveness(event);
    const left = eventOffset(world, event) - event.width / 2;
    if (left >= HIT_HALF_WIDTH)
        return false;
    for (let column = 0; column < event.width; column += 1) {
        const x = left + column;
        if (x + 1 <= -HIT_HALF_WIDTH + spare || x >= HIT_HALF_WIDTH - spare)
            continue;
        if (event.profile[column] - spare > world.lift)
            return true;
    }
    return false;
}
const PAN_BOTTOM = sprites_1.TOAST_HEIGHT + 3;
const HIGH_SHOT_BOTTOM = 30;
function overheadBottom(kind) {
    return (0, sprites_1.isShot)(kind) ? HIGH_SHOT_BOTTOM : PAN_BOTTOM;
}
function hitsOverhead(world, event) {
    const offset = eventOffset(world, event);
    if (offset + event.width / 2 <= -HIT_HALF_WIDTH + 1 || offset - event.width / 2 >= HIT_HALF_WIDTH - 1)
        return false;
    const bottom = overheadBottom(event.kind);
    if ((0, sprites_1.isShot)(event.kind) && world.lift >= bottom + sprites_1.OBSTACLE_SPRITES[event.kind].height - 1)
        return false;
    return world.lift + sprites_1.TOAST_HEIGHT - 1 > bottom;
}
function touchesNote(world, event) {
    const centre = world.lift + sprites_1.TOAST_HEIGHT / 2;
    return Math.abs(eventOffset(world, event)) <= 6 && Math.abs(centre - noteLift(event)) <= (noteLift(event) > JUMP_TOP ? HIGH_NOTE_REACH : NOTE_REACH);
}
function playTo(world, songTime, cues) {
    const previousBeat = world.beat;
    world.songTime = songTime;
    world.beat = beatAtTime(world.songTime);
    if (Math.floor(world.beat) > Math.floor(previousBeat)) {
        world.score += 1;
        cues.push({ type: 'beat', beat: Math.floor(world.beat) });
        const section = Math.floor(world.beat / exports.BEATS_PER_SECTION);
        if (section > Math.floor(previousBeat / exports.BEATS_PER_SECTION)) {
            const part = fightPart(section);
            if (section * exports.BEATS_PER_SECTION === roadStart(lap(section)))
                startLap(world, lap(section));
            if (part < 0 && (!world.boss || world.boss.downAt === null))
                world.boss = null;
            else if (part === 0)
                enterBoss(world, section);
            cues.push({ type: 'section', section, kind: sectionKind(section) });
            if (part === 0 && world.startBeat <= roadStart(lap(section))) {
                const points = ROAD_POINTS * (lap(section) + 1);
                world.score += points;
                cues.push({ type: 'road', points });
            }
        }
        bossBeat(world, cues);
        const downAt = world.boss?.downAt ?? null;
        if (downAt !== null && fightPart(section) < 0 && world.beat >= comeback(downAt) + exports.ENCORE_BEATS)
            world.boss = null;
    }
    if (previousBeat < world.feverUntil && world.beat >= world.feverUntil)
        cues.push({ type: 'fever', on: false });
}
function fly(world, dt, cues) {
    if (grounded(world))
        return;
    world.velocity -= GRAVITY * dt;
    if (world.hang > 0 && world.velocity < -HANG_FALL) {
        world.velocity = -HANG_FALL;
        world.hang -= dt;
    }
    else if (world.holding && world.velocity < -GLIDE_FALL && world.glideTime < MAX_GLIDE) {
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
        if (world.songTime <= world.bufferedUntil)
            takeOff(world, cues);
    }
}
function sceneSongTime({ age, to }) {
    return to - (exports.SCENE_SECONDS - age);
}
function playScene(world, scene, dt, cues) {
    const boss = world.boss.boss;
    scene.age += dt;
    while (scene.step < boss.fall.length && scene.age >= boss.fall[scene.step]) {
        cues.push({ type: 'fall', boss: boss.id, step: scene.step });
        scene.step += 1;
    }
    const coasting = scene.age - exports.HIT_STOP;
    if (coasting <= 0)
        return;
    const way = scene.to - scene.from;
    playTo(world, coasting >= 2 * way ? scene.to : scene.from + coasting - (coasting * coasting) / (4 * way), cues);
    fly(world, dt, cues);
    if (scene.age < exports.SCENE_SECONDS)
        return;
    world.scene = null;
    cues.push({ type: 'bossGone', boss: boss.id, points: scene.points, healed: scene.healed });
}
function advance(world, cues) {
    world.tick += 1;
    plan(world, world.beat + (fightPart(Math.floor(world.beat / exports.BEATS_PER_SECTION)) < 0 ? ROAD_PLAN : FIGHT_PLAN));
    if (world.scene) {
        playScene(world, world.scene, TICK, cues);
        return;
    }
    playTo(world, world.songTime + TICK, cues);
    landReturns(world, cues);
    fly(world, TICK, cues);
    for (const event of world.events) {
        if (event.resolved)
            continue;
        const offset = eventOffset(world, event);
        if (event.type === 'note') {
            if (touchesNote(world, event)) {
                event.resolved = true;
                event.collected = true;
                countHit(world, cues, event.item === 'butter' ? 0 : COUNTER_DAMAGE);
                pickUp(world, event, cues);
                cues.push({ type: 'note', points: award(world, 15), event });
            }
            else if (offset < -10) {
                event.resolved = true;
            }
            continue;
        }
        if (event.type === 'spring') {
            if (world.songTime - timeAtBeat(event.pressBeat) <= GOOD_WINDOW)
                continue;
            event.resolved = true;
            cues.push({ type: 'judge', grade: 'offbeat', points: 0, event });
            breakCombo(world, cues);
            continue;
        }
        if (event.type === 'overhead') {
            if (hitsOverhead(world, event)) {
                takeHit(world, event, cues);
                if (world.over)
                    return;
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
            if (world.over)
                return;
            continue;
        }
        if (offset + event.width / 2 < -HIT_HALF_WIDTH)
            resolveObstacle(world, event, cues);
    }
}
function playTicks(world, ticks) {
    const cues = [];
    for (let left = ticks; left > 0 && !world.over; left -= 1)
        advance(world, cues);
    world.events = world.events.filter((event) => eventOffset(world, event) > -80);
    return cues;
}
function step(world, frameSeconds) {
    if (world.over)
        return [];
    const seconds = world.spill + Math.min(MAX_FRAME, Math.max(0, frameSeconds));
    const ticks = Math.floor(seconds * exports.TICKS_PER_SECOND + 1e-6);
    world.spill = Math.max(0, seconds - ticks * TICK);
    return playTicks(world, ticks);
}
},

'./bosses'(exports, require) {
Object.defineProperty(exports, "__esModule", { value: true });
exports.BOSSES = exports.PAIRS = exports.TURN = exports.SHORT_RESTS = exports.RESTS = exports.OPENING = void 0;
const sprites_1 = require("./sprites");
exports.OPENING = '......s.';
exports.RESTS = ['..n.n...', '..b.n...', '..n.n...', '..n.n...'];
exports.SHORT_RESTS = ['..n..fs.', '..b..fs.', '..n..fs.'];
exports.TURN = '....w.*.';
exports.PAIRS = ['s.s.ff..', 'ffs.s...', '..s.s.ff', 's.ffs.s.', 's.s.ffs.', 'ffs.s.f.', 'ffs.s.ff', 'ffs.ffs.'];
const TOASTER = [
    '.....KKKKKKKKKKKKKKKKKKKKKK.....',
    '...KKsssssssssssssssssssssSKK...',
    '..KssKKKKKKKKKssKKKKKKKKKsSSTK..',
    '.KssKhHHHHHHHhKKhHHHHHHHhKSSSTK.',
    '.KssKKKKKKKKKKssKKKKKKKKKKSSSTK.',
    'KssSSSSSSSSSSSSSSSSSSSSSSSSSSTTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
    'KsSKKSSSSSSSSSSSSSSSSSSSSSKKSSTK',
    'KsSSKKKSSSSSSSSSSSSSSSSSKKKSSRRK',
    'KsSSKKKKKSSSSSSSSSSSSSKKKKKSSRRK',
    'KsSSKeHHKKSSSSSSSSSSSKKHHeKSSSTK',
    'KsSSKeHwHKSSSSSSSSSSSKHwHeKSSSTK',
    'KsSSKKeeKKSSSSSSSSSSSKKeeKKSSSTK',
    'KsSSSKKKKSSSSSSSSSSSSSKKKKSSSSTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
    'KsSSSKKKKKKKKKKKKKKKKKKKKKSSSSTK',
    'KsSSSKwKeewKeewKeewKeewKwKSSSSTK',
    'KSSSSKKHHHHHHHHHHHHHHHHHKKSSSSTK',
    'KSSSSKwKeewKeewKeewKeewKwKSSSTTK',
    'KSSSSSKKKKKKKKKKKKKKKKKKKSSSSTTK',
    'KSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
    'KTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
    '...KKKKK................KKKKK...',
];
const KETTLE = [
    '...............KKKKKKKK.........',
    '.............KKWWWWWWWWKK.......',
    '............KWWKKKKKKKKWVK......',
    '............KVK..KKKK..KVK......',
    '............KK..KRRRRK..KK......',
    '..KK.........KKKKKKKKKKKK.......',
    '.KHHK......KKssssssssssSSKK.....',
    '.KHHSK....KssSSSSSSSSSSSSSTK....',
    '.KsSSTK..KssSSSSSSSSSSSSSSSTK...',
    '..KsSSTKKssSSSSSSSSSSSSSSSSSTK..',
    '..KsSSSTKsSKKSSSSSSSSSSSKKSSTK..',
    '...KsSSSKsSKKKKSSSSSSSKKKKSSTTK.',
    '...KsSSSssSKeHKKSSSSSKKHeKSSSTK.',
    '....KsSSSSSKeHwKSSSSSKwHeKSSSTK.',
    '....KTSSSSSSKKKSSSSSSSKKKSSSSTK.',
    '.....KTSSSSSSSSSSSSSSSSSSSSSSTK.',
    '......KTSSSSKKKKKKKKKKKKKSSSSTK.',
    '.......KKSSSKwKeewKeewKwKSSSSTK.',
    '........KSSSKKHHHHHHHHHKKSSSTTK.',
    '........KSSSSKKKKKKKKKKKSSSSTTK.',
    '........KSSSSSSSSSSSSSSSSSSTTTK.',
    '.........KTTTTTTTTTTTTTTTTTTTK..',
    '........KKKKKKKKKKKKKKKKKKKKKKK.',
    '.........eHeHeHeHeHeHeHeHeHeHe..',
];
const OVEN = [
    '......e........e........e.......',
    '.....eHe......eHe......eHe......',
    '..KKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
    '.KssssssssssssssssssssssssssSTK.',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
    'KsSKKSSSSSRRSSRRSSRRSSSSSSKKSSTK',
    'KsSKKKKSSSRRSSRRSSRRSSSSKKKKSSTK',
    'KsSKeHHKKSSSSSSSSSSSSSKKHHeKSSTK',
    'KsSKeHwHKSSSSSSSSSSSSSKHwHeKSSTK',
    'KsSKKeeKKSSSSSSSSSSSSSKKeeKKSSTK',
    'KsSSKKKKSSSSSSSSSSSSSSSKKKKSSSTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
    'KsSKKKKKKKKKKKKKKKKKKKKKKKKKSSTK',
    'KsSKwKwwKwwKwwKwwKwwKwwKwwwKSSTK',
    'KsSKzzzezzzzzezzzzzezzzzzezKSSTK',
    'KsSKzzeHezzzeHezzzeHezzzeHeKSSTK',
    'KsSKzeHHHezeHHHezeHHHezeHHHKSSTK',
    'KsSKeHHFHHeHHFHHeHHFHHeHHFHKSSTK',
    'KsSKwKwwKwwKwwKwwKwwKwwKwwwKSSTK',
    'KSSKKKKKKKKKKKKKKKKKKKKKKKKKSSTK',
    'KSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTK',
    'KTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
    '...KKKK..................KKKK...',
];
const BIG_TOASTER = [
    '......KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK......',
    '....KKssssssssssssssssssssssssssssssssssssKK....',
    '...KssssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTssK...',
    '..KsssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTsK..',
    '.KsssSSKKKKKKKKKKKKKKKSSKKKKKKKKKKKKKKKSSSSTTsK.',
    '.KssSSSKKhhhhhhhhhhhKKSSKKhhhhhhhhhhhKKSSSSTTTK.',
    'KssSSSSKKHHHHHHHHHHHKKSSKKHHHHHHHHHHHKKSSSSSTTTK',
    'KssSSSSKKeeeeeeeeeeeKKSSKKeeeeeeeeeeeKKSSSSSTTTK',
    'KsSSSSSKKKKKKKKKKKKKKKSSKKKKKKKKKKKKKKKSSSSSTTTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
    'KsSSSKKSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKKSSSSSTTTK',
    'KsSSSKKKKSSSSSSSSSSSSSSSSSSSSSSSSSSKKKKSSSSSTTTK',
    'KsSSSKKKKKKSSSSSSSSSSSSSSSSSSSSSSKKKKKKSSSSSTTTK',
    'KsSSSKeKKKKKKSSSSSSSSSSSSSSSSSSKKKKKKeKSSSSKKTTK',
    'KsSSSKeHHKKKKKSSSSSSSSSSSSSSSSKKKKKHHeKSSSFFFFTK',
    'KsSSSKeHHwwKKKSSSSSSSSSSSSSSSSKKKwwHHeKSSSRRRRTK',
    'KsSSSKeeewKeeKSSSSSSSSSSSSSSSSKeeKweeeKSSSRRRRTK',
    'KsSSSKKeeeeeKKSSSSSSSSSSSSSSSSKKeeeeeKKSSSSKKTTK',
    'KsSSSSSKKKKKSSSSSSSSSSSSSSSSSSSSKKKKKSSSSSSKKTTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKKTTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKKTTK',
    'KsSSSSSKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKSSSSSSKKTTK',
    'KsSSSSSKwwwKwwwKwwwKwwwKwwwKwwwKwwwKKSSSSSSKKTTK',
    'KsSSSSSKHwwHHwwHHwwHHwwHHwwHHwwHHwwHKSSSSSSKKTTK',
    'KsSSSSSKHwwHHwwHHwwHHwwHHwwHHwwHHwwHKSSSSSSKKTTK',
    'KsSSSSSKHHHHHHHHHHHHHHHHHHHHHHHHHHHHKSSSSSSKKTTK',
    'KsSSSSSKHHHHHHHHHHHHHHHHHHHHHHHHHHHHKSSSSSSKKTTK',
    'KsSSSSSKHHHHHHHHHHHHHHHHHHHHHHHHHHHHKSSSSSSSTTTK',
    'KsSSSSSKwHHwwHHwwHHwwHHwwHHwwHHwwHHwKSSSSSSSTTTK',
    'KsSSSSSKwHHwwHHwwHHwwHHwwHHwwHHwwHHwKSSSSSSSTTTK',
    'KsSTSSSKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKSSSTSSTTTTK',
    'KsTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
    '.KsTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK.',
    '..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
    '.....KKKKKKK.......................KKKKKKK......',
    '.....KKKKKKK.......................KKKKKKK......',
];
const BIG_KETTLE = [
    '................................................',
    '..........................KKKKKKKKK.............',
    '.......................KKWWWWWWVVVVVKK..........',
    '......................KWWWWKKKKKKKVVVVK.........',
    '....................KKWWWK.........KVVVKK.......',
    '....................KWWK.............KVVK.......',
    '...................KWWK...............KVVK......',
    'KKKKKKKKK.........KWWK....KKKKKKK......KVVK.....',
    'KKHHHHHHK.........KWWK....KFFFRRK......KVVK.....',
    'KKHHHHHH..........KWW.....KRRRRRK.......VVK.....',
    '.KsSSTTTK.........KWK.....KKKKKKK.......KVK.....',
    '..KsSTTTK.........KKTTTTTTTTTTTTTTTTTTTKK.......',
    '..KsSSTTTK........KKKKKKKKKKKKKKKKKKKKKKK.......',
    '..KsSSTTTK....KK..KsssssssssssssssssssssK..KK...',
    '...KsSSTTTK...KKKKsssSSSSSSSSSSSSSSSSSTTsKKKK...',
    '...KsSSSTTsK..KKKKKKSSSSSSSSSSSSSSSSSSSKKKKKK...',
    '....KsSSSTTsK.KeKKKKKKSSSSSSSSSSSSSSSKKKKKKeK...',
    '....KsTSSSTTsKKeHHKKKKKSSSSSSSSSSSSSKKKKKHHeK...',
    '.....KsTSSSTTsKeHHwwKKKSSSSSSSSSSSSSKKKwwHHeK...',
    '......KsTSSSTKKeeewKeeKSSSSSSSSSSSSSKeeKweeeKK..',
    '.......KsTSSKsKKeeeeeKKSSSSSSSSSSSSSKKeeeeeKKsK.',
    '........KsTSKssSKKKKKSSSSSSSSSSSSSSSSSKKKKKTTTK.',
    '.........KsKssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
    '..........KKssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
    '..........KssSSSSSSKKKKKKKKKKKKKKKKKKKKKKSSSTTTK',
    '..........KssSSSSSSKwwwKwwwKwwwKwwwKwwwKKSSSTTTK',
    '..........KsSSSSSSSKHwwHHwwHHwwHHwwHHwwHKSSSTTTK',
    '..........KsSSSSSSSKHwwHHwwHHwwHHwwHHwwHKSSSTTTK',
    '..........KsSSSSSSSKHHHHHHHHHHHHHHHHHHHHKSSSTTTK',
    '..........KsSSSSSSSKwHHwwHHwwHHwwHHwwHHwKSSSTTTK',
    '...........KsTTTTTTKwHHwwHHwwHHwwHHwwHHwKTTTTTTK',
    '...........KsTTTTTTKKKKKKKKKKKKKKKKKKKKKKTTTTTTK',
    '............KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
    '.........KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.........KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '..........HHeeHHeeHHeeHHeeHHeeHHeeHHeeHHeeHHeeH.',
];
const BIG_OVEN = [
    '.........e.............e.............e..........',
    '........eHe...........eHe...........eHe.........',
    '.......eHHHe.........eHHHe.........eHHHe........',
    '......eeFFFee.......eeFFFee.......eeFFFee.......',
    '..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
    '.KssssssssssssssssssssssssssssssssssssssssssssK.',
    '.KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSK.',
    '.KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSK.',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
    'KsssKKsssssssssssssssssssssssssssssssssssKKssssK',
    'KssSKKKKSSSSSSSSSFRKSFRKSFRKSFRKSSSSSSSKKKKSTTTK',
    'KsSSKKKKKKSSSSSSSRRKSRRKSRRKSRRKSSSSSKKKKKKSTTTK',
    'KsSSKeKKKKKKSSSSSKKKSKKKSKKKSKKKSSSKKKKKKeKSTTTK',
    'KsSSKeHHKKKKKSSSSSSSSSSSSSSSSSSSSSKKKKKHHeKSTTTK',
    'KsSSKeHHwwKKKSSSSSSSSSSSSSSSSSSSSSKKKwwHHeKSTTTK',
    'KsSSKeeewKeeKSSSSSSSSSSSSSSSSSSSSSKeeKweeeKSTTTK',
    'KsSSKKeeeeeKKSSSSSSSSSSSSSSSSSSSSSKKeeeeeKKSTTTK',
    'KsSSSSKKKKKSSSSSSSSSSSSSSSSSSSSSSSSSKKKKKSSSTTTK',
    'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
    'KsSSKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKSTTTK',
    'KsSSKKwwwKwwwKwwwKwwwKwwwKwwwKwwwKwwwKwwwKKSTTTK',
    'KsSSKzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzKSTTTK',
    'KsSSKzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzKSTTTK',
    'KsSSKzzzzzzzzezzzzzzzzzzzezzzzzzzzzzzezzzzKSTTTK',
    'KsSSKzzezzzzzHzzzzzezzzzzHzzzzzezzzzzHzzzzKSTTTK',
    'KsSSKzzHzzzzzHezzzzHzzzzzHezzzzHzzzzzHezzzKSTTTK',
    'KsSSKzzHezzzeHHzzzzHezzzeHHzzzzHezzzeHHzzzKSTTTK',
    'KsSSKzeHHzzzHHHezzeHHzzzHHHezzeHHzzzHHHezzKSTTTK',
    'KsSSKzHHHezeHHHHzzHHHezeHHHHzzHHHezeHHHHzzKSTTTK',
    'KsSSKwHFwwzHwwFHwwHFwwzHwwFHwwHFwwzHwwFHwwKSTTTK',
    'KsSSKwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwKSTTTK',
    'KsTTKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKTTTTK',
    'KsTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
    '....KKKKKKK..........................KKKKKKK....',
    '....KKKKKKK..........................KKKKKKK....',
];
function lever(from, tall, down, column) {
    return (rows) => rows.map((row, index) => {
        const other = index >= from && index < from + tall ? index + down : index >= from + down && index < from + down + tall ? index - down : index;
        return row.slice(0, column) + rows[other].slice(column);
    });
}
function lid(at, spout) {
    return (rows) => [...rows.slice(0, at), rows[at].slice(0, spout).padEnd(rows[at].length, '.'), ...rows.slice(at)];
}
const flare = (rows) => [rows[0], rows[1], ...rows.slice(1)];
const COATS = {
    toaster: {},
    kettle: { S: 'N', s: 'n', T: 'M' },
    oven: { S: 'o', s: 'T', T: 'x' },
};
const ART = {
    toaster: {
        small: { rows: TOASTER, eyes: [10, 12], belly: 14, mouth: 17, trick: lever(8, 2, 4, 27), muzzle: { x: 9, lift: 20 }, glow: [[6, 3, 7, 1], [17, 3, 7, 1]] },
        big: { rows: BIG_TOASTER, eyes: [13, 17], belly: 19, mouth: 26, trick: lever(14, 3, 8, 42), muzzle: { x: 14, lift: 30 }, glow: [[9, 6, 11, 1], [26, 6, 11, 1]] },
    },
    kettle: {
        small: { rows: KETTLE, eyes: [12, 13], belly: 15, mouth: 18, trick: lid(5, 8), muzzle: { x: 2, lift: 14 }, glow: [[2, 6, 2, 2]] },
        big: { rows: BIG_KETTLE, eyes: [16, 20], belly: 22, mouth: 28, trick: lid(12, 13), muzzle: { x: 4, lift: 24 }, glow: [[2, 8, 5, 2]] },
    },
    oven: {
        small: { rows: OVEN, eyes: [7, 9], belly: 11, mouth: 14, trick: flare, muzzle: { x: 5, lift: 8 }, glow: [0, 1, 2, 3].map((flame) => [6 + flame * 6, 16, 1, 2]), glowFromFeet: true },
        big: { rows: BIG_OVEN, eyes: [12, 16], belly: 17, mouth: 23, trick: flare, muzzle: { x: 8, lift: 11 }, glow: [0, 1, 2, 3, 4, 5].map((flame) => [7 + flame * 6, 27, 2, 2]), glowFromFeet: true },
    },
};
const poses = new Map();
function posed(id, size, { tuck, bite, blink, trick }, furious) {
    const key = [id, size, tuck, bite, blink, trick, furious].join();
    let image = poses.get(key);
    if (!image) {
        const art = ART[id][size];
        let rows = [...art.rows];
        if (blink)
            for (let row = art.eyes[0]; row <= art.eyes[1]; row += 1)
                rows[row] = rows[row].replace(/[eHw]/g, 'K');
        if (bite)
            rows.splice(art.mouth, 0, ...Array.from({ length: size === 'big' ? 2 : 1 }, () => rows[art.mouth]));
        if (tuck)
            rows.splice(art.belly, 1);
        if (trick)
            rows = art.trick(rows);
        image = painted(rows, furious ? FURIOUS : COATS[id]);
        poses.set(key, image);
    }
    return image;
}
function painted(rows, coat) {
    return (0, sprites_1.sprite)(rows.map((row) => [...row].map((key) => coat[key] ?? key).join('')));
}
const FURIOUS = { S: 'R', s: 'H', T: 'h', R: 'F', N: 'R', n: 'H', M: 'h' };
function look(id, size) {
    const { rows, muzzle, glow, glowFromFeet = false } = ART[id][size];
    return { width: rows[0].length, height: rows.length, muzzle, glow, glowFromFeet, pose: (pose, furious) => posed(id, size, pose, furious) };
}
function looks(id) {
    return { small: look(id, 'small'), big: look(id, 'big') };
}
exports.BOSSES = [
    {
        id: 'toaster',
        name: 'TOASTER',
        looks: looks('toaster'),
        low: 'slice',
        high: 'sliceHigh',
        long: 'fire',
        fall: [0.28, 0.75, 1.15, 1.6, 1.78, 2.2, 2.7],
        attacks: {
            lair: ['s...s...', 'f.s.f.s.', 's.s.f.s.'],
            script: ['s.s.s.*.', 's.f.s.s.', 'S.S.S.S.'],
            signature: { calm: ['....r.r.', 'r.r...W.'], fury: ['r.r.r.r.', 'r.fr..W.'] },
            rage: ['s.fs.fs.', 's..s..*.', 'S.FS.FS.'],
            volley: ['S.S.S.S.', 'S.S.F.S.', 'S.FS.FS.', 'FS.S.FS.', 'S.FFS.FF', 'FFS.FFS.'],
            fury: ['s.s.s.s.', 'w.fs.s..', 'w.s.w.s.', 's.f.s.s.', 's.fs.fs.', 'fs.s.fs.', 'w.s.ffs.', 'fs.fs.s.', 's.ffs.ff', 'fs.fs.ff', 'ffs.ffs.'],
        },
    },
    {
        id: 'kettle',
        name: 'KETTLE',
        looks: looks('kettle'),
        low: 'puff',
        high: 'puffHigh',
        long: 'steam',
        fall: [0.28, 0.65, 0.75, 1.6, 2.3, 3.1],
        attacks: {
            lair: ['s...f...', 'v....s..', 'v....fs.'],
            script: ['v....f*.', 's.v.....', 'S.F.S.S.'],
            signature: { calm: ['.....V..', '..V.....'], fury: ['..V....V', '....V...'] },
            rage: ['s.fs.f*.', 'v....fs.', 'S.FS.FS.'],
            volley: ['S.S.S.S.', 'S.F.S.S.', 'S.FS.FS.', 'S.FFS.S.', 'S.FFS.FF', 'FS.FFFS.'],
            fury: ['v....fs.', 's.v....f', 's.s.s.s.', 'fv....ff', 's.fs.fs.', 's.ffs.s.', 'ffs.ffs.', 's.ffs.ff', 'fs.fs.ff'],
        },
    },
    {
        id: 'oven',
        name: 'OVEN',
        looks: looks('oven'),
        low: 'fireball',
        high: 'fireballHigh',
        long: 'fire',
        fall: [0.6, 1, 1.4, 2.5],
        attacks: {
            lair: ['s.f.s.f.', 'w...s.f.', 'v....fs.'],
            script: ['s.fs.*..', 'v....fs.', 'S.F.S.F.'],
            signature: { calm: ['........', 'm.M.m.m.'], fury: ['......m.', 'm.Mm.Mm.'] },
            rage: ['w.fs.f*.', 'fv....ff', 'S.FS.FS.'],
            volley: ['S.F.S.F.', 'S.FF.S..', 'S.FS.FS.', 'FS.FFS..', 'FS.FFFS.', 'FFS.FFS.'],
            fury: ['v....fs.', 's.ff.s..', 'w.f.s.f.', 's.fs.fs.', 'w.fs.fs.', 'fv....ff', 's.ff.fs.', 'fs.fffs.', 's.ffs.ff', 'fs.fs.ff'],
        },
    },
];
},

'./sprites'(exports, require) {
Object.defineProperty(exports, "__esModule", { value: true });
exports.CROWNS = exports.TWIST_BADGES = exports.SPRINGS = exports.SPRING_HIGH = exports.SPRING_LOW = exports.SPRING_WIDTH = exports.COUNTER_NOTE = exports.SHOT_TURNS = exports.RIMMED = exports.OBSTACLE_SPRITES = exports.BUTTER = exports.JAM = exports.BUN = exports.LID = exports.LOOSE_TOAST = exports.BURNERS = exports.SOOT = exports.NOTE = exports.TOASTER_SLOTS = exports.TOAST_HEIGHT = exports.TOAST_WIDTH = exports.PALETTE = void 0;
exports.sprite = sprite;
exports.turns = turns;
exports.flat = flat;
exports.goldenTurns = goldenTurns;
exports.isShot = isShot;
exports.recolored = recolored;
exports.isLong = isLong;
exports.stretched = stretched;
exports.embersOf = embersOf;
exports.columnProfile = columnProfile;
exports.textWidth = textWidth;
exports.drawText = drawText;
exports.drawOutlined = drawOutlined;
exports.drawSprite = drawSprite;
exports.drawSilhouette = drawSilhouette;
exports.PALETTE = {
    O: '#4a2914',
    C: '#a8622a',
    c: '#d38c45',
    B: '#f0c27a',
    b: '#fde2a6',
    d: '#d9a35e',
    E: '#2a160a',
    w: '#fff8e8',
    P: '#f2928a',
    l: '#8a5228',
    r: '#e0574f',
    j: '#c08443',
    J: '#a86d33',
    X: '#140d09',
    x: '#33231a',
    y: '#4f3829',
    z: '#251912',
    g: '#b9aca2',
    e: '#ff7a3d',
    K: '#262634',
    S: '#a9adc1',
    s: '#e6e9f5',
    T: '#72768d',
    h: '#7a2e14',
    H: '#ff9445',
    R: '#e0574f',
    o: '#3d3f52',
    W: '#8a5328',
    V: '#5e3719',
    v: '#d9d3c7',
    N: '#a29ce5',
    n: '#ece9ff',
    M: '#6c66b8',
    Q: '#b8323a',
    U: '#f2c14e',
    u: '#f0604d',
    q: '#fff1d6',
    G: '#f7f3ea',
    Y: '#ffc02e',
    F: '#ffd84d',
    f: '#fff2a8',
    1: '#2b180c',
    2: '#5e3a1e',
    3: '#8e6238',
    4: '#b58a55',
    5: '#4a2c14',
    6: '#ffe9b8',
    7: '#d98f3f',
    8: '#b06a28',
    9: '#f3bd6b',
    D: '#8fd0ff',
    A: '#74d4ff',
    I: '#4f7fe0',
    a: '#22336b',
    L: '#e2f5ff',
    i: '#b3245c',
    k: '#f0709c',
    t: '#6b4208',
    p: '#c8860d',
    Z: '#f6b61c',
    m: '#ffe680',
    0: '#5fc49a',
    '*': '#c4f5dd',
    '&': '#2f7a63',
};
function sprite(rows) {
    return { rows, width: rows[0].length, height: rows.length };
}
function joinSprites(parts, gap) {
    const height = Math.max(...parts.map((part) => part.height));
    const rows = Array.from({ length: height }, (_, rowIndex) => parts.map((part) => {
        const offset = height - part.height;
        return rowIndex < offset ? '.'.repeat(part.width) : part.rows[rowIndex - offset];
    }).join('.'.repeat(gap)));
    return sprite(rows);
}
function equalizer(heights) {
    const height = Math.max(...heights);
    const rows = Array.from({ length: height }, (_, rowIndex) => heights.map((barHeight) => {
        const fromTop = rowIndex - (height - barHeight);
        const fromBottom = height - rowIndex;
        if (fromTop < 0)
            return '...';
        if (fromTop === 0)
            return 'qqq';
        if (fromBottom % 2 === 0)
            return '...';
        const key = fromBottom <= 3 ? 'Q' : fromBottom <= 6 ? 'u' : 'H';
        return key.repeat(3);
    }).join('.'));
    return sprite(rows);
}
exports.TOAST_WIDTH = 12;
exports.TOAST_HEIGHT = 13;
const TOASTER = sprite([
    '..KKKKKKKKKK..',
    '.KssssssssssK.',
    'KsShHhSSShHhSK',
    'KsSSSSSSSSSRRK',
    'KssSSSSSSSSSTK',
    'KSssSSSSSSoSTK',
    'KSSssSSSSSSSTK',
    'KTTTTTTTTTTTTK',
    'KKKKKKKKKKKKKK',
    '.KK........KK.',
]);
exports.TOASTER_SLOTS = TOASTER.rows.flatMap((row, y) => [...row].flatMap((key, x) => (key === 'H' || key === 'h' ? [[x, y]] : [])));
const KNIFE = sprite([
    '.s.',
    'sS.',
    'sST',
    'sST',
    'sST',
    'sST',
    'sST',
    'sST',
    'KKK',
    'WWV',
    'WvV',
    'WWV',
    'VvV',
]);
exports.NOTE = sprite([
    '...nN.',
    '...NMN',
    '...N.M',
    '...N..',
    '.nNN..',
    'nNNM..',
    '.MM...',
]);
const PAN = sprite([
    '.....KWK.....',
    '.....KvK.....',
    '.....KWK.....',
    '.....KWK.....',
    '.....KVK.....',
    '...KKKKKKK...',
    '.KKsssSSSSKK.',
    '.KsoooooooTK.',
    'KsooGGGooooTK',
    'KsoGGGGGGooTK',
    'KSoGGYYGGooTK',
    'KSooGYYGGooTK',
    'KSoooGGGoooTK',
    '.KSoooooooTK.',
    '.KKTTTTTTTKK.',
    '...KKKKKKK...',
]);
function grill(width) {
    const flames = (pick) => Array.from({ length: width }, (_, column) => (column < 2 || column > width - 3 ? '.' : pick(column % 6))).join('');
    return sprite([
        flames((place) => (place === 3 ? 'e' : '.')),
        flames((place) => (place === 3 ? 'H' : place === 2 || place === 4 ? 'e' : '.')),
        'K'.repeat(width),
        'K' + 'T'.repeat(width - 2) + 'K',
        '.K' + '.'.repeat(width - 4) + 'K.',
    ]);
}
const SLICE = sprite([
    '.eeeeeee.',
    'eyyyyyxze',
    'eyxxexxze',
    'eyxgxgxze',
    'exxxxxxze',
    'exxgggxze',
    'exexxxeze',
    'ezzzzzzze',
    '.eeeeeee.',
]);
function quarterTurn(image) {
    return sprite(Array.from({ length: image.width }, (_, y) => Array.from({ length: image.height }, (__, x) => image.rows[image.height - 1 - x][y]).join('')));
}
const PUFF = sprite([
    '...eeee..',
    '.eewwwse.',
    'ewwwwwwse',
    'ewwKwKwse',
    'ewwKwKwse',
    'ewwwwwsse',
    'eswwKwsse',
    '.essssse.',
    '..eeeee..',
]);
const FIREBALL = sprite([
    '..eeeee..',
    '.eHHHHHe.',
    'eHHFFFHHe',
    'eHXFFFXHe',
    'eHFXFXFHe',
    'eHFFFFFHe',
    'eHFXXXFHe',
    '.eHFFFHe.',
    '..eeeee..',
]);
const SLICE_HIGH = sprite([
    '..AAAAAAAAA..',
    '.AIIIIIIIIaA.',
    'AILLIIIIIIaaA',
    'AILIIIIIIIaaA',
    'AIIIIIIIIIaaA',
    'AIILLIILLIaaA',
    'AIILaIILaIaaA',
    'AIIIIIIIIIaaA',
    'AIIILLLLIIaaA',
    'AIILaaaaLIaaA',
    'AIIIIIIIIaaaA',
    '.AaaaaaaaaaA.',
    '..AAAAAAAAA..',
]);
const PUFF_HIGH = sprite([
    '....AAAAA....',
    '..AALLLLDAA..',
    '.ALLLLLLLLDA.',
    '.ALLLLLLLLDA.',
    'ALLLaLLaLLDDA',
    'ALLLaLLaLLDDA',
    'ALLLaLLaLLDDA',
    'ALLLLLLLLLDDA',
    'ADLLLaaLLDDDA',
    '.ALLLaaLLDDA.',
    '.ADLLLLLDDDA.',
    '..AADDDDDAA..',
    '....AAAAA....',
]);
const FIREBALL_HIGH = sprite([
    '....AAAAA....',
    '..AAIIIIIAA..',
    '.AIIIIIIIIIA.',
    '.AIILLLLLIIA.',
    'AIILLLLLLLIIA',
    'AIaaLLLLLaaIA',
    'AIILaLLLaLIIA',
    'AIILLLLLLLIIA',
    'AIILaaaaaLIIA',
    '.AIIaLLLaIIA.',
    '.AIIILLLIIIA.',
    '..AAIIIIIAA..',
    '....AAAAA....',
]);
exports.SOOT = sprite([
    '...KKKKK...',
    '.KKyyyxxKK.',
    '.KyyxxxxxK.',
    'KyyxxgxxxzK',
    'KyxxgxgxxzK',
    'KyxxxxgxxzK',
    'KxxxxgxxxzK',
    'KxxxxxxxzzK',
    '.KxxxgxxzK.',
    '.KKzzzzzKK.',
    '...KKKKK...',
]);
const BURNER = [
    '...e...',
    '..eH...',
    '..eHe..',
    '.eHHHe.',
    '.eHFHHe',
    'eHFFFHe',
    'eHFwFHe',
    '.eeeee.',
];
exports.BURNERS = {
    hot: sprite(BURNER),
    cold: recolored(sprite(BURNER), { e: 'A', H: 'I', F: 'D', w: 'L' }),
};
exports.LOOSE_TOAST = sprite([
    '.OOOOOOO.',
    'OCcccccCO',
    'OcbBBBBdO',
    'OcBBBBBdO',
    '.OcBBBdO.',
    '.OcBBBdO.',
    '.OcBBBdO.',
    '.OCdddCO.',
    '..OOOOO..',
]);
exports.LID = sprite([
    '......KKKKK......',
    '......KFRRK......',
    '..KKKKKKKKKKKKK..',
    '.KssssSSSSSSSTTK.',
    'KKKKKKKKKKKKKKKKK',
]);
exports.BUN = sprite([
    '...OOOOOO...',
    '..O779777O..',
    '.O79997777O.',
    'O7999777778O',
    'O77E777E778O',
    'O87E777E788O',
    'OddBBBBBBddO',
    '.O88888888O.',
    '..OOOOOOOO..',
]);
const WAVE = sprite([
    '...eee.....',
    '..eFFHee...',
    '.eFFeeHHe..',
    '.eFe..eHHe.',
    'eFFe...eHHe',
    'eFHHe.eHHHe',
    'eFHHHeHHHHe',
    'eHHHHHHHHHe',
]);
const WAVE_LOW = sprite([
    '...........',
    '...eeee....',
    '..eFFHHe...',
    '.eFFeeHHe..',
    'eFFe..eHHe.',
    'eFHHe.eHHHe',
    'eFHHHeHHHHe',
    'eHHHHHHHHHe',
]);
exports.JAM = sprite([
    '.KKKKK.',
    'KRwRwRK',
    '.KKKKK.',
    'KkkiiiK',
    'KkwwwiK',
    'KiwwwiK',
    'KiiiiiK',
    '.KKKKK.',
]);
exports.BUTTER = sprite([
    '...KKKKKKK...',
    '..KffffFFFK..',
    '..KfFFFFFFK..',
    '..KFFFFFFUK..',
    'KKKKKKKKKKKKK',
    'KsssssSSSSSTK',
    '.KKKKKKKKKKK.',
]);
const turned = new WeakMap();
function turns(image) {
    let all = turned.get(image);
    if (!all) {
        all = [image];
        while (all.length < 4)
            all.push(quarterTurn(all[all.length - 1]));
        turned.set(image, all);
    }
    return all;
}
const flattened = new WeakMap();
function flat(image) {
    let low = flattened.get(image);
    if (!low) {
        low = sprite(image.rows.filter((_, row) => row % 3 === 1));
        flattened.set(image, low);
    }
    return low;
}
function columns(width, heightAt, tall, keyAt) {
    return sprite(Array.from({ length: tall }, (_, y) => Array.from({ length: width }, (__, x) => {
        const fromTop = y - (tall - heightAt(x));
        return fromTop < 0 ? '.' : keyAt(fromTop, x);
    }).join('')));
}
const LONG_WIDTH = 72;
const STEAM = columns(LONG_WIDTH, (x) => (x === 0 || x === LONG_WIDTH - 1 ? 2 : [4, 5, 6, 6, 6, 5, 4, 5, 5][x % 9]), 6, (fromTop, x) => (fromTop === 0 ? 'e' : fromTop === 1 ? 'w' : (x + fromTop) % 5 ? 's' : 'w'));
const FLOOD_WIDTH = 120;
const FLOOD = columns(FLOOD_WIDTH, (x) => (x === 0 || x === FLOOD_WIDTH - 1 ? 3 : [5, 6, 7, 7, 7, 6, 5, 6, 6][x % 9]), 7, (fromTop, x) => (fromTop === 0 ? 'e' : fromTop === 1 ? 'w' : (x + fromTop) % 5 ? 's' : 'w'));
const FIRE = columns(LONG_WIDTH, (x) => (x === 0 || x === LONG_WIDTH - 1 ? 2 : [3, 4, 6, 5, 3, 2][x % 6]), 6, (fromTop) => (fromTop === 0 ? 'u' : fromTop === 1 ? 'e' : fromTop < 4 ? 'H' : 'F'));
exports.OBSTACLE_SPRITES = {
    knife: KNIFE,
    knives: joinSprites([KNIFE, KNIFE], 2),
    toaster: TOASTER,
    eq: equalizer([5, 9, 7]),
    eqWide: equalizer([4, 7, 9, 7, 4]),
    grill: grill(72),
    grillLong: grill(96),
    pan: PAN,
    slice: SLICE,
    sliceHigh: SLICE_HIGH,
    puff: PUFF,
    puffHigh: PUFF_HIGH,
    fireball: FIREBALL,
    fireballHigh: FIREBALL_HIGH,
    wave: WAVE,
    steam: STEAM,
    flood: FLOOD,
    fire: FIRE,
};
function rimmed(image, key, under = false) {
    const solid = (x, y) => (image.rows[y]?.[x] ?? '.') !== '.';
    return sprite(Array.from({ length: image.height + (under ? 2 : 1) }, (_, row) => Array.from({ length: image.width + 2 }, (__, column) => {
        const x = column - 1;
        const y = row - 1;
        if (solid(x, y))
            return image.rows[y][x];
        return solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1) ? key : '.';
    }).join('')));
}
function backed(image) {
    const solid = (x, y) => image.rows.slice(0, y + 1).some((row) => (row[x] ?? '.') !== '.');
    return sprite(image.rows.map((row, y) => [...row].map((key, x) => (key === '.' && (solid(x, y) || (solid(x - 1, y) && solid(x + 1, y))) ? 'K' : key)).join('')));
}
exports.RIMMED = {
    knife: rimmed(KNIFE, 'e'),
    knives: rimmed(exports.OBSTACLE_SPRITES.knives, 'e'),
    toaster: rimmed(TOASTER, 'e'),
    eq: rimmed(backed(exports.OBSTACLE_SPRITES.eq), 'e'),
    eqWide: rimmed(backed(exports.OBSTACLE_SPRITES.eqWide), 'e'),
    pan: rimmed(PAN, 'A', true),
};
exports.SHOT_TURNS = {
    slice: turns(SLICE),
    sliceHigh: turns(SLICE_HIGH),
    puff: [PUFF],
    puffHigh: [PUFF_HIGH],
    fireball: turns(FIREBALL),
    fireballHigh: turns(FIREBALL_HIGH),
    wave: [WAVE, WAVE_LOW],
};
const GILT = {
    slice: { e: 'f', y: 'm', x: 'Z', z: 'p', g: 't' },
    puff: { e: 'f', w: 'm', s: 'Z', K: 't' },
    fireball: { e: 'f', H: 'Z', F: 'm', X: 't' },
};
const gilded = new Map();
function goldenTurns(kind) {
    let all = gilded.get(kind);
    if (!all) {
        all = exports.SHOT_TURNS[kind].map((image) => recolored(image, GILT[kind] ?? { e: 'f', H: 'Z', F: 'm' }));
        gilded.set(kind, all);
    }
    return all;
}
function isShot(kind) {
    return kind !== null && kind in exports.SHOT_TURNS;
}
function recolored(image, swap) {
    return sprite(image.rows.map((row) => [...row].map((key) => swap[key] ?? key).join('')));
}
exports.COUNTER_NOTE = recolored(exports.NOTE, { N: 'F', n: 'f', M: 'U' });
function isLong(kind) {
    return kind === 'grill' || kind === 'grillLong' || kind === 'steam' || kind === 'flood' || kind === 'fire';
}
const PAD = ['..**************..', '.*00000000000000&.', '*0000000000000000&', '.&&&&&&&&&&&&&&&&.'];
const COIL = ['...ssssSSSSSSTT...', '..sS..........TT..', '...TTTTTTTTTTTT...'];
exports.SPRING_WIDTH = PAD[0].length;
exports.SPRING_LOW = 7;
exports.SPRING_HIGH = 19;
exports.SPRINGS = Array.from({ length: exports.SPRING_HIGH - exports.SPRING_LOW + 1 }, (_, stretch) => {
    const coil = exports.SPRING_LOW + stretch - PAD.length - 1;
    const wind = (row) => (coil < 5 ? COIL[(row % 2) * 2] : COIL[Math.floor((row * 8) / coil) % 3]);
    return sprite([...PAD, ...Array.from({ length: coil }, (__, row) => wind(row)), '.KKKKKKKKKKKKKKKK.']);
});
exports.TWIST_BADGES = {
    lights: sprite(['..nnn..', '.nnD...', 'nnD....', 'nnD....', 'nnD...n', '.nnnnn.', '..nnn..']),
    double: sprite(['..ee...', '.eHHe..', '.eHHee.', '..eeHHe', '...eHHe', '....ee.', '.......']),
    dry: sprite(['......R', '.fffFR.', '.fFFRF.', '.fFRFU.', '.fRFFU.', '.RUUUU.', 'R......']),
    fast: sprite(['...u..u', '..u..u.', '.u..u..', 'u..u...', '.u..u..', '..u..u.', '...u..u']),
};
exports.CROWNS = [0, 1, 3].map((stones) => sprite([
    'm....m....m',
    'mZ..mZp..mp',
    'mZZmZZZpmZp',
    stones === 3 ? 'mRZZZDZZZRp' : stones ? 'mZZZZRZZZZp' : 'mZZZZZZZZZp',
    'tpppppppppt',
]));
const stretchedOut = new WeakMap();
function stretched(image) {
    let long = stretchedOut.get(image);
    if (!long) {
        long = sprite(image.rows.flatMap((row, index) => (index === 3 || index === 8 || index === image.height - 2 ? [row, row] : [row])));
        stretchedOut.set(image, long);
    }
    return long;
}
const lit = new WeakMap();
function embersOf(image) {
    let glow = lit.get(image);
    if (!glow) {
        glow = sprite(image.rows.map((row) => row.replace(/[^eHwF]/g, '.')));
        lit.set(image, glow);
    }
    return glow;
}
function columnProfile(image) {
    return Array.from({ length: image.width }, (_, column) => {
        const top = image.rows.findIndex((row) => row[column] !== '.');
        return top < 0 ? 0 : image.height - top;
    });
}
const GLYPHS = {
    A: ['.#.', '#.#', '###', '#.#', '#.#'],
    B: ['##.', '#.#', '##.', '#.#', '##.'],
    C: ['.##', '#..', '#..', '#..', '.##'],
    D: ['##.', '#.#', '#.#', '#.#', '##.'],
    E: ['###', '#..', '##.', '#..', '###'],
    F: ['###', '#..', '##.', '#..', '#..'],
    G: ['.##', '#..', '#.#', '#.#', '.##'],
    H: ['#.#', '#.#', '###', '#.#', '#.#'],
    I: ['###', '.#.', '.#.', '.#.', '###'],
    J: ['..#', '..#', '..#', '#.#', '.#.'],
    K: ['#.#', '#.#', '##.', '#.#', '#.#'],
    L: ['#..', '#..', '#..', '#..', '###'],
    M: ['#.#', '###', '###', '#.#', '#.#'],
    N: ['##.', '#.#', '#.#', '#.#', '#.#'],
    O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
    P: ['##.', '#.#', '##.', '#..', '#..'],
    R: ['##.', '#.#', '##.', '#.#', '#.#'],
    S: ['.##', '#..', '.#.', '..#', '##.'],
    T: ['###', '.#.', '.#.', '.#.', '.#.'],
    U: ['#.#', '#.#', '#.#', '#.#', '###'],
    V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
    W: ['#.#', '#.#', '#.#', '###', '#.#'],
    X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
    Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
    '+': ['...', '.#.', '###', '.#.', '...'],
    '%': ['#.#', '..#', '.#.', '#..', '#.#'],
    '!': ['.#.', '.#.', '.#.', '...', '.#.'],
    ' ': ['...', '...', '...', '...', '...'],
    0: ['###', '#.#', '#.#', '#.#', '###'],
    1: ['.#.', '##.', '.#.', '.#.', '###'],
    2: ['##.', '..#', '.#.', '#..', '###'],
    3: ['##.', '..#', '.#.', '..#', '##.'],
    4: ['#.#', '#.#', '###', '..#', '..#'],
    5: ['###', '#..', '##.', '..#', '##.'],
    6: ['.##', '#..', '###', '#.#', '###'],
    7: ['###', '..#', '.#.', '.#.', '.#.'],
    8: ['###', '#.#', '###', '#.#', '###'],
    9: ['###', '#.#', '###', '..#', '##.'],
};
function textWidth(text) {
    return text.length * 4 - 1;
}
function drawText(ctx, text, x, y, color, shadow = '#0b0a12') {
    const left = Math.round(x);
    const top = Math.round(y);
    for (const [fill, offset] of [[shadow, 1], [color, 0]]) {
        ctx.fillStyle = fill;
        [...text.toUpperCase()].forEach((char, index) => {
            const glyph = GLYPHS[char];
            if (!glyph)
                return;
            glyph.forEach((row, rowIndex) => {
                for (let column = 0; column < 3; column += 1) {
                    if (row[column] === '#')
                        ctx.fillRect(left + index * 4 + column + offset, top + rowIndex + offset, 1, 1);
                }
            });
        });
    }
}
const painted = new WeakMap();
function paint(image) {
    let canvas = painted.get(image);
    if (canvas)
        return canvas;
    canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        image.rows.forEach((row, rowIndex) => {
            for (let column = 0; column < row.length; column += 1) {
                const color = exports.PALETTE[row[column]];
                if (!color)
                    continue;
                ctx.fillStyle = color;
                ctx.fillRect(column, rowIndex, 1, 1);
            }
        });
    }
    painted.set(image, canvas);
    return canvas;
}
const outlines = new WeakMap();
const OUTLINE = '#0b0a12';
function drawOutlined(ctx, image, x, y) {
    let canvas = outlines.get(image);
    if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = image.width + 2;
        canvas.height = image.height + 1;
        const edge = canvas.getContext('2d');
        if (edge) {
            edge.fillStyle = OUTLINE;
            image.rows.forEach((row, rowIndex) => {
                for (let column = 0; column < row.length; column += 1) {
                    if (row[column] === '.')
                        continue;
                    edge.fillRect(column, rowIndex + 1, 3, 1);
                    edge.fillRect(column + 1, rowIndex, 1, 3);
                }
            });
        }
        outlines.set(image, canvas);
    }
    ctx.drawImage(canvas, Math.round(x) - 1, Math.round(y) - 1);
    drawSprite(ctx, image, x, y);
}
function drawSprite(ctx, image, x, y) {
    ctx.drawImage(paint(image), Math.round(x), Math.round(y));
}
function drawSilhouette(ctx, image, x, y, color) {
    ctx.fillStyle = color;
    image.rows.forEach((row, rowIndex) => {
        for (let column = 0; column < row.length; column += 1) {
            if (row[column] !== '.')
                ctx.fillRect(Math.round(x) + column, Math.round(y) + rowIndex, 1, 1);
        }
    });
}
},
};

const loaded = {};
function load(name) {
  if (!loaded[name]) {
    loaded[name] = {};
    modules[name](loaded[name], load);
  }
  return loaded[name];
}

module.exports = load('./replay');
