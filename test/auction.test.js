const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-auction-'));
process.chdir(tempDir);
process.env.STATS_TIME_ZONE = 'Europe/Warsaw';
const discord = require('discord.js');
const economy = require('../src/games/economy');
const {
  createAuction, createAuctionScheduler, minimumOf, raiseOf, saleMessage, weekendOf, EDIT_GAP_MS, LATE_MS,
} = require('../src/games/auction');
const { LOTS, SOLD, lotOf, numberOf } = require('../src/games/auctionLots');
const { lotCanvas, DRAWN, SIZE } = require('../src/games/auctionArt');
const { buildAuctionSvg, renderAuctionImage, widthOf } = require('../src/games/auctionRenderer');
const { createAuctionCommands } = require('../src/commands/domains/auction');
const { FileStore } = require('../src/state/fileStore');
const { closeDatabases, getDatabase } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const WEEK = 7 * 24 * HOUR;
const FRIDAY = Date.parse('2026-03-13T19:00:00+01:00');
const SUNDAY = Date.parse('2026-03-15T20:00:00+01:00');

const ada = { userId: 'ada', name: 'Ada' };
const bob = { userId: 'bob', name: 'Bob' };
const cy = { userId: 'cy', name: 'Cy' };

let files = 0;
/** An auction with fake wallets and a clock that only moves when told to. */
function setup({ wallets = { ada: 10_000, bob: 10_000, cy: 10_000 }, channel = 'paper', file = `auction-${files += 1}.json`, lot = LOTS[0].id } = {}) {
  const clock = { at: FRIDAY };
  const config = { townChannelId: channel };
  const store = new FileStore(file, {});
  const timers = [];
  const purse = {
    getBalance: (id) => wallets[id] ?? 0,
    hasBalance: (id, sum) => (wallets[id] ?? 0) >= sum,
    addBalance: (id, sum) => { wallets[id] = (wallets[id] ?? 0) + sum; },
    removeBalance: (id, sum) => { wallets[id] = (wallets[id] ?? 0) - sum; },
  };
  const options = {
    store,
    economy: purse,
    town: { channelOf: () => config.townChannelId },
    now: () => clock.at,
    random: () => LOTS.findIndex(({ id }) => id === lot) / LOTS.length + 1e-6,
    schedule: (run, ms) => {
      const timer = { run, at: clock.at + ms };
      timers.push(timer);
      return timer;
    },
    unschedule: (timer) => { timers.splice(timers.indexOf(timer), 1); },
  };
  const total = (id = 'g') => Object.values(wallets).reduce((sum, one) => sum + one, 0) + (store.get(id)?.current?.bid?.amount ?? 0);
  /** Moves the clock, and lets everything that was waiting for it happen. */
  const pass = async (ms) => {
    clock.at += ms;
    for (const timer of timers.filter(({ at }) => at <= clock.at)) {
      timers.splice(timers.indexOf(timer), 1);
      timer.run();
    }
    await settled();
  };
  return { clock, config, store, wallets, options, timers, total, pass, auction: createAuction(options) };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));
const refusal = (code) => Object.assign(new Error('No'), { code });

function guild({ sendable = true, fail = {} } = {}) {
  const sent = [];
  const edits = [];
  const channel = (id) => ({
    id,
    isTextBased: () => true,
    isSendable: () => sendable,
    send: async (message) => {
      if (fail.send) throw fail.send;
      sent.push({ channel: id, ...message });
      return { id: `m${sent.length}` };
    },
    messages: {
      edit: async (messageId, message) => {
        if (fail.edit) throw fail.edit;
        edits.push({ channel: id, messageId, ...message });
      },
    },
  });
  const channels = new Map([['paper', channel('paper')], ['other', channel('other')]]);
  const guilds = new Map([['g', { channels: { cache: channels } }]]);
  return { sent, edits, fail, channels, guilds, client: { guilds: { cache: guilds } } };
}

function scheduler(world, client, more = {}) {
  const drawn = [];
  const made = createAuctionScheduler({
    client,
    listConfigs: () => [['g', world.config]],
    now: () => world.clock.at,
    auction: world.auction,
    render: async (id) => {
      drawn.push(id);
      return Buffer.from('png');
    },
    ...more,
  });
  return { ...made, drawn };
}

async function silently(work) {
  const { warn, error } = console;
  console.warn = () => {};
  console.error = () => {};
  try {
    return await work();
  } finally {
    Object.assign(console, { warn, error });
  }
}

const words = (message) => message.embeds[0].data.description;

// ---- Money --------------------------------------------------------------------------------

test('a bid is paid at once, and the last one comes back at once', () => {
  const { auction, wallets, total } = setup();
  const before = total();
  auction.open('g');
  const first = auction.bid('g', ada, 450);
  assert.equal(first.ok, true);
  assert.equal(wallets.ada, 9550);
  assert.equal(auction.bid('g', bob, 500).ok, true);
  assert.deepEqual([wallets.ada, wallets.bob, total()], [10_000, 9500, before]);
  assert.equal(auction.bid('g', ada, 'all').amount, 10_000);
  assert.deepEqual([wallets.ada, wallets.bob, total()], [0, 10_000, before]);
});

test('the winner pays once, the BREAD is gone, and settling again changes nothing', () => {
  const { auction, clock, wallets } = setup();
  auction.open('g');
  auction.bid('g', ada, 450);
  auction.bid('g', bob, 600);
  assert.equal(auction.settle('g'), null, 'not over yet');
  clock.at = SUNDAY;
  const { lot, sold } = auction.settle('g');
  assert.equal(lot.id, LOTS[0].id);
  assert.deepEqual([sold.userId, sold.price], ['bob', 600]);
  assert.equal(auction.settle('g'), null);
  assert.deepEqual([wallets.ada, wallets.bob], [10_000, 9400]);
});

test('two presses of the same button are one bid and one refusal', () => {
  const { auction, wallets, total } = setup();
  const before = total();
  const sale = auction.open('g');
  const least = minimumOf(sale);
  const results = [ada, bob].map((who) => auction.bid('g', who, least, sale.week));
  assert.equal(results[0].ok, true);
  assert.equal(results[1].reason, 'low');
  assert.equal(auction.bid('g', ada, least, sale.week).reason, 'yours', 'the same person pressing twice pays once');
  assert.deepEqual([wallets.ada, wallets.bob, total()], [10_000 - least, 10_000, before]);
});

test('nobody bids against themselves, below the minimum, nonsense, or more than they have', () => {
  const { auction, wallets, total } = setup({ wallets: { ada: 1000, bob: 460, cy: -300 } });
  const before = total();
  auction.open('g');
  assert.equal(auction.bid('g', ada, 449).reason, 'low');
  for (const sum of [NaN, -500, 0, 500.5, Infinity]) assert.equal(auction.bid('g', ada, sum).reason, 'amount', String(sum));
  assert.equal(auction.bid('g', ada, 1001).reason, 'funds');
  assert.equal(auction.bid('g', cy, 450).reason, 'funds');
  assert.equal(auction.bid('g', cy, 'all').reason, 'funds');
  assert.equal(auction.bid('g', ada, 450).ok, true);
  assert.equal(auction.bid('g', ada, 900).reason, 'yours');
  const poor = auction.bid('g', bob, 'all');
  assert.deepEqual([poor.reason, poor.least, poor.balance], ['funds', 475, 460]);
  assert.deepEqual([wallets.ada, wallets.bob, wallets.cy, total()], [550, 460, -300, before]);
});

test('a restart loses no bid and pays nobody twice, even without a clean goodbye', () => {
  const file = 'auction-restart.json';
  const { options, clock } = setup({ file });
  const real = { ...options, economy };
  economy.addBalance('ada', 5000);
  economy.addBalance('bob', 5000);
  const auction = createAuction(real);
  auction.open('g');
  auction.bid('g', ada, 1000);
  auction.bid('g', bob, 2000);

  // What is on disk right now, with every delayed save still waiting.
  const stored = (name) => JSON.parse(getDatabase().prepare('SELECT value FROM key_value_store WHERE namespace = ?').get(name).value);
  assert.deepEqual([stored('economy').ada.balance, stored('economy').bob.balance], [5000, 3000]);
  assert.equal(stored('auction-restart').g.current.bid.userId, 'bob');

  const woken = createAuction({ ...real, store: new FileStore(file, {}) });
  assert.equal(woken.open('g'), null, 'the sale is still the same one');
  assert.equal(woken.bid('g', ada, 2500).ok, true);
  assert.deepEqual([economy.getBalance('ada'), economy.getBalance('bob')], [2500, 5000]);
  clock.at = SUNDAY + HOUR;
  assert.equal(woken.settle('g').sold.price, 2500);
  const again = createAuction({ ...real, store: new FileStore(file, {}) });
  assert.equal(again.settle('g'), null);
  assert.deepEqual([economy.getBalance('ada'), economy.getBalance('bob')], [2500, 5000]);
  assert.equal(again.trophies('ada').length, 1);
});

test('one wallet, many servers: every server has its own sale', () => {
  const { auction, wallets, total } = setup({ wallets: { ada: 1000, bob: 1000 } });
  auction.open('g');
  auction.open('h');
  assert.equal(auction.bid('g', ada, 600).ok, true);
  assert.equal(auction.bid('h', ada, 600).reason, 'funds');
  assert.equal(auction.bid('h', bob, 600).ok, true);
  assert.deepEqual([wallets.ada, wallets.bob, total('g')], [400, 400, 1400]);
});

test('money holds together through a weekend of random bids', () => {
  const { auction, clock, total, wallets } = setup({ wallets: { ada: 3000, bob: 4000, cy: 5000 } });
  const before = total();
  auction.open('g');
  let seed = 7;
  const next = (below) => { seed = (seed * 48_271) % 2_147_483_647; return seed % below; };
  for (let i = 0; i < 400; i += 1) {
    clock.at += next(9 * MINUTE);
    auction.bid('g', [ada, bob, cy][next(3)], next(12) ? next(5000) : 'all');
    assert.equal(total(), before);
    assert.ok(Object.values(wallets).every((sum) => sum >= 0));
  }
  clock.at = SUNDAY + HOUR;
  const { sold } = auction.settle('g');
  assert.equal(Object.values(wallets).reduce((sum, one) => sum + one, 0), before - sold.price);
});

test('the smallest raise is 25 or 5%, whichever is more, in numbers one can say', () => {
  const sale = (sum) => ({ lotId: LOTS[0].id, bid: sum && { amount: sum } });
  assert.equal(minimumOf(sale(0)), LOTS[0].price);
  assert.deepEqual([200, 450, 1000, 1337, 12_345].map((sum) => minimumOf(sale(sum))), [225, 475, 1050, 1425, 13_000]);
  for (let sum = 200; sum < 60_000; sum += 37) {
    const least = minimumOf(sale(sum));
    assert.ok(least >= sum + 25 && least >= sum * 1.05, String(sum));
    assert.ok(raiseOf(sale(sum)) > least, String(sum));
  }
  assert.ok(LOTS.every(({ id, price }) => raiseOf({ lotId: id, bid: null }) > price));
});

// ---- The clock ----------------------------------------------------------------------------

test('it opens on Friday at seven and once a weekend', () => {
  const { auction, clock } = setup();
  clock.at = FRIDAY - 1;
  assert.equal(auction.open('g'), null);
  assert.equal(auction.opensAt('g'), FRIDAY);
  clock.at = FRIDAY;
  const sale = auction.open('g');
  assert.deepEqual([sale.week, sale.endsAt, sale.latestAt], ['2026-03-13', SUNDAY, SUNDAY + HOUR]);
  assert.equal(auction.open('g'), null);
  clock.at = SUNDAY;
  auction.settle('g');
  assert.equal(auction.open('g'), null, 'not a second one the same Sunday');
  assert.equal(auction.opensAt('g'), FRIDAY + WEEK);
  clock.at = FRIDAY + 4 * 24 * HOUR;
  assert.equal(auction.open('g'), null, 'Tuesday');
  assert.equal(auction.opensAt('g'), FRIDAY + WEEK);
  clock.at = FRIDAY + WEEK;
  assert.equal(auction.open('g').week, '2026-03-20');
});

test('both clock changes leave the opening and the end where the local clock says', () => {
  const spring = weekendOf(Date.parse('2026-03-28T12:00:00+01:00'));
  assert.deepEqual([spring.opens, spring.ends, spring.latest], ['2026-03-27T19:00:00+01:00', '2026-03-29T20:00:00+02:00', '2026-03-29T21:00:00+02:00'].map(Date.parse));
  const autumn = weekendOf(Date.parse('2026-10-25T02:30:00+01:00'));
  assert.deepEqual([autumn.week, autumn.opens, autumn.ends], ['2026-10-23', Date.parse('2026-10-23T19:00:00+02:00'), Date.parse('2026-10-25T20:00:00+01:00')]);
  // From one weekend into the next, across the change and across a new year.
  const { auction, clock } = setup();
  clock.at = Date.parse('2026-03-29T21:30:00+02:00');
  assert.equal(auction.opensAt('g'), Date.parse('2026-04-03T19:00:00+02:00'));
  clock.at = Date.parse('2026-10-22T10:00:00+02:00');
  assert.equal(auction.opensAt('g'), Date.parse('2026-10-23T19:00:00+02:00'));
  assert.equal(weekendOf(Date.parse('2027-01-02T12:00:00+01:00')).opens, Date.parse('2027-01-01T19:00:00+01:00'));
});

test('a late bid moves the end by five minutes, and never past nine', () => {
  const { auction, clock } = setup({ wallets: { ada: 1e6, bob: 1e6 } });
  auction.open('g');
  clock.at = SUNDAY - LATE_MS;
  const calm = auction.bid('g', ada, 450);
  assert.deepEqual([calm.extended, calm.sale.endsAt], [false, SUNDAY]);
  clock.at = SUNDAY - 1000;
  const late = auction.bid('g', bob, 500);
  assert.deepEqual([late.extended, late.sale.endsAt], [true, SUNDAY - 1000 + LATE_MS]);
  clock.at = SUNDAY;
  assert.equal(auction.settle('g'), null, 'the hammer waits');
  let turn = 0;
  while (clock.at < SUNDAY + HOUR) {
    const { sale, ok } = auction.bid('g', [ada, bob][turn % 2], minimumOf(auction.current('g')));
    assert.ok(ok);
    assert.ok(sale.endsAt <= SUNDAY + HOUR);
    clock.at += 4 * MINUTE;
    turn += 1;
  }
  assert.equal(auction.current('g').endsAt, SUNDAY + HOUR);
  assert.equal(auction.bid('g', cy, 100_000).reason, 'over');
  assert.ok(auction.settle('g').sold);
});

test('asleep over the end, it settles on waking and keeps to what was agreed', async () => {
  const world = setup();
  const { sent, edits, client } = guild();
  await scheduler(world, client).check();
  world.auction.bid('g', ada, 450);
  world.clock.at = SUNDAY + 40 * HOUR;
  assert.equal(world.auction.bid('g', bob, 5000).reason, 'over', 'no bids after the end, settled or not');
  await scheduler(world, client).check();
  assert.equal(world.auction.trophies('ada').length, 1);
  assert.equal(sent.length, 2);
  assert.deepEqual(edits.at(-1).components, []);
});

test('asleep all weekend, that week is skipped', async () => {
  const world = setup();
  const { sent, client } = guild();
  for (const at of [SUNDAY - HOUR, SUNDAY + HOUR, SUNDAY + 20 * HOUR]) {
    world.clock.at = at;
    await scheduler(world, client).check();
  }
  assert.equal(sent.length, 0);
  world.clock.at = SUNDAY - 26 * HOUR;
  await scheduler(world, client).check();
  assert.equal(sent.length, 1, 'waking up on Saturday is early enough');
});

// ---- The lots -----------------------------------------------------------------------------

test('a server sells every lot once before anything comes round again', () => {
  const world = setup({ wallets: { ada: 1e9 } });
  const auction = createAuction({ ...world.options, random: Math.random });
  const seen = [];
  for (let week = 0; week < LOTS.length + 1; week += 1) {
    world.clock.at = weekendOf(FRIDAY + week * WEEK + 2 * HOUR).opens;
    const sale = auction.open('g');
    seen.push(sale.lotId);
    assert.equal(sale.edition, week < LOTS.length ? 1 : 2);
    auction.bid('g', ada, 'all');
    world.wallets.ada = 1e9;
    world.clock.at = sale.endsAt;
    auction.settle('g');
  }
  assert.equal(new Set(seen.slice(0, LOTS.length)).size, LOTS.length);
  assert.equal(auction.trophies('ada').length, LOTS.length + 1);
  assert.match(saleMessage({ ...sample(), edition: 2 }).embeds[0].data.footer.text, /Edition 2/);
});

const sample = () => ({
  week: '2026-03-13', lotId: LOTS[0].id, edition: 1, openedAt: FRIDAY, endsAt: SUNDAY, latestAt: SUNDAY + HOUR, channelId: 'paper', messageId: 'm1', bid: null, bids: 0, shown: 0,
});

test('nobody wanted it: the message says so, nothing is posted, and the lot can come back', async () => {
  const world = setup();
  const { sent, edits, client } = guild();
  const { check } = scheduler(world, client);
  await check();
  const { lotId } = world.auction.current('g');
  world.clock.at = SUNDAY;
  await check();
  assert.equal(sent.length, 1);
  assert.match(words(edits[0]), /^Nobody wanted it/);
  assert.deepEqual(edits[0].components, []);
  assert.deepEqual([world.store.get('g').sold, world.store.get('g').closing], [[], null]);
  world.clock.at = FRIDAY + WEEK;
  assert.notEqual(world.auction.open('g').lotId, lotId, 'but not the very next week');
  world.clock.at = SUNDAY + WEEK;
  world.auction.settle('g');
  world.clock.at = FRIDAY + 2 * WEEK;
  assert.equal(world.auction.open('g').lotId, lotId);
});

test('trophies follow a person from server to server, oldest first', () => {
  const { auction, clock } = setup();
  auction.open('g');
  auction.open('h');
  auction.bid('g', ada, 700);
  auction.bid('h', bob, 500);
  clock.at = SUNDAY;
  auction.settle('g');
  auction.settle('h');
  clock.at = FRIDAY + WEEK;
  const second = auction.open('h');
  auction.bid('h', ada, 5000);
  clock.at = SUNDAY + WEEK;
  auction.settle('h');
  const [one, two, ...rest] = auction.trophies('ada');
  assert.deepEqual(one, { id: LOTS[0].id, name: LOTS[0].name, guildId: 'g', price: 700, at: SUNDAY, edition: 1 });
  assert.deepEqual([two.id, two.guildId, two.price], [second.lotId, 'h', 5000]);
  assert.equal(rest.length, 0);
  assert.deepEqual(auction.trophies('cy'), []);
});

// ---- Discord ------------------------------------------------------------------------------

test('one post when it opens, one when it ends, and no pings in either', async () => {
  const world = setup();
  const { sent, edits, client } = guild();
  const { check, drawn } = scheduler(world, client);
  assert.equal(await check(), 1);
  assert.equal(await check(), 0);
  assert.deepEqual(drawn, [LOTS[0].id]);
  const [post] = sent;
  assert.deepEqual(post.allowedMentions, { parse: [] });
  assert.equal(post.files.length, 1);
  const buttons = post.components[0].toJSON().components;
  assert.deepEqual(buttons.map(({ label }) => label), ['Bid 450', 'Raise a lot: 565', 'Own amount']);
  assert.ok(buttons.every(({ custom_id: id }) => id.startsWith('auction:') && id.length <= 100));

  world.auction.bid('g', { userId: 'ada', name: '@everyone **[x](https://a.bc)**' }, 1500);
  world.clock.at = SUNDAY;
  assert.equal(await check(), 1);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].allowedMentions, { parse: [], repliedUser: false });
  assert.equal(sent[1].reply.messageReference, 'm1');
  assert.ok(sent[1].content.includes('1,500') && sent[1].content.includes(LOTS[0].name));
  assert.ok(sent[1].content.includes('\\[x](https'), 'a name is not a link');
  assert.match(words(edits.at(-1)), /^Sold to .* for \*\*1,500/);
  assert.equal(await check(), 0);
  assert.equal(drawn.length, 1, 'the picture is drawn once');
});

test('however fast the bids come, the message is edited every few seconds and ends on the last one', async () => {
  const world = setup({ wallets: { ada: 1e9, bob: 1e9 } });
  const { edits, client } = guild();
  await scheduler(world, client).check();
  const bids = async (count) => {
    for (let i = 0; i < count; i += 1) {
      const sale = world.auction.current('g');
      assert.ok(world.auction.bid('g', sale.bid?.userId === 'ada' ? bob : ada, minimumOf(sale)).ok);
      world.auction.refresh(client, 'g');
      await world.pass(100);
    }
  };
  await bids(20);
  assert.equal(edits.length, 1);
  await world.pass(EDIT_GAP_MS);
  assert.equal(edits.length, 2);
  assert.match(words(edits[1]), /20 bids so far/);
  assert.ok(edits.every((edit) => !('files' in edit) && !('attachments' in edit)), 'the picture stays as it is');
  await world.pass(EDIT_GAP_MS);
  await world.pass(EDIT_GAP_MS);
  assert.equal(edits.length, 2, 'nothing new, nothing to edit');
  assert.equal(world.timers.length, 0);
});

test('an edit that was still waiting does not bring the buttons back after the end', async () => {
  const world = setup();
  const { edits, client } = guild();
  const { check } = scheduler(world, client);
  await check();
  world.clock.at = SUNDAY - 1000;
  world.auction.bid('g', ada, 450);
  world.auction.refresh(client, 'g');
  world.auction.bid('g', bob, 500);
  world.auction.refresh(client, 'g');
  world.clock.at = SUNDAY + LATE_MS;
  await check();
  await world.pass(HOUR);
  assert.deepEqual(edits.at(-1).components, []);
  assert.equal(world.timers.length, 0);
});

test('a bid right before a restart still reaches the message', async () => {
  const world = setup();
  const { edits, client } = guild();
  await scheduler(world, client).check();
  world.auction.bid('g', ada, 450);
  await scheduler({ ...world, auction: createAuction(world.options) }, client).check();
  await settled();
  assert.match(words(edits[0]), /Ada/);
});

test('without permission nothing breaks, and it is tried again only now and then', async () => {
  const world = setup();
  const { client, fail, sent } = guild({ fail: { send: refusal(50013) } });
  const { check, drawn } = scheduler(world, client);
  await check();
  await check();
  assert.equal(drawn.length, 1);
  fail.send = null;
  world.clock.at += 11 * MINUTE;
  assert.equal(await check(), 1);
  assert.equal(sent.length, 1);

  const shut = setup();
  await scheduler(shut, guild({ sendable: false }).client).check();
  assert.equal(shut.auction.current('g'), null);
});

test('deleted message, changed, closed or missing channel, and a server that is gone: the winner still gets it', async () => {
  const troubles = {
    'message deleted': (world, server) => { server.fail.edit = refusal(10008); },
    'channel moved': (world) => { world.config.townChannelId = 'other'; },
    'channel deleted': (world, server) => { server.channels.delete('paper'); },
    'permission taken': (world, server) => { Object.assign(server.fail, { edit: refusal(50001), send: refusal(50013) }); },
    'town channel switched off': (world) => { world.config.townChannelId = null; },
    'bot removed': (world, server) => { server.guilds.delete('g'); },
    'Discord down': (world, server) => { Object.assign(server.fail, { edit: new Error('503'), send: new Error('503') }); },
  };
  await silently(async () => {
    for (const [name, cause] of Object.entries(troubles)) {
      const world = setup();
      const server = guild();
      const { check } = scheduler(world, server.client);
      await check();
      world.auction.bid('g', ada, 450);
      world.auction.bid('g', bob, 600);
      cause(world, server);
      world.clock.at = SUNDAY;
      await check();
      assert.deepEqual([world.wallets.ada, world.wallets.bob], [10_000, 9400], name);
      assert.equal(world.auction.trophies('bob').length, 1, name);
      for (let i = 0; i < 12; i += 1) {
        world.clock.at += 11 * MINUTE;
        await check();
      }
      assert.deepEqual(world.auction.busy(), [], `${name}: it lets go in the end`);
      const told = server.sent.slice(1).map(({ channel }) => channel);
      const expected = { 'message deleted': ['paper'], 'channel moved': ['other'] }[name] ?? [];
      assert.deepEqual(told, expected, name);
    }
  });
});

test('the result is told once, also when the first try hits a hiccup', async () => {
  const world = setup();
  const { client, fail, sent, edits } = guild();
  const { check } = scheduler(world, client);
  await check();
  world.auction.bid('g', ada, 450);
  world.clock.at = SUNDAY;
  fail.send = new Error('503');
  await silently(check);
  assert.equal(sent.length, 1);
  fail.send = null;
  world.clock.at += 11 * MINUTE;
  await check();
  world.clock.at += 11 * MINUTE;
  await check();
  assert.deepEqual([sent.length, edits.length], [2, 1]);
});

test('no town channel, no auction, and servers that are not allowed are left alone', async () => {
  const off = setup({ channel: null });
  const { sent, client } = guild();
  await scheduler(off, client).check();
  assert.equal(off.auction.open('g'), null);
  const banned = setup();
  await scheduler(banned, client, { isAllowed: () => false }).check();
  assert.equal(sent.length, 0);
});

test('the scheduler starts and stops like the others', async () => {
  const world = setup();
  const { sent, client } = guild();
  const { run, stop } = scheduler(world, client);
  run();
  run();
  await settled();
  stop();
  stop();
  assert.equal(sent.length, 1);
});

// ---- The command and the buttons ----------------------------------------------------------

function press(world, { customId, user = ada, value, member = { displayName: user.name }, bot = false, client = guild().client }) {
  const [command] = createAuctionCommands({ ...discord, auction: world.auction, town: world.options.town });
  const answers = [];
  const interaction = {
    guildId: 'g',
    customId,
    client,
    member,
    user: { id: user.userId, username: user.name, bot },
    fields: { getTextInputValue: () => value },
    reply: async (message) => { answers.push(message); },
    showModal: async (modal) => { answers.push(modal.toJSON()); },
  };
  return (customId ? command.handleComponent(interaction) : command.execute(interaction)).then(() => answers);
}

test('the buttons and the form bid what they say', async () => {
  const world = setup();
  const { week } = world.auction.open('g');
  const [bid] = await press(world, { customId: `auction:bid:${week}:450` });
  assert.match(bid.content, /450/);
  assert.equal(bid.flags, discord.MessageFlags.Ephemeral);
  const [slow] = await press(world, { customId: `auction:bid:${week}:450`, user: bob });
  assert.match(slow.content, /475/);
  await press(world, { customId: `auction:raise:${week}:565`, user: bob });
  assert.equal(world.auction.current('g').bid.amount, 565);
  const [form] = await press(world, { customId: `auction:own:${week}` });
  assert.equal(form.custom_id, `auction:modal:${week}`);
  assert.ok(form.components[0].components[0].label.length <= 45);
  await press(world, { customId: form.custom_id, value: '1,200' });
  assert.equal(world.auction.current('g').bid.amount, 1200);
  const [odd] = await press(world, { customId: form.custom_id, value: 'my house', user: bob });
  assert.match(odd.content, /whole number/);
  await press(world, { customId: form.custom_id, value: 'ALL', user: bob });
  assert.deepEqual([world.wallets.ada, world.wallets.bob], [10_000, 0]);
});

test('bots, strangers and buttons from last week do not bid', async () => {
  const world = setup();
  const { week } = world.auction.open('g');
  for (const more of [{ bot: true }, { member: null }]) {
    const [answer] = await press(world, { customId: `auction:bid:${week}:450`, ...more });
    assert.match(answer.content, /Only people from this server/);
  }
  for (const customId of ['auction:bid:2026-03-06:450', 'auction:own:2026-03-06']) {
    const [old] = await press(world, { customId });
    assert.match(old.content, /already down/);
  }
  assert.equal(world.auction.current('g').bid, null);
});

test('/auction shows the lot with a way there, or when the next one comes', async () => {
  const world = setup();
  world.clock.at = FRIDAY - HOUR;
  const [early] = await press(world, {});
  assert.ok(early.content.includes(`<t:${FRIDAY / 1000}:R>`) && early.content.includes('<#paper>'));
  world.clock.at = FRIDAY;
  const [soon] = await press(world, {});
  assert.match(soon.content, /being carried in/);
  const { week } = world.auction.open('g');
  assert.match(words((await press(world, {}))[0]), /no message/);
  world.auction.posted('g', week, 'paper', 'm1');
  const [now] = await press(world, {});
  assert.match(words(now), /channels\/g\/paper\/m1/);
  assert.equal(now.flags, discord.MessageFlags.Ephemeral);
  world.clock.at = SUNDAY;
  assert.match((await press(world, {}))[0].content, /just come down/);
  const none = setup({ channel: null });
  assert.match((await press(none, {}))[0].content, /town_channel/);
});

// ---- The catalogue and the pictures -------------------------------------------------------

test('the catalogue is long, short on words, and free of long dashes', () => {
  assert.ok(LOTS.length >= 32);
  for (const key of ['id', 'name', 'line', 'from']) assert.equal(new Set(LOTS.map((lot) => lot[key])).size, LOTS.length, key);
  for (const { id, name, line, from, price } of LOTS) {
    assert.ok(name.length <= 40, id);
    assert.ok(line.length <= 140, `${id}: ${line.length}`);
    assert.ok(from.length <= 80, id);
    assert.ok(Number.isInteger(price) && price >= 200 && price <= 2000 && price % 50 === 0, id);
    assert.equal(numberOf(id), LOTS.indexOf(lotOf(id)) + 1);
  }
  assert.ok(SOLD.every((line) => ['{who}', '{lot}', '{price}'].every((part) => line.includes(part))));
  const own = ['games/auction', 'games/auctionLots', 'games/auctionArt', 'games/auctionRenderer', 'commands/domains/auction'];
  for (const name of own) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'src', `${name}.js`), 'utf8'), /[\u2013\u2014]/, name);
});

test('every lot has its own drawing that fits its frame', () => {
  assert.deepEqual([...DRAWN].sort(), LOTS.map(({ id }) => id).sort());
  const pictures = new Set();
  for (const { id } of LOTS) {
    const canvas = lotCanvas(id);
    const colours = new Set();
    let filled = 0;
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const colour = canvas.at(x, y);
        if (!colour) continue;
        assert.match(colour, /^#[0-9a-f]{6}$/i, `${id} at ${x},${y}`);
        colours.add(colour);
        filled += 1;
      }
    }
    assert.ok(filled > SIZE * SIZE * 0.12, `${id} is nearly empty: ${filled}`);
    assert.ok(colours.size >= 4 && colours.size <= 24, `${id} has ${colours.size} colours`);
    pictures.add(canvas.svg());
  }
  assert.equal(pictures.size, LOTS.length);
});

test('every text fits its line in the widest font', () => {
  const plain = (text) => text.replace(/&quot;/g, '"').replace(/&(apos|#39);/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const lot of LOTS) {
    const lines = [...buildAuctionSvg({ lot }).matchAll(/class="(\w+)" font-size="(\d+)">([^<]*)</g)];
    for (const [, kind, size, text] of lines) assert.ok(widthOf(plain(text)) * Number(size) <= 1136, `${lot.id} ${kind}`);
    const count = (kind) => lines.filter(([, one]) => one === kind).length;
    assert.ok(count('name') === 1 && count('line') <= 3 && count('from') === 1, lot.id);
  }
});

test('the picture builds, with its text escaped', async () => {
  const svg = buildAuctionSvg({ lot: { id: LOTS[0].id, name: '<b>& "co"', line: 'a < b & c', from: '</svg>', price: 200 }, number: 1 });
  assert.ok(svg.includes('&lt;b&gt;&amp;') && svg.includes('a &lt; b &amp; c') && !svg.includes('<b>'));
  assert.equal(svg.match(/<\/svg>/g).length, 1);
  const png = await renderAuctionImage(LOTS[0].id);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.length < 120 * 1024, `${png.length}`);
  await assert.rejects(renderAuctionImage('nothing'), /No such lot/);
});
