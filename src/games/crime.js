// @ts-check
// Rules of /crime: which story is dealt, what a choice does, and what the player carries afterwards.
const { FileStore } = require('../state/fileStore');
const { secureRandom } = require('../utils/secureRandom');
const defaultEconomy = require('./economy');
const { getAlley } = require('./alley');
const content = require('./crimeStories');

const COOLDOWN_MS = 60 * 60 * 1000;
const OPEN_MS = 10 * 60 * 1000;
const WONDER_CHANCE = 1 / 50;
// A story comes round again only after this share of the everyday ones has been dealt.
const REPEAT_GAP = 0.75;
// Without a push the next part of a thread would hide among fifty other stories.
const THREAD_CHANCE = 0.5;
// Somebody with empty hands gets a story that can fill them this often, and those come round again sooner.
const FIND_CHANCE = 1 / 3;
const FIND_GAP = 8;
/** A loss this big is what an alibi is for. */
const ALIBI_FROM = 100;

function createCrime({
  store = new FileStore('crime.json', {}),
  economy = defaultEconomy,
  now = Date.now,
  random = secureRandom,
  stories = content.STORIES,
  marks = content.MARKS,
  wonders = content.WONDERS,
  alley = /** @type {any} */ (undefined),
} = {}) {
  const byId = new Map(stories.map((story) => [story.id, story]));
  const gap = Math.floor(stories.filter((story) => !story.needs).length * REPEAT_GAP);

  const gives = ({ choices }) => choices.some(({ outcomes }) => outcomes.some((outcome) => outcome.give || (outcome.next && gives(outcome.next))));
  /** The stories somebody can walk away from with something. */
  const finds = new Set(stories.filter((story) => !story.needs && gives(story)));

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
    if (!Object.keys(record.marks).length) {
      const lately = record.recent.slice(-FIND_GAP);
      const near = eligible.filter((story) => finds.has(story) && !lately.includes(story.id));
      if (near.length && random() < FIND_CHANCE) return pick(near);
    }
    const next = fresh.filter((story) => story.needs);
    return next.length && random() < THREAD_CHANCE ? pick(next) : pick(fresh);
  }

  /** When the next story can start; in the past when one is ready. */
  const readyAt = (userId) => read(userId).nextAt;

  function clearCooldown(userId) {
    if (read(userId).nextAt) store.set(userId, { ...read(userId), nextAt: 0 });
  }

  /**
   * Follows the steps already taken: the scene that is open now, and what was said on the way there.
   * A step is the choice made and the outcome it got.
   */
  function walk(story, steps = []) {
    let scene = story;
    const said = [];
    for (const [choice, outcome] of steps) {
      const taken = scene?.choices[choice]?.outcomes[outcome];
      if (!taken?.next) return null;
      said.push({ label: scene.choices[choice].label, text: taken.text });
      scene = taken.next;
    }
    return { scene, said };
  }

  /** Puts the choices of a scene on the table. Every scene gets its own time and its own id, so old buttons are dead. */
  function lay(record, story, id, steps) {
    const { scene, said } = walk(story, steps);
    const choices = scene.choices.map((choice, index) => ({ choice, index })).filter(({ choice }) => allowed(record, choice));
    record.open = { id, story: story.id, steps, choices: choices.map(({ index }) => index), expiresAt: now() + OPEN_MS };
    return {
      ok: true,
      dealId: id,
      story,
      said,
      choices: choices.map(({ choice, index }) => ({ index, label: choice.label })),
      carried: carried(record),
      expiresAt: record.open.expiresAt,
    };
  }

  function deal(userId) {
    const record = read(userId);
    const time = now();
    if (time < record.nextAt) return { ok: false, reason: 'cooldown', retryAt: record.nextAt };

    const story = chooseStory(record);
    record.deals += 1;
    record.nextAt = time + COOLDOWN_MS;
    record.recent = [...record.recent.filter((id) => id !== story.id), story.id].slice(-gap);
    const dealt = lay(record, story, `${time.toString(36)}-${record.deals}`, []);
    store.set(userId, record);
    return dealt;
  }

  /** Closes an open story with nothing won or lost. */
  function expire(userId, dealId) {
    const record = read(userId);
    if (!record.open || record.open.id !== dealId) return { ok: false, reason: 'gone' };
    const story = byId.get(record.open.story);
    const at = story && walk(story, record.open.steps);
    record.open = null;
    store.set(userId, record);
    if (!at) return { ok: false, reason: 'gone' };
    return { ok: true, expired: true, story, said: at.said, text: at.scene.late || story.late, balance: economy.getBalance(userId), carried: carried(record) };
  }

  function rollOutcome(choice, first) {
    if (first && random() < WONDER_CHANCE) return { ...pick(wonders), wonder: true };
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
    const steps = open.steps || [];
    const at = story && walk(story, steps);
    const choice = at && open.choices.includes(index) ? at.scene.choices[index] : null;
    if (!choice) return { ok: false, reason: 'gone' };

    const outcome = rollOutcome(choice, !steps.length);
    if (outcome.next) {
      const further = lay(record, story, `${dealId.split('.')[0]}.${steps.length + 1}`, [...steps, [index, choice.outcomes.indexOf(outcome)]]);
      store.set(userId, record);
      return { ...further, next: true };
    }
    applyMarks(record, outcome);
    record.open = null;
    store.set(userId, record);
    let { amount } = outcome;
    // An alibi covers a loss worth covering and is not wasted on small change.
    const alibi = amount <= -ALIBI_FROM && (alley || getAlley()).use(userId, 'alibi');
    if (alibi) amount = 0;
    else if (amount < 0) amount = 0 - economy.charge(userId, -amount);
    else if (amount) economy.addBalance(userId, amount);
    const balance = economy.getBalance(userId);

    return {
      ok: true,
      expired: false,
      story,
      said: at.said,
      label: choice.label,
      text: outcome.text,
      wonder: Boolean(outcome.wonder),
      amount,
      intended: outcome.amount,
      alibi,
      balance,
      carried: carried(record),
    };
  }

  /** The ids of what this player has with them right now, for the other games to notice. */
  const carrying = (userId) => Object.keys(read(userId).marks);

  /** The same with words, and for how many more stories. Without a number it stays. */
  const bag = (userId) => Object.entries(read(userId).marks).filter(([id]) => marks[id])
    .map(([id, left]) => ({ id, label: marks[id].label, left: typeof left === 'number' ? left : null }));

  return { deal, choose, expire, readyAt, clearCooldown, carrying, bag };
}

/** Who a mark is in a heist: a raccoon with a plan is still a raccoon. @param {string} mark */
const helperOf = (mark) => (mark === 'plan' ? 'raccoon' : mark);

/** @type {ReturnType<typeof createCrime> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getCrime = () => (shared ||= createCrime());

module.exports = { createCrime, getCrime, helperOf, COOLDOWN_MS, OPEN_MS, WONDER_CHANCE };
