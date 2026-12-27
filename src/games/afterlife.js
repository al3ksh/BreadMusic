// @ts-check
// Rules of /afterlife: seven people at the desk, six of them with one right lift, sorted by rules that are the same
// for everybody and change once a day. Nothing here has a timer: a shift stays open until it is finished.
const { FileStore } = require('../state/fileStore');
const { secureRandom } = require('../utils/secureRandom');
const defaultEconomy = require('./economy');
const { getWork } = require('./work');
const { DOWN, UP, OTHER, RULES } = require('./afterlifeRules');
const {
  FIRST, LAST, JOBS, DEATHS, GOOD, BAD, POCKETS, NERVOUS, SAYS, BRIBES, RIGHT, WRONG, SPECIALS, SHARED, LETTERS, REPORTS, INSPECTION,
} = require('./afterlifeStories');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** There is a lot to read in a shift, so there is one a day. A day begins at midnight in Warsaw, in winter time. */
const WINDOW_MS = DAY;
const WINDOW_OFFSET = HOUR;
const VERDICTS = /** @type {const} */ (['up', 'down', 'back']);
const SOULS = 6;
const LOOKS = 3;
/** For turning up, for every right one, and on top for getting everybody right. Stamping blindly should not be a salary. */
const PAY = { base: 100, each: 200, perfect: 200 };
/** This many right ones are a good shift, which gives back one energy at the bakery. */
const GOOD_SHIFT = 4;
const BRIBE = { chance: 0.45, min: 200, max: 400, caught: 0.3, fine: 2 };
const LATE_CHANCE = 0.75;
const SPECIAL_CHANCE = 0.15;
const NEAR_CHANCE = 0.55;
/** A line comes back only after this share of its list has been used on somebody. */
const REMEMBERED = 0.6;
const VOTES_KEPT = 3;
/** What the rules of this many days ahead are about stays out of ordinary files, so it is still new when they come. */
const SAVED = 4;
const BREADS = ['toast', 'butter', 'rye', 'bagel', 'croissant', 'mouldy', 'pretzel', 'french', 'cinnamon', 'donut', 'pizza'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NO_SUCH_DAY = ['30 Feb', '31 Feb', '31 Apr', '31 Jun', '31 Sep', '31 Nov'];

/** @typedef {typeof VERDICTS[number]} Verdict */
/** @typedef {import('./afterlifeRules').Rule} Rule */

const everyRuleFact = (slot) => RULES.flatMap(({ hits, near }) => [...hits, ...near]).filter((fact) => fact.slot === slot);
/** Everything a file can be made of. What a rule is about is an ordinary fact while that rule is not in force. */
/** @type {Record<string, any[]>} */
const POOLS = {
  job: [...JOBS, ...everyRuleFact('job')],
  death: [...DEATHS, ...everyRuleFact('death')],
  good: [...GOOD, ...everyRuleFact('good')],
  bad: [...BAD, ...everyRuleFact('bad')],
  pocket: [...POCKETS, ...everyRuleFact('pocket')],
  claim: everyRuleFact('claim'),
  first: FIRST,
  last: LAST,
  nervous: NERVOUS,
  says: SAYS,
  bribe: BRIBES,
  special: SPECIALS,
  up: RIGHT.up,
  down: RIGHT.down,
  back: RIGHT.back,
  wrong: WRONG,
  perfect: REPORTS.perfect,
  fine: REPORTS.good,
  poor: REPORTS.poor,
  caught: INSPECTION.caught,
  safe: INSPECTION.safe,
  ...Object.fromEntries(Object.entries(LETTERS).map(([kind, letters]) => [`letter_${kind}`, letters])),
};

const windowAt = (time) => Math.floor((time + WINDOW_OFFSET) / WINDOW_MS);
const windowStart = (window) => window * WINDOW_MS - WINDOW_OFFSET;
const payFor = (right) => PAY.base + PAY.each * right + (right === SOULS ? PAY.perfect : 0);
const inTurn = (list, turn) => list[((turn % list.length) + list.length) % list.length];

/**
 * The three rules of a day, the strongest first. The lists have 17, 11 and 13 rules, so the same three
 * come back together after 2431 days, which is more than six years.
 * @param {number} window
 * @returns {Rule[]}
 */
function rulesAt(window) {
  const [down, up, other] = [DOWN, UP, OTHER].map((list) => inTurn(list, window));
  const order = window % 2 ? [down, up] : [up, down];
  // A rule about counting belongs to the count at the bottom of the list.
  return other.count ? [...order, other] : [...order.slice(0, window % 3), other, ...order.slice(window % 3)];
}

const ruleOf = (id) => RULES.find((rule) => rule.id === id);
const fallsUnder = (fact, rule) => fact.tag === rule.id || fact.also === rule.id;
const factsOf = (soul) => [soul.job, soul.death, ...soul.good, ...soul.bad, soul.pocket].filter(Boolean);

/** What the deeds on one side come to under these rules. */
const total = (deeds, slot, rules) => deeds.reduce((sum, deed) => {
  const rule = rules.find(({ count }) => count?.slot === slot);
  return sum + deed.points * (rule && fallsUnder(deed, rule) ? rule.count.share : 1);
}, 0);

/**
 * Where somebody belongs, and which line of the list says so: 0 is the date, the rules follow, and the last is the count.
 * @param {any} soul
 * @param {Rule[]} rules
 * @returns {{ answer: Verdict, line: number }}
 */
function judge(soul, rules) {
  if (soul.late) return { answer: 'back', line: 0 };
  const at = rules.findIndex((rule) => rule.to && (factsOf(soul).some((fact) => fallsUnder(fact, rule)) || soul.tags?.includes(rule.id)));
  if (at >= 0) return { answer: /** @type {Verdict} */ (rules[at].to), line: at + 1 };
  return { answer: total(soul.good, 'good', rules) > total(soul.bad, 'bad', rules) ? 'up' : 'down', line: rules.length + 1 };
}

const dateOf = (time) => {
  const date = new Date(time);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
};

/**
 * @param {{ store?: any, economy?: any, work?: any, now?: () => number, random?: () => number }} [options]
 */
function createAfterlife({ store = new FileStore('afterlife.json', {}), economy = defaultEconomy, work, now = Date.now, random = secureRandom } = {}) {
  const below = (count) => Math.min(count - 1, Math.floor(random() * count));
  const pick = (list) => list[below(list.length)];
  function shuffle(list) {
    const mixed = [...list];
    for (let i = mixed.length - 1; i > 0; i -= 1) {
      const j = below(i + 1);
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    return mixed;
  }

  function read(userId) {
    const record = store.get(userId) || {};
    return { window: record.window || 0, shifts: record.shifts || 0, good: record.good || 0, seen: { ...record.seen }, letter: record.letter || null, open: record.open || null, voted: record.voted || null };
  }

  /** One nobody has shown this person lately. When all of them have been, the one that was longest ago. */
  function fresh(seen, pool, allowed = (/** @type {any} */ _fact) => true) {
    const known = seen[pool] || [];
    const possible = POOLS[pool].map((_, index) => index).filter((index) => allowed(POOLS[pool][index]));
    const unseen = possible.filter((index) => !known.includes(index));
    if (unseen.length) return pick(unseen);
    return possible.sort((one, two) => known.indexOf(one) - known.indexOf(two))[0] ?? -1;
  }

  function remember(seen, pool, index) {
    if (index < 0) return;
    const limit = Math.floor(POOLS[pool].length * REMEMBERED);
    seen[pool] = [...(seen[pool] || []).filter((one) => one !== index), index].slice(-limit);
  }

  function draw(seen, pool, allowed) {
    const index = fresh(seen, pool, allowed);
    remember(seen, pool, index);
    return POOLS[pool][index];
  }

  /**
   * One try at a file. `plant` are the rules it has to fall under, and `hidden` allows the proof to be in a pocket.
   * @param {Record<string, number[]>} seen
   * @param {Rule[]} rules
   * @param {Set<any>} taken what is already in another file of the same shift, or is wanted in the next ones
   * @param {{ plant?: Rule[], hidden?: boolean, late?: boolean }} plan
   */
  function compose(seen, rules, taken, { plant = [], hidden = true, late = false }) {
    /** @type {[string, number][]} */
    const used = [];
    /** @type {any} */
    const soul = { job: null, death: null, good: [], bad: [], pocket: null, claim: false, late };
    const room = ({ slot }) => (slot === 'good' || slot === 'bad' ? soul[slot].length < 2 : slot === 'pocket' || slot === 'claim' ? hidden && !soul.pocket : !soul[slot]);
    const put = (pool, index) => {
      const fact = POOLS[pool][index];
      if (!fact) return;
      used.push([pool, index]);
      if (pool === 'good' || pool === 'bad') soul[pool].push(fact);
      else if (pool === 'claim') Object.assign(soul, { pocket: fact, claim: true });
      else soul[pool] = fact;
    };
    /** Any of these facts that fits, with the ones not seen lately first. */
    const plantOne = (facts) => {
      const fits = shuffle(facts.filter((fact) => room(fact) && !taken.has(fact)));
      const age = (one) => (seen[one.slot] || []).indexOf(POOLS[one.slot].indexOf(one));
      const [fact] = fits.sort((one, two) => age(one) - age(two));
      if (fact) put(fact.slot, POOLS[fact.slot].indexOf(fact));
    };
    for (const rule of plant) plantOne(rule.hits);
    // Now and then something that only looks like a rule. In a pocket it would cost a look and prove nothing.
    if (random() < NEAR_CHANCE) plantOne(pick(rules).near.filter(({ slot }) => slot !== 'pocket' && slot !== 'claim'));
    const harmless = (fact) => !taken.has(fact) && !rules.some((rule) => fallsUnder(fact, rule));
    for (const pool of ['job', 'death']) if (!soul[pool]) put(pool, fresh(seen, pool, harmless));
    for (const pool of ['good', 'bad']) while (soul[pool].length < 2) put(pool, fresh(seen, pool, (fact) => harmless(fact) && !soul[pool].includes(fact)));
    // The proof should not always be the first thing on the list.
    for (const side of ['good', 'bad']) soul[side] = shuffle(soul[side]);
    return { soul, used };
  }

  /** Whether a file asks exactly what it was made to ask. */
  function works(soul, rules, { plant = [], late = false }) {
    if ([rules, []].some((list) => total(soul.good, 'good', list) === total(soul.bad, 'bad', list))) return false;
    const { answer, line } = judge(soul, rules);
    if (late) return line === 0;
    if (!plant.length) return line === rules.length + 1;
    if (plant.length > 1) return plant.every((rule) => factsOf(soul).some((fact) => fallsUnder(fact, rule))) && line === 1 + Math.min(...plant.map((rule) => rules.indexOf(rule)));
    const without = judge(soul, rules.filter((rule) => rule !== plant[0]));
    return answer !== without.answer && (Boolean(plant[0].count) || line === 1 + rules.indexOf(plant[0]));
  }

  function makeSoul(seen, rules, taken, plan) {
    let made = compose(seen, rules, taken, plan);
    for (let tries = 0; tries < 400 && !works(made.soul, rules, plan); tries += 1) made = compose(seen, rules, taken, plan);
    for (const [pool, index] of made.used) {
      remember(seen, pool, index);
      taken.add(POOLS[pool][index]);
    }
    return made.soul;
  }

  /** A date that has not come yet, or that never will. */
  function mistakenDate(time) {
    const year = new Date(time).getUTCFullYear();
    if (random() < 0.35) return `${pick(NO_SUCH_DAY)} ${year}`;
    if (random() < 0.4) return `${dateOf(time).replace(/\d+$/, '')}${year + 11 + below(40)}`;
    return dateOf(time + (1 + below(4)) * DAY);
  }

  function special(seen, time) {
    const { id, died, good, bad, how, text, job, worn, name, pocket, had, says, tags } = draw(seen, 'special');
    const year = new Date(time).getUTCFullYear();
    const deeds = (list) => list.map(([points, words]) => ({ points, text: words }));
    return {
      special: id, name, says, tags, late: Boolean(died),
      died: !died ? dateOf(time - below(4) * DAY) : died === 'later' ? `${dateOf(time).replace(/\d+$/, '')}${year + 45}` : `${died} ${year}`,
      job: { text: job, worn }, death: { how, text }, good: deeds(good), bad: deeds(bad), pocket: { had, text: pocket },
    };
  }

  /** Six files that between them need every rule in force, and the one that needs none. */
  function deal(seen, rules, window) {
    const time = now() + WINDOW_OFFSET;
    const ahead = Array.from({ length: SAVED }, (_, index) => rulesAt(window + 1 + index)).flat().filter((rule) => !rules.includes(rule));
    const taken = new Set(ahead.flatMap(({ hits }) => hits.filter((fact) => !rules.some((rule) => fallsUnder(fact, rule)))));
    const souls = rules.map((rule) => makeSoul(seen, rules, taken, { plant: [rule] }));
    // Two rules at once, to find out who reads the list from the top. Both have to be there to read without a look.
    const plain = shuffle(rules.filter((rule) => rule.to && rule.hits.some((fact) => fact.slot !== 'pocket' && fact.slot !== 'claim' && !taken.has(fact))));
    const other = plain.find((rule) => rule.to !== plain[0].to);
    souls.push(makeSoul(seen, rules, taken, other ? { plant: [plain[0], other], hidden: false } : {}));
    souls.push(makeSoul(seen, rules, taken, { late: random() < LATE_CHANCE }));
    souls.push(random() < SPECIAL_CHANCE ? special(seen, time) : makeSoul(seen, rules, taken, {}));

    // As many people behave oddly as there are looks, so a careful clerk never has to guess.
    const harmless = (fact) => !taken.has(fact) && !rules.some((rule) => fallsUnder(fact, rule));
    const odd = souls.filter((soul) => soul.pocket && !soul.special);
    const calm = shuffle(souls.filter((soul) => !soul.pocket));
    for (const soul of calm.splice(0, LOOKS - odd.length)) {
      soul.claim = random() < 0.5;
      soul.pocket = draw(seen, soul.claim ? 'claim' : 'pocket', harmless);
      odd.push(soul);
    }
    for (const soul of odd) soul.says = soul.claim ? soul.pocket.says : draw(seen, 'nervous');
    for (const soul of calm) {
      soul.pocket = draw(seen, 'pocket', harmless);
      soul.says = draw(seen, 'says');
    }
    // Only somebody who needs it would pay for it.
    const rich = calm.find((soul) => judge(soul, rules).answer !== 'up');
    if (rich && random() < BRIBE.chance) Object.assign(rich, { says: draw(seen, 'bribe'), bribe: BRIBE.min + 10 * below((BRIBE.max - BRIBE.min) / 10 + 1) });

    const breads = shuffle(BREADS);
    const files = shuffle(souls).map((soul, index) => ({
      name: soul.name || [draw(seen, 'first'), draw(seen, 'last')],
      job: soul.job.text,
      worn: soul.job.worn || '',
      bread: breads[index],
      died: soul.died || (soul.late ? mistakenDate(time) : dateOf(time - below(4) * DAY)),
      how: soul.death.how,
      story: soul.death.text,
      good: soul.good.map(({ points, text }) => ({ points, text })),
      bad: soul.bad.map(({ points, text }) => ({ points, text })),
      had: soul.bribe ? 'envelope' : soul.pocket.had,
      pocket: soul.pocket.text,
      says: soul.says,
      ...(soul.bribe && { bribe: soul.bribe }),
      ...judge(soul, rules),
    }));
    const { text, ...shared } = inTurn(SHARED, window);
    files.splice(2 + below(4), 0, /** @type {any} */ ({ ...shared, story: text, shared: true, bread: breads[SOULS], died: dateOf(time - DAY) }));
    return files;
  }

  /** Everybody's answers to the one nobody can get wrong. Null when nobody has met them. */
  function pollOf(window) {
    const votes = store.get(`day:${window}`);
    const all = votes ? votes.up + votes.down + votes.back : 0;
    return all ? { name: inTurn(SHARED, window).name, all, votes } : null;
  }

  const view = ({ open }) => ({
    id: open.id, at: open.at, soul: open.souls[open.at] || null, count: open.souls.length, rules: open.rules.map(ruleOf).filter(Boolean),
    looks: open.looks, looked: open.looked, stamped: open.stamped, letter: open.letter, today: open.today, serving: open.serving + open.at,
    // A shift left open since the list changed every three hours counted its windows differently.
    changesAt: windowStart(Math.min(open.window, windowAt(now())) + 1), yesterday: open.at < 0 ? pollOf(open.window - 1) : null,
  });

  /** Opens the desk, or the shift that was left in the middle. @param {string} userId */
  function start(userId) {
    const record = read(userId);
    if (record.open) return { ok: true, resumed: true, view: view(record) };
    const window = windowAt(now());
    if (record.window === window) return { ok: false, reason: 'closed', nextAt: windowStart(window + 1), poll: pollOf(window) };
    const rules = rulesAt(window);
    record.window = window;
    record.shifts += 1;
    record.open = {
      id: `${window.toString(36)}-${record.shifts}`, window, rules: rules.map(({ id }) => id), today: dateOf(now() + WINDOW_OFFSET), serving: 4_000_000 + below(900_000),
      souls: deal(record.seen, rules, window), at: -1, looks: LOOKS, looked: false, stamped: null, right: 0, bribes: 0, wrong: [], letter: record.letter,
    };
    record.letter = null;
    store.set(userId, record);
    return { ok: true, view: view(record) };
  }

  /** One vote each: somebody who meets the same person twice in a day has changed their mind. */
  function vote(record, verdict) {
    const { window } = record.open;
    const key = `day:${window}`;
    if (!store.get(key)) {
      const today = windowAt(now());
      // Counts of long ago, and the ones from when the list changed every three hours.
      const old = [...store.entries()].map(([name]) => name).filter((name) => name.startsWith('window:') || (name.startsWith('day:') && Math.abs(Number(name.slice(4)) - today) > VOTES_KEPT));
      for (const name of old) store.delete(name);
    }
    const votes = { up: 0, down: 0, back: 0, ...store.get(key) };
    if (record.voted?.window === window && votes[record.voted.verdict] > 0) votes[record.voted.verdict] -= 1;
    votes[verdict] += 1;
    record.voted = { window, verdict };
    store.set(key, votes);
    return { all: votes.up + votes.down + votes.back, votes };
  }

  // One synchronous stretch from the last stamp to the payment, so two presses cannot both be paid.
  function finish(userId, record) {
    const { open } = record;
    const seen = record.seen;
    const good = open.right >= GOOD_SHIFT;
    const pay = payFor(open.right);
    const caught = open.bribes > 0 && random() < BRIBE.caught;
    const wrong = open.wrong.length ? pick(open.wrong) : null;
    const letter = wrong && { name: wrong.name, text: draw(seen, `letter_${wrong.kind}`) };
    const report = draw(seen, open.right === SOULS ? 'perfect' : good ? 'fine' : 'poor');
    const inspection = open.bribes ? draw(seen, caught ? 'caught' : 'safe') : '';
    const last = view(record);
    record.open = null;
    record.letter = letter;
    if (good) record.good += 1;
    store.set(userId, record);
    economy.addBalance(userId, pay + open.bribes);
    const fine = caught ? economy.charge(userId, open.bribes * BRIBE.fine) : 0;
    return {
      ok: true, done: true, view: last, right: open.right, pay, bribes: open.bribes, fine, report, inspection,
      rested: good && (work || getWork()).refresh(userId), balance: economy.getBalance(userId),
      // Null when the rules have changed in the meantime, and the desk is open again.
      nextAt: record.window === windowAt(now()) ? windowStart(record.window + 1) : null,
    };
  }

  function stamp(userId, record, verdict, taken = 0) {
    const { open } = record;
    const soul = open.souls[open.at];
    if (soul.shared) open.stamped = { verdict, ...vote(record, verdict) };
    else {
      const right = verdict === soul.answer;
      if (right) open.right += 1;
      else open.wrong.push({ name: soul.name.filter(Boolean).join(' '), kind: `${verdict}_${soul.answer}` });
      open.stamped = { verdict, right, taken, text: draw(record.seen, right ? verdict : 'wrong') };
      open.bribes += taken;
    }
    if (open.at === open.souls.length - 1) return finish(userId, record);
    store.set(userId, record);
    return { ok: true, done: false, view: view(record) };
  }

  /**
   * @param {string} userId
   * @param {string} shiftId
   * @param {string} action one of the verdicts, `next`, `look` or `take`
   * @param {number} at the place in the line the button was shown for, so a double press does nothing
   */
  function act(userId, shiftId, action, at) {
    const record = read(userId);
    const { open } = record;
    if (!open || open.id !== shiftId) return { ok: false, reason: 'gone' };
    if (open.at !== at) return { ok: false, reason: 'ignored' };
    const soul = open.souls[at];
    if (action === 'next') {
      if (soul && !open.stamped) return { ok: false, reason: 'ignored' };
      Object.assign(open, { at: at + 1, looked: false, stamped: null });
    } else {
      if (!soul || open.stamped) return { ok: false, reason: 'ignored' };
      if (VERDICTS.includes(/** @type {any} */ (action))) return stamp(userId, record, action);
      if (action === 'take' && soul.bribe) return stamp(userId, record, 'up', soul.bribe);
      if (action !== 'look' || soul.shared || open.looked || !open.looks) return { ok: false, reason: 'ignored' };
      open.looks -= 1;
      open.looked = true;
    }
    store.set(userId, record);
    return { ok: true, done: false, view: view(record) };
  }

  /** The desk opens again at once, with the same rules and new people. */
  function clearCooldown(userId) {
    const record = read(userId);
    if (record.window) store.set(userId, { ...record, window: 0 });
  }

  /** Whether today's shift is still to do, half done or done, and when the next one starts. */
  function status(userId) {
    const { window: worked, open } = read(userId);
    const window = windowAt(now());
    return { open: Boolean(open), done: !open && worked === window, nextAt: windowStart(window + 1) };
  }

  return { start, act, status, clearCooldown };
}

/** @type {ReturnType<typeof createAfterlife> | undefined} */
let shared;
// Made on first use, so tests that build their own never open the bot's database.
const getAfterlife = () => (shared ||= createAfterlife());

module.exports = { createAfterlife, getAfterlife, judge, rulesAt, windowAt, windowStart, POOLS, SOULS, LOOKS, PAY, payFor, GOOD_SHIFT, BRIBE, WINDOW_MS };
