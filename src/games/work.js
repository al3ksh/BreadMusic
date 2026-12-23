// @ts-check
// Rules of /work: one short shift an hour, a small game each time, and a career that only goes up.
const { FileStore } = require('../state/fileStore');
const defaultEconomy = require('./economy');

const COOLDOWN_MS = 60 * 60 * 1000;
const OPEN_MS = 2 * 60 * 1000;
/** A shift this good counts towards the next rank. */
const GOOD_SCORE = 0.75;
/** Turning up and getting everything wrong still pays this share. */
const BASE_SHARE = 0.25;
/** A customer at the till who waits longer than this is only worth half. */
const PATIENCE_MS = 12_000;
const TILL_ROUNDS = 3;

// `at` is in good shifts, `pay` is what a perfect shift earns.
const RANKS = [
  { title: 'Crumb sweeper', at: 0, pay: 60, order: 4 },
  { title: 'Dough mixer', at: 5, pay: 75, order: 4 },
  { title: 'Oven watcher', at: 15, pay: 90, order: 5 },
  { title: 'Baker', at: 30, pay: 105, order: 5 },
  { title: 'Pastry chef', at: 60, pay: 120, order: 5 },
  { title: 'Head baker', at: 100, pay: 140, order: 6 },
  { title: 'Master baker', at: 150, pay: 160, order: 6 },
];

const INGREDIENTS = [
  { name: 'Eggs', emoji: '🥚' },
  { name: 'Butter', emoji: '🧈' },
  { name: 'Salt', emoji: '🧂' },
  { name: 'Honey', emoji: '🍯' },
  { name: 'Milk', emoji: '🥛' },
  { name: 'Chocolate', emoji: '🍫' },
  { name: 'Cheese', emoji: '🧀' },
  { name: 'Apple', emoji: '🍎' },
  { name: 'Garlic', emoji: '🧄' },
  { name: 'Banana', emoji: '🍌' },
];
const ON_THE_COUNTER = 8;

const CUSTOMERS = [
  'A man with a parrot. The parrot is ordering',
  'Somebody in a wedding dress and a hurry',
  'Three children in one long coat',
  'A baker from across the street, wearing a fake moustache',
  'Your old maths teacher',
  'A knight who will not say why',
  'A lady who has been coming here since before it was a bakery',
  'Somebody on the phone, ordering for somebody else on the phone',
  'A very polite pigeon',
  'A tourist reading from a phrasebook for the wrong language',
  'The mayor, who is not here, and you never saw them',
  'A person who only came in because of the rain',
];

const CALM = [
  'It is rising. Slowly, but it is rising.',
  'The crust is the colour of a good idea.',
  'It smells like somebody\'s childhood.',
  'It crackles a little. That is what bread does.',
  'The oven hums. The loaf looks pleased.',
  'A bubble comes up, thinks about it, and goes down again.',
];
const SMOKE = [
  'A thin grey line goes up from one corner. It could be steam.',
  'The edges are getting dark. Rustic, some would say.',
  'It smells a little like a campfire.',
  'The smoke alarm clears its throat.',
];
// The smell is worth trusting, not worth trusting blindly.
const TRUE_SMOKE = 0.8;
const FALSE_SMOKE = 0.12;
const BURNS_AT = [3, 4, 5, 6];

const GOODS = [
  { one: 'roll', many: 'rolls', min: 6, max: 14 },
  { one: 'bagel', many: 'bagels', min: 9, max: 17 },
  { one: 'croissant', many: 'croissants', min: 11, max: 19 },
  { one: 'pretzel', many: 'pretzels', min: 7, max: 16 },
];
const REAL_NOTE = '100 CRUMBS';
const FAKE_NOTES = ['100 CRUNBS', '100 CRUMBZ', '1OO CRUMBS', '100 CRUMPS', '100 CRUBMS', '10 0CRUMBS'];

const rankIndex = (good) => RANKS.reduce((found, rank, index) => (good >= rank.at ? index : found), 0);

/** @param {{ kind: string, [key: string]: any }} game */
function scoreOf(game) {
  if (game.kind === 'order') return game.right / game.wanted.length;
  if (game.kind === 'till') return game.points / TILL_ROUNDS;
  const best = game.burnsAt - 1;
  return game.waited > best ? 0 : Math.max(0.2, 1 - 0.2 * (best - game.waited));
}

/**
 * @param {{ store?: any, economy?: any, now?: () => number, random?: () => number }} [options]
 */
function createWork({ store = new FileStore('work.json', {}), economy = defaultEconomy, now = Date.now, random = Math.random } = {}) {
  const below = (count) => Math.min(count - 1, Math.floor(random() * count));
  const pick = (list) => list[below(list.length)];
  const between = (min, max) => min + below(max - min + 1);
  function shuffle(list) {
    const mixed = [...list];
    for (let i = mixed.length - 1; i > 0; i -= 1) {
      const j = below(i + 1);
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    return mixed;
  }

  function read(userId) {
    const record = store.get(userId) || {};
    return { nextAt: record.nextAt || 0, shifts: record.shifts || 0, good: record.good || 0, last: record.last || null, open: record.open || null };
  }

  function dealOrder(rank) {
    const counter = shuffle(INGREDIENTS.map((_, index) => index)).slice(0, ON_THE_COUNTER);
    const wanted = shuffle(counter).slice(0, rank.order);
    return { kind: 'order', customer: pick(CUSTOMERS), counter, wanted, right: 0, hidden: false };
  }

  const smell = (waited, burnsAt) => pick(random() < (waited === burnsAt - 1 ? TRUE_SMOKE : FALSE_SMOKE) ? SMOKE : CALM);

  function dealOven() {
    return { kind: 'oven', burnsAt: pick(BURNS_AT), waited: 0, smell: 'You put the loaf in. It is pale and full of hope.' };
  }

  function dealChange() {
    const [first, second] = shuffle(GOODS);
    const count = between(2, 4);
    const each = between(first.min, first.max);
    const extra = between(second.min, second.max);
    const sum = count * each + extra;
    const paid = sum < 50 ? 50 : 100;
    const change = paid - sum;
    const near = shuffle([10, -10, 1, -1, 5, -5, 9, 11].map((step) => change + step).filter((value) => value > 0 && value < paid)).slice(0, 3);
    const options = shuffle([change, ...near]);
    return {
      question: `${count} ${first.many} at ${each} and one ${second.one} at ${extra}. They hand you ${paid}. What do they get back?`,
      options: options.map(String),
      answer: options.indexOf(change),
    };
  }

  function dealNote() {
    const answer = below(4);
    const fake = pick(FAKE_NOTES);
    return {
      question: 'They pay with four notes, and one of them is not money. Which one?',
      options: [0, 1, 2, 3].map((index) => (index === answer ? fake : REAL_NOTE)),
      answer,
    };
  }

  function dealTill() {
    const notesAt = below(TILL_ROUNDS);
    const customers = shuffle(CUSTOMERS);
    const rounds = Array.from({ length: TILL_ROUNDS }, (_, index) => ({ customer: customers[index], ...(index === notesAt ? dealNote() : dealChange()) }));
    return { kind: 'till', rounds, round: 0, points: 0, since: now(), said: '' };
  }

  const DEALS = { order: dealOrder, oven: dealOven, till: dealTill };

  const view = (record) => ({ id: record.open.id, expiresAt: record.open.expiresAt, game: record.open.game, rank: RANKS[rankIndex(record.good)] });

  function clearCooldown(userId) {
    if (read(userId).nextAt) store.set(userId, { ...read(userId), nextAt: 0 });
  }

  function start(userId) {
    const record = read(userId);
    const time = now();
    if (time < record.nextAt) return { ok: false, reason: 'cooldown', retryAt: record.nextAt };
    const kind = pick(Object.keys(DEALS).filter((name) => name !== record.last));
    record.shifts += 1;
    record.nextAt = time + COOLDOWN_MS;
    record.last = kind;
    record.open = { id: `${time.toString(36)}-${record.shifts}`, expiresAt: time + OPEN_MS, game: DEALS[kind](RANKS[rankIndex(record.good)]) };
    store.set(userId, record);
    return { ok: true, view: view(record) };
  }

  // One synchronous stretch from the check to the payment, so two presses cannot both be paid.
  function finish(userId, record, expired = false) {
    const { game } = record.open;
    const before = rankIndex(record.good);
    const score = expired ? 0 : scoreOf(game);
    const pay = expired ? 0 : Math.round(RANKS[before].pay * (BASE_SHARE + (1 - BASE_SHARE) * score));
    if (score >= GOOD_SCORE) record.good += 1;
    record.open = null;
    store.set(userId, record);
    const after = rankIndex(record.good);
    return {
      ok: true,
      done: true,
      expired,
      game,
      score,
      pay,
      counted: score >= GOOD_SCORE,
      balance: pay ? economy.addBalance(userId, pay) : economy.getBalance(userId),
      rank: RANKS[after],
      promoted: after > before,
      // Good shifts left until the next rank, or 0 at the top.
      left: RANKS[after + 1] ? RANKS[after + 1].at - record.good : 0,
      nextTitle: RANKS[after + 1]?.title ?? null,
      nextAt: record.nextAt,
    };
  }

  function expire(userId, shiftId) {
    const record = read(userId);
    if (!record.open || record.open.id !== shiftId) return { ok: false, reason: 'gone' };
    return finish(userId, record, true);
  }

  /** What each press does. Returns whether the shift is over, or null when the press means nothing now. */
  const PRESSES = {
    order(game, action, value) {
      if (action === 'ready') {
        if (game.hidden) return null;
        game.hidden = true;
        return false;
      }
      // Nothing is wanted twice, so a second press on the same thing is a slip and not a mistake.
      if (action !== 'add' || !game.hidden || !game.counter.includes(value) || game.wanted.slice(0, game.right).includes(value)) return null;
      if (game.wanted[game.right] !== value) {
        game.wrong = value;
        return true;
      }
      game.right += 1;
      return game.right === game.wanted.length;
    },
    oven(game, action, value) {
      // The button carries the minute it was shown at, so a double press does not bake twice.
      if (value !== game.waited) return null;
      if (action === 'take') return true;
      if (action !== 'wait') return null;
      game.waited += 1;
      if (game.waited >= game.burnsAt) return true;
      game.smell = smell(game.waited, game.burnsAt);
      return false;
    },
    till(game, action, value) {
      if (action !== `say${game.round}` || !(value >= 0 && value < 4)) return null;
      const { answer, options } = game.rounds[game.round];
      const slow = now() - game.since > PATIENCE_MS;
      if (value === answer) game.points += slow ? 0.5 : 1;
      if (value !== answer) game.said = `Not quite, it was **${options[answer]}**.`;
      else game.said = slow ? 'Right, but the queue has started to sigh.' : 'Right.';
      game.round += 1;
      game.since = now();
      return game.round === TILL_ROUNDS;
    },
  };

  /** @param {string} action @param {number} [value] */
  function act(userId, shiftId, action, value = Number.NaN) {
    const record = read(userId);
    if (!record.open || record.open.id !== shiftId) return { ok: false, reason: 'gone' };
    if (now() >= record.open.expiresAt) return finish(userId, record, true);
    const over = PRESSES[record.open.game.kind](record.open.game, action, value);
    if (over === null) return { ok: false, reason: 'ignored' };
    if (over) return finish(userId, record);
    store.set(userId, record);
    return { ok: true, done: false, view: view(record) };
  }

  return { start, act, expire, clearCooldown };
}

/** @type {ReturnType<typeof createWork> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getWork = () => (shared ||= createWork());

module.exports = { createWork, getWork, scoreOf, RANKS, INGREDIENTS, REAL_NOTE, COOLDOWN_MS, OPEN_MS, PATIENCE_MS, BASE_SHARE, TILL_ROUNDS };
