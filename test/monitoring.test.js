const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ContainerBuilder } = require('discord.js');
const { incidentCard, lasted } = require('../src/monitoring/cards');
const { geminiTrouble, startChecks } = require('../src/monitoring/checks');
const { isDiscordConnected } = require('../src/monitoring/connections');
const { createIncidents } = require('../src/monitoring/incidents');
const { MIN_FAILURES, PLAYS_AFTER_MS, createPlaybackHealth } = require('../src/monitoring/playbackHealth');

const MINUTE = 60_000;

function createStore(data = {}) {
  return { data, get: (key, fallback) => (key in data ? data[key] : fallback), set: (key, value) => { data[key] = value; } };
}
/** What is left of a store after a restart: the same data, none of the same objects. */
const restarted = (store) => createStore(JSON.parse(JSON.stringify(store.data)));

function createScene({ store = createStore() } = {}) {
  const scene = { at: Date.UTC(2026, 0, 1), store, sent: [], edits: [], complaints: [], offline: false };
  const reach = () => { if (scene.offline) throw new Error('offline'); };
  scene.incidents = createIncidents({
    store,
    now: () => scene.at,
    logger: (line) => scene.complaints.push(line),
    async send(incident, about) {
      reach();
      scene.sent.push({ ...incident, ...about });
      return { channelId: 'dm', messageId: `m${scene.sent.length}` };
    },
    async edit(incident, about) {
      reach();
      scene.edits.push({ ...incident, ...about });
    },
  });
  return scene;
}

test('an incident is one message: sent after a few failures, edited when it is over', async () => {
  const scene = createScene();
  const { incidents } = scene;
  await incidents.fail('lavalink');
  await incidents.ok('lavalink');
  for (let index = 0; index < 5; index += 1) {
    await incidents.fail('lavalink');
    scene.at += MINUTE;
  }
  assert.equal(scene.sent.length, 1);
  assert.equal(incidents.current().length, 1);
  await incidents.ok('lavalink');
  await incidents.ok('lavalink');
  assert.equal(scene.sent.length, 1);
  assert.equal(scene.edits.length, 1);
  assert.equal(scene.edits[0].endedAt - scene.edits[0].startedAt, 5 * MINUTE, 'counted from the first failure');
  assert.equal(scene.edits[0].sent.messageId, 'm1');
});

test('an outage that kept Bread from writing is told about afterwards, once', async () => {
  const scene = createScene();
  scene.offline = true;
  for (let index = 0; index < 6; index += 1) await scene.incidents.fail('discord');
  assert.equal(scene.complaints.length, 1);
  await scene.incidents.ok('discord');
  scene.offline = false;
  scene.at += MINUTE;
  await scene.incidents.retry();
  await scene.incidents.retry();
  assert.equal(scene.sent.length, 1);
  assert.notEqual(scene.sent[0].endedAt, null);
  assert.equal(scene.edits.length, 0);
});

test('an incident survives a restart, and the end still finds its message', async () => {
  const scene = createScene();
  for (let index = 0; index < 3; index += 1) await scene.incidents.fail('disk');
  const later = createScene({ store: restarted(scene.store) });
  await later.incidents.fail('disk');
  assert.equal(later.sent.length, 0);
  await later.incidents.ok('disk');
  assert.equal(later.edits[0].sent.messageId, 'm1');

  later.offline = true;
  for (let index = 0; index < 3; index += 1) await later.incidents.fail('disk');
  await later.incidents.ok('disk');
  const last = createScene({ store: restarted(later.store) });
  await last.incidents.retry();
  assert.equal(last.sent.length, 1);
  assert.equal(last.sent[0].week, 1, 'it does not count itself twice');
});

test('a quiet hour holds new alerts back, and one that lasts is told about after it', async () => {
  const scene = createScene();
  const until = scene.incidents.quiet(60 * MINUTE);
  assert.equal(until, scene.at + 60 * MINUTE);
  for (let index = 0; index < 4; index += 1) await scene.incidents.fail('lavalink');
  await scene.incidents.fail('disk', '', { threshold: 1 });
  await scene.incidents.ok('disk');
  scene.at = until;
  await scene.incidents.fail('lavalink');
  await scene.incidents.retry();
  assert.deepEqual(scene.sent.map(({ key }) => key), ['lavalink']);
  assert.equal(scene.incidents.find('m1').key, 'lavalink');
  assert.equal(scene.incidents.quietUntil(), 0);
});

test('a message the owner deleted is not a failure', async () => {
  const store = createStore();
  const incidents = createIncidents({
    store, logger: assert.fail, send: async () => ({ channelId: 'dm', messageId: 'm' }),
    edit: async () => { throw Object.assign(new Error('Unknown Message'), { code: 10008 }); },
  });
  await incidents.fail('disk', '', { threshold: 1 });
  await incidents.ok('disk');
  assert.equal(incidents.last().untold, false);
});

function createMachine({ store = createStore(), statuses = [], shard = 0 } = {}) {
  const scene = createScene({ store });
  const machine = { ...scene, scene, shard: { status: shard }, node: { connected: true }, statuses, used: 100, free: 1e12 };
  machine.playback = createPlaybackHealth({ store, now: () => scene.at });
  machine.running = startChecks({
    client: { isReady: () => true, ws: { shards: new Map([[0, machine.shard]]) }, lavalink: { nodeManager: { nodes: new Map([['main', machine.node]]) } } },
    incidents: scene.incidents, store, playback: machine.playback, dataDir: '.', diskMinBytes: 1e9, rssMaxBytes: 1000,
    geminiStatuses: () => machine.statuses, memory: () => machine.used, statfs: async () => ({ bavail: machine.free, bsize: 1 }), now: () => scene.at,
  });
  // Only the timers have to go: the run before this one must not be marked as stopped.
  const run = store.get('run');
  machine.running.stop();
  if (run) store.set('run', run);
  return machine;
}
const keysOf = (machine) => machine.scene.incidents.current().map(({ key }) => key);

test('the checks notice a dropped shard, a lost music server, a full disk and too much memory', async () => {
  const machine = createMachine();
  const { services, memoryUse, disk } = machine.running.checks;
  const look = async () => {
    for (let index = 0; index < 3; index += 1) {
      await services();
      await memoryUse();
      await disk();
    }
  };
  await look();
  assert.deepEqual(keysOf(machine), []);
  machine.shard.status = 5;
  machine.node.connected = false;
  machine.used = 2000;
  machine.free = 10;
  await look();
  assert.deepEqual(keysOf(machine).sort(), ['discord', 'disk', 'lavalink', 'memory']);
  Object.assign(machine, { used: 100, free: 1e12 });
  machine.shard.status = 0;
  machine.node.connected = true;
  await look();
  assert.deepEqual(keysOf(machine), []);
});

test('one Gemini timeout is no alert however long ago it was, three in a row are', async () => {
  const machine = createMachine();
  const { services } = machine.running.checks;
  machine.statuses = [{ enabled: true, consecutiveFailures: 1, lastFailureAt: 1, lastSuccessAt: 0 }, { enabled: false }];
  for (let index = 0; index < 20; index += 1) await services();
  assert.deepEqual(keysOf(machine), []);

  machine.statuses[0] = { enabled: true, consecutiveFailures: 3, lastFailureAt: 10, lastSuccessAt: 0, lastError: 'timeout' };
  await services();
  assert.deepEqual(keysOf(machine), ['gemini']);
  machine.statuses[1] = { enabled: true, consecutiveFailures: 0, lastSuccessAt: 20 };
  await services();
  assert.deepEqual(keysOf(machine), [], 'an answer in a private message proves it works');
  assert.equal(geminiTrouble([]), null);
});

test('a run without a goodbye is a crash, a deploy is not, and a crash loop is one message', async () => {
  const machine = createMachine();
  await machine.running.checks.lastRun();
  await machine.running.checks.alive();
  machine.running.stop();
  let next = createMachine({ store: restarted(machine.scene.store) });
  await next.running.checks.lastRun();
  assert.equal(next.scene.sent.length, 0, 'the first start and a clean stop say nothing');

  const { store } = next.scene;
  store.set('run', { ...store.get('run'), crashedAt: next.scene.at, error: 'TypeError: crumbs' });
  next.running.stop();
  next = createMachine({ store: restarted(store) });
  await next.running.checks.lastRun();
  assert.match(next.scene.sent[0].detail, /crumbs/);

  const again = createMachine({ store: restarted(next.scene.store) });
  again.scene.at += 5 * MINUTE;
  await again.running.checks.lastRun();
  assert.equal(again.scene.sent.length, 0);
  assert.equal(again.scene.edits[0].times, 2);
  assert.match(again.scene.edits[0].detail, /killed/);
});

test('isDiscordConnected believes the shards, not the client', () => {
  const client = (status, ready = true) => ({ isReady: () => ready, ws: { shards: new Map([[0, { status }]]) } });
  assert.equal(isDiscordConnected(client(0)), true);
  assert.equal(isDiscordConnected(client(5)), false);
  assert.equal(isDiscordConnected(client(0, false)), false);
  assert.equal(isDiscordConnected({ isReady: () => true }), true);
});

test('songs failing one after another are an outage, one broken song is not', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 0, 1) });
  const playback = createPlaybackHealth({ store: createStore(), now: () => Date.now() });
  const song = (id) => ({ info: { identifier: `song-${id}` } });
  const fail = (id) => { playback.started('g', song(id)); playback.failed('g', song(id), 'blocked'); };
  const play = (id) => { playback.started('g', song(id)); t.mock.timers.tick(PLAYS_AFTER_MS); };

  for (let index = 0; index < MIN_FAILURES + 2; index += 1) fail(1);
  assert.equal(playback.status().failing, false);
  fail(2);
  fail(3);
  assert.deepEqual(playback.status(), { failing: true, failures: MIN_FAILURES + 4, songs: MIN_FAILURES + 4, reason: 'blocked' });
  playback.started('g', song(4));
  playback.ended('g');
  play(5);
  play(6);
  assert.equal(playback.status().failing, true, 'a skipped song proves nothing');
  play(7);
  assert.equal(playback.status().failing, false);

  playback.replaced('g');
  assert.deepEqual(playback.today('g'), { played: MIN_FAILURES + 8, replaced: 1, lost: MIN_FAILURES + 3 });
  t.mock.timers.tick(24 * 60 * MINUTE);
  assert.deepEqual(playback.today('g'), { played: 0, replaced: 0, lost: 0 });
});

test('every incident makes a card Discord accepts', () => {
  const written = [];
  for (const key of ['lavalink', 'discord', 'playback', 'gemini', 'memory', 'disk', 'restart', 'something-new']) {
    for (const endedAt of [null, 10 * MINUTE]) {
      const incident = { key, startedAt: MINUTE, endedAt, detail: 'a *detail*', sent: null, times: 1 };
      const message = incidentCard(incident, { week: 3, quietUntil: 0 });
      written.push(JSON.stringify(new ContainerBuilder(message.components[0]).toJSON()));
    }
  }
  assert.match(written[0], /Quiet for an hour/);
  assert.match(written[1], /It took 9 min/);
  assert.doesNotMatch(written[1], /health:quiet/);
  assert.ok(written.every((card) => !/undefined|null|NaN/.test(card)));
  assert.deepEqual([20_000, 4 * MINUTE, 60 * MINUTE, 90 * MINUTE, 72 * 60 * MINUTE].map(lasted), ['less than a minute', '4 min', '1 h', '1 h 30 min', '3 days']);
});
