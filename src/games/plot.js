// @ts-check
// The plot: a piece of land behind the town and the expensive things people put on it. Nothing here earns a
// crumb or helps anywhere else. It is where BREAD goes when it has nowhere to be.
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves } = require('../state/sqliteStore');
const defaultEconomy = require('./economy');

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long somebody can owe money before the bailiff finds the address. */
const PATIENCE_DAYS = 3;

/** The places on the plot, in the order the picture is built: far away first. */
const SLOTS = ['sky', 'hill', 'fence', 'back', 'house', 'path', 'water', 'pride', 'lawn'];

/** @typedef {{ id: string, slot: string, name: string, price: number, line: string }} Item */

// Cheapest first. Each costs about a quarter more than the one before, and the whole list is over four months of pay.
/** @type {Item[]} */
const ITEMS = [
  { id: 'flamingos', slot: 'lawn', name: 'Plastic flamingos', price: 400, line: 'Three of them. One has given up.' },
  { id: 'tent', slot: 'house', name: 'Tent', price: 500, line: 'Sleeps two, according to somebody who slept alone.' },
  { id: 'pool', slot: 'water', name: 'Inflatable pool', price: 650, line: 'Depth: ankle. The duck is the lifeguard.' },
  { id: 'kite', slot: 'sky', name: 'Kite, stuck in a cloud', price: 800, line: 'The cloud has asked twice for it to be removed.' },
  { id: 'gnome', slot: 'lawn', name: 'Garden gnome', price: 950, line: 'He saw what you did. He has not decided what it is worth.' },
  { id: 'chair', slot: 'lawn', name: 'Lawn chair number 14', price: 1200, line: 'Numbers 1 to 13 are still at the hotel.' },
  { id: 'picket', slot: 'fence', name: 'Picket fence', price: 1500, line: 'Keeps out anybody shorter than a picket fence.' },
  { id: 'carpet', slot: 'path', name: 'Red carpet', price: 1900, line: 'For arrivals. There have been none, but it is ready.' },
  { id: 'dish', slot: 'back', name: 'Satellite dish', price: 2300, line: 'Pointed at the neighbour. One channel, no adverts.' },
  { id: 'car', slot: 'pride', name: 'Car on bricks', price: 2900, line: 'Runs perfectly, apart from the running.' },
  { id: 'circle', slot: 'hill', name: 'Crop circle', price: 3600, line: 'First contact with another civilisation, and this is what they sent.' },
  { id: 'crossing', slot: 'path', name: 'Pedestrian crossing', price: 4400, line: 'It has been red since the installation. You wait anyway.' },
  { id: 'caravan', slot: 'house', name: 'Caravan', price: 5500, line: 'It has wheels, so technically you are travelling.' },
  { id: 'soup', slot: 'water', name: 'Soup fountain', price: 6800, line: 'Tomato. Do not ask when it was last changed.' },
  { id: 'wall', slot: 'fence', name: 'Castle wall', price: 8500, line: 'The council approved "a small garden wall". It is 1.4 siege towers high.' },
  { id: 'letters', slot: 'hill', name: 'Giant letters', price: 10_500, line: 'They say MINE. The hill is not yours. Nobody has the energy to argue.' },
  { id: 'statue', slot: 'pride', name: 'Statue of yourself', price: 13_000, line: 'Marble, lifelike, modest. The pigeon was not in the quote.' },
  { id: 'balloon', slot: 'sky', name: 'Hot-air balloon', price: 16_500, line: 'Tied down for insurance reasons. Boarding since spring.' },
  { id: 'lighthouse', slot: 'back', name: 'Lighthouse', price: 20_500, line: 'Nearest sea: 400 km. Shipwrecks so far: none. It works.' },
  { id: 'tank', slot: 'pride', name: 'Decommissioned tank', price: 25_500, line: 'You use it as a mower. The lawn has surrendered.' },
  { id: 'yacht', slot: 'water', name: 'Yacht', price: 31_500, line: 'No water was found nearby. The captain blames the map.' },
  { id: 'volcano', slot: 'back', name: 'Small volcano', price: 39_000, line: 'Permit pending. So is the volcano.' },
  { id: 'house', slot: 'house', name: 'House for your house', price: 49_000, line: 'A house, and a smaller house for the house. That one wants one too.' },
  { id: 'moon', slot: 'sky', name: 'Second moon', price: 60_000, line: 'Ladder included. The tides have been informed.' },
];

const ITEMS_BY_ID = new Map(ITEMS.map((item) => [item.id, item]));

/** @param {unknown} id */
const itemOf = (id) => ITEMS_BY_ID.get(String(id)) || null;

/**
 * @typedef {{ owned: Record<string, { at: number, paid: number }>, placed: Record<string, string>,
 *   debtSince: number | null, seized: { id: string, at: number } | null }} PlotRecord
 * @typedef {{ kind: 'seized' | 'returned', item: Item }} News
 */

/**
 * @param {{ store?: { get: (key: string) => any, set: (key: string, value: any) => any }, economy?: any, now?: () => number }} [options]
 */
function createPlot({ store = new FileStore('plots.json', {}), economy = defaultEconomy, now = Date.now } = {}) {
  /** @returns {PlotRecord} */
  function read(userId) {
    const saved = store.get(String(userId)) || {};
    return { owned: { ...saved.owned }, placed: { ...saved.placed }, debtSince: saved.debtSince ?? null, seized: saved.seized ? { ...saved.seized } : null };
  }

  /** What stands on the plot right now, cheapest first. */
  const visible = (record) => ITEMS.filter((item) => record.placed[item.slot] === item.id && record.seized?.id !== item.id);

  /**
   * Brings the bailiff up to date. A debt nobody reported through `owes` counts from the first look at it.
   * @returns {{ record: PlotRecord, news: News | null }}
   */
  function settle(userId) {
    const record = read(userId);
    const debt = economy.getBalance(userId) < 0;
    /** @type {News | null} */
    let news = null;
    if (!debt) {
      if (record.debtSince === null && !record.seized) return { record, news };
      const item = record.seized && itemOf(record.seized.id);
      if (item) news = { kind: 'returned', item };
      record.debtSince = null;
      record.seized = null;
    } else if (record.debtSince === null) {
      record.debtSince = now();
    } else {
      const [item] = visible(record);
      if (record.seized || !item || now() < record.debtSince + PATIENCE_DAYS * DAY_MS) return { record, news };
      // It keeps its place in `placed`, so paying up puts it back exactly where it stood.
      record.seized = { id: item.id, at: now() };
      news = { kind: 'seized', item };
    }
    store.set(String(userId), record);
    return { record, news };
  }

  /** The bailiff's visit alone, for anything else that shows a balance. News comes once, on the visit where it happens. */
  function visit(userId) {
    const { record, news } = settle(userId);
    return { news, seized: record.seized ? itemOf(record.seized.id) : null };
  }

  /** Everything a picture and its menus need. Also counts as a visit. */
  function view(userId) {
    const { record, news } = settle(userId);
    const owned = ITEMS.filter((item) => record.owned[item.id]);
    const seized = record.seized ? itemOf(record.seized.id) : null;
    return {
      /** @type {Record<string, string>} slot to item, without the one the bailiff has */
      placed: Object.fromEntries(visible(record).map((item) => [item.slot, item.id])),
      owned,
      seized,
      /** When the bailiff comes, or null when there is no debt, nothing to take, or he has been already. */
      bailiffAt: record.debtSince !== null && !seized && visible(record).length ? record.debtSince + PATIENCE_DAYS * DAY_MS : null,
      spent: owned.reduce((sum, item) => sum + (record.owned[item.id].paid || 0), 0),
      balance: economy.getBalance(userId),
      news,
    };
  }

  /** Told the moment somebody drops below zero, so the bailiff counts from today and not from the next look. */
  function owes(userId) {
    const record = read(userId);
    if (record.seized) return;
    store.set(String(userId), { ...record, debtSince: now() });
  }

  /**
   * Takes the money and puts the thing out in one synchronous stretch, so a second press finds it already owned.
   * `expected` is the price the buyer was shown: a higher one is never charged.
   * @param {string} userId
   * @param {string} id
   * @param {{ expected?: number }} [options]
   */
  function buy(userId, id, { expected } = {}) {
    const item = itemOf(id);
    if (!item) return { ok: false, reason: 'unknown' };
    const { record, news } = settle(userId);
    if (record.owned[item.id]) return { ok: false, reason: 'owned', item, news };
    if (expected !== undefined && !(item.price <= expected)) return { ok: false, reason: 'price', item, price: item.price, news };
    if (!economy.hasBalance(userId, item.price)) {
      return { ok: false, reason: 'funds', item, price: item.price, balance: economy.getBalance(userId), news };
    }
    economy.removeBalance(userId, item.price);
    const replaced = itemOf(record.placed[item.slot]);
    record.owned[item.id] = { at: now(), paid: item.price };
    record.placed[item.slot] = item.id;
    store.set(String(userId), record);
    // The money and the plot live in two stores; write both now so a crash cannot keep just one side.
    flushPendingSaves();
    return { ok: true, item, price: item.price, replaced, balance: economy.getBalance(userId), news };
  }

  /** Swaps in something already owned. Free, and as often as they like. */
  function place(userId, id) {
    const item = itemOf(id);
    if (!item) return { ok: false, reason: 'unknown' };
    const { record, news } = settle(userId);
    if (!record.owned[item.id]) return { ok: false, reason: 'missing', item, news };
    // The note stays where it is until the debt is paid; hiding it behind something nicer does not count.
    if (record.seized && itemOf(record.seized.id)?.slot === item.slot) return { ok: false, reason: 'seized', item, news };
    const replaced = record.placed[item.slot] === item.id ? null : itemOf(record.placed[item.slot]);
    record.placed[item.slot] = item.id;
    store.set(String(userId), record);
    return { ok: true, item, replaced, news };
  }

  return { view, visit, owes, buy, place };
}

/** @type {ReturnType<typeof createPlot> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getPlot = () => (shared ||= createPlot());

module.exports = { createPlot, getPlot, itemOf, ITEMS, SLOTS, PATIENCE_DAYS };
