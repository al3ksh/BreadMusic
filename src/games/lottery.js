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
// The house plays too, so there is a draw even with one player. What it wins stays in the pot.
const HOUSE_TICKETS = 5;
const DRAW_WEEKDAY = 0;
// Before the evening paper, which prints the result.
const DRAW_HOUR = 15;
const HOUR = 60 * 60 * 1000;
const RESULTS_KEPT = 5;
const CHECK_INTERVAL = 60 * 1000;

/** The first Sunday 15:00 UTC strictly after the given moment. */
function nextDraw(time) {
  const date = new Date(time);
  const days = (DRAW_WEEKDAY - date.getUTCDay() + 7) % 7;
  const at = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days, DRAW_HOUR);
  return at > time ? at : at + 7 * 24 * 60 * 60 * 1000;
}

const houseFor = (players) => Math.min(HOUSE_LIMIT, HOUSE_PER_PLAYER * Math.max(1, players));
const sum = (counts) => Object.values(counts).reduce((total, count) => total + count, 0);

/** Who holds the drawn ticket, or null when it is one of the house's. @returns {string | null} */
function pickWinner(entries, random) {
  let ticket = Math.floor(random() * (sum(entries) + HOUSE_TICKETS));
  for (const [userId, count] of Object.entries(entries)) {
    ticket -= count;
    if (ticket < 0) return userId;
  }
  return null;
}

const defaultTell = (guildId, event) => require('./town').getTown().record(guildId, event);

/** What the paper says about the draw, without names. Two of each, so two weeks in a row read differently. */
const HEADLINES = {
  won: ['The lottery paid out {amount} BREAD. The winner has stopped answering the door.', 'Somebody won {amount} BREAD in the lottery and suddenly has cousins.'],
  kept: ['Nobody won the lottery. {amount} BREAD waits for next Sunday.', 'The lottery drew its own ticket. {amount} BREAD stays in the pot, and so does the smirk.'],
  soon: ['The lottery is drawn on Sunday. {amount} BREAD in the pot, and one ticket is enough.', 'Tickets for Sunday are still on sale. The pot is at {amount} BREAD and so is the shouting.'],
};

/**
 * @param {{ store?: any, economy?: any, now?: () => number, random?: () => number, tell?: (guildId: string, event: any) => unknown }} [options]
 *   `tell` takes a player's result to the paper of the server they play on.
 */
function createLottery({ store = new FileStore('lottery.json', {}), economy = defaultEconomy, now = Date.now, random = secureRandom, tell = defaultTell } = {}) {
  function currentRound() {
    const saved = store.get('round');
    if (saved) {
      // Rounds opened while the draw was still in the evening move to the new hour of the same day.
      const drawAt = Math.floor(saved.drawAt / (24 * HOUR)) * 24 * HOUR + DRAW_HOUR * HOUR;
      return { ...saved, drawAt, entries: { ...saved.entries }, bought: { ...saved.bought }, places: { ...saved.places } };
    }
    const round = { drawAt: nextDraw(now()), pot: houseFor(0), house: houseFor(0), entries: {}, bought: {}, places: {} };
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
    const next = { drawAt: nextDraw(now()), pot: houseFor(0), house: houseFor(0), entries: {}, bought: {}, places: {} };
    /** @type {any} */
    let result = null;

    if (!players) {
      // Nobody came: the same pot waits another week, and the house does not add to it twice.
      next.pot = round.pot;
      next.house = round.house ?? HOUSE_LIMIT;
    } else {
      const winnerId = pickWinner(round.entries, random);
      const prize = winnerId ? Math.floor(round.pot * WINNER_SHARE) : 0;
      result = { drawAt: round.drawAt, winnerId, prize, pot: round.pot, ...(winnerId ? {} : { house: true }) };
      if (winnerId) economy.addBalance(winnerId, prize);
      else next.pot += round.pot;
      addResult(result);
      for (const [userId, tickets] of Object.entries(round.entries)) {
        const item = { drawAt: round.drawAt, prize: userId === winnerId ? prize : 0, tickets, house: !winnerId };
        store.set(`news:${userId}`, [...(store.get(`news:${userId}`) ?? []), item].slice(-RESULTS_KEPT));
      }
    }

    store.set('round', next);
    if (result) {
      flushPendingSaves();
      report(round, result);
    }
    return result;
  }

  /** The winner makes the paper where they play. When the house wins, one player from each server does. @param {any} round @param {any} result */
  function report(round, { winnerId, prize, pot }) {
    const told = new Set();
    for (const [userId, { guildId, name }] of Object.entries(round.places)) {
      if (winnerId ? userId !== winnerId : told.has(guildId)) continue;
      told.add(guildId);
      tell(guildId, { type: 'lottery', userId, name, ok: Boolean(winnerId), amount: winnerId ? prize : pot });
    }
  }

  /** Where somebody with a ticket plays, and under what name, for the paper there. */
  function remember(userId, place) {
    const round = currentRound();
    if (!place?.guildId || !round.entries[userId] || round.places[userId]?.guildId === place.guildId) return;
    round.places[userId] = { guildId: place.guildId, name: place.name };
    store.set('round', round);
  }

  /** One line for the paper: the last draw, or the one tomorrow. Empty on every other day. */
  function headline() {
    draw();
    const DAY_AND_A_BIT = 27 * HOUR;
    const round = currentRound();
    const [last] = store.get('results') ?? [];
    const say = (kind, amount) => HEADLINES[kind][Math.floor(round.drawAt / (7 * 24 * HOUR)) % 2].replace('{amount}', amount.toLocaleString('en-US'));
    if (last && now() - last.drawAt < DAY_AND_A_BIT) return last.winnerId ? say('won', last.prize) : say('kept', round.pot);
    return round.drawAt - now() < DAY_AND_A_BIT ? say('soon', round.pot) : '';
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
      totalTickets: sum(round.entries) + HOUSE_TICKETS,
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

  return { draw, view, buy, remember, headline, markNewsSeen, start };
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
  HOUSE_TICKETS,
  WINNER_SHARE,
};
