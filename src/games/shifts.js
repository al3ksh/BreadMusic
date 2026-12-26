// @ts-check
// Rules of the newer shifts at the bakery: the phone, the queue, the delivery, the cake and the complaint.
// work.js deals them, keeps them and pays for them. What everybody says is in shiftStories.js.
const {
  CALLERS, PHONE, QUEUE, CLAIMS, QUEUE_NO, ADDRESSES, BITES, CAKE_PARTS, COUPLES, COMPLAINTS, NEEDS,
} = require('./shiftStories');

/** A puzzle that does not come out right is dealt again, at most this often. */
const TRIES = 300;

const PASTRIES = [
  { emoji: '🥐', one: 'croissant', many: 'croissants' },
  { emoji: '🥨', one: 'pretzel', many: 'pretzels' },
  { emoji: '🥯', one: 'bagel', many: 'bagels' },
  { emoji: '🥖', one: 'baguette', many: 'baguettes' },
  { emoji: '🍩', one: 'donut', many: 'donuts' },
  { emoji: '🧁', one: 'cupcake', many: 'cupcakes' },
];

/** The caller is gone after this long, and then the order is worth less. */
const PHONE_RULES = { items: 3, most: 4, ms: 70_000, late: 0.7 };
const NUMBERS = ['no', 'one', 'two', 'three', 'four'];
/** @param {number} count @param {number} index */
const amountOf = (count, index) => `${NUMBERS[count]} ${count === 1 ? PASTRIES[index].one : PASTRIES[index].many}`;

const QUEUE_RULES = { people: 4, worth: [1, 0.8, 0.5], failed: 0.2 };

const ROAD = { width: 5, height: 4, rocks: 5, loaves: 3, spare: 5, worth: [0, 0.35, 0.75, 1], cold: 0.2 };

/** It falls over once one side is heavier than the other by more than `tilt`. The middle has room for one thing. */
const CAKE = { parts: 7, heaviest: 6, tilt: 5, worth: [1, 0.8, 0.6, 0.4, 0.3, 0.2] };

const TALK = { rounds: 3, worth: [0, 0.35, 0.75, 1] };
const NEED_KINDS = Object.keys(NEEDS);

const capital = (words) => words[0].toUpperCase() + words.slice(1);

/* --------------------------------- the queue --------------------------------- */

/** All the ways four people can stand in a line. */
const LINES = (function permute(left) {
  return left.length ? left.flatMap((one) => permute(left.filter((other) => other !== one)).map((rest) => [one, ...rest])) : [[]];
})(Array.from({ length: QUEUE_RULES.people }, (_, seat) => seat));

/** Whether a claim fits a line, where `line` lists who stands there from the front. */
function holds({ by, kind, other }, line) {
  const me = line.indexOf(by);
  const them = line.indexOf(other);
  const last = line.length - 1;
  if (kind === 'first') return me === 0;
  if (kind === 'last') return me === last;
  if (kind === 'notFirst') return me !== 0;
  if (kind === 'notLast') return me !== last;
  if (kind === 'before') return me < them;
  if (kind === 'after') return me > them;
  if (kind === 'behind') return me === them + 1;
  return kind === 'otherFirst' ? them === 0 : them === last;
}

/** Every line in which exactly one of them is lying. A fair queue has one. */
const linesWithOneLiar = (claims) => LINES.filter((line) => claims.filter((claim) => !holds(claim, line)).length === 1);

/* -------------------------------- the delivery -------------------------------- */

const cells = Array.from({ length: ROAD.width * ROAD.height }, (_, cell) => cell);
const spot = (cell) => ({ x: cell % ROAD.width, y: Math.floor(cell / ROAD.width) });
const at = (x, y) => (x >= 0 && x < ROAD.width && y >= 0 && y < ROAD.height ? y * ROAD.width + x : -1);
const distance = (one, two) => Math.abs(spot(one).x - spot(two).x) + Math.abs(spot(one).y - spot(two).y);

/** Where the van can go from here. The goose is not in the way, it only bites, so nobody gets stuck in a dead end. */
function streetsFrom({ rocks }, van) {
  return cells.filter((cell) => distance(cell, van) === 1 && !rocks.includes(cell));
}

/** One step of the goose: sideways if that brings it closer, otherwise up or down, otherwise it stands there and hates. */
function gooseStep({ rocks, door }, goose, van) {
  const [from, to] = [spot(goose), spot(van)];
  const steps = [at(from.x + Math.sign(to.x - from.x), from.y), at(from.x, from.y + Math.sign(to.y - from.y))];
  return steps.find((cell) => cell !== goose && cell !== -1 && cell !== door && !rocks.includes(cell)) ?? goose;
}

/** The shortest way to the door without losing a loaf, or null when there is none. `calm` leaves the goose out of it. */
function safeRoute(map, calm = false) {
  const queue = [{ van: map.van, goose: calm ? -1 : map.goose, way: /** @type {number[]} */ ([]) }];
  const seen = new Set([`${queue[0].van}:${queue[0].goose}`]);
  for (const { van, goose, way } of queue) {
    for (const cell of streetsFrom(map, van)) {
      if (cell === map.door) return [...way, cell];
      if (cell === goose) continue;
      const next = calm ? -1 : gooseStep(map, goose, cell);
      const key = `${cell}:${next}`;
      if (next === cell || seen.has(key)) continue;
      seen.add(key);
      queue.push({ van: cell, goose: next, way: [...way, cell] });
    }
  }
  return null;
}

/** Whether somebody who ignores the goose gets away with it. */
function luckyRoute(map) {
  let { goose } = map;
  for (const cell of safeRoute(map, true) || []) {
    if (cell === map.door) return true;
    if (cell === goose) return false;
    goose = gooseStep(map, goose, cell);
    if (goose === cell) return false;
  }
  return false;
}

/* ---------------------------------- the cake ---------------------------------- */

/** Every way to put all of it up so that it ends dead straight: 0 is left, 1 the middle, 2 right. */
function straightCakes(weights) {
  const found = [];
  (function build(step, lean, middle, sides) {
    if (Math.abs(lean) > CAKE.tilt) return;
    if (step === weights.length) {
      if (lean === 0) found.push(sides);
      return;
    }
    build(step + 1, lean - weights[step], middle, [...sides, 0]);
    if (!middle) build(step + 1, lean, true, [...sides, 1]);
    build(step + 1, lean + weights[step], middle, [...sides, 2]);
  })(0, 0, false, /** @type {number[]} */ ([]));
  return found;
}

/**
 * @param {{ below: (count: number) => number, pick: (list: any[]) => any, between: (min: number, max: number) => number, shuffle: (list: any[]) => any[], now: () => number }} tools
 */
function createShifts({ below, pick, between, shuffle, now }) {
  /** Deals until it is good, and falls back to one that is known to be. */
  function dealUntil(deal, fallback) {
    for (let turn = 0; turn < TRIES; turn += 1) {
      const dealt = deal();
      if (dealt) return dealt;
    }
    return fallback;
  }

  function dealPhone() {
    const items = shuffle(PASTRIES.map((_, index) => index)).slice(0, PHONE_RULES.items);
    const counts = [between(1, PHONE_RULES.most), between(1, PHONE_RULES.most), 0];
    const words = (item, other = 0) => ({ X: PASTRIES[items[item]].many, x: PASTRIES[items[item]].one, Y: PASTRIES[items[other]].many });
    const fill = (kind, values) => capital(pick(PHONE[kind]).replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match)
      // A sentence can start with an amount.
      .replace(/([.?!] )([a-z])/g, (_, end, letter) => end + letter.toUpperCase()));
    const said = [fill('open', { A: amountOf(counts[0], items[0]), B: amountOf(counts[1], items[1]) })];
    if (below(3)) {
      counts[2] = between(1, 3);
      said.push(fill('also', { C: amountOf(counts[2], items[2]) }));
    } else said.push(fill('never', words(2)));

    for (const [turn, item] of shuffle([0, 1, 2]).filter((one) => counts[one] > 0).slice(0, 2).entries()) {
      const count = counts[item];
      const others = counts.reduce((sum, one, index) => (index === item ? sum : sum + one), 0);
      const twin = [0, 1, 2].find((one) => one !== item && counts[one] > 0 && counts[one] !== count);
      const change = pick([
        'set',
        others && 'cancel',
        count < PHONE_RULES.most && 'more',
        count > 1 && 'less',
        // Only as the last word, or nobody could say whether the other one still counts along.
        turn === 1 && twin !== undefined && 'same',
      ].filter(Boolean));
      if (change === 'set') counts[item] = 1 + ((count + below(PHONE_RULES.most - 1)) % PHONE_RULES.most);
      if (change === 'cancel') counts[item] = 0;
      if (change === 'more') counts[item] += 1;
      if (change === 'less') counts[item] -= 1;
      if (change === 'same') counts[item] = counts[twin];
      // Asked for one of something, they would not use the plural.
      const single = counts[item] === 1 && change === 'set';
      const names = { ...words(item, twin), n: NUMBERS[counts[item]], N: capital(NUMBERS[counts[item]]) };
      said.push(single ? `Actually, just one ${names.x}. The others are not going to make it.` : fill(change, names));
    }
    said.splice(1 + below(said.length), 0, fill('noise', {}));
    return { kind: 'phone', caller: pick(CALLERS), said, items, counts, heard: [null, null, null], leavesAt: now() + PHONE_RULES.ms, late: false };
  }

  function dealQueue() {
    const who = shuffle(QUEUE.map((_, index) => index)).slice(0, QUEUE_RULES.people);
    const kinds = Object.keys(CLAIMS);
    const puzzle = dealUntil(() => {
      const line = pick(LINES);
      const liar = below(QUEUE_RULES.people);
      const claims = shuffle([0, 1, 2, 3]).map((by) => {
        const options = kinds.flatMap((kind) => [0, 1, 2, 3].filter((other) => other !== by).map((other) => ({ by, kind, other })))
          .filter((claim) => holds(claim, line) === (by !== liar));
        return pick(options);
      });
      // Four people saying the same thing about each other is not a conversation.
      if (new Set(claims.map(({ kind }) => kind)).size < 3 || linesWithOneLiar(claims).length !== 1) return null;
      return { line, liar, claims };
    }, {
      line: [2, 0, 3, 1],
      liar: 1,
      claims: [{ by: 0, kind: 'after', other: 2 }, { by: 1, kind: 'behind', other: 0 }, { by: 2, kind: 'otherLast', other: 1 }, { by: 3, kind: 'before', other: 1 }],
    });
    const said = puzzle.claims.map(({ by, kind, other }) => {
      const { name } = QUEUE[who[other]];
      const claim = pick(CLAIMS[kind]).replace('{other}', name).replace('{Other}', capital(name));
      return { by, words: below(2) ? `${claim} ${pick(QUEUE[who[by]].tails)}` : claim };
    });
    return { kind: 'queue', who, ...puzzle, said, called: [], tried: [], note: '', solved: false };
  }

  function dealDelivery() {
    const map = dealUntil(() => {
      const van = at(below(2), ROAD.height - 1);
      const door = at(ROAD.width - 1 - below(2), 0);
      const free = shuffle(cells.filter((cell) => cell !== van && cell !== door));
      const rocks = free.slice(0, ROAD.rocks);
      const goose = free.slice(ROAD.rocks).find((cell) => distance(cell, van) > 2);
      if (goose === undefined) return null;
      const dealt = { van, door, goose, rocks };
      const way = safeRoute(dealt);
      // It has to be possible, and it must not work by accident.
      return way && way.length <= 10 && !luckyRoute(dealt) ? { ...dealt, fuel: way.length + ROAD.spare } : null;
    }, { van: 15, door: 4, goose: 7, rocks: [6, 8, 11, 13, 3], fuel: 14 });
    return { kind: 'delivery', to: pick(ADDRESSES), ...map, loaves: ROAD.loaves, said: '', arrived: false };
  }

  function dealCake() {
    const parts = shuffle(CAKE_PARTS.map((_, index) => index)).slice(0, CAKE.parts);
    const weights = dealUntil(() => {
      const dealt = parts.map(() => between(1, CAKE.heaviest));
      const ways = straightCakes(dealt).length;
      return ways >= 2 && ways <= 20 ? dealt : null;
    }, [4, 6, 3, 5, 2, 6, 2]);
    return { kind: 'cake', couple: pick(COUPLES), parts, weights, sides: [], lean: 0, fallen: false };
  }

  function dealComplaint() {
    const needs = shuffle(NEED_KINDS).slice(0, TALK.rounds);
    return { kind: 'complaint', about: pick(COMPLAINTS), needs, hints: needs.map((need) => pick(NEEDS[need].hints)), round: 0, points: 0, said: '' };
  }

  /** What each press does. Returns whether the shift is over, or null when the press means nothing now. */
  const presses = {
    phone(game, action, value) {
      if (action === 'send') {
        if (game.heard.includes(null)) return null;
        game.late = now() > game.leavesAt;
        return true;
      }
      const item = ['one0', 'one1', 'one2'].indexOf(action);
      if (item === -1 || !(value >= 0 && value <= PHONE_RULES.most) || game.heard[item] === value) return null;
      game.heard[item] = value;
      return false;
    },
    queue(game, action, value) {
      if (action === 'undo') {
        if (!game.called.length) return null;
        game.called.pop();
        return false;
      }
      if (action !== 'call' || !game.line.includes(value) || game.called.includes(value)) return null;
      game.called.push(value);
      if (game.called.length < QUEUE_RULES.people - 1) return false;
      // Whoever is left stands at the end.
      const line = [...game.called, game.line.find((seat) => !game.called.includes(seat))];
      const right = line.filter((seat, place) => game.line[place] === seat).length;
      game.tried.push({ line, right });
      game.called = [];
      game.solved = right === line.length;
      game.note = pick(QUEUE_NO);
      return game.solved || game.tried.length === QUEUE_RULES.worth.length;
    },
    delivery(game, action, value) {
      if (action !== 'drive' || !streetsFrom(game, game.van).includes(value)) return null;
      game.van = value;
      game.fuel -= 1;
      game.said = '';
      if (value === game.door) {
        game.arrived = true;
        return true;
      }
      if (game.goose !== game.van) game.goose = gooseStep(game, game.goose, game.van);
      if (game.goose === game.van) {
        game.loaves -= 1;
        game.said = pick(BITES);
        // Full for now, it takes the loaf as far away as it can.
        const free = cells.filter((cell) => cell !== game.door && !game.rocks.includes(cell));
        game.goose = free.reduce((best, cell) => (distance(cell, game.van) > distance(best, game.van) ? cell : best));
      }
      return game.loaves === 0 || game.fuel === 0;
    },
    cake(game, action, value) {
      // The button carries the step it was shown at, so a double press puts up one thing.
      if (action !== `put${game.sides.length}` || ![0, 1, 2].includes(value) || (value === 1 && game.sides.includes(1))) return null;
      game.lean += (value - 1) * game.weights[game.sides.length];
      game.sides.push(value);
      game.fallen = Math.abs(game.lean) > CAKE.tilt;
      return game.fallen || game.sides.length === game.weights.length;
    },
    complaint(game, action, value) {
      const answer = NEED_KINDS[value];
      if (action !== `say${game.round}` || !answer) return null;
      const right = game.needs[game.round] === answer;
      game.points += right ? 1 : 0;
      game.said = pick(NEEDS[answer][right ? 'right' : 'wrong']);
      game.round += 1;
      return game.round === TALK.rounds;
    },
  };

  return { deals: { phone: dealPhone, queue: dealQueue, delivery: dealDelivery, cake: dealCake, complaint: dealComplaint }, presses };
}

/** How well it went, from 0 to 1. */
const scores = {
  phone: (game) => (game.counts.filter((count, item) => game.heard[item] === count).length / game.counts.length) * (game.late ? PHONE_RULES.late : 1),
  queue: (game) => (game.solved ? QUEUE_RULES.worth[game.tried.length - 1] : QUEUE_RULES.failed),
  delivery: (game) => (game.arrived ? ROAD.worth[game.loaves] : game.loaves && ROAD.cold),
  cake: (game) => (game.fallen ? 0 : CAKE.worth[Math.abs(game.lean)]),
  complaint: (game) => TALK.worth[game.points],
};

module.exports = {
  createShifts, scores, amountOf, capital, holds, linesWithOneLiar, streetsFrom, safeRoute, straightCakes,
  PASTRIES, PHONE_RULES, QUEUE_RULES, ROAD, CAKE, TALK, NEED_KINDS, NUMBERS,
};
