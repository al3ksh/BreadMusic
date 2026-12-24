const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const originalDirectory = process.cwd();
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-plot-'));
process.chdir(temporary);

const discord = require('discord.js');
const { createPlot, ITEMS, SLOTS, PATIENCE_DAYS } = require('../src/games/plot');
const { plotScene, phaseOf, DRAWN, PETS } = require('../src/games/plotArt');
const { buildPlotSvg, renderPlotImage, fit } = require('../src/games/plotRenderer');
const { createPlotCommands, ASK_FROM } = require('../src/commands/domains/plot');
const { closeDatabases } = require('../src/state/sqliteStore');

const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 23, 12);
const OWNER = '900000000000000';
const VISITOR = '900000000000001';
const price = (id) => ITEMS.find((item) => item.id === id).price;

test.after(() => {
  closeDatabases();
  process.chdir(originalDirectory);
  fs.rmSync(temporary, { recursive: true, force: true });
});

function setup(balance = 500_000) {
  const balances = { [OWNER]: balance };
  const saved = new Map();
  const clock = { at: NOON };
  const economy = {
    getBalance: (id) => balances[id] || 0,
    hasBalance: (id, sum) => (balances[id] || 0) >= sum,
    removeBalance: (id, sum) => { balances[id] -= sum; },
  };
  const store = { get: (key) => saved.get(key), set: (key, value) => saved.set(key, structuredClone(value)) };
  return { plot: createPlot({ store, economy, now: () => clock.at }), balances, clock, saved };
}

test('the list is about twenty things, cheapest first, with a choice in every place', () => {
  assert.ok(ITEMS.length >= 18 && ITEMS.length <= 25);
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, ITEMS.length);
  assert.equal(ITEMS[0].price, 400);
  assert.equal(ITEMS.at(-1).price, 60_000);
  for (let i = 1; i < ITEMS.length; i += 1) {
    const step = ITEMS[i].price / ITEMS[i - 1].price;
    assert.ok(step > 1.1 && step < 1.4, `${ITEMS[i].id} is a jump of ${step}`);
  }
  for (const slot of SLOTS) assert.ok(ITEMS.filter((item) => item.slot === slot).length >= 2, slot);
  assert.deepEqual([...DRAWN].sort(), ITEMS.map((item) => item.id).sort());
  for (const item of ITEMS) {
    assert.ok(item.line.length <= 100, `${item.id} does not fit in a menu`);
    assert.doesNotMatch(item.line + item.name, /\u2014/);
  }
});

test('buying charges once, puts the thing out and keeps the one it replaced', () => {
  const { plot, balances } = setup();
  assert.equal(plot.buy(OWNER, 'gnome', { expected: price('gnome') }).ok, true);
  assert.equal(plot.buy(OWNER, 'gnome').reason, 'owned');
  assert.equal(balances[OWNER], 500_000 - price('gnome'));
  const second = plot.buy(OWNER, 'flamingos');
  assert.equal(second.replaced.id, 'gnome');
  assert.equal(plot.view(OWNER).placed.lawn, 'flamingos');
  assert.equal(plot.view(OWNER).spent, price('gnome') + price('flamingos'));

  const before = balances[OWNER];
  assert.equal(plot.place(OWNER, 'gnome').replaced.id, 'flamingos');
  assert.equal(plot.view(OWNER).placed.lawn, 'gnome');
  assert.equal(plot.view(OWNER).owned.length, 2);
  assert.equal(balances[OWNER], before);
  assert.equal(plot.place(OWNER, 'tank').reason, 'missing');
  assert.equal(plot.place(OWNER, 'nothing').reason, 'unknown');
});

test('a stale price, a nonsense price and an empty pocket buy nothing', () => {
  const { plot, balances } = setup(1000);
  assert.equal(plot.buy(OWNER, 'gnome', { expected: price('gnome') - 1 }).reason, 'price');
  assert.equal(plot.buy(OWNER, 'gnome', { expected: Number.NaN }).reason, 'price');
  assert.equal(plot.buy(OWNER, 'moon', { expected: 1e9 }).reason, 'funds');
  assert.equal(plot.buy(OWNER, 'toString').reason, 'unknown');
  assert.equal(balances[OWNER], 1000);
  assert.deepEqual(plot.view(OWNER).owned, []);
});

test('the bailiff waits three days, takes the cheapest thing in sight, once, and brings it back', () => {
  const { plot, balances, clock } = setup();
  for (const id of ['flamingos', 'gnome', 'tent', 'car']) plot.buy(OWNER, id);
  balances[OWNER] = -200;
  assert.equal(plot.visit(OWNER).news, null);
  assert.equal(plot.view(OWNER).bailiffAt, NOON + PATIENCE_DAYS * DAY);
  clock.at += PATIENCE_DAYS * DAY - 1;
  assert.equal(plot.visit(OWNER).seized, null);
  clock.at += 1;

  // The flamingos are cheaper than the tent, but they are in storage and he does not look there.
  const { news } = plot.visit(OWNER);
  assert.deepEqual([news.kind, news.item.id], ['seized', 'tent']);
  assert.equal(plot.visit(OWNER).news, null);
  assert.equal(plot.visit(OWNER).seized.id, 'tent');
  clock.at += 30 * DAY;
  const view = plot.view(OWNER);
  assert.equal(view.seized.id, 'tent');
  assert.deepEqual(view.placed, { lawn: 'gnome', pride: 'car' });
  assert.equal(view.owned.length, 4);
  assert.equal(view.bailiffAt, null);

  balances[OWNER] = 0;
  const back = plot.view(OWNER);
  assert.deepEqual([back.news.kind, back.news.item.id], ['returned', 'tent']);
  assert.equal(back.placed.house, 'tent');
  assert.equal(back.seized, null);
  assert.equal(plot.view(OWNER).news, null);
});

test('paying in time resets the count, and an empty plot is left alone', () => {
  const { plot, balances, clock } = setup();
  balances[OWNER] = -50;
  plot.visit(OWNER);
  clock.at += 10 * DAY;
  assert.deepEqual(plot.visit(OWNER), { news: null, seized: null });
  assert.equal(plot.view(OWNER).bailiffAt, null);

  balances[OWNER] = 5000;
  plot.buy(OWNER, 'gnome');
  balances[OWNER] = -50;
  plot.visit(OWNER);
  clock.at += 2 * DAY;
  balances[OWNER] = 10;
  plot.visit(OWNER);
  balances[OWNER] = -50;
  plot.visit(OWNER);
  clock.at += 2 * DAY;
  assert.equal(plot.visit(OWNER).news, null);
});

test('the note cannot be hidden behind something else', () => {
  const { plot, balances, clock } = setup();
  plot.buy(OWNER, 'gnome');
  plot.buy(OWNER, 'flamingos');
  balances[OWNER] = -1;
  plot.visit(OWNER);
  clock.at += 3 * DAY;
  assert.equal(plot.visit(OWNER).news.item.id, 'flamingos');
  assert.equal(plot.place(OWNER, 'gnome').reason, 'seized');
  balances[OWNER] = 1;
  const placed = plot.place(OWNER, 'gnome');
  assert.equal(placed.ok, true);
  assert.equal(placed.news.kind, 'returned');
  assert.equal(plot.view(OWNER).placed.lawn, 'gnome');
});

test('every thing draws alone, and next to every other thing it can share the plot with', () => {
  const pairs = new Set();
  const key = (a, b) => [a, b].sort().join();
  for (const a of ITEMS) {
    assert.ok(plotScene({ placed: { [a.slot]: a.id }, now: NOON }).length > 1000, a.id);
    for (const b of ITEMS) if (a.slot !== b.slot) pairs.add(key(a.id, b.id));
  }
  // Greedy full plots until every pair has met. All of them at once would be over a hundred thousand pictures.
  const hours = [0, 6, 12, 18];
  let drawn = 0;
  while (pairs.size) {
    const [first] = pairs;
    const chosen = first.split(',').map((id) => ITEMS.find((item) => item.id === id));
    for (const slot of SLOTS) {
      if (chosen.some((item) => item.slot === slot)) continue;
      const fresh = (item) => chosen.filter((other) => pairs.has(key(item.id, other.id))).length;
      chosen.push(ITEMS.filter((item) => item.slot === slot).sort((a, b) => fresh(b) - fresh(a))[0]);
    }
    for (const a of chosen) for (const b of chosen) if (a !== b) pairs.delete(key(a.id, b.id));
    const placed = Object.fromEntries(chosen.map((item) => [item.slot, item.id]));
    assert.doesNotMatch(plotScene({ placed, pets: PETS, now: NOON + hours[drawn % 4] * 3_600_000 }), /undefined|NaN/);
    drawn += 1;
  }
  assert.ok(drawn >= 16);
  for (const seizedSlot of SLOTS) assert.doesNotMatch(plotScene({ seizedSlot, now: NOON }), /undefined|NaN/);
});

test('the picture only changes with the time of day, so it can be kept', () => {
  const view = setup().plot.view(OWNER);
  const at = (hour) => buildPlotSvg({ view, username: 'x', now: Date.UTC(2026, 0, 1, hour, hour) });
  assert.equal(at(9), at(14));
  assert.equal(new Set([6, 12, 18, 23].map(at)).size, 4);
  assert.deepEqual([4, 5, 7, 17, 20].map((hour) => phaseOf(Date.UTC(2026, 0, 1, hour))), ['night', 'dawn', 'day', 'dusk', 'night']);
});

test('names are escaped and cut, and the picture is a small PNG', async () => {
  const view = setup().plot.view(OWNER);
  const svg = buildPlotSvg({ view, username: '<b>&"\u0000', now: NOON });
  assert.match(svg, /&lt;b&gt;&amp;&quot;&apos;s plot/);
  assert.equal(fit('W'.repeat(40), 5), 'WWW...');
  const image = await renderPlotImage({ view, username: '<b>&"\u0000', now: NOON });
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
  assert.ok(image.length < 300_000);
});

function commandWith(plot, extra = {}) {
  return createPlotCommands({
    ...discord,
    BRAND_COLORS: { primary: 0x8f82eb },
    plot,
    crime: { carrying: () => ['goose', 'plan'] },
    outfitOf: () => 'toast',
    ...extra,
  })[0];
}

function interaction(userId, fields = {}) {
  const sent = [];
  const record = (kind) => async (payload) => { sent.push({ kind, ...payload }); };
  return {
    sent,
    user: { id: userId, username: 'aleks' },
    options: { getUser: () => null },
    deferReply: record('deferReply'),
    deferUpdate: record('deferUpdate'),
    editReply: record('editReply'),
    followUp: record('followUp'),
    reply: record('reply'),
    ...fields,
  };
}
const last = (press, kind = 'editReply') => press.sent.findLast((entry) => entry.kind === kind);
const parts = (message) => message.components.flatMap((row) => row.toJSON().components);

test('/plot shows the owner two menus and a visitor none', async () => {
  const { plot } = setup();
  const command = commandWith(plot);
  assert.equal(command.data.toJSON().name, 'plot');
  const empty = interaction(OWNER);
  await command.execute(empty);
  assert.equal(last(empty).files.length, 1);
  assert.equal(parts(last(empty)).length, 1);
  assert.equal(parts(last(empty))[0].options.length, ITEMS.length);
  assert.equal(parts(last(empty))[0].options[0].value, 'flamingos:400');

  plot.buy(OWNER, 'gnome');
  plot.buy(OWNER, 'flamingos');
  const own = interaction(OWNER);
  await command.execute(own);
  assert.deepEqual(parts(last(own)).map((part) => part.custom_id), [`plot:buy:${OWNER}`, `plot:put:${OWNER}`]);
  assert.deepEqual(parts(last(own))[1].options.map((option) => option.value), ['gnome']);

  const visit = interaction(VISITOR, { options: { getUser: () => ({ id: OWNER, username: 'aleks' }) } });
  await command.execute(visit);
  assert.equal(last(visit).components.length, 0);
  assert.equal(last(visit).files.length, 1);
});

test('somebody who owns everything still gets a message Discord accepts', async () => {
  const { plot } = setup(1_000_000);
  for (const item of ITEMS) plot.buy(OWNER, item.id);
  const own = interaction(OWNER);
  await commandWith(plot).execute(own);
  assert.deepEqual(parts(last(own)).map((part) => part.custom_id), [`plot:put:${OWNER}`]);
});

test('strangers cannot press, and a double press pays once', async () => {
  const { plot, balances } = setup();
  const command = commandWith(plot);
  const customId = `plot:buy:${OWNER}`;
  const stranger = interaction(VISITOR, { customId, values: ['gnome:950'] });
  await command.handleComponent(stranger);
  assert.deepEqual(stranger.sent.map((entry) => entry.kind), ['reply']);
  assert.equal(balances[OWNER], 500_000);

  const presses = [1, 2].map(() => interaction(OWNER, { customId, values: ['gnome:950'] }));
  await Promise.all(presses.map((press) => command.handleComponent(press)));
  assert.equal(balances[OWNER], 500_000 - 950);
  assert.match(last(presses[0]).content, /yours for 950 BREAD/);
  assert.match(last(presses[1], 'followUp').content, /already/);
});

test('expensive things ask first, and an old price never charges the new one', async () => {
  const { plot, balances } = setup();
  const command = commandWith(plot);
  assert.ok(price('tank') >= ASK_FROM);
  const pick = interaction(OWNER, { customId: `plot:buy:${OWNER}`, values: [`tank:${price('tank')}`] });
  await command.handleComponent(pick);
  assert.equal(balances[OWNER], 500_000);
  const [yes, no] = parts(last(pick)).map((part) => part.custom_id);
  assert.equal(yes, `plot:yes:${OWNER}:tank:${price('tank')}`);

  const stale = interaction(OWNER, { customId: `plot:yes:${OWNER}:tank:100` });
  await command.handleComponent(stale);
  assert.equal(balances[OWNER], 500_000);
  assert.match(last(stale, 'followUp').content, /price went up/);

  const decline = interaction(OWNER, { customId: no });
  await command.handleComponent(decline);
  assert.equal(balances[OWNER], 500_000);
  assert.equal(parts(last(decline))[0].custom_id, `plot:buy:${OWNER}`);

  const confirms = [1, 2].map(() => interaction(OWNER, { customId: yes }));
  await Promise.all(confirms.map((press) => command.handleComponent(press)));
  assert.equal(balances[OWNER], 500_000 - price('tank'));
});

test('without the money there is no question, only an answer', async () => {
  const { plot } = setup(100);
  const pick = interaction(OWNER, { customId: `plot:buy:${OWNER}`, values: [`moon:${price('moon')}`] });
  await commandWith(plot).handleComponent(pick);
  assert.match(last(pick, 'followUp').content, /60,000 BREAD and you have 100/);
  assert.equal(parts(last(pick))[0].custom_id, `plot:buy:${OWNER}`);
});

test('the bailiff is news once and a status afterwards', async () => {
  const { plot, balances, clock } = setup();
  const command = commandWith(plot);
  plot.buy(OWNER, 'gnome');
  const open = async () => {
    const press = interaction(OWNER);
    await command.execute(press);
    return last(press).content;
  };
  balances[OWNER] = -10;
  assert.match(await open(), /The bailiff comes <t:/);
  clock.at += 3 * DAY;
  assert.match(await open(), /The bailiff has been/);
  assert.match(await open(), /has your \*\*Garden gnome\*\*/);
  balances[OWNER] = 10;
  // The debt is found paid by a press, not by a look, and the news still arrives.
  const press = interaction(OWNER, { customId: `plot:put:${OWNER}`, values: ['gnome'] });
  await command.handleComponent(press);
  assert.match(last(press).content, /back where it stood/);
});

test('falls back to words when the picture fails', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { plot } = setup();
  plot.buy(OWNER, 'gnome');
  const press = interaction(OWNER);
  await commandWith(plot, { renderPlotImage: async () => { throw new Error('no'); } }).execute(press);
  assert.match(last(press).embeds[0].toJSON().description, /Garden gnome/);
});
