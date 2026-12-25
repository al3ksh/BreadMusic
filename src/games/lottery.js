// @ts-check
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves } = require('../state/sqliteStore');
const defaultEconomy = require('./economy');
const { secureRandom } = require('../utils/secureRandom');

const TICKET_PRICE = 100;
const WEEKLY_LIMIT = 10;
// The house puts in this much for every player, up to the limit. A flat stake was a gift for two accounts of one person.
const HOUSE_PER_PLAYER = 100;
const HOUSE_LIMIT = 500;
const WINNER_SHARE = 0.9;
const MIN_PLAYERS = 2;
const DRAW_WEEKDAY = 0;
const DRAW_HOUR = 18;
const RESULTS_KEPT = 5;
const CHECK_INTERVAL = 60 * 1000;

/** The first Sunday 18:00 UTC strictly after the given moment. */
function nextDraw(time) {
  const date = new Date(time);
  const days = (DRAW_WEEKDAY - date.getUTCDay() + 7) % 7;
  const at = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days, DRAW_HOUR);
  return at > time ? at : at + 7 * 24 * 60 * 60 * 1000;
}

const houseFor = (players) => Math.min(HOUSE_LIMIT, HOUSE_PER_PLAYER * Math.max(1, players));
const sum = (counts) => Object.values(counts).reduce((total, count) => total + count, 0);

function pickWinner(entries, random) {
  let ticket = Math.floor(random() * sum(entries));
  for (const [userId, count] of Object.entries(entries)) {
    ticket -= count;
    if (ticket < 0) return userId;
  }
  return Object.keys(entries).at(-1);
}

function createLottery({ store = new FileStore('lottery.json', {}), economy = defaultEconomy, now = Date.now, random = secureRandom } = {}) {
  function currentRound() {
    const saved = store.get('round');
    if (saved) return { ...saved, entries: { ...saved.entries }, bought: { ...saved.bought } };
    const round = { drawAt: nextDraw(now()), pot: houseFor(0), house: houseFor(0), entries: {}, bought: {} };
    store.set('round', round);
    return round;
  }

  function addResult(result) {
    store.set('results', [result, ...(store.get('results') ?? [])].slice(0, RESULTS_KEPT));
  }

  /**
   * Settles the round once its time has passed, however late. Safe to call at any moment: the round
   * is replaced in the same stretch that pays, so it cannot be drawn twice.
   */
  function draw() {
    const round = currentRound();
    if (now() < round.drawAt) return null;
    const players = Object.keys(round.entries).length;
    const next = { drawAt: nextDraw(now()), pot: houseFor(0), house: houseFor(0), entries: {}, bought: {} };
    let result = null;

    if (players < MIN_PLAYERS) {
      // The same pot waits another week, tickets and all. The house does not add to it twice.
      next.pot = round.pot;
      next.house = round.house ?? HOUSE_LIMIT;
      next.entries = round.entries;
      if (players) {
        result = { drawAt: round.drawAt, winnerId: null, prize: 0, pot: round.pot };
        addResult(result);
      }
    } else {
      const winnerId = pickWinner(round.entries, random);
      const prize = Math.floor(round.pot * WINNER_SHARE);
      result = { drawAt: round.drawAt, winnerId, prize, pot: round.pot };
      economy.addBalance(winnerId, prize);
      addResult(result);
      store.set(`news:${winnerId}`, [...(store.get(`news:${winnerId}`) ?? []), { drawAt: round.drawAt, prize }]);
    }

    store.set('round', next);
    if (players) flushPendingSaves();
    return result;
  }

  /** What one player sees. Winner ids are for the caller to check against its own server only. */
  function view(userId) {
    draw();
    const round = currentRound();
    return {
      drawAt: round.drawAt,
      pot: round.pot,
      prize: Math.floor(round.pot * WINNER_SHARE),
      tickets: round.entries[userId] ?? 0,
      bought: round.bought[userId] ?? 0,
      totalTickets: sum(round.entries),
      players: Object.keys(round.entries).length,
      results: store.get('results') ?? [],
      news: store.get(`news:${userId}`) ?? [],
    };
  }

  function markNewsSeen(userId) {
    store.delete(`news:${userId}`);
  }

  /**
   * @param {string} userId
   * @param {number} count
   * @param {{ drawAt: number, bought: number }} [expect] what the pressed button was showing, so
   *   that a second press of the same button buys nothing
   */
  function buy(userId, count, expect) {
    draw();
    const round = currentRound();
    const bought = round.bought[userId] ?? 0;
    if (expect && (expect.drawAt !== round.drawAt || expect.bought !== bought)) return { ok: false, reason: 'stale' };
    if (!Number.isInteger(count) || count < 1) return { ok: false, reason: 'amount' };
    if (bought + count > WEEKLY_LIMIT) return { ok: false, reason: 'limit', drawAt: round.drawAt };
    const cost = count * TICKET_PRICE;
    if (!economy.hasBalance(userId, cost)) return { ok: false, reason: 'funds', cost, balance: economy.getBalance(userId) };
    economy.removeBalance(userId, cost);
    round.bought[userId] = bought + count;
    round.entries[userId] = (round.entries[userId] ?? 0) + count;
    // Rounds from before the house counted players already hold its whole stake.
    const paidByHouse = round.house ?? HOUSE_LIMIT;
    round.house = Math.max(paidByHouse, houseFor(Object.keys(round.entries).length));
    round.pot += cost + round.house - paidByHouse;
    store.set('round', round);
    flushPendingSaves();
    return { ok: true, count, cost };
  }

  /** Draws on time even when nobody is looking. Returns the function that stops it. */
  function start(interval = CHECK_INTERVAL) {
    const tick = () => {
      try {
        draw();
      } catch (error) {
        console.error('Lottery draw failed:', error?.message ?? error);
      }
    };
    tick();
    const timer = setInterval(tick, interval);
    timer.unref?.();
    return () => clearInterval(timer);
  }

  return { draw, view, buy, markNewsSeen, start };
}

let instance;
/** The bot's lottery, one for all servers, opened on first use. */
const getLottery = () => (instance ??= createLottery());

module.exports = {
  createLottery,
  getLottery,
  nextDraw,
  TICKET_PRICE,
  WEEKLY_LIMIT,
  HOUSE_PER_PLAYER,
  HOUSE_LIMIT,
  WINNER_SHARE,
};
