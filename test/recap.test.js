const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-recap-'));
process.chdir(tempDir);
process.env.STATS_TIME_ZONE = 'Europe/Warsaw';
const analytics = require('../src/state/analyticsStore');
const { closeDatabases } = require('../src/state/sqliteStore');
const { createRecapScheduler, isRecapDue } = require('../src/stats/recap');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const at = (value) => Date.parse(value);

function play(t, guildId, when, name, user = 'u1') {
  t.mock.timers.setTime(at(when));
  const event = analytics.recordTrackPlay(guildId, {
    info: { identifier: name, title: name, author: `${name} band`, uri: `https://example.com/${name}`, duration: 200_000 },
    requester: { id: user, username: user },
  });
  analytics.addListenedTime(guildId, event, 120_000);
}

function fakeGuild(id, { sendable = true } = {}) {
  const posts = [];
  const channel = { id: 'recaps', isTextBased: () => true, isSendable: () => sendable, send: async (message) => { posts.push(message); } };
  return { guild: { id, name: id, channels: { cache: new Map([['recaps', channel]]) }, members: { cache: new Map() } }, posts };
}

function scheduler(guilds, now, configs) {
  return createRecapScheduler({
    client: { guilds: { cache: new Map(guilds.map(({ guild }) => [guild.id, guild])) } },
    listConfigs: () => configs ?? guilds.map(({ guild }) => [guild.id, { recapChannelId: 'recaps' }]),
    now: () => now,
  });
}

test('a month is cut at midnight in the stats zone', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('2026-05-31T21:00:00Z') });
  play(t, 'month', '2026-05-31T21:30:00Z', 'May song');
  play(t, 'month', '2026-05-31T22:30:00Z', 'June song');
  play(t, 'month', '2026-06-15T10:00:00Z', 'June song', 'u2');
  play(t, 'month', '2026-06-30T21:30:00Z', 'Other song');
  play(t, 'month', '2026-06-30T22:30:00Z', 'July song');
  const june = analytics.getMonthInsights('month', '2026-06');
  assert.equal(june.summary.totalPlays, 3);
  assert.equal(june.summary.uniqueUsers, 2);
  assert.equal(june.topTracks[0].title, 'June song');
  assert.equal(june.details.listenedMs, 360_000);
  assert.equal(june.busiestDayPlays, 1);
  assert.equal(analytics.getMonthInsights('month', '2026-06', { userId: 'u2' }).summary.totalPlays, 1);
  assert.equal(analytics.previousMonthKey('2026-01'), '2025-12');
});

test('the recap is due from noon on the 1st to the end of the 4th', () => {
  assert.equal(isRecapDue(at('2026-07-01T09:59:00Z')), false);
  assert.equal(isRecapDue(at('2026-07-01T10:00:00Z')), true);
  assert.equal(isRecapDue(at('2026-07-04T21:59:00Z')), true);
  assert.equal(isRecapDue(at('2026-07-04T22:00:00Z')), false);
});

test('the recap goes out once, as an image, to servers that asked for it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('2026-06-10T10:00:00Z') });
  play(t, 'on', '2026-06-10T10:00:00Z', 'Song');
  play(t, 'off', '2026-06-10T10:00:00Z', 'Song');
  const on = fakeGuild('on');
  const off = fakeGuild('off');
  const silent = fakeGuild('silent');
  const configs = [['on', { recapChannelId: 'recaps' }], ['off', { recapChannelId: null }], ['silent', { recapChannelId: 'recaps' }]];
  const now = at('2026-07-01T10:30:00Z');
  t.mock.timers.setTime(now);
  const recaps = scheduler([on, off, silent], now, configs);
  assert.equal(await recaps.check(), 1);
  assert.equal(await recaps.check(), 0);
  assert.equal(on.posts.length, 1);
  assert.match(on.posts[0].content, /June 2026/);
  assert.equal(on.posts[0].files[0].name, 'bread-recap-2026-06.png');
  assert.equal(off.posts.length, 0);
  assert.equal(silent.posts.length, 0);
});

test('a channel Bread cannot post in is tried again later', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('2026-06-10T10:00:00Z') });
  play(t, 'locked', '2026-06-10T10:00:00Z', 'Song');
  const now = at('2026-07-01T10:30:00Z');
  t.mock.timers.setTime(now);
  assert.equal(await scheduler([fakeGuild('locked', { sendable: false })], now).check(), 0);
  const open = fakeGuild('locked');
  assert.equal(await scheduler([open], now + 60_000).check(), 1);
  assert.equal(open.posts.length, 1);
});
