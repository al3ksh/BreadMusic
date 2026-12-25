const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-market-'));
process.chdir(tempDir);
const market = require('../src/games/market');
const { createMarketCommands } = require('../src/commands/domains/market');
const { buildMarketSvg, renderMarketImage } = require('../src/games/marketRenderer');
const { newcomerAt, opensAt, weekOf, ENDINGS, LIFE, WEEK, NEWCOMERS, START_PRICE, TEXTS } = require('../src/games/marketNewcomers');
const { emsOf } = require('../src/games/plotRenderer');
const { NEWCOMER_NAME } = require('../src/games/marketRenderer');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const { createMarket, drawHour, quote, buyCost, sellValue, COMPANIES, DISASTERS, HEADLINES, HOUR, SOUFFLE, SHARE_LIMIT } = market;
const START = Date.parse('2026-06-10T12:30:00Z');
const SEED = 'a very quiet seed';

function memoryStore() {
  const data = new Map();
  return { get: (key) => data.get(key), set: (key, value) => data.set(key, value), delete: (key) => data.delete(key) };
}

function wallet(balance = 100_000) {
  const balances = new Map();
  const getBalance = (id) => balances.get(id) ?? balance;
  const addBalance = (id, amount) => {
    balances.set(id, Math.max(0, getBalance(id) + amount));
    return getBalance(id);
  };
  return { getBalance, addBalance, removeBalance: (id, amount) => addBalance(id, -amount), hasBalance: (id, amount) => getBalance(id) >= amount };
}

function setup({ balance } = {}) {
  const clock = { time: START };
  const store = memoryStore();
  const economy = wallet(balance);
  const exchange = createMarket({ store, economy, now: () => clock.time, secret: () => SEED });
  return { clock, store, economy, exchange };
}

const prices = (exchange) => exchange.view('u').companies.map((company) => company.price);

test('prices move once an hour and are the same for everyone', () => {
  const { clock, exchange } = setup();
  const first = exchange.view('a').companies.map((company) => company.price);
  clock.time += 20 * 60 * 1000;
  assert.deepEqual(prices(exchange), first);
  clock.time += HOUR;
  assert.notDeepEqual(prices(exchange), first);
});

test('missed hours come out as if the bot had never stopped, and no hour is drawn twice', () => {
  const steady = setup();
  const sleeper = setup();
  steady.exchange.view('a');
  sleeper.exchange.view('a');
  for (let hour = 0; hour < 50; hour += 1) {
    steady.clock.time += HOUR;
    steady.exchange.advance();
  }
  sleeper.clock.time += 50 * HOUR;
  assert.deepEqual(sleeper.exchange.view('a'), steady.exchange.view('a'));

  const now = prices(sleeper.exchange);
  sleeper.clock.time -= 5 * HOUR;
  assert.deepEqual(prices(sleeper.exchange), now, 'a clock set back redraws nothing');
  sleeper.clock.time += 5 * HOUR;
  assert.deepEqual(prices(sleeper.exchange), now);
});

test('a restart keeps the market where it was', () => {
  const { store, economy, exchange, clock } = setup();
  const before = prices(exchange);
  const restarted = createMarket({ store, economy, now: () => clock.time, secret: () => 'another' });
  assert.deepEqual(prices(restarted), before);
});

test('buying and selling at once always loses', () => {
  for (const price of [10, 10.01, 39.99, 62.37, 200]) {
    for (let shares = 1; shares <= SHARE_LIMIT; shares += 1) {
      assert.ok(sellValue(price, shares) < buyCost(price, shares), `${shares} at ${price}`);
      assert.ok(Number.isInteger(buyCost(price, shares)) && Number.isInteger(sellValue(price, shares)));
    }
  }
  const { economy, exchange } = setup();
  for (const { id } of COMPANIES) {
    exchange.buy('a', id, 7);
    exchange.sell('a', id, 7);
  }
  assert.ok(economy.getBalance('a') < 100_000);
});

test('trades move BREAD and shares together and track the result', () => {
  const { economy, exchange } = setup();
  const bought = exchange.buy('a', 'flour', 10);
  assert.equal(economy.getBalance('a'), 100_000 - bought.total);
  const sold = exchange.sell('a', 'flour', 4);
  assert.equal(sold.held, 6);
  assert.equal(economy.getBalance('a'), 100_000 - bought.total + sold.total);
  const rest = exchange.sell('a', 'flour', SHARE_LIMIT);
  assert.equal(rest.shares, 6, 'asking for more sells what is there');
  const board = exchange.view('a');
  assert.equal(board.realized, sold.total + rest.total - bought.total);
  assert.equal(board.realized, economy.getBalance('a') - 100_000);
  assert.deepEqual(exchange.sell('a', 'flour', 1), { ok: false, reason: 'none' });
});

test('the share limit and an empty pocket stop a purchase without charging', () => {
  const rich = setup();
  assert.equal(rich.exchange.buy('a', 'yeast', SHARE_LIMIT).ok, true);
  const balance = rich.economy.getBalance('a');
  assert.deepEqual(rich.exchange.buy('a', 'yeast', 1), { ok: false, reason: 'limit', room: 0 });
  assert.equal(rich.economy.getBalance('a'), balance);
  for (const bad of [0, -1, 1.5, SHARE_LIMIT + 1]) assert.equal(rich.exchange.buy('a', 'flour', bad).reason, 'amount');
  assert.equal(rich.exchange.buy('a', 'nothing', 1).reason, 'company');

  const poor = setup({ balance: 5 });
  assert.equal(poor.exchange.buy('a', 'flour', 1).reason, 'funds');
  assert.equal(poor.economy.getBalance('a'), 5);
});

const weekOfEnding = (id) => {
  for (let week = 2950; ; week += 1) if (newcomerAt(SEED, opensAt(week) + LIFE).ending === id) return week;
};

test('a newcomer pays out exactly once, by its ending, however late anybody looks', () => {
  for (const { id, times } of ENDINGS) {
    for (const late of [0, 5, 3 * WEEK]) {
      const { clock, store, economy, exchange } = setup();
      const opens = opensAt(weekOfEnding(id));
      clock.time = opens * HOUR;
      assert.equal(exchange.buy('a', 'new', 10).total, 10 * START_PRICE);
      assert.deepEqual(exchange.settle('a'), [], 'nothing before the end');
      clock.time = (opens + LIFE + late) * HOUR;
      const restarted = createMarket({ store, economy, now: () => clock.time });
      const [paid] = restarted.settle('a');
      const total = sellValue(START_PRICE * times, 10);
      assert.deepEqual([paid.ending, paid.shares, paid.total, paid.profit], [id, 10, total, total - 100]);
      assert.deepEqual(restarted.settle('a'), []);
      assert.equal(economy.getBalance('a'), 100_000 - 100 + total);
      assert.equal(restarted.view('a').realized, total - 100);
    }
  }
});

test('a market with a short old seed gets a long one, and the running newcomer still ends the way it was going to', () => {
  const OLD = 1234567;
  const { clock, store, economy } = setup();
  const week = weekOf(Math.floor(START / HOUR));
  clock.time = opensAt(week) * HOUR;
  store.set('state', { seed: OLD, hour: opensAt(week) - 1, base: {}, history: {}, news: [] });
  const exchange = createMarket({ store, economy, now: () => clock.time, secret: () => SEED });
  const running = newcomerAt(OLD, opensAt(week));
  assert.equal(exchange.view('a').newcomer.name, running.name);
  assert.equal(store.get('state').seed, SEED);
  exchange.buy('a', 'new', 10);

  clock.time = (opensAt(week) + LIFE) * HOUR;
  const { ending } = newcomerAt(OLD, opensAt(week) + LIFE);
  const [paid] = exchange.settle('a');
  assert.deepEqual([paid.name, paid.ending], [running.name, ending]);

  clock.time = opensAt(week + 1) * HOUR;
  assert.equal(exchange.view('a').newcomer.name, newcomerAt(SEED, opensAt(week + 1)).name);
  assert.equal(createMarket({ store: memoryStore(), economy }).view('a').companies.length, COMPANIES.length + 1);
});

test('nobody trades a newcomer between its end and the next opening', () => {
  const { clock, exchange } = setup();
  const opens = opensAt(weekOfEnding('moon'));
  clock.time = (opens + LIFE) * HOUR;
  for (const act of ['buy', 'sell']) assert.equal(exchange[act]('a', 'new', 1).reason, 'closed');
  assert.equal(exchange.buy('a', 'new', 1).nextAt, (opens + WEEK) * HOUR);
  clock.time = (opens + WEEK) * HOUR;
  assert.equal(exchange.buy('a', 'new', 1).ok, true);
});

test('the four endings are fair, and so is the price on the way', () => {
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum(ENDINGS.map(({ chance }) => chance)) - 1) < 1e-9);
  assert.ok(Math.abs(sum(ENDINGS.map(({ chance, times }) => chance * times)) - 1) < 1e-9);
  const halfway = [];
  for (let seed = 1; seed <= 3000; seed += 1) {
    const { price, ending } = newcomerAt(seed, opensAt(2900) + LIFE / 2);
    assert.equal(ending, null);
    assert.ok(price > 0 && price < START_PRICE * 10);
    halfway.push(price);
  }
  const mean = sum(halfway) / halfway.length;
  assert.ok(Math.abs(mean - START_PRICE) < 1, `mean ${mean}`);
});

test('every newcomer gets a week before any of them comes back', () => {
  const names = NEWCOMERS.map((_, index) => newcomerAt(7, opensAt(2900 + index)).name);
  assert.equal(new Set(names).size, NEWCOMERS.length);
});

test('a black day halves one company, leads the news and reaches the town paper', () => {
  // One disaster in about two months, so look for the next one hour by hour.
  const { clock, exchange } = setup();
  let board = exchange.view('a');
  for (let day = 0; !board.blackAt && day < 2000; day += 1) {
    clock.time += 12 * HOUR;
    board = exchange.view('a');
  }
  const [event] = board.news.filter((item) => item.black);
  assert.ok(event.move <= -0.5 && event.move >= -0.6);
  assert.equal(board.blackAt, event.at);
  const { history } = board.companies.find((company) => company.id === event.id);
  const index = history.length - 1 - (Math.floor(clock.time / HOUR) - event.hour);
  assert.ok(history[index] / history[index - 1] < 0.55);
  assert.ok(exchange.bulletins().includes(event.text));
  clock.time += 24 * HOUR;
  assert.ok(!exchange.bulletins().includes(event.text), 'old news after a day');
});

test('newcomers and disasters fit on the board', () => {
  for (const { name, blurb } of NEWCOMERS) {
    assert.ok(emsOf(name) <= NEWCOMER_NAME, name);
    assert.ok(emsOf(blurb) <= 26, blurb);
  }
  const longest = NEWCOMERS.map(({ name }) => name).sort((a, b) => b.length - a.length)[0];
  const all = [
    ...NEWCOMERS.flatMap(({ moon, bust }) => [moon, bust]),
    ...Object.values(TEXTS).flat().map((text) => text.replace('{name}', longest)),
    ...Object.values(DISASTERS).flat(), ...SOUFFLE,
  ];
  assert.equal(new Set(all).size, all.length);
  for (const text of all) assert.ok(text.length <= 90 && !text.includes('\u2014'), text);
});

test('there are plenty of headlines, short and without long dashes', () => {
  const all = Object.values(HEADLINES).flat();
  assert.ok(all.length >= 40);
  assert.equal(new Set(all.map(([, text]) => text)).size, all.length);
  for (const [, text] of all) assert.ok(text.length <= 90 && !String(text).includes('\u2014'), String(text));
});

// One simulated year per seed, holding the share limit whenever the rule says so.
function yearly(seed, rule) {
  const base = {};
  const past = {};
  const held = {};
  let cash = 0;
  const hours = 24 * 365;
  for (let hour = 500_000; hour < 500_000 + hours; hour += 1) {
    drawHour(base, seed, hour);
    for (const company of COMPANIES) {
      const price = quote(company, base[company.id], hour);
      const list = (past[company.id] ??= []);
      list.push(price);
      if (list.length > 72) list.shift();
      assert.ok(price >= company.par / 4.1 && price <= company.par * 4.1, `${company.id} at ${price}`);
      const act = rule(company, price, list.reduce((a, b) => a + b, 0) / list.length, hour);
      if (act === true && !held[company.id]) {
        cash -= buyCost(price, SHARE_LIMIT);
        held[company.id] = SHARE_LIMIT;
      } else if (act === false && held[company.id]) {
        cash += sellValue(price, SHARE_LIMIT);
        held[company.id] = 0;
      }
    }
  }
  for (const company of COMPANIES) cash += sellValue(quote(company, base[company.id], 500_000 + hours - 1), held[company.id] ?? 0);
  return cash / 365;
}

test('no simple strategy beats 100 BREAD a day at the share limit', () => {
  const rules = {
    hold: () => true,
    steady: (company) => (company.id === 'flour' ? true : null),
    dipAndRally: (company, price, average) => (price < average * 0.95 ? true : price > average * 1.05 ? false : null),
    usualPrice: (company, price) => (price < company.par * 0.75 ? true : price > company.par ? false : null),
    bargain: (company, price, average) => (price < average * 0.6 ? true : price > average * 1.05 ? false : null),
    rhythm: (company, price, average, hour) => (company.id !== 'oven' ? null : hour % 24 === 6 ? true : hour % 24 === 18 ? false : null),
  };
  for (const [name, rule] of Object.entries(rules)) {
    let total = 0;
    const seeds = 12;
    for (let seed = 0; seed < seeds; seed += 1) total += yearly(`test${seed}`, rule);
    assert.ok(total / seeds < 100, `${name} made ${total / seeds} a day`);
  }
});

function interaction(options = {}, userId = '900000000000000001') {
  const sent = [];
  return {
    sent,
    user: { id: userId, username: 'A <very> long & unusual name indeed' },
    options: { getString: (name) => options[name] ?? null, getInteger: (name) => options[name] ?? null },
    reply: async (payload) => sent.push(payload),
    deferReply: async () => {},
    editReply: async (payload) => sent.push(payload),
  };
}

test('the command shows a card, trades in public and refuses in private', async () => {
  const { exchange } = setup();
  const [command] = createMarketCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, market: exchange });
  assert.equal(command.data.toJSON().name, 'market');
  const run = async (options) => {
    const call = interaction(options);
    await command.execute(call);
    return call.sent[0];
  };
  assert.equal((await run({})).files[0].name, 'bread-market.png');
  assert.equal((await run({ buy: 'flour', shares: 3 })).flags, undefined);
  assert.equal((await run({ buy: 'flour' })).flags, discord.MessageFlags.Ephemeral);
  assert.equal((await run({ sell: 'yeast', shares: 3 })).flags, discord.MessageFlags.Ephemeral);
  assert.equal(exchange.view('900000000000000001').companies[0].shares, 3);
});

test('the card renders with headlines and holdings', async () => {
  const { exchange, clock } = setup();
  exchange.buy('a', 'flour', 200);
  exchange.buy('a', 'butter', 120);
  clock.time += 60 * HOUR;
  const image = await renderMarketImage(exchange.view('a'), 'Bread <Enjoyer> & Friends the Third');
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
  if (process.env.ECON_SAMPLES) fs.writeFileSync(path.join(originalCwd, '.shots', 'econ-market-card.png'), image);
});

test('every mood of the hall draws, and each looks different', () => {
  const { exchange } = setup();
  const seen = ENDINGS.map(({ id }) => {
    const at = (opensAt(weekOfEnding(id)) + LIFE) * HOUR;
    const fresh = setup();
    fresh.clock.time = at;
    return buildMarketSvg(fresh.exchange.view('a'), 'Al');
  });
  const board = exchange.view('a');
  seen.push(buildMarketSvg({ ...board, blackAt: null }, 'Al'), buildMarketSvg({ ...board, blackAt: START }, 'Al'));
  for (const svg of seen) assert.doesNotMatch(svg, /undefined|NaN/);
  assert.equal(new Set(seen).size, seen.length);
});

test('the card escapes names and puts the trader in their own bread', () => {
  const { exchange } = setup();
  const board = exchange.view('a');
  const svg = buildMarketSvg(board, '<b>Al</b>');
  assert.match(svg, /&lt;b&gt;Al&lt;\/b&gt;/);
  assert.doesNotMatch(svg, /undefined|NaN/);
  assert.notEqual(buildMarketSvg(board, 'Al', 'king'), buildMarketSvg(board, 'Al', 'toast'));
});
