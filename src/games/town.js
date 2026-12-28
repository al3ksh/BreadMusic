// @ts-check
// The town channel: what happened on a server, the paper made out of it, and the notices people pay for.
const { AttachmentBuilder } = require('discord.js');
const { secureRandom } = require('../utils/secureRandom');
const { currentMonthKey, monthClock } = require('../state/analyticsStore');
const { FileStore } = require('../state/fileStore');
const guildConfig = require('../state/guildConfig');
const { renderHeistPaper } = require('./heistPaperRenderer');
const { ADVERTS: HEIST_ADVERTS, ELSEWHERE, PRICES, WEATHER } = require('./heistStories');
const { ADVERTS, CAPTIONS, DESKS, EDITIONS, FILLERS, FOOTERS, MONEY, NOTICES, QUIET, STRANGERS, STRANGER_LOOKS } = require('./townStories');

const HOUR = 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 10 * 60 * 1000;
// The same clock as the music recap (STATS_TIME_ZONE).
const EDITION_HOUR = 18;
const EVENTS_PER_DAY = 40;
const POSTS_PER_DAY = 6;
const NOTICES_WAITING = 3;
const NOTICE_PRICE = 300;
const NOTABLE_CRIME = 250;
const BIG = 1000;
const ITEMS = 4;
// What a busy day adds below the fold, which makes the page longer.
const MORE_ITEMS = 6;
const REMEMBERED = 240;
// Discord's codes for a channel the bot cannot see or write in.
const NO_PERMISSION = new Set([50001, 50013]);

// How loudly each kind of news asks to be the lead; the sum involved is added on top.
const WEIGHT = { miracle: 900, heistOk: 700, bailiff: 600, heistFail: 550, jackpot: 500, lotteryOk: 650, lotteryFail: 250, debt: 450, robberyOk: 350, robberyFail: 300, crimeLoss: 220, crimeWin: 200 };

const dayKey = (at) => `${currentMonthKey(at)}-${monthClock(at).day}`;
const number = (value) => Math.abs(Math.trunc(Number(value) || 0)).toLocaleString('en-US');

/** Names and other outside words, made safe to print: one line, no control characters, not too long. */
function clean(value, max = 22) {
  const chars = [...String(value ?? '').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()];
  // The page measures text by counting letters, so the wide ones count for more.
  let width = 0;
  const end = chars.findIndex((char) => (width += /[MW@%\u2E80-\u{10FFFF}]/u.test(char) ? 1.7 : /\p{Lu}/u.test(char) ? 1.25 : 1) > max);
  return end < 0 ? chars.join('') : `${chars.slice(0, end).join('')}…`;
}

/** A function as the replacement, so a name with "$&" in it stays a name. */
const fill = (text, facts) => text.replace(/\{(\w+)\}/g, (whole, key) => {
  const value = facts[key.toLowerCase()];
  if (value === undefined) return whole;
  return key === key.toUpperCase() ? value.toUpperCase() : value;
});

function kindOf(event) {
  if (event.type === 'crime') return event.miracle ? 'miracle' : event.amount > 0 ? 'crimeWin' : 'crimeLoss';
  if (['robbery', 'heist', 'lottery'].includes(event.type)) return `${event.type}${event.ok ? 'Ok' : 'Fail'}`;
  return event.type;
}

/** Only the fields the paper uses, or null when there is nothing worth keeping. */
function tidy(event, at) {
  const { type } = event;
  const base = { type, at, userId: String(event.userId), name: clean(event.name) || 'Somebody' };
  const amount = Math.trunc(Number(event.amount) || 0);
  if (type === 'crime') {
    if (Math.abs(amount) < NOTABLE_CRIME && !event.miracle) return null;
    return { ...base, amount, miracle: Boolean(event.miracle), line: clean(String(event.line ?? '').replace(/[*_`~|>]/g, ''), 200) };
  }
  if (type === 'debt') return { ...base, amount };
  if (type === 'robbery') return { ...base, amount, victimName: clean(event.victimName) || 'somebody', ok: Boolean(event.ok) };
  if (type === 'heist') {
    return { ...base, jobLabel: clean(event.jobLabel, 42) || 'somewhere', amount: Math.trunc(Number(event.haul) || 0), crew: Math.trunc(Number(event.crew) || 0), ok: Boolean(event.ok) };
  }
  if (type === 'jackpot') return { ...base, amount, game: clean(event.game, 20) || 'the tables' };
  if (type === 'lottery') return { ...base, amount, ok: Boolean(event.ok) };
  if (type === 'bailiff') return { ...base, item: clean(event.item, 22) || 'thing' };
  return null;
}

const factsOf = (event) => ({
  name: event.name,
  victim: event.victimName,
  amount: number(event.amount),
  job: event.jobLabel,
  crew: String(event.crew),
  game: event.game,
  item: event.item,
});

/**
 * @param {{ store?: { get: Function, set: Function, saveImmediate?: Function }, getConfig?: (guildId: string) => any,
 *   now?: () => number, random?: () => number, outfitOf?: (userId: string) => string, bulletins?: () => string[], lotteryNews?: () => string }} [options]
 */
function createTown({
  store = new FileStore('town.json', {}),
  getConfig = guildConfig.getConfig,
  now = Date.now,
  random = secureRandom,
  outfitOf = (userId) => require('./shop').defaultShop.outfit(userId),
  bulletins = () => require('./market').getMarket().bulletins(),
  lotteryNews = () => require('./lottery').getLottery().headline(),
} = {}) {
  const channelOf = (guildId) => (guildId ? getConfig(guildId)?.townChannelId || null : null);
  const read = (guildId) => ({ events: [], notices: [], noticed: {}, recent: [], told: [], posts: { day: '', count: 0 }, sentAt: 0, doneDay: '', ...store.get(String(guildId)) });
  const write = (guildId, state) => store.set(String(guildId), state);
  const pick = (list) => list[Math.floor(random() * list.length)];

  /** One of `list` this server has not seen for longest, so a week of papers does not repeat itself. */
  function fresh(state, list) {
    const unused = list.filter((text) => !state.recent.includes(text));
    const text = unused.length ? pick(unused) : [...list].sort((one, two) => state.recent.indexOf(one) - state.recent.indexOf(two))[0];
    state.recent = [...state.recent.filter((used) => used !== text), text].slice(-REMEMBERED);
    return text;
  }

  /** Cheap and silent: a broken paper must never break the game that was being played. */
  function record(guildId, event) {
    try {
      if (!channelOf(guildId)) return false;
      const at = now();
      const kept = tidy(event, at);
      if (!kept) return false;
      const state = read(guildId);
      const day = dayKey(at);
      const events = [...state.events.filter((one) => one.at > at - 48 * HOUR), kept];
      let extra = events.filter((one) => dayKey(one.at) === day).length - EVENTS_PER_DAY;
      state.events = events.filter((one) => dayKey(one.at) !== day || extra-- <= 0);
      write(guildId, state);
      return true;
    } catch (error) {
      console.warn('[Town] Could not note an event:', error?.message ?? error);
      return false;
    }
  }

  /** The lottery and the market's big news of the last day, the lottery first. A paper without a business page is still a paper. */
  function business(news) {
    const ask = (from, desk) => {
      try {
        return from();
      } catch (error) {
        console.warn(`[Town] No news from the ${desk}:`, error?.message ?? error);
        return [];
      }
    };
    // Already on the page, with a name on it.
    const drawn = news.some((event) => event.type === 'lottery') ? [] : ask(lotteryNews, 'lottery');
    return [
      ...[drawn].flat().filter(Boolean).map((text) => ({ about: /** @type {const} */ ('lottery'), text })),
      ...ask(bulletins, 'market').slice(0, 2).map((text) => ({ about: /** @type {const} */ ('market'), text })),
    ];
  }

  /** The front of a paper about nobody here: big money news, or else a story from further away. */
  function strangerFront(state, money) {
    const picture = { userId: '', name: '', bread: pick(STRANGER_LOOKS), caption: fresh(state, STRANGERS) };
    if (money) {
      const desk = MONEY[money.about];
      const color = [fresh(state, desk.color), fresh(state, desk.color)];
      return { ...picture, headline: fresh(state, desk.h), sub: fresh(state, desk.s), story: [money.text, ...color], haul: fresh(state, desk.total) };
    }
    const waiting = QUIET.filter(({ h }) => !state.told.includes(h));
    const tale = waiting.length ? pick(waiting) : QUIET.find(({ h }) => h === state.told[0]) ?? QUIET[0];
    // One short of all of them, so there is always one to tell.
    state.told = [...state.told.filter((h) => h !== tale.h), tale.h].slice(-(QUIET.length - 1));
    return { ...picture, headline: tale.h, sub: tale.s, story: [...tale.story], haul: tale.total };
  }

  /** The front of a paper about somebody here. */
  function localFront(state, lead, kind, busy) {
    const desk = DESKS[kind];
    const facts = factsOf(lead);
    const headlines = desk.big && Math.abs(lead.amount) >= BIG && desk.big.some((text) => !state.recent.includes(text)) ? desk.big : desk.h;
    const story = [fill(desk.fact, facts)];
    if (lead.line) story.push(`Our source's account, word for word: "${lead.line.replaceAll('"', "'")}"`);
    // A busy day has its items to show, so the lead is told more briefly.
    while (story.length < (busy ? 2 : 3)) {
      const next = fill(fresh(state, desk.color), facts);
      if (!story.includes(next)) story.push(next);
    }
    return {
      userId: lead.userId, name: lead.name, bread: outfitOf(lead.userId), caption: fill(fresh(state, CAPTIONS), facts),
      headline: fill(fresh(state, headlines), facts), sub: fill(fresh(state, desk.s), facts), story, haul: fill(desk.total, facts),
    };
  }

  /**
   * The paper as it would be printed now. There is always one: people first, then a paid notice, the lottery or
   * the market, and on a dead day a story from nowhere. The notice stays queued until `printed` is told the
   * paper went out.
   * @returns {{ at: number, paper: any, members: any[], notice: any }}
   */
  function edition(guildId) {
    const at = now();
    const state = read(guildId);
    // Longer than a day, so news from just after yesterday's paper is not lost if today's runs a little late.
    const since = Math.max(state.sentAt, at - 30 * HOUR);
    const score = (event) => WEIGHT[kindOf(event)] + Math.min(600, Math.abs(event.amount || 0) / 10);
    const news = state.events.filter((event) => event.at > since).sort((one, two) => score(two) - score(one) || two.at - one.at);
    const notice = state.notices[0] || null;

    const [top] = news;
    const lead = top || (notice && { userId: notice.userId, name: notice.byName, amount: NOTICE_PRICE });
    const kind = top ? kindOf(top) : 'notice';
    const money = business(news);
    const moneyLead = lead ? null : money.shift();

    const seen = new Set(top ? [`${top.userId}:${kind}`] : []);
    const others = money.map(({ text }) => text);
    /** @type {{ title: string, text: string }[]} */
    const more = [];
    for (const event of news.slice(1)) {
      const key = `${event.userId}:${kindOf(event)}`;
      if (seen.has(key) || more.length === MORE_ITEMS) continue;
      seen.add(key);
      const desk = DESKS[kindOf(event)];
      const facts = factsOf(event);
      const text = fill(fresh(state, desk.items), facts);
      if (others.length < ITEMS) others.push(text);
      else more.push({ title: fill(fresh(state, desk.h), facts), text });
    }

    const front = lead ? localFront(state, lead, kind, others.length > 2) : strangerFront(state, moneyLead);
    const elsewhere = [...others];
    const fillers = [...FILLERS, ...ELSEWHERE];
    while (elsewhere.length < ITEMS) {
      const next = fresh(state, fillers);
      if (!elsewhere.includes(next)) elsewhere.push(next);
    }

    const paper = {
      headline: front.headline,
      sub: front.sub,
      story: front.story,
      haul: front.haul,
      advert: notice ? notice.text : fresh(state, [...ADVERTS, ...HEIST_ADVERTS]),
      weather: fresh(state, WEATHER),
      price: fresh(state, PRICES),
      footer: fresh(state, FOOTERS),
      elsewhere,
      more,
      edition: fresh(state, EDITIONS),
      caption: front.caption,
    };
    write(guildId, state);
    const members = [{ userId: front.userId, name: front.name, jailed: false, portrait: true, bread: front.bread }];
    return { at, paper, members, notice };
  }

  /**
   * @param {string} guildId
   * @param {string} userId
   * @param {{ template: string, aboutName?: string, byName: string }} notice
   * @returns {{ ok: true, text: string, price: number } | { ok: false, reason: 'off' | 'unknown' | 'daily' | 'full' }}
   */
  function placeNotice(guildId, userId, { template, aboutName, byName }) {
    if (!channelOf(guildId)) return { ok: false, reason: 'off' };
    if (!Object.hasOwn(NOTICES, template)) return { ok: false, reason: 'unknown' };
    const at = now();
    const day = dayKey(at);
    const state = read(guildId);
    if (state.noticed[userId] === day) return { ok: false, reason: 'daily' };
    if (state.notices.length >= NOTICES_WAITING) return { ok: false, reason: 'full' };
    const by = clean(byName) || 'Somebody';
    const text = fill(pick(NOTICES[template].texts), { by, about: clean(aboutName) || by });
    state.notices.push({ userId: String(userId), byName: by, text, at });
    state.noticed = { ...Object.fromEntries(Object.entries(state.noticed).filter(([, when]) => when === day)), [userId]: day };
    write(guildId, state);
    return { ok: true, text, price: NOTICE_PRICE };
  }

  /** Takes the oldest waiting notice for a paper that is about to be printed. */
  function nextNotice(guildId) {
    try {
      const state = read(guildId);
      const notice = state.notices.shift();
      if (!notice) return null;
      write(guildId, state);
      return notice.text;
    } catch (error) {
      console.warn('[Town] Could not take a notice:', error?.message ?? error);
      return null;
    }
  }

  const isDone = (guildId) => read(guildId).doneDay === dayKey(now());

  /** Counted before sending, so two posts at once cannot both take the last place. */
  function claimPost(guildId, limit = POSTS_PER_DAY) {
    const state = read(guildId);
    const day = dayKey(now());
    const count = state.posts.day === day ? state.posts.count : 0;
    if (count >= limit) return false;
    write(guildId, { ...state, posts: { day, count: count + 1 } });
    return true;
  }

  function releasePost(guildId) {
    const state = read(guildId);
    write(guildId, { ...state, posts: { ...state.posts, count: Math.max(0, state.posts.count - 1) } });
  }

  /** Nothing more from the daily paper today. */
  function close(guildId) {
    write(guildId, { ...read(guildId), doneDay: dayKey(now()) });
    store.saveImmediate?.();
  }

  function printed(guildId, { at, notice }) {
    const state = read(guildId);
    // A heist may have taken this notice while the picture was on its way.
    state.notices = state.notices.filter((one) => !(notice && one.at === notice.at && one.userId === notice.userId));
    write(guildId, { ...state, sentAt: at });
    // Written at once, so a restart cannot print the same paper twice.
    close(guildId);
  }

  /**
   * Repeats a heist's front page in the town channel when the heist was played somewhere else.
   * @returns {Promise<boolean>} whether it was posted
   */
  async function mirrorHeist(client, guildId, playedInChannelId, payload) {
    try {
      const channelId = channelOf(guildId);
      if (!channelId || channelId === playedInChannelId) return false;
      const channel = client.guilds.cache.get(guildId)?.channels.cache.get(channelId);
      const files = payload?.files?.length ? payload.files : null;
      const content = files ? `Front page, from <#${playedInChannelId}>.` : payload?.content;
      if (!canPost(channel) || !content) return false;
      // One place is left over for the daily paper until it has had its turn.
      if (!claimPost(guildId, isDone(guildId) ? POSTS_PER_DAY : POSTS_PER_DAY - 1)) return false;
      try {
        await channel.send({ content, ...(files ? { files } : {}), allowedMentions: { parse: [] } });
        return true;
      } catch (error) {
        releasePost(guildId);
        throw error;
      }
    } catch (error) {
      if (!NO_PERMISSION.has(error?.code)) console.warn('[Town] Could not repeat the front page:', error?.message ?? error);
      return false;
    }
  }

  return { channelOf, record, edition, placeNotice, nextNotice, mirrorHeist, isDone, claimPost, releasePost, close, printed, now };
}

function canPost(channel) {
  if (!channel?.isTextBased?.()) return false;
  return typeof channel.isSendable === 'function' ? channel.isSendable() : true;
}

/** @type {ReturnType<typeof createTown> | null} */
let shared = null;
const getTown = () => (shared ||= createTown());

/**
 * @param {{ client: any, listConfigs: () => [string, any][], isAllowed?: (guildId: string) => boolean, now?: () => number,
 *   town?: ReturnType<typeof createTown>, render?: (input: any) => Promise<Buffer> }} options
 */
function createTownScheduler({ client, listConfigs, isAllowed = () => true, now = Date.now, town = getTown(), render = renderHeistPaper }) {
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;
  let running = false;

  async function publish(guildId, channel) {
    const made = town.edition(guildId);
    if (!town.claimPost(guildId)) return 0;
    try {
      const image = await render({ paper: made.paper, members: made.members, now: made.at });
      const file = new AttachmentBuilder(image, { name: 'daily-crumb.png', description: `The Daily Crumb: ${made.paper.headline}` });
      await channel.send({ files: [file], allowedMentions: { parse: [] } });
    } catch (error) {
      town.releasePost(guildId);
      if (!NO_PERMISSION.has(error?.code)) console.error(`[Town] Could not post in ${guildId}:`, error?.message ?? error);
      return 0;
    }
    town.printed(guildId, made);
    return 1;
  }

  async function check() {
    if (running || monthClock(now()).hour < EDITION_HOUR) return 0;
    running = true;
    let sent = 0;
    try {
      for (const [guildId, config] of listConfigs()) {
        if (!config.townChannelId || !isAllowed(guildId) || town.isDone(guildId)) continue;
        const channel = client.guilds.cache.get(guildId)?.channels.cache.get(config.townChannelId);
        if (!canPost(channel)) continue;
        try {
          sent += await publish(guildId, channel);
        } catch (error) {
          console.error(`[Town] Edition failed in ${guildId}:`, error?.message ?? error);
        }
      }
    } finally {
      running = false;
    }
    return sent;
  }

  function run() {
    if (timer) return;
    const safeCheck = () => void check().catch((error) => console.error('[Town] Check failed:', error.message));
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

const mirrorHeist = (client, guildId, playedInChannelId, payload) => getTown().mirrorHeist(client, guildId, playedInChannelId, payload);

module.exports = {
  createTown, createTownScheduler, getTown, mirrorHeist, NOTICE_PRICE, NOTICES_WAITING, EVENTS_PER_DAY, POSTS_PER_DAY,
};
