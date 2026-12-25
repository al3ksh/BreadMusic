// @ts-check
// Pranks between people who did not ask for peace (`/rob peace`): a goose on somebody's card, a sign on their plot, or an
// invoice in the town channel. They cost the prankster BREAD, the victim nothing, and a day later they are gone.
const { currentMonthKey, monthClock } = require('../state/analyticsStore');
const { secureRandom } = require('../utils/secureRandom');
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves } = require('../state/sqliteStore');
const defaultEconomy = require('./economy');
const { COMPANIES, FINE_PRINT, LINE_ITEMS, SIGNATORIES, SIGNS, STAMPS } = require('./prankStories');
const defaultRobbery = require('./robbery');
const { getTown } = require('./town');

const LASTS_MS = 24 * 60 * 60 * 1000;
const PRICES = { goose: 250, sign: 300, invoice: 200 };
/** A day on one server: for one victim, for one prankster, and invoices altogether. */
const LIMITS = { received: 1, played: 2, invoices: 3 };

// The same day as the paper's and the music recap's (STATS_TIME_ZONE).
const dayKey = (at) => `${currentMonthKey(at)}-${monthClock(at).day}`;

/** A display name on one line, without the characters that only exist to cause trouble. */
const cleanName = (value) => [...String(value ?? '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()].slice(0, 32).join('') || 'Somebody';

/**
 * @typedef {{ until: number, by?: string }} Standing `by` is there only when the prankster signed it
 * @typedef {{ goose?: Standing, sign?: Standing & { text: string } }} ActivePranks
 * @typedef {{ to: string, from: string, number: string, issuedAt: number, company: { name: string, trade: string },
 *   items: { text: string, amount: number }[], total: number, finePrint: string, stamp: string,
 *   signatory: { name: string, role: string, mark: string } }} Invoice `from` is empty when nobody admits to it
 */

/**
 * @param {{ store?: { get: Function, set: Function }, economy?: any, robbery?: any, town?: any, now?: () => number, random?: () => number }} [options]
 */
function createPranks({
  store = new FileStore('pranks.json', {}),
  economy = defaultEconomy,
  robbery = defaultRobbery,
  town,
  now = Date.now,
  random = secureRandom,
} = {}) {
  /** What is kept about a server, with yesterday's counts and finished pranks left out. */
  function read(guildId) {
    const kept = structuredClone(store.get(String(guildId)) || {});
    const at = now();
    const day = dayKey(at);
    const today = kept.day === day;
    const active = Object.fromEntries(Object.entries(kept.active || {})
      .map(([userId, pranks]) => [userId, Object.fromEntries(Object.entries(pranks).filter(([, { until }]) => until > at))])
      .filter(([, pranks]) => Object.keys(pranks).length));
    return {
      day,
      played: (today && kept.played) || {},
      received: (today && kept.received) || {},
      invoices: (today && kept.invoices) || 0,
      active,
      recent: kept.recent || {},
    };
  }
  const write = (guildId, state) => store.set(String(guildId), state);

  /** One of `list` this server has not had lately. Three quarters of it have to go by before one comes back. */
  function fresh(state, key, list) {
    const used = state.recent[key] || [];
    const left = list.map((_, index) => index).filter((index) => !used.includes(index));
    const index = left[Math.floor(random() * left.length)];
    state.recent[key] = [...used, index].slice(-Math.floor(list.length * 0.75));
    return list[index];
  }

  /** @returns {Invoice} */
  function makeInvoice(state, { to, from }) {
    const items = Array.from({ length: 3 + Math.floor(random() * 3) }, () => fresh(state, 'items', LINE_ITEMS)).map(([text, amount]) => ({ text, amount }));
    const [name, trade] = fresh(state, 'companies', COMPANIES);
    const [signedBy, role, mark] = fresh(state, 'signatories', SIGNATORIES);
    return {
      to,
      from,
      number: String(1000 + Math.floor(random() * 9000)),
      issuedAt: now(),
      company: { name, trade },
      items,
      total: items.reduce((sum, { amount }) => sum + amount, 0),
      finePrint: fresh(state, 'finePrint', FINE_PRINT),
      stamp: fresh(state, 'stamps', STAMPS),
      signatory: { name: signedBy, role, mark },
    };
  }

  /**
   * What stands on somebody's card here right now. Asking for peace takes it all away.
   * @param {string | null} guildId
   * @param {string} userId
   * @returns {ActivePranks}
   */
  function active(guildId, userId) {
    if (!guildId || !robbery.takesPart(userId, guildId)) return {};
    return read(guildId).active[userId] || {};
  }

  function refuse(state, guildId, { kind, from, to, sign = '' }) {
    if (!(town || getTown()).channelOf(guildId)) return 'off';
    if (!Object.hasOwn(PRICES, kind) || (kind === 'sign' && !Object.hasOwn(SIGNS, sign))) return 'unknown';
    if (from.id === to.id) return 'self';
    if (!robbery.takesPart(from.id, guildId)) return 'in-peace';
    if (!robbery.isFairGame(to.id, guildId)) return 'victim-out';
    if ((state.received[to.id] || 0) >= LIMITS.received) return 'received';
    if ((state.played[from.id] || 0) >= LIMITS.played) return 'played';
    if (kind === 'invoice' && state.invoices >= LIMITS.invoices) return 'invoices';
    if (state.active[to.id]?.[kind]) return 'standing';
    return economy.hasBalance(from.id, PRICES[kind]) ? '' : 'funds';
  }

  /**
   * Checks, counts and takes the BREAD without a pause, so a second press finds the day already used.
   * `undo` gives everything back when an invoice never reached the channel.
   * @param {string} guildId
   * @param {{ kind: string, from: { id: string, name: string }, to: { id: string, name: string }, signed?: boolean, sign?: string }} prank
   * @returns {{ ok: false, reason: string, price: number } | { ok: true, price: number, until: number, text: string, invoice: Invoice | null, undo: () => void }}
   */
  function play(guildId, prank) {
    const { kind, from, to, signed = false, sign = '' } = prank;
    const state = read(guildId);
    const price = PRICES[kind];
    const reason = refuse(state, guildId, prank);
    if (reason) return { ok: false, reason, price };

    const until = now() + LASTS_MS;
    const by = signed ? cleanName(from.name) : '';
    const text = kind === 'sign' ? SIGNS[sign] : '';
    const invoice = kind === 'invoice' ? makeInvoice(state, { to: cleanName(to.name), from: by }) : null;
    state.played[from.id] = (state.played[from.id] || 0) + 1;
    state.received[to.id] = (state.received[to.id] || 0) + 1;
    if (invoice) state.invoices += 1;
    // An unsigned prank is stored without a name, so there is nothing to leak later.
    else state.active[to.id] = { ...state.active[to.id], [kind]: { until, ...(text ? { text } : {}), ...(by ? { by } : {}) } };
    write(guildId, state);
    economy.removeBalance(from.id, price);
    flushPendingSaves();

    let undone = false;
    function undo() {
      if (undone) return;
      undone = true;
      economy.addBalance(from.id, price);
      const later = read(guildId);
      // After midnight the counts have started again, and there is nothing to take off them.
      if (later.day === state.day) {
        later.played[from.id] -= 1;
        later.received[to.id] -= 1;
        if (invoice) later.invoices -= 1;
      }
      if (!invoice && later.active[to.id]) delete later.active[to.id][kind];
      write(guildId, later);
      flushPendingSaves();
    }
    return { ok: true, price, until, text, invoice, undo };
  }

  return { active, play };
}

/** @type {ReturnType<typeof createPranks> | null} */
let shared = null;
const getPranks = () => (shared ||= createPranks());

module.exports = { createPranks, getPranks, PRICES, LIMITS };
