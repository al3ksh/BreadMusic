// @ts-check
// Rules of /crime: which story is dealt, what a choice does, and what the player carries afterwards.
const { FileStore } = require('../state/fileStore');
const defaultEconomy = require('./economy');
const content = require('./crimeStories');

const COOLDOWN_MS = 60 * 60 * 1000;
const OPEN_MS = 10 * 60 * 1000;
const WONDER_CHANCE = 1 / 50;
// A story comes round again only after this share of the everyday ones has been dealt.
const REPEAT_GAP = 0.75;
// Without a push the next part of a thread would hide among fifty other stories.
const THREAD_CHANCE = 0.5;

function createCrime({
  store = new FileStore('crime.json', {}),
  economy = defaultEconomy,
  now = Date.now,
  random = Math.random,
  stories = content.STORIES,
  marks = content.MARKS,
  wonders = content.WONDERS,
} = {}) {
  const byId = new Map(stories.map((story) => [story.id, story]));
  const gap = Math.floor(stories.filter((story) => !story.needs).length * REPEAT_GAP);

  const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

  function read(userId) {
    const record = store.get(userId) || {};
    return { nextAt: record.nextAt || 0, deals: record.deals || 0, open: record.open || null, recent: record.recent || [], marks: { ...record.marks } };
  }

  const carried = (record) => Object.keys(record.marks).filter((id) => marks[id]).map((id) => marks[id].label);
  /** @param {any} record @param {{ needs?: string, unless?: string | string[] }} gated */
  const allowed = (record, { needs, unless }) => (!needs || needs in record.marks) && ![unless || []].flat().some((id) => id in record.marks);

  function chooseStory(record) {
    const eligible = stories.filter((story) => allowed(record, story));
    const fresh = eligible.filter((story) => !record.recent.includes(story.id));
    // Only reachable with very little content: fall back to the one seen longest ago.
    if (!fresh.length) return eligible.sort((a, b) => record.recent.indexOf(a.id) - record.recent.indexOf(b.id))[0];
    const next = fresh.filter((story) => story.needs);
    return next.length && random() < THREAD_CHANCE ? pick(next) : pick(fresh);
  }

  function clearCooldown(userId) {
    if (read(userId).nextAt) store.set(userId, { ...read(userId), nextAt: 0 });
  }

  function deal(userId) {
    const record = read(userId);
    const time = now();
    if (time < record.nextAt) return { ok: false, reason: 'cooldown', retryAt: record.nextAt };

    const story = chooseStory(record);
    const choices = story.choices.map((choice, index) => ({ choice, index })).filter(({ choice }) => allowed(record, choice));
    record.deals += 1;
    record.nextAt = time + COOLDOWN_MS;
    record.open = { id: `${time.toString(36)}-${record.deals}`, story: story.id, choices: choices.map(({ index }) => index), expiresAt: time + OPEN_MS };
    record.recent = [...record.recent.filter((id) => id !== story.id), story.id].slice(-gap);
    store.set(userId, record);

    return {
      ok: true,
      dealId: record.open.id,
      story,
      choices: choices.map(({ choice, index }) => ({ index, label: choice.label })),
      carried: carried(record),
      expiresAt: record.open.expiresAt,
    };
  }

  /** Closes an open story with nothing won or lost. */
  function expire(userId, dealId) {
    const record = read(userId);
    if (!record.open || record.open.id !== dealId) return { ok: false, reason: 'gone' };
    const story = byId.get(record.open.story);
    record.open = null;
    store.set(userId, record);
    if (!story) return { ok: false, reason: 'gone' };
    return { ok: true, expired: true, story, text: story.late, balance: economy.getBalance(userId), carried: carried(record) };
  }

  function rollOutcome(choice) {
    if (random() < WONDER_CHANCE) return { ...pick(wonders), wonder: true };
    let roll = random() * choice.outcomes.reduce((sum, outcome) => sum + outcome.weight, 0);
    return choice.outcomes.find((outcome) => (roll -= outcome.weight) < 0) || choice.outcomes[choice.outcomes.length - 1];
  }

  // Marks that last a while get one story older, then the outcome takes and gives its own.
  function applyMarks(record, outcome) {
    for (const [id, left] of Object.entries(record.marks)) {
      if (typeof left !== 'number') continue;
      if (left <= 1) delete record.marks[id];
      else record.marks[id] = left - 1;
    }
    if (outcome.take) delete record.marks[outcome.take];
    if (outcome.give) record.marks[outcome.give] = marks[outcome.give].stories ?? null;
  }

  // One synchronous stretch from the check to the payment, so two presses cannot both be paid.
  function choose(userId, dealId, index) {
    const record = read(userId);
    const open = record.open;
    if (!open || open.id !== dealId) return { ok: false, reason: 'gone' };
    if (now() >= open.expiresAt) return expire(userId, dealId);
    const story = byId.get(open.story);
    const choice = story && open.choices.includes(index) ? story.choices[index] : null;
    if (!choice) return { ok: false, reason: 'gone' };

    const outcome = rollOutcome(choice);
    const amount = outcome.amount < 0 ? 0 - Math.min(-outcome.amount, economy.getBalance(userId)) : outcome.amount;
    applyMarks(record, outcome);
    record.open = null;
    store.set(userId, record);
    const balance = amount ? economy.addBalance(userId, amount) : economy.getBalance(userId);

    return {
      ok: true,
      expired: false,
      story,
      label: choice.label,
      text: outcome.text,
      wonder: Boolean(outcome.wonder),
      amount,
      intended: outcome.amount,
      balance,
      carried: carried(record),
    };
  }

  /** The ids of what this player has with them right now, for the other games to notice. */
  const carrying = (userId) => Object.keys(read(userId).marks);

  return { deal, choose, expire, clearCooldown, carrying };
}

/** @type {ReturnType<typeof createCrime> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getCrime = () => (shared ||= createCrime());

module.exports = { createCrime, getCrime, COOLDOWN_MS, OPEN_MS, WONDER_CHANCE };
