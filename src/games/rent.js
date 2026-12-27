// @ts-check
// Rules of /rent: throw dice, cover the rent of the month, and choose who moves in to make it easier.
// Anybody can play as often as they like. Every three hours pays once, for the best game in them.
const { FileStore } = require('../state/fileStore');
const defaultEconomy = require('./economy');
const { secureRandom } = require('../utils/secureRandom');
const { HANDS, HELPERS, RAISES, EVICTED, SURVIVED } = require('./rentHelpers');

/** Somebody who keeps pairs and rerolls the rest gets past the second month in nineteen games out of twenty. */
const RENTS = [60, 120, 220, 390, 680, 1100];
/** A new three hours begins at 12:00, 15:00, 18:00... in winter time in Warsaw. */
const WINDOW_MS = 3 * 60 * 60 * 1000;
const WINDOW_OFFSET = 60 * 60 * 1000;
const windowAt = (time) => Math.floor((time + WINDOW_OFFSET) / WINDOW_MS);
const windowStart = (window) => window * WINDOW_MS - WINDOW_OFFSET;
/** What a game pays, by the months that were paid in it. */
const PAY = [0, 30, 70, 130, 210, 320, 500];
const DICE = 5;
const THROWS = 2;
const REROLLS = 2;
const OFFERED = 3;
const LINES = { raise: RAISES, evicted: EVICTED, survived: SURVIVED };
/** A line comes back only after this share of its list has been read. */
const REMEMBERED = 0.75;

/** @typedef {{ id: string, since: number }} Lodger */

/** Which of HANDS some dice make. */
function handOf(dice) {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const die of dice) counts[die] += 1;
  let run = 0;
  let longest = 0;
  for (let number = 1; number <= 6; number += 1) {
    run = counts[number] ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const [most, second] = counts.slice(1).sort((a, b) => b - a);
  if (most === 5) return 8;
  if (most === 4) return 7;
  if (longest >= 5) return 6;
  if (most === 3 && second === 2) return 5;
  if (longest === 4) return 4;
  if (most === 3) return 3;
  if (most === 2) return second === 2 ? 2 : 1;
  return 0;
}

const round = (value) => Math.round(value * 100) / 100;

/**
 * What a throw is worth with these people in the flat: first whoever touches the dice, then points, then everything
 * that adds to the multiplier, and what multiplies comes last.
 * @param {number[]} dice
 * @param {Lodger[]} lodgers
 * @param {{ month?: number, used?: number, spare?: number, first?: boolean, last?: boolean }} [moment]
 */
function scoreOf(dice, lodgers, { month = 0, used = 0, spare = 0, first = false, last = false } = {}) {
  /** @type {Record<string, string>} */
  const did = {};
  const living = lodgers.map(({ id, since }) => ({ id, since, ...HELPERS[id] }));
  let counted = [...dice];
  for (const { id, dice: change } of living) {
    if (!change) continue;
    const changed = change(counted);
    if (String([...changed].sort()) !== String([...counted].sort())) did[id] = '';
    counted = changed;
  }
  let hand = handOf(counted);
  for (const { id, hand: change } of living) {
    const changed = change ? change(hand) : hand;
    if (changed !== hand) did[id] = '';
    hand = changed;
  }
  const sum = counted.reduce((total, die) => total + die, 0);
  const seen = (since) => ({ dice: counted, hand, sum, month, used, spare, first, last, stayed: month - since, crowd: lodgers.length });
  let points = sum;
  let multiplier = HANDS[hand].worth;
  for (const { id, since, points: more } of living) {
    const extra = more ? more(seen(since)) : 0;
    if (extra) did[id] = `+${extra} points`;
    points += extra;
  }
  for (const { id, since, plus } of living) {
    const extra = plus ? plus(seen(since)) : 0;
    if (extra) did[id] = `+${extra}`;
    multiplier += extra;
  }
  for (const { id, since, times } of living) {
    const factor = times ? times(seen(since)) : 1;
    if (factor !== 1) did[id] = `×${round(factor)}`;
    multiplier *= factor;
  }
  return { hand: HANDS[hand].name, points, multiplier: round(multiplier), total: Math.round(points * multiplier), did };
}

const sumOf = (lodgers, key) => lodgers.reduce((total, { id }) => total + (HELPERS[id][key] || 0), 0);
const throwsWith = (lodgers) => THROWS + sumOf(lodgers, 'throws');
const rerollsWith = (lodgers, last) => REROLLS + sumOf(lodgers, 'rerolls') + (last ? sumOf(lodgers, 'lastRerolls') : 0);
const rentWith = (lodgers, month) => Math.round(lodgers.reduce((rent, { id }) => rent * (HELPERS[id].rent || 1), RENTS[month]));
const tinWith = (lodgers, month) => Math.round(rentWith(lodgers, month) * sumOf(lodgers, 'tin'));

/**
 * @param {{ store?: any, economy?: any, now?: () => number, random?: () => number }} [options]
 */
function createRent({ store = new FileStore('rent.json', {}), economy = defaultEconomy, now = Date.now, random = secureRandom } = {}) {
  const below = (count) => Math.min(count - 1, Math.floor(random() * count));
  const roll = () => 1 + below(6);

  function read(userId) {
    const record = store.get(userId) || {};
    return {
      games: record.games || 0, best: record.best || 0, survived: record.survived || 0, window: record.window || 0, paid: record.paid || 0,
      pile: [...(record.pile || [])], seen: { ...record.seen }, open: record.open || null,
    };
  }

  /** A line this person has not read lately. */
  function lineOf(record, kind) {
    const known = record.seen[kind] || [];
    const unread = LINES[kind].map((_, index) => index).filter((index) => !known.includes(index));
    const index = unread[below(unread.length)];
    record.seen[kind] = [...known, index].slice(-Math.floor(LINES[kind].length * REMEMBERED));
    return LINES[kind][index];
  }

  /** The next three from a shuffled pile that goes on from game to game, so everybody turns up before anybody is back. */
  function offer(record) {
    const taken = new Set(record.open.lodgers.map(({ id }) => id));
    /** @type {string[]} */
    const drawn = [];
    const passed = [];
    while (drawn.length < OFFERED) {
      if (!record.pile.length) {
        const left = Object.keys(HELPERS).filter((id) => !drawn.includes(id) && !passed.includes(id));
        while (left.length) record.pile.push(left.splice(below(left.length), 1)[0]);
      }
      const id = record.pile.shift();
      // Whoever lives here already goes back in the pile for the next game.
      if (taken.has(id)) passed.push(id);
      else if (HELPERS[id]) drawn.push(id);
    }
    record.pile.push(...passed);
    return drawn;
  }

  function newThrow(open) {
    open.turn += 1;
    open.dice = Array.from({ length: DICE }, roll);
    open.kept = [];
    open.used = 0;
    open.rerolls = rerollsWith(open.lodgers, open.throws === 1);
  }

  function newMonth(open) {
    open.phase = 'throw';
    open.throws = throwsWith(open.lodgers);
    open.first = true;
    open.tin = tinWith(open.lodgers, open.month);
    open.before = null;
    newThrow(open);
  }

  const momentOf = (open) => ({ month: open.month, used: open.used, spare: open.rerolls, first: open.first, last: open.throws === 1 });

  const view = ({ open, games }) => ({
    ...open, games, months: RENTS.length, rent: rentWith(open.lodgers, open.month),
    ...(open.phase === 'throw' && { score: scoreOf(open.dice, open.lodgers, momentOf(open)) }),
  });

  /** Starts a game, or goes on with the one that was left in the middle. @param {string} userId */
  function start(userId) {
    const record = read(userId);
    if (record.open) return { ok: true, resumed: true, view: view(record) };
    record.games += 1;
    record.open = { id: record.games.toString(36), turn: 0, month: 0, lodgers: [], offered: [], raise: '' };
    newMonth(record.open);
    store.set(userId, record);
    return { ok: true, view: view(record) };
  }

  // One synchronous stretch from the last throw to the payment, so two presses cannot both be paid.
  function finish(userId, record, survived) {
    const { open } = record;
    const months = open.month + (survived ? 1 : 0);
    const window = windowAt(now());
    const before = record.window === window ? record.paid : 0;
    const pay = Math.max(0, PAY[months] - before);
    const line = lineOf(record, survived ? 'survived' : 'evicted');
    const last = view(record);
    const best = months > record.best;
    record.window = window;
    record.paid = before + pay;
    record.best = Math.max(record.best, months);
    if (survived) record.survived += 1;
    record.open = null;
    store.set(userId, record);
    if (pay) economy.addBalance(userId, pay);
    return {
      ok: true, done: true, survived, view: last, months, pay, before, paid: record.paid, best, record: record.best, line,
      left: PAY[RENTS.length] - record.paid, balance: economy.getBalance(userId), nextAt: windowStart(window + 1),
    };
  }

  function keepScore(userId, record) {
    const { open } = record;
    const score = scoreOf(open.dice, open.lodgers, momentOf(open));
    open.tin += score.total;
    open.before = { hand: score.hand, total: score.total };
    open.throws -= 1;
    open.first = false;
    if (open.throws) newThrow(open);
    else {
      if (open.tin < rentWith(open.lodgers, open.month)) return finish(userId, record, false);
      if (open.month === RENTS.length - 1) return finish(userId, record, true);
      open.month += 1;
      open.turn += 1;
      open.phase = 'offer';
      open.offered = offer(record);
      open.raise = lineOf(record, 'raise');
    }
    store.set(userId, record);
    return { ok: true, done: false, view: view(record) };
  }

  /**
   * @param {string} userId
   * @param {string} gameId
   * @param {number} turn which throw the button was shown for, so a double press does nothing
   * @param {string} action `roll`, `score`, `die0` to `die4`, or `take0` to `take2`
   */
  function act(userId, gameId, turn, action) {
    const record = read(userId);
    const { open } = record;
    if (!open || open.id !== gameId) return { ok: false, reason: 'gone' };
    if (open.turn !== turn) return { ok: false, reason: 'ignored' };
    const at = Number(action.slice(-1));
    if (open.phase === 'offer') {
      if (!/^take\d$/.test(action) || !open.offered[at]) return { ok: false, reason: 'ignored' };
      open.lodgers.push({ id: open.offered[at], since: open.month });
      open.offered = [];
      newMonth(open);
    } else if (action === 'score') return keepScore(userId, record);
    else if (action === 'roll') {
      if (!open.rerolls || open.kept.length === DICE) return { ok: false, reason: 'ignored' };
      open.dice = open.dice.map((die, index) => (open.kept.includes(index) ? die : roll()));
      open.rerolls -= 1;
      open.used += 1;
      open.turn += 1;
    } else if (/^die[0-4]$/.test(action) && open.rerolls) {
      open.kept = open.kept.includes(at) ? open.kept.filter((index) => index !== at) : [...open.kept, at];
    } else return { ok: false, reason: 'ignored' };
    store.set(userId, record);
    return { ok: true, done: false, view: view(record) };
  }

  /** What a game can still pay in these three hours, and when the next three begin. */
  function status(userId) {
    const { window: played, paid, open } = read(userId);
    const window = windowAt(now());
    return { open: Boolean(open), left: PAY[RENTS.length] - (played === window ? paid : 0), nextAt: windowStart(window + 1) };
  }

  /** The best game of these three hours has not been played yet. */
  function clearCooldown(userId) {
    const record = read(userId);
    if (record.paid) store.set(userId, { ...record, paid: 0 });
  }

  return { start, act, status, clearCooldown };
}

/** @type {ReturnType<typeof createRent> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getRent = () => (shared ||= createRent());

module.exports = { WINDOW_MS, windowAt, windowStart, createRent, getRent, handOf, scoreOf, throwsWith, rerollsWith, rentWith, tinWith, RENTS, PAY, DICE, THROWS, REROLLS, OFFERED, LINES };
