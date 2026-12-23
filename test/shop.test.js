const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const originalDirectory = process.cwd();
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-shop-'));
process.chdir(temporary);

const discord = require('discord.js');
const shopModule = require('../src/games/shop');
const { BREADS } = require('../src/games/breadArt');
const { createShopCommands } = require('../src/commands/domains/shop');
const { isCurrent } = require('../scripts/build-bread-art');
const { closeDatabases } = require('../src/state/sqliteStore');

const { createShop, shelf, priceOf, SHOP_ITEMS } = shopModule;
const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 23, 12);
const BUYER = '900000000000000001';
const FRIEND = '900000000000000002';

test.after(() => {
  closeDatabases();
  process.chdir(originalDirectory);
  fs.rmSync(temporary, { recursive: true, force: true });
});

function setup(balances = { [BUYER]: 500_000 }, at = NOON) {
  const saved = new Map();
  const clock = { at };
  const economy = {
    getBalance: (id) => balances[id] || 0,
    hasBalance: (id, sum) => (balances[id] || 0) >= sum,
    removeBalance: (id, sum) => { balances[id] = Math.max(0, (balances[id] || 0) - sum); },
  };
  const store = { get: (key) => saved.get(key), set: (key, value) => saved.set(key, structuredClone(value)) };
  return { shop: createShop({ store, economy, now: () => clock.at }), balances, clock, saved };
}

test('the packed art matches the runner', () => {
  assert.equal(isCurrent(), true);
});

test('ten breads are sold at the agreed prices, and earned ones are not', () => {
  const tiers = { common: [1500, 3000], uncommon: [4000, 7000], rare: [10000, 18000], legendary: [30000, 40000] };
  assert.equal(SHOP_ITEMS.length, 10);
  for (const item of SHOP_ITEMS) {
    const [low, high] = tiers[item.rarity];
    assert.ok(item.price >= low && item.price <= high, item.id);
    assert.ok(/^[a-z]{1,24}$/.test(item.id));
  }
  for (const id of ['toast', 'butter', 'rye', 'bagel', 'croissant', 'golden', 'beta']) {
    assert.ok(BREADS.some((bread) => bread.id === id));
    assert.equal(priceOf(id), null);
  }
  assert.equal(new Set(BREADS.map((bread) => bread.rows.join())).size, BREADS.length);
});

test('the shelf follows the date and brings every bread round within five days', () => {
  assert.deepEqual(shelf(NOON), shelf(NOON + 11 * 60 * 60 * 1000));
  assert.notDeepEqual(shelf(NOON), shelf(NOON + DAY));
  const seen = new Map();
  let quietDays = 0;
  for (let day = 0; day < 400; day += 1) {
    const today = shelf(day * DAY);
    assert.equal(new Set(today.map((item) => item.id)).size, 3);
    const legendaries = today.filter((item) => item.rarity === 'legendary').length;
    assert.ok(legendaries <= 1);
    if (!legendaries) quietDays += 1;
    for (const item of today) {
      assert.ok(day - (seen.get(item.id) ?? -1) <= 5, item.id);
      seen.set(item.id, day);
    }
  }
  assert.equal(seen.size, SHOP_ITEMS.length);
  assert.ok(quietDays > 100);
});

test("today's three are 15% off, everything else is full price", () => {
  const onSale = shelf(NOON);
  for (const item of SHOP_ITEMS) {
    assert.equal(priceOf(item.id, NOON), onSale.includes(item) ? Math.round(item.price * 0.85) : item.price);
  }
});

test('a second press never charges twice', async () => {
  const { shop, balances } = setup();
  const price = shop.priceToday('donut');
  const results = await Promise.all([1, 2, 3].map(async () => shop.buy(BUYER, 'donut')));
  assert.deepEqual(results.map((result) => result.ok), [true, false, false]);
  assert.equal(results[1].reason, 'owned');
  assert.equal(balances[BUYER], 500_000 - price);
  assert.deepEqual(shop.owned(BUYER), ['donut']);
});

test('no BREAD, no bread, and a price never goes up under the buyer', () => {
  const { shop, balances, clock } = setup({ [BUYER]: 100 });
  assert.equal(shop.buy(BUYER, 'mouldy').reason, 'funds');
  assert.equal(shop.buy(BUYER, 'golden').reason, 'unknown');
  balances[BUYER] = 100_000;
  const item = shop.today()[0];
  const shown = shop.priceToday(item.id);
  clock.at += DAY;
  assert.equal(shop.buy(BUYER, item.id, { expected: shown }).reason, 'price');
  assert.equal(balances[BUYER], 100_000);
  assert.deepEqual(shop.owned(BUYER), []);
});

test('a gift is paid in full and only to somebody without it', () => {
  const { shop, balances } = setup({ [BUYER]: 100_000, [FRIEND]: 100_000 });
  const item = shop.today()[0];
  assert.equal(shop.gift(BUYER, BUYER, item.id).reason, 'self');
  assert.equal(shop.gift(BUYER, FRIEND, item.id).ok, true);
  assert.equal(shop.gift(BUYER, FRIEND, item.id).reason, 'owned');
  assert.equal(shop.buy(FRIEND, item.id).reason, 'owned');
  assert.equal(balances[BUYER], 100_000 - item.price);
  assert.equal(balances[FRIEND], 100_000);
  assert.deepEqual(shop.owned(FRIEND), [item.id]);
});

test('three gifts a week, given and received', () => {
  const others = ['900000000000000003', '900000000000000004', '900000000000000005', '900000000000000006'];
  const balances = Object.fromEntries([BUYER, ...others].map((id) => [id, 500_000]));
  const { shop, clock } = setup(balances);
  for (const id of ['mouldy', 'pretzel', 'french']) assert.equal(shop.gift(BUYER, FRIEND, id).ok, true);
  const fourth = shop.gift(BUYER, others[0], 'donut');
  assert.equal(fourth.reason, 'given');
  assert.equal(fourth.retryAt, NOON + 7 * DAY);
  assert.equal(shop.gift(others[1], FRIEND, 'donut').reason, 'received');
  assert.equal(balances[others[1]], 500_000);
  clock.at += 7 * DAY;
  assert.equal(shop.gift(BUYER, FRIEND, 'donut').ok, true);
  assert.equal(shop.owned(FRIEND).length, 4);
});

function commandWith(shop) {
  return createShopCommands({
    ...discord,
    BRAND_COLORS: { primary: 0x8f82eb },
    shop,
  })[0];
}

function interaction(userId, fields = {}) {
  const sent = [];
  const record = (kind) => async (payload) => { sent.push({ kind, ...payload }); };
  return {
    sent,
    user: { id: userId, username: 'buyer' },
    member: { displayName: 'Buyer' },
    guild: { members: { fetch: async (id) => ({ id, displayName: 'Friend <&>' }) } },
    options: { getUser: () => null, getString: () => null },
    deferReply: record('deferReply'),
    deferUpdate: record('deferUpdate'),
    editReply: record('editReply'),
    followUp: record('followUp'),
    reply: record('reply'),
    ...fields,
  };
}

test('/shop shows one card with the whole range in a menu', async () => {
  const command = commandWith(setup().shop);
  assert.equal(command.data.toJSON().name, 'shop');
  const opened = interaction(BUYER);
  await command.execute(opened);
  const reply = opened.sent.at(-1);
  assert.equal(reply.files.length, 1);
  assert.equal(reply.components[0].toJSON().components[0].options.length, 10);
});

test('two presses on Buy at once charge once, and strangers cannot press it', async () => {
  const { shop, balances } = setup();
  const command = commandWith(shop);
  const price = shop.priceToday('king');
  const customId = `shop:buy:${BUYER}:0:king:${price}`;
  const stranger = interaction(FRIEND, { customId });
  await command.handleComponent(stranger);
  assert.equal(stranger.sent[0].kind, 'reply');
  const presses = [interaction(BUYER, { customId }), interaction(BUYER, { customId })];
  await Promise.all(presses.map((press) => command.handleComponent(press)));
  assert.equal(balances[BUYER], 500_000 - price);
  assert.match(presses.map((press) => press.sent.at(-1).content).join(' '), /Yours already/);
});

test('a gift is announced once, without a ping', async () => {
  const { shop, balances } = setup();
  const command = commandWith(shop);
  const customId = `shop:buy:${BUYER}:${FRIEND}:disco:30000`;
  const presses = [interaction(BUYER, { customId }), interaction(BUYER, { customId })];
  await Promise.all(presses.map((press) => command.handleComponent(press)));
  const posted = presses.flatMap((press) => press.sent.filter((entry) => entry.kind === 'followUp'));
  assert.equal(posted.length, 1);
  assert.deepEqual(posted[0].allowedMentions, { parse: [] });
  assert.equal(balances[BUYER], 500_000 - 30000);
});
