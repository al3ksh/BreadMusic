const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-listening-'));
process.chdir(tempDir);
process.env.STATS_TIME_ZONE = 'Europe/Warsaw';
const { createListening } = require('../src/music/listening');
const analytics = require('../src/state/analyticsStore');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const SECOND = 1000;
let nextGuild = 0;

function song(name, duration = 180 * SECOND) {
  return { info: { identifier: name, title: name, author: 'Artist', uri: `https://example.com/${name}`, duration }, requester: { id: 'u1', username: 'listener' } };
}

function setup({ listeners = ['u1'] } = {}) {
  const guildId = `guild-${nextGuild += 1}`;
  const state = { clock: 0, listeners, rewards: {} };
  const player = { guildId, paused: false, node: { connected: true } };
  const listening = createListening({
    listenersOf: () => state.listeners,
    recordPlay: analytics.recordTrackPlay,
    resumePlay: analytics.findOpenPlay,
    addListened: analytics.addListenedTime,
    saveListened: analytics.saveListenedTime,
    reward: (userId, ms) => { state.rewards[userId] = (state.rewards[userId] || 0) + ms; },
    now: () => state.clock,
  });
  const wait = (seconds) => {
    for (let passed = 0; passed < seconds; passed += 5) {
      state.clock += Math.min(5, seconds - passed) * SECOND;
      listening.tick();
    }
  };
  const insights = () => analytics.getGuildInsights(guildId, { range: 'all' });
  return { guildId, state, player, listening, wait, insights };
}

test('a looped track is one play with all of its listening time', () => {
  const { player, listening, wait, insights } = setup();
  const track = song('loop', 60 * SECOND);
  assert.equal(listening.start(player, track), true);
  for (let repeat = 0; repeat < 3; repeat += 1) {
    wait(60);
    listening.end(player);
    assert.equal(listening.start(player, track), false);
  }
  wait(30);
  listening.end(player);
  assert.equal(insights().summary.totalPlays, 1);
  assert.equal(insights().details.listenedMs, 210 * SECOND);
});

test('a skipped track counts only for the seconds it was heard', () => {
  const { player, listening, wait, insights } = setup();
  listening.start(player, song('skipped'));
  wait(12);
  listening.end(player);
  listening.start(player, song('next'));
  wait(180);
  listening.end(player);
  assert.equal(insights().summary.totalPlays, 2);
  assert.equal(insights().details.listenedMs, 192 * SECOND);
});

test('nothing is counted while paused, with nobody there or without Lavalink', () => {
  const { player, state, listening, wait, insights } = setup();
  listening.start(player, song('quiet'));
  player.paused = true;
  wait(60);
  player.paused = false;
  state.listeners = [];
  wait(60);
  state.listeners = null;
  player.node.connected = false;
  wait(60);
  player.node.connected = true;
  wait(10);
  listening.end(player);
  assert.equal(insights().details.listenedMs, 10 * SECOND);
});

test('a track restored after a restart carries on the same play', () => {
  const { guildId, player, listening, wait, insights } = setup();
  listening.start(player, song('restored'));
  wait(20);
  listening.stop();
  const restored = { ...song('restored'), resumed: true };
  assert.equal(listening.start(player, restored), false);
  assert.equal(restored.resumed, undefined);
  wait(20);
  listening.forget(guildId);
  assert.equal(insights().summary.totalPlays, 1);
  assert.equal(insights().details.listenedMs, 40 * SECOND);
});

test('radio pays listeners but stays out of the play counts', () => {
  const { player, state, listening, wait, insights } = setup({ listeners: ['u1', 'u2'] });
  const station = song('station');
  station.info.isStream = true;
  listening.start(player, station);
  wait(150);
  assert.deepEqual(state.rewards, { u1: 120 * SECOND, u2: 120 * SECOND });
  assert.equal(insights().summary.totalPlays, 0);
});

test('minutes add up across tracks', () => {
  const { player, state, listening, wait } = setup();
  listening.start(player, song('a'));
  wait(40);
  listening.end(player);
  listening.start(player, song('b'));
  wait(40);
  assert.deepEqual(state.rewards, { u1: 60 * SECOND });
});

test('plays from before time was measured still count as full plays', () => {
  const { guildId, insights } = setup();
  const play = analytics.recordTrackPlay(guildId, song('old'));
  delete play.listened;
  assert.equal(analytics.getUserInsights(guildId, 'u1', { range: 'all' }).details.listenedMs, 180 * SECOND);
  assert.equal(insights().summary.totalPlays, 1);
});

test('days are cut at midnight in the stats zone', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-10T22:30:00Z') });
  const { guildId } = setup();
  analytics.recordTrackPlay(guildId, song('late'));
  const { trend14d } = analytics.getGuildInsights(guildId, { range: 'all' });
  assert.equal(trend14d.length, 14);
  assert.deepEqual(trend14d.at(-1), { dateKey: '2026-06-11', label: '06-11', count: 1 });
  assert.equal(trend14d[0].dateKey, '2026-05-29');
});
