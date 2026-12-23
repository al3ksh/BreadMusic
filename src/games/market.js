// @ts-check
const crypto = require('node:crypto');
const { FileStore } = require('../state/fileStore');
const { flushPendingSaves } = require('../state/sqliteStore');
const defaultEconomy = require('./economy');

const HOUR = 60 * 60 * 1000;
const SHARE_LIMIT = 200;
const SELL_FEE = 0.02;
const HISTORY_HOURS = 72;
const NEWS_KEPT = 4;
const NEWS_CHANCE = 1 / 7;
// Longer gaps are skipped: nobody can tell, and the first command after them stays quick.
const MAX_CATCH_UP_HOURS = 24 * 400;
// Inside this distance from its usual price a company drifts nowhere at all. Past it a soft pull
// keeps years of prices sane. It has to stay weak, or "buy it cheap and wait" becomes a salary.
const FREE_BAND = 0.5;
const PULL = 0.002;
const HARD_RANGE = 4;

/**
 * sigma is the hourly noise, news the size of a headline's move. Every random part averages out to
 * zero, so no company is a better bet than another; they only feel different.
 * @typedef {{ id: string, name: string, blurb: string, par: number, sigma: number, news: number,
 *   newsWeight: number, rhythm?: number, crash?: { chance: number, drop: number } }} Company
 */

/** @type {Company[]} */
const COMPANIES = [
  { id: 'flour', name: 'Plain Flour Co.', blurb: 'Dull. Proudly, steadily dull.', par: 60, sigma: 0.0025, news: 0.02, newsWeight: 2 },
  { id: 'yeast', name: 'Wild Yeast Labs', blurb: 'Goes anywhere, fast. Wear a helmet.', par: 40, sigma: 0.011, news: 0.07, newsWeight: 3 },
  // A full swing is 1.8%, just under the selling fee, so the rhythm is real but pays no rent.
  { id: 'oven', name: 'Night Shift Ovens', blurb: 'Breathes daily: low at dawn, high at dusk.', par: 80, sigma: 0.0012, news: 0.025, newsWeight: 2, rhythm: 0.009 },
  { id: 'rise', name: 'Slow Rise Holdings', blurb: 'Creeps up for weeks. Then the souffle drops.', par: 70, sigma: 0.0018, news: 0.02, newsWeight: 2, crash: { chance: 1 / 500, drop: 0.22 } },
  { id: 'butter', name: 'Butter & Sons', blurb: 'Asleep until somebody says something.', par: 50, sigma: 0.0008, news: 0.07, newsWeight: 4 },
];

/** [mood, text]: 1 lifts the price, -1 drops it. */
const HEADLINES = {
  flour: [
    [1, 'Flour remains flour. Investors strangely moved.'],
    [1, 'Plain Flour reports a bag that did not split.'],
    [1, 'New slogan, "It is flour", tests extremely well.'],
    [1, 'Sieve upgrade finished on time. Nobody can believe it.'],
    [1, 'Annual meeting ends early. Shareholders delighted.'],
    [-1, 'Mouse found in warehouse, described as "very relaxed".'],
    [-1, 'Plain Flour tries a second flavour. It is also plain.'],
    [-1, 'Forklift driver sneezes. Visibility returns by Friday.'],
    [-1, 'Director admits he has been a gluten sceptic for years.'],
    [-1, 'Quarterly report turns out to be a shopping list.'],
  ],
  yeast: [
    [1, 'Yeast Labs grows a starter that answers to its name.'],
    [1, 'Something in vat four is doubling. Management calls it growth.'],
    [1, 'Intern accidentally invents a faster Tuesday.'],
    [1, 'Sourdough sample wins a small local argument.'],
    [1, 'Lab announces breakthrough, will say what once it stops moving.'],
    [-1, 'Vat four has escaped. Vat five is "considering it".'],
    [-1, 'Starter not fed over the weekend, files a complaint.'],
    [-1, 'Yeast Labs roof lifts gently, then less gently.'],
    [-1, 'Head scientist replaced by a slightly larger bubble.'],
    [-1, 'Safety inspector arrives, leaves covered in dough.'],
  ],
  oven: [
    [1, 'Night baker reports a perfect batch and no witnesses.'],
    [1, 'Ovens preheat on the first try. Staff suspicious.'],
    [1, 'Early queue outside Night Shift reaches three whole people.'],
    [1, 'Cinnamon smell escapes into the street. Sales follow.'],
    [-1, 'Timer ignored "just for a minute".'],
    [-1, 'Night shift discovers it is actually afternoon.'],
    [-1, 'Oven door squeaks, baker takes it personally.'],
    [-1, 'Someone opened the oven to check. Everything sank.'],
  ],
  rise: [
    [1, 'Slow Rise confirms dough is rising. Slowly.'],
    [1, 'Board approves a warm cupboard. Big if true.'],
    [1, 'Patience named employee of the month again.'],
    [1, 'Tea towel over the bowl credited with record quarter.'],
    [-1, 'Draught detected near the main bowl.'],
    [-1, 'Manager pokes the dough to see how it is doing.'],
    [-1, 'Five year plan revised to six year plan.'],
    [-1, 'Warm cupboard turns out to be a fridge.'],
  ],
  butter: [
    [1, 'Butter & Sons announces there is, in fact, a second son.'],
    [1, 'Study finds toast 100% better with butter. Butter funded it.'],
    [1, 'Churn repaired with a wooden spoon and optimism.'],
    [1, 'Butter spreads straight from the fridge. Scientists weep.'],
    [1, 'Cow gives a rare interview, broadly positive.'],
    [-1, 'Butter left on the radiator. Losses are spreading.'],
    [-1, 'Sons disagree about salt. Lawyers preheating.'],
    [-1, 'Margarine seen loitering outside head office.'],
    [-1, 'Toast lands butter side down during investor demo.'],
    [-1, 'Cow declines to comment, or to do anything else.'],
  ],
};

const byId = new Map(COMPANIES.map((company) => [company.id, company]));
const newsWeightTotal = COMPANIES.reduce((sum, company) => sum + company.newsWeight, 0);

/** Numbers in [0, 1) that depend only on the market's seed, the hour and the label. */
function draws(seed, hour, label) {
  const digest = crypto.createHash('sha256').update(`${seed}:${hour}:${label}`).digest();
  return Array.from({ length: 4 }, (_, index) => digest.readUInt32BE(index * 4) / 2 ** 32);
}

function walk(company, price, seed, hour) {
  const [a, b, c] = draws(seed, hour, company.id);
  const gauss = Math.sqrt(-2 * Math.log(1 - a)) * Math.cos(2 * Math.PI * b);
  let next = price * Math.exp(company.sigma * gauss - company.sigma ** 2 / 2);
  if (company.crash) {
    const { chance, drop } = company.crash;
    next *= c < chance ? 1 - drop : 1 + (drop * chance) / (1 - chance);
  }
  return next;
}

function keepSane(company, price) {
  const away = Math.log(price / company.par);
  const excess = Math.abs(away) - FREE_BAND;
  const pulled = excess > 0 ? price * Math.exp(-Math.sign(away) * PULL * excess) : price;
  return Math.min(company.par * HARD_RANGE, Math.max(company.par / HARD_RANGE, pulled));
}

function headlineFor(seed, hour) {
  const [chance, who, mood, which] = draws(seed, hour, 'news');
  if (chance >= NEWS_CHANCE) return null;
  let left = who * newsWeightTotal;
  const company = COMPANIES.find((entry) => (left -= entry.newsWeight) < 0) ?? COMPANIES[0];
  // Up and down are equally likely and equally big, whatever the list holds.
  const sign = mood < 0.5 ? 1 : -1;
  const pool = HEADLINES[company.id].filter(([tone]) => tone === sign);
  return { hour, id: company.id, text: String(pool[Math.floor(which * pool.length)][1]), move: sign * company.news };
}

/** The price on the board: the underlying one with the company's daily breathing on top. */
function quote(company, base, hour) {
  const wave = company.rhythm ? company.rhythm * Math.sin((2 * Math.PI * ((hour % 24) - 12)) / 24) : 0;
  return Math.round(base * (1 + wave) * 100) / 100;
}

/** Draws one hour: moves every underlying price in `base` and returns that hour's headline. */
function drawHour(base, seed, hour) {
  const news = headlineFor(seed, hour);
  for (const company of COMPANIES) {
    let price = walk(company, base[company.id] ?? company.par, seed, hour);
    if (news?.id === company.id) price *= 1 + news.move;
    base[company.id] = keepSane(company, price);
  }
  return news;
}

const buyCost = (price, shares) => Math.ceil(price * shares);
const sellValue = (price, shares) => Math.floor(price * shares * (1 - SELL_FEE));

const secureRandom = () => crypto.randomInt(2 ** 47) / 2 ** 47;

function createMarket({ store = new FileStore('market.json', {}), economy = defaultEconomy, now = Date.now, random = secureRandom } = {}) {
  const currentHour = () => Math.floor(now() / HOUR);

  function open() {
    const hour = currentHour() - HISTORY_HOURS;
    return { seed: Math.floor(random() * 2 ** 47), hour, base: {}, history: {}, news: [] };
  }

  /** Brings the market up to the present hour. An hour that was drawn once is never drawn again. */
  function advance() {
    const state = store.get('state') ?? open();
    const target = currentHour();
    if (state.hour >= target) return state;
    state.base ??= {};
    state.history ??= {};
    state.news ??= [];
    for (let hour = Math.max(state.hour + 1, target - MAX_CATCH_UP_HOURS); hour <= target; hour += 1) {
      const news = drawHour(state.base, state.seed, hour);
      for (const company of COMPANIES) {
        const past = (state.history[company.id] ??= []);
        past.push(quote(company, state.base[company.id], hour));
        if (past.length > HISTORY_HOURS) past.shift();
      }
      if (news) state.news = [news, ...state.news].slice(0, NEWS_KEPT);
    }
    state.hour = target;
    store.set('state', state);
    return state;
  }

  const priceOf = (state, id) => state.history[id].at(-1);

  function player(userId) {
    const record = store.get(`player:${userId}`) ?? {};
    return { holdings: { ...record.holdings }, realized: record.realized ?? 0 };
  }

  function view(userId) {
    const state = advance();
    const { holdings, realized } = player(userId);
    const companies = COMPANIES.map((company) => {
      const history = state.history[company.id];
      const price = history.at(-1);
      const before = history.at(-25) ?? history[0];
      const { shares = 0, cost = 0 } = holdings[company.id] ?? {};
      const value = sellValue(price, shares);
      return { id: company.id, name: company.name, blurb: company.blurb, price, change: price / before - 1, history: [...history], shares, cost, value, profit: value - cost };
    });
    return {
      companies,
      news: state.news.map((item) => ({ ...item, at: item.hour * HOUR, company: byId.get(item.id)?.name ?? item.id })),
      realized,
      paper: companies.reduce((sum, company) => sum + company.profit, 0),
      nextAt: (state.hour + 1) * HOUR,
    };
  }

  const validShares = (shares) => Number.isInteger(shares) && shares > 0 && shares <= SHARE_LIMIT;

  function save(userId, record) {
    store.set(`player:${userId}`, record);
    // Shares and BREAD live in two stores; write both now so a crash cannot keep just one side.
    flushPendingSaves();
  }

  function buy(userId, id, shares) {
    if (!byId.has(id)) return { ok: false, reason: 'company' };
    if (!validShares(shares)) return { ok: false, reason: 'amount' };
    const price = priceOf(advance(), id);
    const record = player(userId);
    const held = record.holdings[id] ?? { shares: 0, cost: 0 };
    if (held.shares + shares > SHARE_LIMIT) return { ok: false, reason: 'limit', room: SHARE_LIMIT - held.shares };
    const total = buyCost(price, shares);
    if (!economy.hasBalance(userId, total)) return { ok: false, reason: 'funds', total, balance: economy.getBalance(userId) };
    const balance = economy.removeBalance(userId, total);
    record.holdings[id] = { shares: held.shares + shares, cost: held.cost + total };
    save(userId, record);
    return { ok: true, company: byId.get(id).name, price, shares, total, held: held.shares + shares, balance };
  }

  /** Asking to sell more than you hold sells what you hold. */
  function sell(userId, id, wanted) {
    if (!byId.has(id)) return { ok: false, reason: 'company' };
    if (!validShares(wanted)) return { ok: false, reason: 'amount' };
    const price = priceOf(advance(), id);
    const record = player(userId);
    const held = record.holdings[id];
    if (!held?.shares) return { ok: false, reason: 'none' };
    const shares = Math.min(wanted, held.shares);
    const total = sellValue(price, shares);
    const basis = Math.round((held.cost * shares) / held.shares);
    const balance = economy.addBalance(userId, total);
    if (shares === held.shares) delete record.holdings[id];
    else record.holdings[id] = { shares: held.shares - shares, cost: held.cost - basis };
    record.realized += total - basis;
    save(userId, record);
    return { ok: true, company: byId.get(id).name, price, shares, total, profit: total - basis, held: held.shares - shares, balance };
  }

  return { advance, view, buy, sell };
}

let instance;
/** The bot's market, opened on first use. */
const getMarket = () => (instance ??= createMarket());

module.exports = {
  createMarket,
  getMarket,
  drawHour,
  quote,
  buyCost,
  sellValue,
  COMPANIES,
  HEADLINES,
  HOUR,
  SHARE_LIMIT,
  SELL_FEE,
};
