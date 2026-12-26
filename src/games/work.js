// @ts-check
// Rules of /work: shifts one after another until you are tired, a small game each time, and a career that only goes up.
const { FileStore } = require('../state/fileStore');
const { secureRandom } = require('../utils/secureRandom');
const defaultEconomy = require('./economy');
const { createShifts, scores: SCORES, PASTRIES } = require('./shifts');

/** A shift takes one energy, and one comes back in this time. */
const REST_MS = 60 * 60 * 1000;
const ENERGY = 5;
const OPEN_MS = 3 * 60 * 1000;
/** Good shifts in a row pay a little more each, as long as the breaks between them are short. */
const STREAK_MS = 30 * 60 * 1000;
const STREAK_BONUS = 0.1;
const STREAK_MAX = 3;
/** Shifts further apart than this belong to different days at work. */
const DAY_GAP_MS = 6 * 60 * 60 * 1000;
const COFFEE = { price: 40, energy: 2, everyMs: 20 * 60 * 60 * 1000 };
/** Now and then the shop is packed, and that shift pays double. */
const RUSH_CHANCE = 0.08;
/** A shift this good counts towards the next rank. */
const GOOD_SCORE = 0.75;
/** Turning up and getting everything wrong still pays this share. */
const BASE_SHARE = 0.25;
/** A customer at the till who waits longer than this is only worth half. */
const PATIENCE_MS = 12_000;
const TILL_ROUNDS = 3;
/** The box has to be on the van in this time to count in full. */
const PACK = { size: 15, wanted: 5, slips: 2, ms: 15_000, late: 0.7 };
const RECIPE = { length: 3, from: 5, tries: 5 };
const PANTRY = { width: 5, height: 4, tries: 5 };
// What the first, second, third... try is worth.
const TRY_WORTH = [1, 1, 1, 0.85, 0.65];
const TRY_FAILED = 0.2;

// `at` is in good shifts, `pay` is what a perfect shift earns.
const RANKS = [
  { title: 'Crumb sweeper', at: 0, pay: 90, order: 4 },
  { title: 'Dough mixer', at: 5, pay: 110, order: 4 },
  { title: 'Oven watcher', at: 15, pay: 130, order: 5 },
  { title: 'Baker', at: 30, pay: 155, order: 5 },
  { title: 'Pastry chef', at: 60, pay: 180, order: 5 },
  { title: 'Head baker', at: 100, pay: 210, order: 6 },
  { title: 'Master baker', at: 150, pay: 240, order: 6 },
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
  { name: 'Strawberry', emoji: '🍓' },
  { name: 'Lemon', emoji: '🍋' },
  { name: 'Carrot', emoji: '🥕' },
  { name: 'Onion', emoji: '🧅' },
  { name: 'Chili', emoji: '🌶️' },
  { name: 'Peanuts', emoji: '🥜' },
  { name: 'Coconut', emoji: '🥥' },
  { name: 'Blueberries', emoji: '🫐' },
  { name: 'Bacon', emoji: '🥓' },
  { name: 'Mushroom', emoji: '🍄' },
  { name: 'Pineapple', emoji: '🍍' },
  { name: 'Corn', emoji: '🌽' },
  { name: 'Olives', emoji: '🫒' },
  { name: 'Avocado', emoji: '🥑' },
  { name: 'Cherries', emoji: '🍒' },
  { name: 'Ice', emoji: '🧊' },
  // Nobody asks, and nobody sends it back.
  { name: 'One sock', emoji: '🧦' },
  { name: 'A battery', emoji: '🔋' },
  { name: 'A tooth', emoji: '🦷' },
  { name: 'Glitter', emoji: '🎊' },
  { name: 'A rubber duck', emoji: '🦆' },
  { name: 'Grandpa\'s tie', emoji: '👔' },
  { name: 'A live crab', emoji: '🦀' },
  { name: 'A light bulb', emoji: '💡' },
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

const INTRUDERS = [
  { name: 'a mouse', emoji: '🐭' },
  { name: 'a raccoon', emoji: '🦝' },
  { name: 'a hedgehog', emoji: '🦔' },
  { name: 'the health inspector', emoji: '🕵️' },
  { name: 'a very small duck', emoji: '🐤' },
];

const rankIndex = (good) => RANKS.reduce((found, rank, index) => (good >= rank.at ? index : found), 0);

/** @param {{ kind: string, [key: string]: any }} game */
function scoreOf(game) {
  if (SCORES[game.kind]) return SCORES[game.kind](game);
  if (game.kind === 'order') return game.right / game.wanted.length;
  if (game.kind === 'till') return game.points / TILL_ROUNDS;
  if (game.kind === 'pack') return Math.max(0, (game.picked.length - game.slips * 0.5) / PACK.wanted) * (game.late ? PACK.late : 1);
  if (game.kind === 'recipe') return game.solved ? TRY_WORTH[game.guesses.length - 1] : TRY_FAILED;
  if (game.kind === 'pantry') return game.found ? TRY_WORTH[game.looked.length - 1] : TRY_FAILED;
  const best = game.burnsAt - 1;
  return game.waited > best ? 0 : Math.max(0.2, 1 - 0.2 * (best - game.waited));
}

/**
 * @param {{ store?: any, economy?: any, now?: () => number, random?: () => number }} [options]
 */
function createWork({ store = new FileStore('work.json', {}), economy = defaultEconomy, now = Date.now, random = secureRandom } = {}) {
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
    return {
      tired: record.tired || 0, tiredAt: record.tiredAt || 0, coffeeAt: record.coffeeAt || 0, streak: record.streak || 0, streakAt: record.streakAt || 0,
      shifts: record.shifts || 0, good: record.good || 0, last: record.last || null, open: record.open || null, today: record.today || null,
    };
  }

  // Ranks bring stamina: one more energy at Baker and one more at Head baker.
  const staminaOf = (record) => ENERGY + (rankIndex(record.good) >= 3 ? 1 : 0) + (rankIndex(record.good) >= 5 ? 1 : 0);
  const tiredNow = (record) => Math.max(0, record.tired - (now() - record.tiredAt) / REST_MS);

  /** What is left in the tank, and when the next shift is possible. */
  function energyOf(record) {
    const max = staminaOf(record);
    const left = max - tiredNow(record);
    const whole = Math.max(0, Math.floor(left + 1e-9));
    return {
      left: whole,
      max,
      // Null when fully rested.
      nextAt: whole >= max ? null : now() + (whole + 1 - left) * REST_MS,
      coffeeAt: record.coffeeAt + COFFEE.everyMs,
      coffee: whole < max && now() >= record.coffeeAt + COFFEE.everyMs,
    };
  }

  function tire(record, amount) {
    record.tired = Math.max(0, tiredNow(record) + amount);
    record.tiredAt = now();
  }

  const streakOf = (record) => (now() - record.streakAt <= STREAK_MS ? record.streak : 0);

  function dealPack() {
    const [wanted, ...others] = shuffle(PASTRIES.map((_, index) => index));
    const rest = Array.from({ length: PACK.size - PACK.wanted }, () => pick(others.slice(0, 3)));
    return { kind: 'pack', wanted, tray: shuffle([...Array(PACK.wanted).fill(wanted), ...rest]), picked: [], slips: 0, missed: [], leavesAt: now() + PACK.ms, late: false };
  }

  function dealRecipe() {
    const from = shuffle(INGREDIENTS.map((_, index) => index)).slice(0, RECIPE.from);
    return { kind: 'recipe', from, secret: shuffle(from).slice(0, RECIPE.length), guess: [], guesses: [], solved: false };
  }

  function dealPantry() {
    return { kind: 'pantry', who: below(INTRUDERS.length), at: below(PANTRY.width * PANTRY.height), looked: [], found: false };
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

  const newer = createShifts({ below, pick, between, shuffle, now });
  const DEALS = { order: dealOrder, oven: dealOven, till: dealTill, pack: dealPack, recipe: dealRecipe, pantry: dealPantry, ...newer.deals };

  const view = (record) => ({
    id: record.open.id, expiresAt: record.open.expiresAt, game: record.open.game, rush: Boolean(record.open.rush),
    rank: RANKS[rankIndex(record.good)], streak: streakOf(record), energy: energyOf(record),
  });

  /** Somebody's place at the bakery, for a card that shows it. */
  function job(userId) {
    const { good } = read(userId);
    return { rank: RANKS[rankIndex(good)].title, shifts: good };
  }

  /** Fully rested, and the coffee machine is free again. */
  function clearCooldown(userId) {
    const record = read(userId);
    if (record.tired || record.coffeeAt) store.set(userId, { ...record, tired: 0, coffeeAt: 0 });
  }

  /** One energy back, for somebody who did well elsewhere. Says whether there was room for it. */
  function refresh(userId) {
    const record = read(userId);
    if (tiredNow(record) <= 0) return false;
    tire(record, -1);
    store.set(userId, record);
    return true;
  }

  /**
   * @param {string} userId
   * @param {number} [after] the shift the "next" button was shown under, so a double press starts one shift
   */
  function start(userId, after) {
    const record = read(userId);
    const time = now();
    if (after !== undefined && record.shifts !== after) return { ok: false, reason: 'ignored' };
    if (record.open && time < record.open.expiresAt) return { ok: false, reason: 'open', until: record.open.expiresAt };
    const energy = energyOf(record);
    if (energy.left < 1) return { ok: false, reason: 'tired', retryAt: energy.nextAt, energy, shifts: record.shifts };
    const kind = pick(Object.keys(DEALS).filter((name) => name !== record.last));
    const rush = random() < RUSH_CHANCE;
    tire(record, 1);
    record.shifts += 1;
    record.last = kind;
    // `mood` settles which of the endings it gets, so a card drawn twice says the same thing.
    const game = { ...DEALS[kind](RANKS[rankIndex(record.good)]), mood: below(1000) };
    record.open = { id: `${time.toString(36)}-${record.shifts}`, expiresAt: time + OPEN_MS, rush, game };
    store.set(userId, record);
    return { ok: true, view: view(record) };
  }

  /** Two energy for a few BREAD, once a day. */
  function coffee(userId) {
    const record = read(userId);
    const energy = energyOf(record);
    if (now() < energy.coffeeAt) return { ok: false, reason: 'empty', retryAt: energy.coffeeAt };
    if (energy.left >= energy.max) return { ok: false, reason: 'rested' };
    if (!economy.hasBalance(userId, COFFEE.price)) return { ok: false, reason: 'short' };
    economy.removeBalance(userId, COFFEE.price);
    tire(record, -COFFEE.energy);
    record.coffeeAt = now();
    store.set(userId, record);
    return { ok: true, energy: energyOf(record), shifts: record.shifts };
  }

  // One synchronous stretch from the check to the payment, so two presses cannot both be paid.
  function finish(userId, record, expired = false) {
    const { game, rush } = record.open;
    const before = rankIndex(record.good);
    const score = expired ? 0 : scoreOf(game);
    const streak = streakOf(record);
    const bonus = score >= GOOD_SCORE ? 1 + STREAK_BONUS * Math.min(streak, STREAK_MAX) : 1;
    const pay = expired ? 0 : Math.round(RANKS[before].pay * (BASE_SHARE + (1 - BASE_SHARE) * score) * bonus * (rush ? 2 : 1));
    if (score >= GOOD_SCORE) record.good += 1;
    record.streak = score >= GOOD_SCORE ? streak + 1 : 0;
    record.streakAt = now();
    record.open = null;
    const today = record.today && now() - record.today.at <= DAY_GAP_MS ? record.today : { shifts: 0, good: 0, earned: 0 };
    record.today = { shifts: today.shifts + 1, good: today.good + (score >= GOOD_SCORE ? 1 : 0), earned: today.earned + pay, at: now() };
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
      rush: Boolean(rush),
      streak: record.streak,
      bonus,
      shifts: record.shifts,
      energy: energyOf(record),
    };
  }

  function expire(userId, shiftId) {
    const record = read(userId);
    if (!record.open || record.open.id !== shiftId) return { ok: false, reason: 'gone' };
    return finish(userId, record, true);
  }

  /**
   * Hangs up the apron: what the day at work came to, once.
   * @param {string} userId
   * @param {number} after the shift the button was shown under
   */
  function clockOut(userId, after) {
    const record = read(userId);
    if (record.open || record.shifts !== after || !record.today) return { ok: false, reason: 'ignored' };
    const { shifts, good, earned } = record.today;
    record.today = null;
    store.set(userId, record);
    const rank = rankIndex(record.good);
    return {
      ok: true, shifts, good, earned, balance: economy.getBalance(userId), rank: RANKS[rank], energy: energyOf(record),
      left: RANKS[rank + 1] ? RANKS[rank + 1].at - record.good : 0, nextTitle: RANKS[rank + 1]?.title ?? null,
    };
  }

  /** What each press does. Returns whether the shift is over, or null when the press means nothing now. */
  const PRESSES = {
    ...newer.presses,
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
    pack(game, action, value) {
      if (action !== 'pack' || !(value in game.tray) || game.picked.includes(value) || game.missed.includes(value)) return null;
      if (game.tray[value] === game.wanted) game.picked.push(value);
      else {
        game.missed.push(value);
        game.slips += 1;
      }
      game.late = now() > game.leavesAt;
      return game.picked.length === PACK.wanted || game.slips > PACK.slips;
    },
    recipe(game, action, value) {
      if (action === 'undo') {
        if (!game.guess.length) return null;
        game.guess.pop();
        return false;
      }
      if (action !== 'mix' || !game.from.includes(value) || game.guess.includes(value)) return null;
      game.guess.push(value);
      if (game.guess.length < RECIPE.length) return false;
      game.guesses.push({ guess: game.guess });
      game.solved = game.guess.every((index, place) => game.secret[place] === index);
      game.guess = [];
      return game.solved || game.guesses.length === RECIPE.tries;
    },
    pantry(game, action, value) {
      if (action !== 'look' || !(value >= 0 && value < PANTRY.width * PANTRY.height) || game.looked.some((look) => look.cell === value)) return null;
      const steps = Math.abs((value % PANTRY.width) - (game.at % PANTRY.width)) + Math.abs(Math.floor(value / PANTRY.width) - Math.floor(game.at / PANTRY.width));
      game.looked.push({ cell: value, steps });
      game.found = steps === 0;
      return game.found || game.looked.length === PANTRY.tries;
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

  return { start, act, expire, coffee, clockOut, job, clearCooldown, refresh, energy: (userId) => energyOf(read(userId)) };
}

/** @type {ReturnType<typeof createWork> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getWork = () => (shared ||= createWork());

module.exports = {
  createWork, getWork, scoreOf, RANKS, INGREDIENTS, PASTRIES, INTRUDERS, REAL_NOTE, REST_MS, ENERGY, OPEN_MS, PATIENCE_MS, BASE_SHARE, TILL_ROUNDS,
  PACK, RECIPE, PANTRY, COFFEE, STREAK_MS, STREAK_BONUS, STREAK_MAX,
};
