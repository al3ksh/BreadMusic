// @ts-check
// The black market: eight goods, three a day, one of each per person. A good waits until a game uses it up.
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves } = require('../state/sqliteStore');
const defaultEconomy = require('./economy');

const DAY_MS = 24 * 60 * 60 * 1000;
const SHELF_SIZE = 3;

/** In shelf order: three neighbours a day, and the step of three walks through all eight. `pet` is a helper in `/heist`. */
const GOODS = [
  { id: 'lawyer', emoji: '⚖️', name: 'A lawyer', price: 400, does: 'Pays the legal bill the next time a `/heist` leaves you in a cell.' },
  { id: 'goose', emoji: '🪿', name: 'Hired goose', price: 500, pet: 'goose', does: 'Joins your next `/heist` and attacks the guard who catches you, once.' },
  { id: 'alibi', emoji: '🧾', name: 'An alibi', price: 120, does: 'Your next `/crime` loss of 100 BREAD or more does not count.' },
  { id: 'blueprint', emoji: '🗺️', name: 'Blueprint', price: 300, does: 'In a `/heist` lobby, tells you how full the vault is before you decide to join.' },
  { id: 'raccoon', emoji: '🦝', name: 'Hired raccoon', price: 300, pet: 'raccoon', does: 'Joins your next `/heist` and steals one extra bag for you.' },
  { id: 'cutters', emoji: '✂️', name: 'Bolt cutters', price: 350, does: 'Gets you through the padlock the next time a `/rob` runs into one.' },
  { id: 'cat', emoji: '🐈', name: 'Hired cat', price: 400, pet: 'mayor', does: 'Joins your next `/heist` and makes one phone call, so the police block one way out less.' },
  { id: 'fakeid', emoji: '🪪', name: 'Fake ID', price: 150, does: 'The next heist newspaper you are in prints "Somebody else" instead of your name.' },
];
const BY_ID = new Map(GOODS.map((good) => [good.id, good]));

/**
 * @param {{ store?: any, economy?: any, now?: () => number }} [options]
 */
function createAlley({ store = new FileStore('alley.json', {}), economy = defaultEconomy, now = Date.now } = {}) {
  const read = (userId) => store.get(userId) || {};
  const has = (userId, id) => read(userId)[id] === true;
  const held = (userId) => GOODS.filter((good) => has(userId, good.id));

  /** The same three for everybody, changing at midnight UTC. */
  function today() {
    const start = (Math.floor(now() / DAY_MS) * SHELF_SIZE) % GOODS.length;
    return Array.from({ length: SHELF_SIZE }, (_, index) => GOODS[(start + index) % GOODS.length]);
  }

  const endsAt = () => (Math.floor(now() / DAY_MS) + 1) * DAY_MS;

  /** `expected` is the price on the button: a stale message never charges more than it showed. */
  function buy(userId, id, { expected } = /** @type {{ expected?: number }} */ ({})) {
    const good = BY_ID.get(id);
    if (!good) return { ok: false, reason: 'unknown' };
    const no = (reason) => ({ ok: false, reason, good, price: good.price, balance: economy.getBalance(userId) });
    if (!today().includes(good)) return no('gone');
    if (has(userId, id)) return no('owned');
    if (expected !== undefined && good.price > expected) return no('price');
    if (economy.getBalance(userId) < 0) return no('debt');
    if (!economy.hasBalance(userId, good.price)) return no('funds');
    // Nothing is awaited from the checks to here, so a second press finds the good already owned.
    economy.removeBalance(userId, good.price);
    store.set(userId, { ...read(userId), [id]: true });
    flushPendingSaves();
    return { ok: true, good, price: good.price, balance: economy.getBalance(userId) };
  }

  /** Spends a good if there is one, and says whether there was. */
  function use(userId, id) {
    if (!has(userId, id)) return false;
    const rest = { ...read(userId) };
    delete rest[id];
    store.set(userId, rest);
    return true;
  }

  /** Puts a spent good back, for a game that was called off. */
  function give(userId, id) {
    if (BY_ID.has(id)) store.set(userId, { ...read(userId), [id]: true });
  }

  return { today, endsAt, buy, has, use, give, held };
}

let shared;
const getAlley = () => (shared ||= createAlley());

module.exports = { createAlley, getAlley, GOODS };
