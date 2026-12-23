// @ts-check
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const originalCwd = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-bakery-'));
process.chdir(temp);

const discord = require('discord.js');
const { createBakery, OPEN_PRICE, UPGRADES } = require('../src/games/bakery');
const { buildBakerySvg, renderBakeryImage, duration } = require('../src/games/bakeryRenderer');
const { createBakeryCommands } = require('../src/commands/domains/bakery');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(temp, { recursive: true, force: true });
});

const ME = '900000000000000001';
const OTHER = '900000000000000002';
const HOUR = 3_600_000;
const MINUTE = 60_000;

function setup({ balance = 100_000 } = {}) {
  let time = 1_800_000_000_000;
  const data = new Map();
  const balances = new Map([[ME, balance], [OTHER, balance]]);
  const economy = {
    getBalance: (id) => balances.get(id) ?? 0,
    hasBalance: (id, amount) => (balances.get(id) ?? 0) >= amount,
    addBalance: (id, amount) => balances.set(id, (balances.get(id) ?? 0) + amount),
    removeBalance: (id, amount) => balances.set(id, (balances.get(id) ?? 0) - amount),
  };
  const store = {
    get: (id) => (data.has(id) ? structuredClone(data.get(id)) : undefined),
    set: (id, value) => data.set(id, structuredClone(value)),
  };
  const bakery = createBakery({ store, economy, now: () => time });
  return { bakery, economy, store, data, wait: (ms) => { time += ms; } };
}

describe('bakery rules', () => {
  test('opening charges once', () => {
    const { bakery, economy } = setup({ balance: 2 * OPEN_PRICE });
    assert.equal(bakery.view(ME), null);
    assert.equal(bakery.open(ME).ok, true);
    assert.equal(bakery.open(ME).reason, 'open');
    assert.equal(economy.getBalance(ME), OPEN_PRICE);
  });

  test('opening needs the money', () => {
    const { bakery, economy, data } = setup({ balance: OPEN_PRICE - 1 });
    assert.equal(bakery.open(ME).reason, 'funds');
    assert.equal(economy.getBalance(ME), OPEN_PRICE - 1);
    assert.equal(data.size, 0);
  });

  test('bakes until the shelf is full and keeps it there', () => {
    const { bakery, wait } = setup();
    bakery.open(ME);
    wait(2 * HOUR);
    assert.equal(bakery.view(ME).ready, 10);
    assert.equal(bakery.view(ME).full, false);
    wait(400 * HOUR);
    const view = bakery.view(ME);
    assert.equal(view.ready, 30);
    assert.equal(view.full, true);
    assert.equal(view.fullAt, null);
  });

  test('collects whole bread once and carries the fraction', () => {
    const { bakery, economy, wait } = setup({ balance: OPEN_PRICE });
    bakery.open(ME);
    wait(18 * MINUTE);
    assert.deepEqual(bakery.collect(ME), { ok: true, amount: 1 });
    assert.equal(bakery.collect(ME).reason, 'empty');
    wait(6 * MINUTE);
    assert.equal(bakery.collect(ME).amount, 1);
    assert.equal(economy.getBalance(ME), 2);
  });

  test('many small collections lose nothing', () => {
    const { bakery, economy, wait } = setup({ balance: OPEN_PRICE });
    bakery.open(ME);
    for (let minute = 0; minute < 300; minute += 1) {
      wait(MINUTE);
      bakery.collect(ME);
    }
    assert.equal(economy.getBalance(ME), 25);
  });

  test('an upgrade settles at the old speed first', () => {
    const { bakery, wait } = setup();
    bakery.open(ME);
    wait(2 * HOUR);
    bakery.upgrade(ME, 'oven', 2);
    wait(HOUR);
    assert.equal(bakery.view(ME).ready, 17);
  });

  test('a bigger shelf does not fill itself backwards', () => {
    const { bakery, wait } = setup();
    bakery.open(ME);
    wait(100 * HOUR);
    bakery.upgrade(ME, 'shelf', 2);
    assert.equal(bakery.view(ME).ready, 30);
    wait(HOUR);
    assert.equal(bakery.view(ME).ready, 35);
  });

  test('a repeated or old upgrade press buys nothing', () => {
    const { bakery, economy } = setup({ balance: 10_000 });
    bakery.open(ME);
    assert.equal(bakery.upgrade(ME, 'oven', 2).ok, true);
    assert.equal(bakery.upgrade(ME, 'oven', 2).reason, 'stale');
    assert.equal(economy.getBalance(ME), 10_000 - OPEN_PRICE - UPGRADES.oven[1].price);
  });

  test('refuses what cannot be paid for, is maxed or does not exist', () => {
    const poor = setup({ balance: OPEN_PRICE });
    poor.bakery.open(ME);
    assert.equal(poor.bakery.upgrade(ME, 'oven').reason, 'funds');
    assert.equal(poor.bakery.upgrade(ME, /** @type {any} */ ('toString')).reason, 'unknown');
    assert.equal(poor.bakery.upgrade(OTHER, 'oven').reason, 'none');

    const rich = setup({ balance: 1_000_000 });
    rich.bakery.open(ME);
    for (const [kind, levels] of Object.entries(UPGRADES)) {
      for (let level = 2; level <= levels.length; level += 1) {
        assert.equal(rich.bakery.upgrade(ME, /** @type {any} */ (kind), level).ok, true);
      }
      assert.equal(rich.bakery.upgrade(ME, /** @type {any} */ (kind)).reason, 'maxed');
    }
    const view = rich.bakery.view(ME);
    assert.deepEqual([view.rate, view.hours, view.bonus, view.capacity], [120, 24, 2, 2880]);
    assert.deepEqual(view.next, { oven: null, shelf: null, radio: null });
  });

  test('one lucky win does not buy the whole bakery, and nobody loses a level they had', () => {
    const total = (kind) => UPGRADES[kind].reduce((sum, level) => sum + level.price, 0);
    assert.ok(total('oven') + total('shelf') + total('radio') > 350_000);
    for (const levels of Object.values(UPGRADES)) {
      for (let level = 2; level < levels.length; level += 1) {
        assert.ok(levels[level].price > levels[level - 1].price);
        assert.ok(levels[level].value > levels[level - 1].value);
      }
    }
    assert.deepEqual([UPGRADES.oven[9].value, UPGRADES.shelf[4].value, UPGRADES.radio[4].value], [25, 12, 1]);
  });

  test('listening adds the radio bonus and never pays a stretch twice', () => {
    const { bakery, wait } = setup();
    bakery.open(ME);
    assert.equal(bakery.addListening(ME, MINUTE), 0, 'nothing from before opening');
    wait(MINUTE);
    const first = bakery.addListening(ME, MINUTE);
    assert.ok(Math.abs(first - (5 * 0.25) / 60) < 1e-9);
    assert.equal(bakery.addListening(ME, MINUTE), 0, 'same minute from another server');
    wait(MINUTE / 2);
    assert.ok(Math.abs(bakery.addListening(ME, MINUTE) - first / 2) < 1e-9);
    assert.equal(bakery.addListening(ME, -5), 0);
  });

  test('listening respects the shelf and ignores people without a bakery', () => {
    const { bakery, data, wait } = setup();
    assert.equal(bakery.addListening(ME, MINUTE), 0);
    assert.equal(data.size, 0);
    bakery.open(ME);
    wait(100 * HOUR);
    assert.equal(bakery.addListening(ME, MINUTE), 0);
    assert.equal(bakery.view(ME).ready, 30);
  });

  test('a record with missing fields still works', () => {
    const { bakery, store, wait } = setup();
    store.set(ME, { oven: 3 });
    assert.equal(bakery.view(ME).rate, 9);
    wait(HOUR);
    assert.equal(bakery.view(ME).ready, 9);
    assert.equal(bakery.addListening(ME, MINUTE) > 0, true);
  });
});

describe('bakery card', () => {
  test('escapes names and renders an image', async () => {
    const { bakery } = setup();
    bakery.open(ME);
    const view = bakery.view(ME);
    assert.ok(buildBakerySvg({ view, username: '<b>&"', now: 0 }).includes('&lt;b&gt;&amp;'));
    const image = await renderBakeryImage({ view, username: 'Someone' });
    assert.equal(image.subarray(1, 4).toString(), 'PNG');
  });

  test('every level has its own look', () => {
    const { bakery } = setup();
    bakery.open(ME);
    const view = { ...bakery.view(ME), full: false, fill: 0.5 };
    const scene = (levels) => buildBakerySvg({ view: { ...view, levels: { oven: 1, shelf: 1, radio: 1, ...levels } }, username: 'x', now: 0 }).split('</g>')[0];
    for (const kind of ['shelf', 'radio']) {
      assert.equal(new Set(UPGRADES[kind].map((_, index) => scene({ [kind]: index + 1 }))).size, UPGRADES[kind].length, kind);
    }
    assert.notEqual(scene({ oven: 10 }), scene({ oven: 13 }));
    assert.notEqual(scene({ oven: 19 }), scene({ oven: 20 }));
  });

  test('says how long', () => {
    assert.equal(typeof duration(6 * HOUR), 'string');
  });
});

describe('/bakery', () => {
  function command(options = {}, extra = {}) {
    const game = setup(options);
    const [entry] = createBakeryCommands({
      ...discord,
      BRAND_COLORS: { primary: 0x123456 },
      getBalance: game.economy.getBalance,
      bakery: game.bakery,
      renderBakeryImage: async () => Buffer.from('png'),
      ...extra,
    });
    return { ...game, entry };
  }

  function interaction({ userId = ME, customId = '', target = null } = {}) {
    const calls = [];
    const record = (name) => async (payload) => { calls.push([name, payload]); };
    return {
      calls,
      customId,
      user: { id: userId, username: `user${userId.slice(-1)}` },
      options: { getUser: () => target },
      reply: record('reply'),
      deferReply: record('deferReply'),
      deferUpdate: record('deferUpdate'),
      editReply: record('editReply'),
    };
  }

  const ids = (message) => message.components[0].toJSON().components.map((c) => c.custom_id);

  test('offers to open one, then shows the card', async () => {
    const { entry, economy } = command({ balance: OPEN_PRICE });
    const first = interaction();
    await entry.execute(first);
    assert.deepEqual(ids(first.calls[0][1]), [`bakery:open:${ME}`]);

    const press = interaction({ customId: `bakery:open:${ME}` });
    const again = interaction({ customId: `bakery:open:${ME}` });
    await Promise.all([entry.handleComponent(press), entry.handleComponent(again)]);
    assert.equal(economy.getBalance(ME), 0);
    const card = press.calls.at(-1)[1];
    assert.equal(card.files.length, 1);
    assert.equal(ids(card).length, 4);
    assert.deepEqual(card.allowedMentions, { parse: [] });
  });

  test('double collect and double upgrade pay and charge once', async () => {
    const { entry, bakery, economy, wait } = command({ balance: 1000 });
    bakery.open(ME);
    wait(3 * HOUR);
    const collect = [1, 2].map(() => interaction({ customId: `bakery:collect:${ME}` }));
    await Promise.all(collect.map((i) => entry.handleComponent(i)));
    assert.equal(economy.getBalance(ME), 515);
    assert.equal(collect[1].calls[0][0], 'reply');
    assert.match(collect[1].calls[0][1].content, /<t:\d+:R>/);

    const upgrade = [1, 2].map(() => interaction({ customId: `bakery:up:${ME}:oven:2` }));
    await Promise.all(upgrade.map((i) => entry.handleComponent(i)));
    assert.equal(economy.getBalance(ME), 515 - UPGRADES.oven[1].price);
    assert.equal(bakery.view(ME).levels.oven, 2);
  });

  test('a button checks the money again', async () => {
    const { entry, bakery, economy } = command({ balance: OPEN_PRICE });
    bakery.open(ME);
    const press = interaction({ customId: `bakery:up:${ME}:shelf:2` });
    await entry.handleComponent(press);
    assert.match(press.calls[0][1].content, /200 BREAD/);
    assert.equal(economy.getBalance(ME), 0);
  });

  test('somebody else cannot press', async () => {
    const { entry, economy, data } = command();
    const press = interaction({ userId: OTHER, customId: `bakery:open:${ME}` });
    await entry.handleComponent(press);
    assert.equal(press.calls[0][1].flags, discord.MessageFlags.Ephemeral);
    assert.equal(economy.getBalance(ME), 100_000);
    assert.equal(data.size, 0);
  });

  test('a visitor only looks', async () => {
    const { entry, bakery } = command();
    const target = { id: OTHER, username: 'neighbour' };
    const none = interaction({ target });
    await entry.execute(none);
    assert.equal(none.calls[0][1].flags, discord.MessageFlags.Ephemeral);

    bakery.open(OTHER);
    const look = interaction({ target });
    await entry.execute(look);
    assert.deepEqual(look.calls.at(-1)[1].components, []);
  });

  test('falls back to an embed when the card cannot be drawn', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const { entry, bakery } = command({}, { renderBakeryImage: async () => { throw new Error('no sharp'); } });
    bakery.open(ME);
    const run = interaction();
    await entry.execute(run);
    const card = run.calls.at(-1)[1];
    assert.equal(card.files.length, 0);
    assert.match(card.embeds[0].toJSON().description, /on the shelf/);
  });
});
