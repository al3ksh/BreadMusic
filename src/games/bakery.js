// @ts-check
// The bakery: BREAD that bakes by itself until the shelf is full. Nothing spoils and nothing is taken.
const { FileStore } = require('../state/fileStore');
const defaultEconomy = require('./economy');

const HOUR = 3_600_000;
const OPEN_PRICE = 500;

// Index 0 is level 1. `price` is what it costs to reach that level.
const UPGRADES = {
  // `value` is BREAD an hour. The first ten levels pay back in 4 days to 3 weeks, collecting twice a day.
  // The ten above them are the long game: each costs far more than the last, so no single lucky night buys them all.
  oven: [
    { value: 5, price: 0 },
    { value: 7, price: 100 },
    { value: 9, price: 130 },
    { value: 11, price: 220 },
    { value: 13, price: 300 },
    { value: 15, price: 400 },
    { value: 17, price: 480 },
    { value: 20, price: 750 },
    { value: 22, price: 850 },
    { value: 25, price: 1500 },
    { value: 30, price: 2500 },
    { value: 36, price: 3800 },
    { value: 43, price: 5500 },
    { value: 51, price: 8000 },
    { value: 60, price: 11_500 },
    { value: 70, price: 16_500 },
    { value: 81, price: 23_000 },
    { value: 93, price: 32_000 },
    { value: 106, price: 44_000 },
    { value: 120, price: 60_000 },
  ],
  // Hours of baking the shelf holds.
  shelf: [
    { value: 6, price: 0 },
    { value: 8, price: 200 },
    { value: 9, price: 350 },
    { value: 10, price: 600 },
    { value: 12, price: 1350 },
    { value: 14, price: 3500 },
    { value: 16, price: 7000 },
    { value: 18, price: 13_000 },
    { value: 21, price: 24_000 },
    { value: 24, price: 45_000 },
  ],
  // Extra speed while the owner listens with Bread.
  radio: [
    { value: 0.25, price: 0 },
    { value: 0.4, price: 130 },
    { value: 0.55, price: 270 },
    { value: 0.75, price: 470 },
    { value: 1, price: 800 },
    { value: 1.2, price: 2500 },
    { value: 1.4, price: 5000 },
    { value: 1.6, price: 10_000 },
    { value: 1.8, price: 20_000 },
    { value: 2, price: 40_000 },
  ],
};

/** @typedef {'oven' | 'shelf' | 'radio'} Kind */
/** @typedef {{ oven: number, shelf: number, radio: number, stored: number, at: number, openedAt: number, heardUntil: number }} Record_ */

const KINDS = /** @type {Kind[]} */ (Object.keys(UPGRADES));
const valueOf = (record, kind) => UPGRADES[kind][record[kind] - 1].value;
const capacityOf = (record) => valueOf(record, 'oven') * valueOf(record, 'shelf');
const wholeBread = (stored) => Math.floor(stored + 1e-6);

/** Puts bread on the shelf. A full shelf takes no more, and never gives any back. */
function bake(record, amount) {
  record.stored = Math.max(record.stored, Math.min(capacityOf(record), record.stored + amount));
}

/**
 * @param {{ store?: { get: (key: string) => any, set: (key: string, value: any) => any, setLazily?: (key: string, value: any) => any }, economy?: any, now?: () => number }} [options]
 */
function createBakery({ store = new FileStore('bakery.json', {}), economy = defaultEconomy, now = Date.now } = {}) {
  /**
   * A copy of the record with everything baked up to now. Saving it is the caller's choice.
   * @returns {Record_ | null}
   */
  function settled(userId) {
    const saved = store.get(userId);
    if (!saved) return null;
    const time = now();
    // Without a start time the oven would restart on every look, so the first look writes one down.
    if (saved.at === undefined) store.set(userId, { ...saved, at: time });
    const record = {
      oven: 1, shelf: 1, radio: 1, stored: 0, at: time, openedAt: 0, heardUntil: 0, ...saved,
    };
    bake(record, (valueOf(record, 'oven') * Math.max(0, time - record.at)) / HOUR);
    record.at = Math.max(record.at, time);
    return record;
  }

  /** What a card needs to know, or null without a bakery. Collects nothing. */
  function view(userId) {
    const record = settled(userId);
    if (!record) return null;
    const rate = valueOf(record, 'oven');
    const capacity = capacityOf(record);
    const full = record.stored >= capacity - 1e-6;
    const balance = economy.getBalance(userId);
    const next = Object.fromEntries(KINDS.map((kind) => {
      const upgrade = UPGRADES[kind][record[kind]];
      return [kind, upgrade
        ? { level: record[kind] + 1, price: upgrade.price, value: upgrade.value, affordable: balance >= upgrade.price }
        : null];
    }));
    return {
      levels: { oven: record.oven, shelf: record.shelf, radio: record.radio },
      rate,
      hours: valueOf(record, 'shelf'),
      bonus: valueOf(record, 'radio'),
      capacity,
      ready: wholeBread(record.stored),
      fill: Math.min(1, record.stored / capacity),
      full,
      fullAt: full ? null : record.at + ((capacity - record.stored) / rate) * HOUR,
      nextBreadAt: record.at + (Math.max(0, 1 - record.stored) / rate) * HOUR,
      balance,
      next,
    };
  }

  function open(userId) {
    if (store.get(userId)) return { ok: false, reason: 'open' };
    if (!economy.hasBalance(userId, OPEN_PRICE)) return { ok: false, reason: 'funds' };
    economy.removeBalance(userId, OPEN_PRICE);
    const time = now();
    store.set(userId, { oven: 1, shelf: 1, radio: 1, stored: 0, at: time, openedAt: time, heardUntil: time });
    return { ok: true };
  }

  /** Pays the whole breads on the shelf; the fraction stays there. */
  function collect(userId) {
    const record = settled(userId);
    if (!record) return { ok: false, reason: 'none', amount: 0 };
    const amount = wholeBread(record.stored);
    if (amount < 1) return { ok: false, reason: 'empty', amount: 0 };
    record.stored = Math.max(0, record.stored - amount);
    store.set(userId, record);
    economy.addBalance(userId, amount);
    return { ok: true, amount };
  }

  /**
   * @param {string} userId
   * @param {Kind} kind
   * @param {number} [level] the level the player was offered, so an old or double press buys nothing
   */
  function upgrade(userId, kind, level) {
    if (!KINDS.includes(kind)) return { ok: false, reason: 'unknown' };
    // Settled first, so what is already on the shelf was baked at the old speed.
    const record = settled(userId);
    if (!record) return { ok: false, reason: 'none' };
    const target = record[kind] + 1;
    if (level !== undefined && level !== target) return { ok: false, reason: 'stale' };
    const offer = UPGRADES[kind][target - 1];
    if (!offer) return { ok: false, reason: 'maxed' };
    if (!economy.hasBalance(userId, offer.price)) return { ok: false, reason: 'funds', price: offer.price };
    economy.removeBalance(userId, offer.price);
    record[kind] = target;
    store.set(userId, record);
    return { ok: true, level: target, price: offer.price };
  }

  /**
   * Adds the Radio's extra for the last `ms` of listening. Stretches that overlap one already
   * counted (two servers at once, a repeated call) add only what is new.
   * @param {string} userId
   * @param {number} ms
   * @returns {number} the extra BREAD put on the shelf, fractions included
   */
  function addListening(userId, ms) {
    if (!(ms > 0)) return 0;
    const record = settled(userId);
    if (!record) return 0;
    const time = now();
    const from = Math.max(time - ms, record.heardUntil, record.openedAt);
    if (from >= time) return 0;
    const before = record.stored;
    bake(record, (valueOf(record, 'oven') * valueOf(record, 'radio') * (time - from)) / HOUR);
    record.heardUntil = time;
    (store.setLazily ?? store.set).call(store, userId, record);
    return record.stored - before;
  }

  return { view, open, collect, upgrade, addListening };
}

/** @type {ReturnType<typeof createBakery> | null} */
let shared = null;
// Made on first use, so requiring this file in a test never opens the real database.
const bakery = () => (shared ??= createBakery());

module.exports = {
  createBakery,
  bakery,
  addListening: (userId, ms) => bakery().addListening(userId, ms),
  OPEN_PRICE,
  UPGRADES,
};
