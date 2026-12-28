const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-town-'));
process.chdir(tempDir);
process.env.STATS_TIME_ZONE = 'Europe/Warsaw';
const { FileStore } = require('../src/state/fileStore');
const { closeDatabases } = require('../src/state/sqliteStore');
const { createTown, createTownScheduler, EVENTS_PER_DAY } = require('../src/games/town');
const { ADVERTS, DESKS, EDITIONS, FILLERS, FOOTERS, MONEY, NOTICES, QUIET, STRANGERS } = require('../src/games/townStories');
const { PRICES, WEATHER } = require('../src/games/heistStories');
const { buildHeistPaperSvg, widthOf, wrap } = require('../src/games/heistPaperRenderer');
const { createNoticeCommands } = require('../src/commands/domains/notice');
const { createHeistCommands } = require('../src/commands/domains/heist');
const { createCrimeCommands } = require('../src/commands/domains/crime');
const { createRobberyCommands } = require('../src/commands/domains/robbery');
const discord = require('discord.js');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const MORNING = Date.parse('2026-03-10T10:00:00+01:00');
const EVENING = Date.parse('2026-03-10T18:05:00+01:00');
const DAY = 24 * 60 * 60 * 1000;

let files = 0;
function setup({ channel = 'paper', file = `town-${files += 1}.json`, bulletins = () => [], lotteryNews = () => '' } = {}) {
  const clock = { at: MORNING };
  const config = { townChannelId: channel };
  const store = new FileStore(file, {});
  const options = { store, getConfig: () => config, now: () => clock.at, outfitOf: () => 'toast', bulletins, lotteryNews };
  return { clock, config, store, options, town: createTown(options) };
}

function guild({ sendable = true, fail = null } = {}) {
  const posts = [];
  const send = async (message) => {
    if (fail) throw fail;
    posts.push(message);
  };
  const channel = { isTextBased: () => true, isSendable: () => sendable, send };
  return { posts, client: { guilds: { cache: new Map([['g', { channels: { cache: new Map([['paper', channel]]) } }]]) } } };
}

const scheduler = ({ town, clock, config }, client, render = async () => Buffer.from('png')) =>
  createTownScheduler({ client, listConfigs: () => [['g', config]], now: () => clock.at, town, render });

const crime = { type: 'crime', userId: 'u1', name: 'Ola', amount: 400 };

test('with no town channel nothing is stored and nothing is sent', async () => {
  const world = setup({ channel: null });
  const { posts, client } = guild();
  assert.equal(world.town.record('g', crime), false);
  assert.deepEqual(world.town.placeNotice('g', 'u1', { template: 'lost', byName: 'Ola' }), { ok: false, reason: 'off' });
  world.clock.at = EVENING;
  assert.equal(await scheduler(world, client).check(), 0);
  assert.equal(await world.town.mirrorHeist(client, 'g', 'elsewhere', { files: [{}] }), false);
  assert.equal(posts.length, 0);
  assert.equal(world.store.get('g', null), null);
});

test('the paper comes once, in the evening, and not again after a restart', async () => {
  const world = setup({ file: 'restart.json' });
  const { posts, client } = guild();
  world.town.record('g', crime);
  assert.equal(await scheduler(world, client).check(), 0, 'too early');
  world.clock.at = EVENING;
  assert.equal(await scheduler(world, client).check(), 1);
  assert.deepEqual(posts[0].allowedMentions, { parse: [] });
  assert.equal(posts[0].content, undefined);
  assert.equal(posts[0].files.length, 1);

  // Read back from disk, as a new process would.
  const restarted = { ...world, town: createTown({ ...world.options, store: new FileStore('restart.json', {}) }) };
  world.clock.at += 60_000;
  restarted.town.record('g', crime);
  assert.equal(await scheduler(restarted, client).check(), 0);
  world.clock.at = EVENING + DAY;
  assert.equal(await scheduler(restarted, client).check(), 1, 'yesterday evening is in the next one');
  world.clock.at = EVENING + 2 * DAY;
  assert.equal(await scheduler(restarted, client).check(), 1, 'a dead day has a paper too');
  assert.equal(await scheduler(restarted, client).check(), 0);
  assert.equal(posts.length, 3);
});

test('a failed post is tried again, and missing permission is quiet', async (t) => {
  const world = setup();
  world.town.record('g', crime);
  world.town.placeNotice('g', 'u1', { template: 'lost', byName: 'Ola' });
  world.clock.at = EVENING;
  const errors = t.mock.method(console, 'error', () => {});
  assert.equal(await scheduler(world, guild({ sendable: false }).client).check(), 0);
  assert.equal(await scheduler(world, guild({ fail: Object.assign(new Error('no'), { code: 50013 }) }).client).check(), 0);
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(await scheduler(world, guild({ fail: new Error('offline') }).client).check(), 0);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(world.store.get('g').notices.length, 1, 'the paid notice is still waiting');
  assert.equal(await scheduler(world, guild().client).check(), 1);
  assert.equal(world.store.get('g').notices.length, 0);
});

test('only notable crimes are kept, and only so many a day', () => {
  const { town, store } = setup();
  assert.equal(town.record('g', { ...crime, amount: 249 }), false);
  assert.equal(town.record('g', { ...crime, amount: -249 }), false);
  assert.equal(town.record('g', { ...crime, amount: 5, miracle: true }), true);
  assert.equal(town.record('g', { ...crime, type: 'nonsense' }), false);
  assert.equal(town.record('g', null), false);
  for (let index = 0; index < 60; index += 1) town.record('g', { ...crime, amount: 300 + index });
  const { events } = store.get('g');
  assert.equal(events.length, EVENTS_PER_DAY);
  assert.equal(events.at(-1).amount, 359);
});

test('every kind of news makes a lead with no placeholder left and no dash', () => {
  const events = {
    crimeWin: crime,
    crimeLoss: { ...crime, amount: -400 },
    miracle: { ...crime, miracle: true },
    debt: { ...crime, type: 'debt', amount: -1500 },
    robberyOk: { ...crime, type: 'robbery', victimName: 'Jan', ok: true },
    robberyFail: { ...crime, type: 'robbery', victimName: 'Jan', ok: false },
    heistOk: { ...crime, type: 'heist', jobLabel: 'the bank', haul: 900, crew: 3, ok: true },
    heistFail: { ...crime, type: 'heist', jobLabel: 'the bank', haul: 0, crew: 3, ok: false },
    jackpot: { ...crime, type: 'jackpot', game: 'slots' },
    lotteryOk: { ...crime, type: 'lottery', ok: true },
    lotteryFail: { ...crime, type: 'lottery', ok: false },
    bailiff: { ...crime, type: 'bailiff', item: 'toaster' },
  };
  assert.deepEqual(Object.keys(events).sort(), Object.keys(DESKS).filter((kind) => kind !== 'notice').sort());
  for (const [kind, desk] of Object.entries(DESKS)) {
    assert.ok(desk.h.length >= 8 && desk.s.length >= 6, kind);
    assert.doesNotMatch(JSON.stringify(desk), /\u2014|\u2013/);
  }
  for (const [kind, event] of Object.entries(events)) {
    const { town } = setup();
    town.record('g', event);
    const headlines = new Set();
    for (let day = 0; day < 7; day += 1) {
      const { paper } = town.edition('g');
      headlines.add(paper.headline);
      assert.doesNotMatch(JSON.stringify(paper), /\{[a-zA-Z]+\}|\u2014/, kind);
    }
    assert.equal(headlines.size, 7, `${kind} repeated a headline within a week`);
  }
});

test('on dead days every story is told once before any comes back', () => {
  const { town } = setup();
  const days = Array.from({ length: QUIET.length * 2 }, () => town.edition('g'));
  assert.equal(new Set(days.slice(0, QUIET.length).map(({ paper }) => paper.headline)).size, QUIET.length);
  days.forEach(({ paper }, day) => {
    if (day) assert.notEqual(paper.headline, days[day - 1].paper.headline);
    assert.equal(paper.elsewhere.length, 4);
    assert.equal(new Set(paper.elsewhere).size, 4);
    assert.doesNotMatch(JSON.stringify(paper), /undefined|\{[a-zA-Z]+\}/);
  });
});

test('a busy day makes the page longer, a normal one does not', () => {
  const heightOf = ({ paper, members, at }) => Number(buildHeistPaperSvg({ paper, members, now: at }).match(/height="(\d+)"/)[1]);
  const { town } = setup();
  town.record('g', crime);
  assert.equal(heightOf(town.edition('g')), 900);
  for (let player = 0; player < 6; player += 1) {
    town.record('g', { ...crime, userId: `p${player}`, name: `Player ${player}` });
    town.record('g', { ...crime, userId: `p${player}`, name: `Player ${player}`, type: 'debt', amount: -300 });
  }
  const busy = town.edition('g');
  assert.equal(busy.paper.elsewhere.length, 4);
  assert.equal(busy.paper.more.length, 6);
  const height = heightOf(busy);
  assert.ok(height > 1050 && height < 1400, String(height));
});

test('every text fits its place on the page', () => {
  for (const text of WEATHER) assert.ok(wrap(text, 15, 184).length <= 2, text);
  for (const text of PRICES) assert.ok(widthOf(text, 16) <= 190, text);
  for (const text of EDITIONS) assert.ok(widthOf(text, 13, 0.75) + text.length * 2 <= 192, text);
  for (const text of ADVERTS) assert.ok(wrap(text, 16, 400).length <= 4, text);
  for (const text of FOOTERS) assert.ok(widthOf(text, 17) <= 650, text);
  for (const text of STRANGERS) assert.ok(widthOf(text, 16) <= 640, text);
  for (const { h, s, story, total } of QUIET) {
    assert.ok(wrap(h, 46, 1110, 0.82).length <= 2, h);
    assert.ok(s.length <= 92 && story.length === 2 && total.length <= 36, h);
  }
  const all = [WEATHER, PRICES, EDITIONS, ADVERTS, FOOTERS, FILLERS, STRANGERS].flat();
  assert.equal(new Set(all).size, all.length);
  assert.doesNotMatch(JSON.stringify([all, QUIET, MONEY]), /\u2014|\u2013/);
});

test('names are cut down and escaped, and cannot rewrite a template', () => {
  const { town } = setup();
  town.record('g', { ...crime, name: '<b>"$&{amount}\n@everyone' + 'x'.repeat(80) });
  const { paper, members } = town.edition('g');
  assert.ok(members[0].name.length <= 23);
  assert.doesNotMatch(members[0].name, /\n/);
  assert.ok(paper.story[0].startsWith(members[0].name));
  const svg = buildHeistPaperSvg({ paper, members });
  assert.doesNotMatch(svg, /<b>/);
  assert.match(svg, /The Daily Crumb/);
  assert.doesNotMatch(svg, />\?</, 'a portrait has no question mark over it');
});

test('one notice per person per day and three waiting per server', () => {
  const { town, clock } = setup();
  const place = (user) => town.placeNotice('g', user, { template: 'sale', byName: user });
  assert.equal(place('a').ok, true);
  assert.deepEqual(place('a'), { ok: false, reason: 'daily' });
  assert.equal(place('b').ok, true);
  assert.equal(place('c').ok, true);
  assert.deepEqual(place('d'), { ok: false, reason: 'full' });
  assert.match(town.nextNotice('g'), /a/);
  assert.equal(place('d').ok, true);
  assert.deepEqual(town.placeNotice('g', 'e', { template: 'toString', byName: 'e' }), { ok: false, reason: 'unknown' });
  clock.at += DAY;
  town.nextNotice('g');
  assert.equal(place('a').ok, true);
});

test('a waiting notice alone is enough for a paper, which prints it', () => {
  const { town } = setup();
  const { text } = town.placeNotice('g', 'u1', { template: 'denial', byName: 'Ola' });
  const made = town.edition('g');
  assert.equal(made.paper.advert, text);
  town.printed('g', made);
  assert.equal(town.nextNotice('g'), null);
});

test('big market news gets into the paper, leads it on a dead day and never stops one', () => {
  const headline = 'Vat four has eaten the accounts department.';
  const { town } = setup({ bulletins: () => [headline] });
  const alone = town.edition('g').paper;
  assert.equal(alone.story[0], headline);
  assert.ok(MONEY.market.h.includes(alone.headline));
  assert.ok(!alone.elsewhere.includes(headline));
  town.record('g', crime);
  assert.ok(JSON.stringify(town.edition('g').paper).includes(headline));

  const broken = setup({ bulletins: () => { throw new Error('market closed'); } }).town;
  broken.record('g', crime);
  assert.ok(broken.edition('g').paper);
});

test('the lottery is in every paper, once, and with a name when somebody here played', () => {
  const line = 'Nobody won the lottery. 700 BREAD waits for next Sunday.';
  const { town } = setup({ lotteryNews: () => line });
  const alone = town.edition('g').paper;
  assert.equal(alone.story[0], line);
  assert.ok(MONEY.lottery.h.includes(alone.headline));
  town.record('g', crime);
  assert.ok(town.edition('g').paper.elsewhere.includes(line));
  town.record('g', { type: 'lottery', userId: 'u9', name: 'Ola', ok: true, amount: 5400 });
  const { paper } = town.edition('g');
  assert.ok(paper.story[0].includes('Ola won 5,400 BREAD'));
  assert.ok(!paper.elsewhere.includes(line));
});

test('the front page is repeated only from another channel, six posts a day at most', async () => {
  const world = setup();
  const { posts, client } = guild();
  const payload = { embeds: [{}], files: [{ name: 'front.png' }], components: [{}] };
  assert.equal(await world.town.mirrorHeist(client, 'g', 'paper', payload), false);
  for (let index = 0; index < 9; index += 1) await world.town.mirrorHeist(client, 'g', 'games', payload);
  assert.equal(posts.length, 5, 'one place is kept for the daily paper');
  assert.deepEqual(Object.keys(posts[0]).sort(), ['allowedMentions', 'content', 'files']);
  assert.deepEqual(posts[0].allowedMentions, { parse: [] });
  world.town.record('g', crime);
  world.clock.at = EVENING;
  assert.equal(await scheduler(world, client).check(), 1);
  assert.equal(await world.town.mirrorHeist(client, 'g', 'games', payload), false);
  assert.equal(posts.length, 6);
  await assert.doesNotReject(world.town.mirrorHeist(null, 'g', 'games', payload));
});

test('/notice charges only for a notice that was booked, about yourself or a player', async () => {
  const { town, config } = setup();
  let balance = 700;
  const economy = { hasBalance: (_, amount) => balance >= amount, removeBalance: (_, amount) => { balance -= amount; } };
  const [command] = createNoticeCommands({
    ...discord, town, economy, robbery: { isFairGame: (userId) => userId === 'player' },
  });
  assert.equal(command.data.toJSON().options[0].choices.length, Object.keys(NOTICES).length);
  const run = async (userId, about = null) => {
    let reply;
    await command.execute({
      guildId: 'g',
      user: { id: userId, username: userId },
      member: { displayName: userId },
      options: { getString: () => 'wanted', getUser: () => about && { id: about, username: about }, getMember: () => about && { displayName: `*${about}*` } },
      reply: async (message) => { reply = message; },
    });
    assert.deepEqual(reply.allowedMentions, { parse: [] });
    assert.equal(reply.flags, discord.MessageFlags.Ephemeral);
    return reply.content;
  };

  assert.match(await run('a', 'bystander'), /has not asked for peace/);
  config.townChannelId = null;
  assert.match(await run('a'), /no town channel/);
  config.townChannelId = 'paper';
  assert.equal(balance, 700);
  assert.match(await run('a', 'player'), /\\\*player\\\*/);
  assert.equal(balance, 400);
  assert.match(await run('a'), /One notice a day/);
  assert.equal(balance, 400);
  assert.match(await run('b'), /Paid 300/);
  assert.match(await run('c'), /do not have it/);
  assert.equal(balance, 100);
});

/** A town that only writes down what it is told. */
function reporter(notice = null) {
  const told = [];
  return { told, record: (guildId, event) => told.push(event), nextNotice: () => notice, mirrorHeist: async (client, guildId, from, payload) => { told.push({ mirrored: from, payload }); } };
}

test('a heist reaches the paper under the printed name, with the paid notice in its box', async () => {
  const town = reporter('LOST: a ladle.');
  const printed = [];
  const member = { userId: 'u1', name: 'Marek', role: 'driver', pets: [], payout: 0, bags: 0, bill: 0, jailed: true };
  const game = { target: { name: 'the Mint' }, members: [member], stake: 100, last: [], events: [] };
  let at = 0;
  const crew = { id: 'h1', guildId: 'g', closesAt: 0, members: [member], stake: 100 };
  const timers = [];
  const [command] = createHeistCommands({
    ...discord,
    BRAND_COLORS: { primary: '#5a5494' },
    town,
    outfitOf: () => 'toast',
    schedule: (run) => timers.push(run),
    unschedule: () => {},
    renderHeistPaper: async ({ paper, members }) => { printed.push({ paper, members }); return Buffer.from('png'); },
    heist: {
      open: () => ({ ok: true, crew }),
      getCrew: () => crew,
      company: () => [],
      begin: () => { at += 1; return { ok: true, done: true, crew: { ...crew, game }, haul: 0, paper: { headline: 'H', advert: 'old' }, printed: [{ ...member, name: 'Somebody else' }] }; },
    },
  });
  await command.execute({
    guildId: 'g', channelId: 'here', user: { id: 'u1', username: 'marek' }, options: { getString: () => null },
    reply: async () => {}, editReply: async () => ({ id: 'm1' }), followUp: async () => ({ id: 'm1' }), deleteReply: async () => {},
  });
  await timers[0]();
  await new Promise((done) => setImmediate(done));
  assert.equal(at, 1);
  assert.equal(printed[0].paper.advert, 'LOST: a ladle.');
  assert.deepEqual(town.told[0], { type: 'heist', userId: 'u1', name: 'Somebody else', jobLabel: 'the Mint', haul: 0, crew: 1, ok: false });
  assert.equal(town.told[1].mirrored, 'here');
});

test('a crime is reported, and so is the moment somebody drops below zero', async () => {
  const town = reporter();
  const result = { ok: true, story: { title: 'T' }, said: [], label: 'Run', text: 'You ran.', amount: -300, intended: -300, balance: -100, carried: [] };
  const [command] = createCrimeCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, town, crime: { choose: () => result } });
  const press = () => command.handleComponent({ guildId: 'g', customId: 'crime:u1:d:0', user: { id: 'u1', username: 'ola' }, member: { displayName: 'Ola' }, update: async () => {} });
  await press();
  assert.deepEqual(town.told.map(({ type, name, amount }) => [type, name, amount]), [['crime', 'Ola', -300], ['debt', 'Ola', 100]]);
  // Already in debt before this one, so only the crime is news.
  result.balance = -500;
  await press();
  assert.equal(town.told.length, 3);
});

test('a robbery is reported with both names, and one stopped by a padlock is not', async () => {
  const town = reporter();
  const outcome = { ok: true, odds: 0.5, outcome: 'success', amount: 70, line: 'done' };
  const [command] = createRobberyCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, town, sleep: async () => {}, robbery: { check: () => ({ ok: true, odds: 0.5 }), rob: () => outcome } });
  const rob = () => command.execute({
    guildId: 'g', user: { id: 'u1', username: 'ola' }, member: { displayName: 'Ola' }, reply: async () => {}, editReply: async () => {},
    options: { getSubcommand: () => 'user', getUser: () => ({ id: 'u2', username: 'jan' }), getMember: () => ({ displayName: 'Jan' }) },
  });
  await rob();
  assert.deepEqual(town.told, [{ type: 'robbery', userId: 'u1', name: 'Ola', victimName: 'Jan', amount: 70, ok: true }]);
  outcome.outcome = 'lock';
  await rob();
  assert.equal(town.told.length, 1);
});
