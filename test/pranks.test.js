const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

// The bot's stores open in the working directory, so this one must not be the project.
const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-pranks-'));
process.chdir(tempDir);
process.env.STATS_TIME_ZONE = 'Europe/Warsaw';
const { FileStore } = require('../src/state/fileStore');
const { closeDatabases } = require('../src/state/sqliteStore');
const { buildInvoiceSvg, renderInvoice } = require('../src/games/invoiceRenderer');
const { createPranks, LIMITS, PRICES } = require('../src/games/pranks');
const stories = require('../src/games/prankStories');
const { createPrankCommands, prankNews } = require('../src/commands/domains/prank');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const NOON = Date.parse('2026-03-10T12:00:00+01:00');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const person = (id) => ({ id, name: id.toUpperCase() });

let files = 0;
function setup({ balance = 5000 } = {}) {
  const world = { at: NOON, channel: 'paper', out: new Set(), strangers: new Set(), balances: {}, file: `pranks-${files += 1}.json` };
  const balanceOf = (id) => world.balances[id] ?? balance;
  const economy = {
    hasBalance: (id, sum) => balanceOf(id) >= sum,
    removeBalance: (id, sum) => { world.balances[id] = balanceOf(id) - sum; },
    addBalance: (id, sum) => { world.balances[id] = balanceOf(id) + sum; },
  };
  const options = {
    economy,
    robbery: { takesPart: (id) => !world.out.has(id), isFairGame: (id) => !world.out.has(id) && !world.strangers.has(id) },
    town: { channelOf: () => world.channel },
    now: () => world.at,
  };
  const open = () => createPranks({ ...options, store: new FileStore(world.file, {}) });
  const store = new FileStore(world.file, {});
  const pranks = createPranks({ ...options, store });
  const play = (kind, from, to, more = {}) => pranks.play('g', { kind, from: person(from), to: person(to), sign: 'honk', ...more });
  return { world, options, open, store, pranks, play, balanceOf };
}

/** The command with a town channel that keeps what it is sent. */
function commandFor(base, { fail = null, renderInvoice: render = async () => Buffer.from('png') } = {}) {
  const posts = [];
  const send = async (message) => {
    if (fail) throw fail;
    posts.push(message);
  };
  const client = { guilds: { cache: new Map([['g', { channels: { cache: new Map([['paper', { isTextBased: () => true, send }]]) } }]]) } };
  const drawn = [];
  const [command] = createPrankCommands({
    ...discord, pranks: base.pranks, town: base.options.town, renderInvoice: async (input) => { drawn.push(input); return render(input); },
  });
  const run = async (kind, { from = 'ola', to = 'jan', signed = null, sign = 'honk', member = {}, bot = false, guildId = 'g' } = {}) => {
    const replies = [];
    const keep = async (message) => { replies.push(message); };
    await command.execute({
      guildId,
      client,
      user: { id: from, username: from },
      member: { displayName: `Secret ${from}` },
      options: {
        getSubcommand: () => kind, getUser: () => ({ id: to, username: to, bot }), getMember: () => member && { displayName: `*${to}*`, ...member }, getString: () => sign, getBoolean: () => signed,
      },
      reply: keep, deferReply: keep, editReply: keep,
    });
    assert.equal(replies[0].flags, discord.MessageFlags.Ephemeral);
    assert.deepEqual(replies.at(-1).allowedMentions, { parse: [] });
    return replies.at(-1).content;
  };
  return { command, posts, drawn, run };
}

test('not with somebody who asked for peace or is a stranger, and only with a town channel', () => {
  const { world, play, balanceOf } = setup();
  const reason = (...args) => play(...args).reason;
  world.out.add('ola');
  assert.equal(reason('goose', 'ola', 'jan'), 'in-peace');
  assert.equal(reason('goose', 'jan', 'ola'), 'victim-out');
  world.strangers.add('bystander');
  assert.equal(reason('goose', 'jan', 'bystander'), 'victim-out');
  assert.equal(reason('goose', 'jan', 'jan'), 'self');
  world.channel = null;
  assert.equal(reason('goose', 'jan', 'kasia'), 'off');
  world.channel = 'paper';
  assert.equal(reason('sign', 'jan', 'kasia', { sign: 'toString' }), 'unknown');
  assert.equal(reason('toString', 'jan', 'kasia'), 'unknown');
  assert.equal(balanceOf('jan'), 5000);
  assert.equal(play('goose', 'jan', 'kasia').ok, true);
});

test('a prank costs its price once, however fast somebody presses', () => {
  const { play, balanceOf } = setup();
  assert.equal(play('goose', 'ola', 'jan').ok, true);
  assert.equal(play('goose', 'ola', 'jan').reason, 'received');
  assert.equal(balanceOf('ola'), 5000 - PRICES.goose);
  assert.equal(balanceOf('jan'), 5000, 'the victim pays nothing');
  const poor = setup({ balance: PRICES.sign - 1 });
  assert.deepEqual(poor.play('sign', 'ola', 'jan'), { ok: false, reason: 'funds', price: PRICES.sign });
  assert.equal(poor.balanceOf('ola'), PRICES.sign - 1);
  assert.deepEqual(poor.pranks.active('g', 'jan'), {});
});

test('one a day for a victim, two for a prankster, three invoices for a server, until midnight there', () => {
  const { world, play, pranks } = setup();
  assert.equal(play('invoice', 'ola', 'v1').ok, true);
  assert.equal(play('goose', 'jan', 'v1').reason, 'received');
  assert.equal(play('invoice', 'ola', 'v2').ok, true);
  assert.equal(play('goose', 'ola', 'v3').reason, 'played');
  assert.equal(play('invoice', 'jan', 'v3').ok, true);
  assert.equal(play('invoice', 'jan', 'v4').reason, 'invoices');
  assert.equal(play('goose', 'jan', 'v4').ok, true, 'only invoices have run out');
  assert.equal(pranks.play('other', { kind: 'invoice', from: person('ola'), to: person('v1') }).ok, true, 'every server counts for itself');
  // Half past eleven in the evening is still today, half past midnight is not.
  world.at = NOON + 11.5 * HOUR;
  assert.equal(play('goose', 'jan', 'v5').reason, 'played');
  world.at += HOUR;
  assert.equal(play('invoice', 'ola', 'v1').ok, true);
  assert.equal(LIMITS.invoices, 3);
});

test('a goose and a sign can stand together, but not two geese, and both are gone after 24 hours', () => {
  const { world, store, play, pranks, open } = setup();
  world.at = NOON + 11 * HOUR;
  const goose = play('goose', 'ola', 'jan', { signed: true });
  assert.equal(goose.until, world.at + DAY);
  world.at += 2 * HOUR;
  assert.equal(play('goose', 'ola', 'jan').reason, 'standing');
  const sign = play('sign', 'ola', 'jan');
  assert.deepEqual(pranks.active('g', 'jan'), { goose: { until: goose.until, by: 'OLA' }, sign: { until: sign.until, text: stories.SIGNS.honk } });
  assert.deepEqual(pranks.active('elsewhere', 'jan'), {});
  assert.deepEqual(pranks.active(null, 'jan'), {});
  assert.deepEqual(open().active('g', 'jan'), pranks.active('g', 'jan'), 'they survive a restart');
  world.at = goose.until;
  assert.deepEqual(Object.keys(pranks.active('g', 'jan')), ['sign']);
  world.at = sign.until;
  assert.deepEqual(pranks.active('g', 'jan'), {});
  play('goose', 'ola', 'kasia');
  const kept = store.get('g');
  assert.deepEqual(Object.keys(kept.active), ['kasia'], 'old entries are dropped');
  assert.deepEqual(kept.received, { kasia: 1 });
});

test('leaving the robbing game takes the goose away', () => {
  const { world, play, pranks } = setup();
  play('goose', 'ola', 'jan');
  assert.ok(pranks.active('g', 'jan').goose);
  world.out.add('jan');
  assert.deepEqual(pranks.active('g', 'jan'), {});
});

test('an unsigned prank keeps no name anywhere next to the victim', () => {
  const { store, play, pranks } = setup();
  const { invoice } = play('invoice', 'ola', 'jan');
  assert.equal(invoice.from, '');
  assert.ok(!buildInvoiceSvg(invoice).includes('OLA'));
  play('goose', 'ola', 'kasia');
  assert.deepEqual(Object.keys(pranks.active('g', 'kasia').goose), ['until']);
  assert.ok(!JSON.stringify(store.get('g')).includes('OLA'));
  assert.match(prankNews(pranks.active('g', 'kasia')), /^-# Nobody admits to the goose\. It leaves <t:\d+:R>\.$/);
});

test('undo gives back the BREAD and the day, once, and not a day that has started again', () => {
  const { world, store, play, balanceOf } = setup();
  const first = play('invoice', 'ola', 'jan');
  first.undo();
  first.undo();
  assert.equal(balanceOf('ola'), 5000);
  const { invoices, played, received } = store.get('g');
  assert.deepEqual([invoices, played.ola, received.jan], [0, 0, 0]);
  const late = play('invoice', 'ola', 'jan');
  world.at += DAY;
  play('invoice', 'kasia', 'jan');
  late.undo();
  assert.equal(balanceOf('ola'), 5000);
  assert.equal(store.get('g').invoices, 1);
  assert.equal(store.get('g').received.jan, 1);
});

test('/prank goose and sign answer only the prankster, by display name', async () => {
  const base = setup();
  const { run, posts } = commandFor(base);
  const goose = await run('goose');
  assert.match(goose, /^🪿 Paid 250 BREAD\..*\*\*\\\*jan\\\*\*\*.*told nothing/);
  assert.match(await run('sign', { to: 'kasia', signed: true }), /Paid 300 BREAD\..*"HONK IF THEY OWE YOU".*Your name is on the back/);
  assert.equal(base.pranks.active('g', 'kasia').sign.by, 'Secret ola');
  assert.match(prankNews(base.pranks.active('g', 'kasia')), /The sign is from \*\*Secret ola\*\*/);
  assert.equal(posts.length, 0);
  assert.equal(base.balanceOf('ola'), 5000 - 550);
});

test('/prank refuses politely, for free, and in private', async () => {
  const base = setup();
  const { run, posts } = commandFor(base);
  assert.match(await run('goose', { guildId: null }), /need a server/);
  assert.match(await run('goose', { bot: true }), /Bots have no shame/);
  assert.match(await run('goose', { member: null }), /not on this server any more/);
  assert.match(await run('goose', { to: 'ola' }), /yourself for free/);
  base.world.out.add('jan');
  assert.match(await run('invoice'), /off limits/i);
  assert.match(await run('invoice', { from: 'jan', to: 'ola' }), /`\/rob peace`/);
  base.world.channel = null;
  assert.match(await run('invoice', { to: 'kasia' }), /no town channel/);
  assert.equal(base.balanceOf('ola'), 5000);
  assert.equal(posts.length, 0);
});

test('an invoice goes to the town channel without a ping and without the sender', async () => {
  const base = setup();
  const { run, posts, drawn } = commandFor(base);
  assert.match(await run('invoice'), /^🧾 Paid 200 BREAD\..*<#paper>\. Your name is not on it\.$/);
  assert.deepEqual(posts[0].allowedMentions, { parse: [] });
  assert.equal(posts[0].content, '🧾 Post for **\\*jan\\***. It is only an invoice.');
  assert.ok(!JSON.stringify([posts[0], drawn[0]]).match(/ola/i));
  await run('invoice', { to: 'kasia', signed: true });
  assert.equal(drawn[1].from, 'Secret ola');
  assert.ok(buildInvoiceSvg(drawn[1]).includes('Secret ola'));
});

test('an invoice that cannot be posted or drawn costs nothing and does not count', async (t) => {
  const warned = t.mock.method(console, 'warn', () => {});
  const base = setup();
  const locked = commandFor(base, { fail: Object.assign(new Error('Missing Access'), { code: 50013 }) });
  assert.match(await locked.run('invoice'), /not allowed to post.*200 BREAD back/);
  assert.equal(warned.mock.callCount(), 0);
  assert.match(await commandFor(base, { fail: new Error('offline') }).run('invoice'), /lost in the post.*200 BREAD back/);
  assert.match(await commandFor(base, { renderInvoice: async () => { throw new Error('no sharp'); } }).run('invoice'), /200 BREAD back/);
  assert.equal(warned.mock.callCount(), 2);
  assert.equal(base.balanceOf('ola'), 5000);
  const working = commandFor(base);
  assert.match(await working.run('invoice'), /^🧾 Paid 200/);
  assert.equal(base.store.get('g').invoices, 1);
});

test('two presses at once send one invoice and charge once', async () => {
  const base = setup();
  const { run, posts } = commandFor(base);
  const answers = await Promise.all([run('invoice'), run('invoice')]);
  assert.equal(posts.length, 1);
  assert.equal(answers.filter((text) => /^🧾 Paid/.test(text)).length, 1);
  assert.equal(base.balanceOf('ola'), 4800);
});

test('names stay on one line, are escaped, and cannot break the page', async () => {
  const { play, pranks } = setup();
  const nasty = `<b>"&\n@everyone \u202e\u0007${'W'.repeat(80)}`;
  const { invoice } = pranks.play('g', { kind: 'invoice', from: { id: 'ola', name: nasty }, to: { id: 'jan', name: nasty }, signed: true });
  for (const name of [invoice.to, invoice.from]) {
    assert.ok([...name].length <= 32);
    assert.doesNotMatch(name, /\n|\p{C}/u);
  }
  const svg = buildInvoiceSvg(invoice);
  assert.ok(!svg.includes('<b>') && svg.includes('&lt;b&gt;&quot;&amp;'));
  const image = await renderInvoice(invoice);
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
  assert.ok(image.length < 200_000);
  assert.equal(pranks.play('g', { kind: 'invoice', from: { id: 'ola', name: '' }, to: { id: 'kasia', name: '\u200b' } }).invoice.to, 'Somebody');
  assert.equal(play('goose', 'jan', 'ewa').ok, true);
  assert.match(prankNews({ goose: { until: NOON, by: '**[x](http://y)**' } }), /from \*\*\\\*\\\*\\\[x\]/);
});

test('every invoice adds up and says three times that nobody pays it, and a week of them does not repeat', () => {
  const { world, play } = setup({ balance: 1e6 });
  const seen = [];
  for (let day = 0; day < 9; day += 1) {
    const { invoice } = play('invoice', 'ola', 'jan');
    world.at += DAY;
    seen.push(invoice);
    assert.ok(invoice.items.length >= 3 && invoice.items.length <= 5);
    assert.equal(invoice.total, invoice.items.reduce((sum, { amount }) => sum + amount, 0));
    const svg = buildInvoiceSvg(invoice);
    for (const text of ['Payable: never', 'This is a prank. Nobody owes anybody any BREAD.', 'Nobody admits to it']) assert.ok(svg.includes(text), text);
  }
  const unique = (list) => assert.equal(new Set(list).size, list.length);
  unique(seen.map(({ company }) => company.name));
  unique(seen.map(({ finePrint }) => finePrint));
  unique(seen.slice(0, 7).flatMap(({ items }) => items.map(({ text }) => text)));
});

test('there is enough to say, it fits, and none of it has a dash', () => {
  const { SIGNS, GOOSE_CAPTIONS, COMPANIES, LINE_ITEMS, FINE_PRINT, STAMPS, SIGNATORIES } = stories;
  assert.ok(LINE_ITEMS.length >= 40 && COMPANIES.length >= 10 && FINE_PRINT.length >= 12 && Object.keys(SIGNS).length >= 8);
  assert.doesNotMatch(JSON.stringify(stories), /[\u2013\u2014]/);
  for (const list of [LINE_ITEMS.map(([text]) => text), COMPANIES.map(([name]) => name), FINE_PRINT, Object.values(SIGNS)]) assert.equal(new Set(list).size, list.length);
  for (const [text, amount] of LINE_ITEMS) assert.ok(text.length <= 56 && Number.isInteger(amount) && amount >= 0, text);
  for (const [name, trade] of COMPANIES) assert.ok(name.length <= 30 && trade.length <= 36, name);
  for (const text of FINE_PRINT) assert.ok(text.length <= 90, text);
  for (const text of STAMPS) assert.ok(text.length <= 19, text);
  for (const text of GOOSE_CAPTIONS) assert.ok(text.length <= 28, text);
  for (const [name, role] of SIGNATORIES) assert.ok(name.length <= 16 && role.length <= 26, name);
  for (const text of Object.values(SIGNS)) assert.match(text, /^[A-Z ]+$/);
});
