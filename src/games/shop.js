// @ts-check
// The bread shop: what is for sale, today's shelf, and who owns what. Breads change how the
// runner looks and nothing else, and one that is owned is never taken away.
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves } = require('../state/sqliteStore');
const defaultEconomy = require('./economy');
const { BREADS } = require('./breadArt');

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const DISCOUNT = 0.15;
const SHELF_SIZE = 3;
const WEEKLY_GIFTS = 3;

const SHOP_ITEMS = BREADS.filter((bread) => bread.price);
const ITEMS_BY_ID = new Map(SHOP_ITEMS.map((bread) => [bread.id, bread]));

// The shelf walks round this list three at a time, so nothing is away for more than four days.
// The two legendaries sit five apart: never both at once, and some days neither.
const ROTATION = ['mouldy', 'donut', 'disco', 'pretzel', 'ghost', 'french', 'pizza', 'king', 'cinnamon', 'space'];

function itemOf(id) {
  return ITEMS_BY_ID.get(String(id)) || null;
}

/** Today's three, the same for everybody, changing at midnight UTC. */
function shelf(date = Date.now()) {
  const day = Math.floor(Number(date) / DAY_MS);
  const start = (day * SHELF_SIZE) % ROTATION.length;
  return Array.from({ length: SHELF_SIZE }, (_, index) => itemOf(ROTATION[(start + index) % ROTATION.length]));
}

function shelfEndsAt(date = Date.now()) {
  return (Math.floor(Number(date) / DAY_MS) + 1) * DAY_MS;
}

/** What buying for yourself costs today. A gift is always the full price. */
function priceOf(id, date = Date.now()) {
  const item = itemOf(id);
  if (!item) return null;
  return shelf(date).includes(item) ? Math.round(item.price * (1 - DISCOUNT)) : item.price;
}

function createShop({ store = new FileStore('shop.json', {}), economy = defaultEconomy, now = Date.now } = {}) {
  function record(userId) {
    const saved = store.get(String(userId)) || {};
    return { owned: { ...saved.owned }, given: [...(saved.given || [])], received: [...(saved.received || [])] };
  }

  /** @returns {string[]} */
  function owned(userId) {
    return Object.keys(record(userId).owned);
  }

  /** The bread somebody looks like outside the runner: the last one they got, or plain toast. */
  const outfit = (userId) => owned(userId).at(-1) || 'toast';

  const owns = (userId, id) => owned(userId).includes(id);

  function thisWeek(times) {
    return times.filter((at) => at > now() - WEEK_MS);
  }

  /**
   * Takes the money and hands over the bread in one synchronous stretch, so a second press finds it
   * already owned. `expected` is the price the buyer was shown: a higher one is never charged.
   * @param {string} userId
   * @param {string} id
   * @param {{ expected?: number }} [options]
   */
  function buy(userId, id, { expected } = {}) {
    const item = itemOf(id);
    if (!item) return { ok: false, reason: 'unknown' };
    const mine = record(userId);
    if (mine.owned[item.id]) return { ok: false, reason: 'owned', bread: item };
    const price = priceOf(item.id, now());
    if (expected !== undefined && price > expected) return { ok: false, reason: 'price', bread: item, price };
    if (!economy.hasBalance(userId, price)) {
      return { ok: false, reason: 'funds', bread: item, price, balance: economy.getBalance(userId) };
    }
    economy.removeBalance(userId, price);
    mine.owned[item.id] = { at: now(), paid: price };
    store.set(String(userId), mine);
    // The money and the bread live in two stores; write both now so a crash cannot keep just one side.
    flushPendingSaves();
    return { ok: true, bread: item, price, balance: economy.getBalance(userId) };
  }

  /** Why a gift cannot go through, or null. Costs nothing to ask. */
  function giftRefusal(from, to, id) {
    const item = itemOf(id);
    if (!item) return { ok: false, reason: 'unknown' };
    if (String(from) === String(to)) return { ok: false, reason: 'self', bread: item };
    const giver = record(from);
    const receiver = record(to);
    if (receiver.owned[item.id]) return { ok: false, reason: 'owned', bread: item };
    const given = thisWeek(giver.given);
    if (given.length >= WEEKLY_GIFTS) return { ok: false, reason: 'given', bread: item, retryAt: Math.min(...given) + WEEK_MS };
    const received = thisWeek(receiver.received);
    if (received.length >= WEEKLY_GIFTS) return { ok: false, reason: 'received', bread: item, retryAt: Math.min(...received) + WEEK_MS };
    if (!economy.hasBalance(from, item.price)) {
      return { ok: false, reason: 'funds', bread: item, price: item.price, balance: economy.getBalance(from) };
    }
    return null;
  }

  function gift(from, to, id) {
    const refusal = giftRefusal(from, to, id);
    if (refusal) return refusal;
    const item = /** @type {NonNullable<ReturnType<typeof itemOf>>} */ (itemOf(id));
    const at = now();
    economy.removeBalance(from, item.price);
    const giver = record(from);
    giver.given = [...thisWeek(giver.given), at];
    store.set(String(from), giver);
    const receiver = record(to);
    receiver.received = [...thisWeek(receiver.received), at];
    receiver.owned[item.id] = { at, from: String(from) };
    store.set(String(to), receiver);
    flushPendingSaves();
    return { ok: true, bread: item, price: item.price, balance: economy.getBalance(from) };
  }

  return {
    buy,
    gift,
    giftRefusal,
    owned,
    outfit,
    owns,
    balance: (userId) => economy.getBalance(userId),
    today: () => shelf(now()),
    priceToday: (id) => priceOf(id, now()),
    /** @returns {Record<string, number>} today's price of everything on sale */
    prices: () => Object.fromEntries(SHOP_ITEMS.map((item) => [item.id, priceOf(item.id, now())])),
    endsAt: () => shelfEndsAt(now()),
  };
}

module.exports = {
  createShop,
  defaultShop: createShop(),
  shelf,
  shelfEndsAt,
  priceOf,
  itemOf,
  SHOP_ITEMS,
  ROTATION,
  DISCOUNT,
  WEEKLY_GIFTS,
};
