// @ts-check
// The weekly auction: one useless thing on every server with a town channel, from Friday evening to Sunday evening.
// A bid is paid at once and handed back the moment somebody goes higher, so nobody can bid BREAD they do not have.
const {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, escapeMarkdown,
} = require('discord.js');
const { secureRandom } = require('../utils/secureRandom');
const { currentMonthKey, monthClock } = require('../state/analyticsStore');
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves, getDatabase } = require('../state/sqliteStore');
const { BRAND_COLORS } = require('../theme');
const { LOTS, SOLD, lotOf, numberOf } = require('./auctionLots');
const { renderAuctionImage } = require('./auctionRenderer');
const defaultEconomy = require('./economy');
const { getTown } = require('./town');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Often enough that the hammer falls when it says it will. */
const CHECK_INTERVAL_MS = 30 * 1000;
/** After Discord said no, leave it alone for a while. */
const RETRY_MS = 10 * MINUTE;
const TRIES = 5;

// By the same clock as the town paper (STATS_TIME_ZONE).
const FRIDAY = 5;
const OPENS_AT = 19;
/** On Sunday. A bot that slept through the weekend does not start a sale with nobody left to come. */
const LAST_START = 18;
const ENDS_AT = 20;
const LATEST_END = 21;

/** A bid this close to the end moves the end, so waiting for the last second wins nothing. */
const LATE_MS = 5 * MINUTE;
const EDIT_GAP_MS = 5 * 1000;
const PREFIX = 'auction:';
const QUIET = { parse: [] };
const NO_PERMISSION = new Set([50001, 50013]);
/** Discord's codes for a channel or message that is gone or closed to the bot. Trying again will not help. */
const HOPELESS = new Set([10003, 10008, ...NO_PERMISSION]);

/**
 * @typedef {{ userId: string, name: string, amount: number, at: number }} Bid
 * @typedef {{ week: string, lotId: string, edition: number, openedAt: number, endsAt: number, latestAt: number,
 *   channelId: string | null, messageId: string | null, bid: Bid | null, bids: number, shown: number }} Sale
 * @typedef {{ lotId: string, edition: number, userId: string, name: string, price: number, at: number }} Sold
 * @typedef {{ sold: Sold[], last: string, week: string, current: Sale | null, closing: (Sale & { tries: number, edited: boolean, told: boolean }) | null }} State
 */

const amount = (value) => `${new Intl.NumberFormat('en-US').format(value)} 🍞`;
const bold = (name) => `**${escapeMarkdown(name, { maskedLink: true })}**`;
const clean = (name) => [...String(name ?? '').replace(/[\s\p{C}]+/gu, ' ').trim()].slice(0, 32).join('') || 'Somebody';

// ---- The price ----------------------------------------------------------------------------

/** Up to a number that is easy to say out loud. */
function rounded(value) {
  const unit = value < 1000 ? 5 : 25 * 10 ** (Math.floor(Math.log10(value)) - 3);
  return Math.ceil(value / unit) * unit;
}

/** The smallest bid that counts: the opening price, and after that 5% more, at least 25. @param {Sale} sale */
const minimumOf = ({ bid, lotId }) => (bid ? rounded(bid.amount + Math.max(25, bid.amount * 0.05)) : lotOf(lotId)?.price ?? 0);
/** What the button for impatient people offers. @param {Sale} sale */
const raiseOf = (sale) => rounded((sale.bid?.amount ?? minimumOf(sale)) * 1.25);

// ---- The weekend --------------------------------------------------------------------------

/** The local day, as midnight UTC of the same date, and the local hour. */
function clockOf(at) {
  const [year, month] = currentMonthKey(at).split('-').map(Number);
  const { day, hour } = monthClock(at);
  return { day: Date.UTC(year, month - 1, day), hour };
}

/** The moment a local clock strikes `hour` on `day`, whatever it did to its hands in the week before. */
function momentOf(day, hour) {
  let at = day + hour * HOUR;
  for (let i = 0; i < 3; i += 1) {
    const clock = clockOf(at);
    at += day - clock.day + (hour - clock.hour) * HOUR;
  }
  // Some places are half an hour off, and the clock above only knows whole ones.
  while (clockOf(at - 15 * MINUTE).hour === hour) at -= 15 * MINUTE;
  return at;
}

/** @type {{ week: string, opens: number, lastStart: number, ends: number, latest: number } | undefined} */
let known;
/** The auction week `at` falls in. It starts on Friday, so Monday to Thursday belong to the weekend before. */
function weekendOf(at) {
  const { day } = clockOf(at);
  const friday = day - ((new Date(day).getUTCDay() - FRIDAY + 7) % 7) * DAY;
  const sunday = friday + 2 * DAY;
  const week = new Date(friday).toISOString().slice(0, 10);
  // Asked for every server every half a minute, and the answer holds for a week.
  if (known?.week === week) return known;
  known = {
    week,
    opens: momentOf(friday, OPENS_AT),
    lastStart: momentOf(sunday, LAST_START),
    ends: momentOf(sunday, ENDS_AT),
    latest: momentOf(sunday, LATEST_END),
  };
  return known;
}

// ---- What it looks like -------------------------------------------------------------------

/** @param {Sale} sale */
const titleOf = (sale) => `Lot ${numberOf(sale.lotId)} · ${lotOf(sale.lotId)?.name ?? 'Something'}`;

/** The text and buttons under the picture. The picture itself never changes. @param {Sale} sale */
function saleMessage(sale) {
  const { bid, bids, week, endsAt } = sale;
  const least = minimumOf(sale);
  const raise = raiseOf(sale);
  const end = Math.ceil(endsAt / 1000);
  const embed = new EmbedBuilder()
    .setColor(BRAND_COLORS.primary)
    .setTitle(titleOf(sale))
    .setDescription([
      bid ? `**${amount(bid.amount)}**, says ${bold(bid.name)}. ${bids === 1 ? 'First bid.' : `${bids} bids so far.`}` : `Opens at **${amount(least)}**. Nobody has moved yet.`,
      `The hammer falls <t:${end}:R>, <t:${end}:f>.`,
    ].join('\n'))
    .setFooter({ text: `${sale.edition > 1 ? `Edition ${sale.edition}. ` : ''}Bids are paid at once. If somebody goes higher, yours comes straight back.` });
  const button = (action, label, style) => new ButtonBuilder().setCustomId(`${PREFIX}${action}`).setLabel(label).setStyle(style);
  const row = new ActionRowBuilder().addComponents(
    // The amount travels with the button, so an old message never bids more than it says.
    button(`bid:${week}:${least}`, `Bid ${least.toLocaleString('en-US')}`, ButtonStyle.Success),
    button(`raise:${week}:${raise}`, `Raise a lot: ${raise.toLocaleString('en-US')}`, ButtonStyle.Secondary),
    button(`own:${week}`, 'Own amount', ButtonStyle.Secondary),
  );
  return { embeds: [embed], components: [row], allowedMentions: QUIET };
}

/** @param {Sale} sale */
function endedMessage(sale) {
  const embed = new EmbedBuilder()
    .setColor(BRAND_COLORS.muted)
    .setTitle(titleOf(sale))
    .setDescription(sale.bid ? `Sold to ${bold(sale.bid.name)} for **${amount(sale.bid.amount)}**.` : 'Nobody wanted it. Back in the crate it goes, until somebody does.');
  return { embeds: [embed], components: [], allowedMentions: QUIET };
}

function canPost(channel) {
  if (!channel?.isTextBased?.()) return false;
  return typeof channel.isSendable === 'function' ? channel.isSendable() : true;
}

// ---- The auction --------------------------------------------------------------------------

/**
 * @param {{ store?: { get: Function, set: Function, entries: () => [string, any][] }, economy?: any,
 *   town?: { channelOf: (guildId: string) => string | null }, now?: () => number, random?: () => number,
 *   schedule?: (run: () => void, ms: number) => any, unschedule?: (timer: any) => void }} [options]
 */
function createAuction({
  store = new FileStore('auction.json', {}),
  economy = defaultEconomy,
  town = getTown(),
  now = Date.now,
  random = secureRandom,
  schedule = (run, ms) => setTimeout(run, ms),
  unschedule = clearTimeout,
} = {}) {
  /** @type {Map<string, { at: number, timer: any, work: Promise<void> | null }>} */
  const edits = new Map();

  /** @returns {State} */
  const read = (guildId) => ({ sold: [], last: '', week: '', current: null, closing: null, ...store.get(String(guildId)) });
  /** @type {(guildId: string, more: Partial<State>) => void} */
  const change = (guildId, more) => { store.set(String(guildId), { ...read(guildId), ...more }); };

  /** The wallets and the auction are two stores. Both go to disk or neither does, so a crash cannot pay anybody twice. */
  function saveTogether() {
    const database = getDatabase();
    database.exec('BEGIN');
    try {
      flushPendingSaves();
    } finally {
      database.exec('COMMIT');
    }
  }

  const current = (guildId) => read(guildId).current;
  /** Servers with something on the plinth, or a result that still has to be told. */
  const busy = () => store.entries().filter(([, state]) => state.current || state.closing).map(([guildId]) => guildId);

  /** Something this server has not sold yet. Once it has sold everything, everything comes round again. */
  function draw({ sold, last }) {
    const times = new Map(LOTS.map(({ id }) => [id, 0]));
    for (const { lotId } of sold) times.set(lotId, (times.get(lotId) ?? 0) + 1);
    const least = Math.min(...LOTS.map(({ id }) => times.get(id) ?? 0));
    const left = LOTS.filter(({ id }) => times.get(id) === least);
    // What nobody wanted last week gets a rest, unless it is all there is.
    const rested = left.filter(({ id }) => id !== last);
    const from = rested.length ? rested : left;
    return { lot: from[Math.floor(random() * from.length)], edition: least + 1 };
  }

  /** Puts this weekend's lot up, once. @returns {Sale | null} */
  function open(guildId) {
    const at = now();
    const state = read(guildId);
    const { week, opens, lastStart, ends, latest } = weekendOf(at);
    if (state.current || state.week === week || at < opens || at >= lastStart || !town.channelOf(guildId)) return null;
    const { lot, edition } = draw(state);
    /** @type {Sale} */
    const sale = { week, lotId: lot.id, edition, openedAt: at, endsAt: ends, latestAt: latest, channelId: null, messageId: null, bid: null, bids: 0, shown: 0 };
    change(guildId, { current: sale, week, last: lot.id });
    flushPendingSaves();
    return sale;
  }

  /** Remembers where the message is. */
  function posted(guildId, week, channelId, messageId) {
    const sale = current(guildId);
    if (sale?.week !== week) return;
    change(guildId, { current: { ...sale, channelId, messageId } });
    flushPendingSaves();
  }

  /**
   * Takes the bid and gives the last one back in one synchronous stretch, so two presses in the same moment
   * are one bid and one refusal. `sum` may be 'all'.
   * @param {string} guildId
   * @param {{ userId: string, name: string }} bidder
   * @param {number | 'all'} sum
   * @param {string} [week] the sale the button belonged to
   * @returns {{ ok: true, amount: number, sale: Sale, extended: boolean } | { ok: false, reason: 'over' | 'yours' | 'amount' | 'low' | 'funds', least: number, balance: number }}
   */
  function bid(guildId, { userId, name }, sum, week) {
    const at = now();
    const sale = current(guildId);
    const balance = economy.getBalance(userId);
    const least = sale ? minimumOf(sale) : 0;
    /** @type {<Reason>(reason: Reason) => { ok: false, reason: Reason, least: number, balance: number }} */
    const no = (reason) => ({ ok: false, reason, least, balance });
    if (!sale || at >= sale.endsAt || (week !== undefined && week !== sale.week)) return no('over');
    if (sale.bid?.userId === userId) return no('yours');
    const offer = sum === 'all' ? balance : sum;
    if (sum === 'all' && offer < least) return no('funds');
    if (!Number.isSafeInteger(offer) || offer < 1) return no('amount');
    if (offer < least) return no('low');
    if (!economy.hasBalance(userId, offer)) return no('funds');

    economy.removeBalance(userId, offer);
    if (sale.bid) economy.addBalance(sale.bid.userId, sale.bid.amount);
    const extended = at > sale.endsAt - LATE_MS && sale.endsAt < sale.latestAt;
    const endsAt = extended ? Math.min(sale.latestAt, at + LATE_MS) : sale.endsAt;
    /** @type {Sale} */
    const next = { ...sale, endsAt, bid: { userId, name: clean(name), amount: offer, at }, bids: sale.bids + 1 };
    change(guildId, { current: next });
    saveTogether();
    return { ok: true, amount: offer, sale: next, extended };
  }

  /**
   * Brings the hammer down if it is time. The money was taken with the bid, so all that is left is to hand over the thing.
   * @returns {{ lot: import('./auctionLots').Lot | null, sold: Sold | null } | null} null while there is nothing to end
   */
  function settle(guildId) {
    const { current: sale, sold } = read(guildId);
    if (!sale || now() < sale.endsAt) return null;
    /** @type {Sold | null} */
    const won = sale.bid && { lotId: sale.lotId, edition: sale.edition, userId: sale.bid.userId, name: sale.bid.name, price: sale.bid.amount, at: sale.endsAt };
    change(guildId, {
      current: null,
      sold: won ? [...sold, won] : sold,
      closing: won || sale.messageId ? { ...sale, tries: 0, edited: false, told: false } : null,
    });
    flushPendingSaves();
    return { lot: lotOf(sale.lotId), sold: won };
  }

  /** Everything somebody has won, on any server, oldest first. */
  function trophies(userId) {
    return store.entries()
      .flatMap(([guildId, { sold = [] }]) => sold.filter((one) => one.userId === userId).map((one) => ({ ...one, guildId })))
      .sort((one, two) => one.at - two.at)
      .map(({ lotId, guildId, price, at, edition }) => ({ id: lotId, name: lotOf(lotId)?.name ?? lotId, guildId, price, at, edition }));
  }

  /** When the next lot goes up here, or null when it should be up already. */
  function opensAt(guildId) {
    const at = now();
    const { week, opens, lastStart } = weekendOf(at);
    if (at < opens) return opens;
    if (at < lastStart && read(guildId).week !== week) return null;
    return weekendOf(opens + 7 * DAY + HOUR).opens;
  }

  const messagesOf = (client, guildId, channelId) => client.guilds.cache.get(guildId)?.channels.cache.get(channelId)?.messages;

  async function redraw(client, guildId, sale) {
    try {
      await messagesOf(client, guildId, sale.channelId)?.edit(sale.messageId, saleMessage(sale));
    } catch (error) {
      if (!HOPELESS.has(error?.code)) console.warn('[Auction] Could not update the price:', error?.message ?? error);
    }
    // Also after a failure: the next bid tries again, and nothing keeps asking in the meantime.
    const latest = current(guildId);
    if (latest?.week === sale.week) change(guildId, { current: { ...latest, shown: sale.bids } });
  }

  /** Shows the latest bid in the message. However fast they come, it is one edit every few seconds, and the last one wins. */
  function refresh(client, guildId) {
    const sale = current(guildId);
    if (!sale?.messageId || sale.shown === sale.bids) return;
    const edit = edits.get(guildId) || { at: -Infinity, timer: null, work: null };
    edits.set(guildId, edit);
    if (edit.timer || edit.work) return;
    const wait = Math.min(EDIT_GAP_MS, edit.at + EDIT_GAP_MS - now());
    if (wait > 0) {
      edit.timer = schedule(() => {
        edit.timer = null;
        refresh(client, guildId);
      }, wait);
      edit.timer?.unref?.();
      return;
    }
    edit.at = now();
    edit.work = redraw(client, guildId, sale).finally(() => {
      edit.work = null;
      refresh(client, guildId);
    });
  }

  /**
   * Tells everybody how it ended: takes the buttons off the message and posts one line. Gives up quietly when that
   * is not possible, because by now the thing already belongs to the winner.
   * @returns {Promise<{ sent: boolean, failed: boolean }>}
   */
  async function finish(client, guildId) {
    const { closing } = read(guildId);
    if (!closing) return { sent: false, failed: false };
    // An edit that is still on its way would put the buttons back.
    const edit = edits.get(guildId);
    if (edit?.timer) unschedule(edit.timer);
    edits.delete(guildId);
    await edit?.work;

    const note = (more) => {
      Object.assign(closing, more);
      change(guildId, { closing: { ...closing } });
    };
    note({ tries: closing.tries + 1 });
    let sent = false;
    let failed = !client.guilds.cache.get(guildId);
    const attempt = async (work) => {
      try {
        await work();
        return true;
      } catch (error) {
        if (HOPELESS.has(error?.code)) return false;
        failed = true;
        console.warn('[Auction] Could not announce the result:', error?.message ?? error);
        return false;
      }
    };
    if (!failed && closing.messageId && !closing.edited) {
      await attempt(() => messagesOf(client, guildId, closing.channelId)?.edit(closing.messageId, endedMessage(closing)));
      if (!failed) note({ edited: true });
    }
    const channelId = town.channelOf(guildId);
    const channel = channelId && client.guilds.cache.get(guildId)?.channels.cache.get(channelId);
    if (closing.bid && !closing.told && canPost(channel)) {
      // Counted as told before it is sent: a line too few is better than the same line twice.
      note({ told: true });
      const reply = closing.messageId && channelId === closing.channelId ? { reply: { messageReference: closing.messageId, failIfNotExists: false } } : {};
      sent = await attempt(() => channel.send({ content: soldLine(closing), ...reply, allowedMentions: { ...QUIET, repliedUser: false } }));
      if (!sent) note({ told: false });
    }
    if (!failed || closing.tries >= TRIES) change(guildId, { closing: null });
    return { sent, failed };
  }

  function soldLine({ bid: { name, amount: price }, lotId }) {
    const facts = { who: bold(name), lot: `**${lotOf(lotId)?.name ?? 'the lot'}**`, price: amount(price) };
    return SOLD[Math.floor(random() * SOLD.length)].replace(/\{(\w+)\}/g, (_, key) => facts[key]);
  }

  return { current, busy, open, posted, bid, settle, finish, refresh, trophies, opensAt, now };
}

/** @type {ReturnType<typeof createAuction> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getAuction = () => (shared ||= createAuction());

/**
 * @param {{ client: any, listConfigs: () => [string, any][], isAllowed?: (guildId: string) => boolean, now?: () => number,
 *   auction?: ReturnType<typeof createAuction>, render?: (lotId: string) => Promise<Buffer> }} options
 */
function createAuctionScheduler({ client, listConfigs, isAllowed = () => true, now = Date.now, auction = getAuction(), render = renderAuctionImage }) {
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;
  let running = false;
  /** @type {Map<string, number>} */
  const quietUntil = new Map();
  const resting = (guildId) => (quietUntil.get(guildId) ?? 0) > now();
  const rest = (guildId) => quietUntil.set(guildId, now() + RETRY_MS);

  async function publish(guildId, channel) {
    const sale = auction.open(guildId) || auction.current(guildId);
    // Posted already, or still not by Sunday evening, when it is too late to be worth it.
    if (!sale || sale.channelId || now() >= sale.endsAt - (ENDS_AT - LAST_START) * HOUR) return 0;
    try {
      const image = await render(sale.lotId);
      const lot = lotOf(sale.lotId);
      const file = new AttachmentBuilder(image, { name: 'auction.png', description: `${lot?.name}. ${lot?.line} ${lot?.from}` });
      const message = await channel.send({ ...saleMessage(sale), files: [file] });
      auction.posted(guildId, sale.week, channel.id, message.id);
      return 1;
    } catch (error) {
      rest(guildId);
      if (!NO_PERMISSION.has(error?.code)) console.error(`[Auction] Could not post in ${guildId}:`, error?.message ?? error);
      return 0;
    }
  }

  async function check() {
    if (running) return 0;
    running = true;
    let sent = 0;
    const each = async (guildId, work) => {
      try {
        await work();
      } catch (error) {
        console.error(`[Auction] Check failed in ${guildId}:`, error?.message ?? error);
      }
    };
    try {
      // Every hammer first, also on servers that can no longer be reached. Telling people about it can wait.
      for (const guildId of auction.busy()) await each(guildId, () => auction.settle(guildId));
      for (const guildId of auction.busy()) {
        if (!isAllowed(guildId) || resting(guildId)) continue;
        await each(guildId, async () => {
          const result = await auction.finish(client, guildId);
          if (result.sent) sent += 1;
          if (result.failed) rest(guildId);
          // Catches up with a bid that came right before a restart.
          auction.refresh(client, guildId);
        });
      }
      for (const [guildId, config] of listConfigs()) {
        if (!config.townChannelId || !isAllowed(guildId) || resting(guildId)) continue;
        const channel = client.guilds.cache.get(guildId)?.channels.cache.get(config.townChannelId);
        if (canPost(channel)) await each(guildId, async () => { sent += await publish(guildId, channel); });
      }
    } finally {
      running = false;
    }
    return sent;
  }

  function run() {
    if (timer) return;
    const safeCheck = () => void check().catch((error) => console.error('[Auction] Check failed:', error.message));
    timer = setInterval(safeCheck, CHECK_INTERVAL_MS);
    timer.unref?.();
    safeCheck();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { check, run, stop };
}

module.exports = {
  createAuction, createAuctionScheduler, getAuction, minimumOf, raiseOf, saleMessage, weekendOf, PREFIX, EDIT_GAP_MS, LATE_MS,
};
