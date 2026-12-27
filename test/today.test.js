const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-today-'));
const originalDbPath = process.env.BREAD_DB_PATH;
process.env.BREAD_DB_PATH = path.join(dataDir, 'bread.sqlite');

const economy = require('../src/games/economy');
const { createAfterlife } = require('../src/games/afterlife');
const { createMarket } = require('../src/games/market');
const { opensAt, weekOf, LIFE } = require('../src/games/marketNewcomers');
const { createRent } = require('../src/games/rent');
const { createTodayCommands } = require('../src/commands/domains/today');
const { closeDatabases } = require('../src/state/sqliteStore');
const { sceneOf, textOf } = require('./helpers/cards');

after(() => {
  closeDatabases();
  if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
  else process.env.BREAD_DB_PATH = originalDbPath;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const HOUR = 60 * 60 * 1000;
const memory = () => {
  const data = new Map();
  return {
    get: (key) => structuredClone(data.get(key)), set: (key, value) => data.set(key, structuredClone(value)),
    delete: (key) => data.delete(key), entries: () => [...data.entries()], has: (key) => data.has(key),
  };
};

async function say(userId, over = {}) {
  const [command] = createTodayCommands({ ...discord, ...economy, mentions: async () => (name) => name, ...over });
  let reply;
  await command.execute({ user: { id: userId }, client: {}, deferReply: async () => {}, editReply: async (payload) => { reply = payload; } });
  assert.equal(sceneOf(reply), 'attachment://today.png');
  const said = textOf(reply);
  const [ready, later] = said.split('### Later');
  return { said, ready, later };
}

test('somebody new sees what pays right away', async () => {
  const { ready, later } = await say('today-new');
  for (const name of ['/hourly', '/work', '/afterlife', '/rent', '/crime']) assert.match(ready, new RegExp(name));
  assert.match(later, /\/lottery · 90 BREAD drawn <t:\d+:R>, and you have no ticket/);
  assert.doesNotMatch(ready + later, /\/bakery|\/market|undefined|NaN/);
});

test('what was just used moves to later, with the time it is back', async () => {
  economy.claimHourly('today-used');
  const { ready, later } = await say('today-used', {
    crime: { readyAt: () => Date.now() + HOUR },
    work: { energy: () => ({ left: 0, max: 5, nextAt: Date.now() + HOUR, coffee: true }) },
    afterlife: { status: () => ({ open: false, done: true, nextAt: Date.now() + HOUR }) },
    rent: { status: () => ({ open: false, left: 0, nextAt: Date.now() + HOUR }) },
    bakery: { view: () => ({ ready: 0, nextBreadAt: Date.now() + HOUR }) },
  });
  assert.match(ready, /cleaned the place out/);
  for (const name of ['/hourly', '/work', '/afterlife', '/rent', '/crime', '/bakery']) assert.match(later, new RegExp(`${name} · .*<t:\\d+:R>`));
});

test('looking does not start, spend or pay anything', () => {
  const store = memory();
  const time = Date.UTC(2026, 11, 27, 13);
  const afterlife = createAfterlife({ store, economy, now: () => time });
  assert.deepEqual([afterlife.status('a').open, afterlife.status('a').done], [false, false]);
  assert.equal(store.entries().length, 0);
  afterlife.start('a');
  assert.deepEqual([afterlife.status('a').open, afterlife.status('a').done], [true, false]);
  const flats = memory();
  const rent = createRent({ store: flats, economy, now: () => time });
  assert.equal(rent.status('a').left, 500);
  assert.equal(flats.entries().length, 0);
  assert.ok(rent.status('a').nextAt > time);
});

test('a newcomer that closed is announced until /market settles it', () => {
  const start = opensAt(weekOf(Math.floor(Date.UTC(2026, 11, 23, 12) / HOUR)));
  let time = (start + 10) * HOUR;
  const market = createMarket({ store: memory(), economy, now: () => time, secret: () => 'test' });
  economy.addBalance('today-market', 1000);
  assert.equal(market.buy('today-market', 'new', 5).ok, true);
  assert.deepEqual(market.waiting('today-market'), { over: [], closesAt: (start + LIFE) * HOUR });
  time = (start + LIFE) * HOUR;
  const before = economy.getBalance('today-market');
  const { over, closesAt } = market.waiting('today-market');
  assert.equal(closesAt, null);
  assert.equal(over.length, 1);
  assert.equal(economy.getBalance('today-market'), before);
  const [paid] = market.settle('today-market');
  assert.equal(paid.total, over[0].total);
  assert.equal(economy.getBalance('today-market'), before + paid.total);
  assert.deepEqual(market.waiting('today-market').over, []);
});
