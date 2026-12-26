const test = require('node:test');
const assert = require('node:assert/strict');
const { LavalinkManager } = require('lavalink-client');
const { createOutageRecovery, createProbe, GIVE_UP_AFTER } = require('../src/music/outageRecovery');
const { createPlaybackRecovery } = require('../src/music/playbackRecovery');
const { isPlayerStopping, markPlayerStopping } = require('../src/music/playerLifecycle');

const settled = async () => { for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve)); };

/** The real library with a pretend Lavalink behind it, which answers a song the way the real one does. */
async function setUp(t, { songs = 1, stays = false, repeatMode = 'off', broken = [] } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const world = { online: false, played: [], outages: 0, gaveUp: 0, recovered: 0, silences: 0, destroyed: null, autoplay: 0 };
  const manager = new LavalinkManager({
    nodes: [{ id: 'main', host: 'localhost', port: 1, authorization: 'x' }],
    sendToShard: () => {},
    autoSkip: true,
    client: { id: '1', username: 'Bread' },
  });
  const node = [...manager.nodeManager.nodes.values()][0];
  Object.defineProperty(node, 'connected', { get: () => true });
  node.sessionId = 'session';
  node.updatePlayer = async ({ playerOptions }) => {
    const encoded = playerOptions.track?.encoded;
    if (encoded === undefined) return;
    if (encoded === null) {
      if (player.queue.current) void node.trackEnd(player, player.queue.current, { type: 'TrackEndEvent', reason: 'stopped' });
      return;
    }
    const track = player.queue.current;
    world.played.push([track.info.title, playerOptions.position]);
    player.playing = true;
    player.lastPosition = playerOptions.position ?? 0;
    setImmediate(() => {
      manager.emit('trackStart', player, track);
      if (world.online && !broken.includes(track.info.title)) return;
      fail(track);
    });
  };
  function fail(track) {
    void node.trackError(player, track, { type: 'TrackExceptionEvent', exception: { message: 'All clients failed' } });
    setImmediate(() => { void node.trackEnd(player, track, { type: 'TrackEndEvent', reason: 'loadFailed' }); });
  }
  const player = manager.createPlayer({ guildId: 'guild', voiceChannelId: 'voice', node: 'main' });
  player.connect = async () => player;
  player.destroy = async (reason) => { world.destroyed = reason; outages.forget('guild'); };
  if (repeatMode !== 'off') player.repeatMode = repeatMode;
  const song = (title) => ({ encoded: title, info: { title, identifier: title, uri: `https://youtu.be/${title}`, duration: 200_000 }, pluginInfo: {} });

  const recover = createPlaybackRecovery({
    recoverySet: new Set(), isPlayerStopping, sendPlaybackError: () => {}, handleAutoplay: async () => false,
    clearVoiceTrackStatus: async () => {}, refreshPlayer: async () => {}, scheduleIdleLeave: () => {}, broadcastPlayerUpdate: () => {},
    advanceGraceMs: 0,
  });
  const outages = createOutageRecovery({
    canReach: async () => world.online,
    isPlayerStopping,
    stays: () => stays,
    continueAutoplay: async () => { world.autoplay += 1; await player.queue.add(song('picked')); await player.play(); return true; },
    onOutage: () => { world.outages += 1; },
    onGiveUp: () => { world.gaveUp += 1; },
  });
  manager.on('trackStart', () => outages.handleStart(player));
  manager.on('trackError', (_, track, payload) => {
    void outages.handleFailure({ player, track, payload }, () => { world.recovered += 1; return recover({ player, track, payload }); });
  });
  manager.on('queueEnd', async (_, track) => {
    if (outages.handleQueueEnd('guild')) return;
    if (!await outages.handleSilence(player, track)) world.silences += 1;
  });
  const titles = () => player.queue.tracks.map((track) => track.info.title);
  const pass = async (ms) => { for (let left = ms; left > 0; left -= 5000) { t.mock.timers.tick(Math.min(5000, left)); await settled(); } };
  if (songs) await player.queue.add(Array.from({ length: songs }, (_, index) => song(`song${index + 1}`)));
  return { world, player, node, outages, song, titles, pass, fail };
}

test('a long queue survives an outage and plays on from the song that failed', async (t) => {
  const { world, player, titles, pass } = await setUp(t, { songs: 8 });
  await player.play();
  await settled();
  assert.equal(world.outages, 1);
  assert.equal(player.queue.current, null);
  assert.deepEqual(titles(), ['song1', 'song2', 'song3', 'song4', 'song5', 'song6', 'song7', 'song8']);
  assert.equal(player.queue.previous.length, 0, 'a song nobody heard is not in the history');

  await pass(3 * 60_000);
  assert.equal(world.played.length, 1, 'nothing is thrown at a dead connection');
  world.online = true;
  await pass(30_000);
  assert.equal(player.queue.current.info.title, 'song1');
  assert.equal(titles().length, 7);
  assert.equal(world.outages, 1, 'one message for the whole outage');
  assert.equal(world.destroyed, null);
  assert.equal(world.recovered, 0);
});

test('a song cut off in the middle goes on from there', async (t) => {
  const { world, player, pass, fail } = await setUp(t);
  world.online = true;
  await player.play();
  await settled();
  world.online = false;
  player.lastPosition = 95_000;
  fail(player.queue.current);
  await settled();
  world.online = true;
  await pass(10_000);
  assert.deepEqual(world.played.at(-1), ['song1', 95_000]);
});

for (const repeatMode of ['track', 'queue']) {
  test(`repeat ${repeatMode} does not hammer a dead connection and is still on afterwards`, async (t) => {
    const { world, player, titles, pass } = await setUp(t, { songs: 2, repeatMode });
    await player.play();
    await settled();
    await pass(60_000);
    assert.equal(world.played.length, 1);
    assert.deepEqual(titles(), ['song1', 'song2']);
    world.online = true;
    await pass(30_000);
    assert.equal(player.queue.current.info.title, 'song1');
    assert.equal(player.repeatMode, repeatMode);
  });
}

test('a song that is broken by itself is left to the usual recovery', async (t) => {
  const { world, player, titles } = await setUp(t, { songs: 3, broken: ['song1'] });
  world.online = true;
  await player.play();
  await settled();
  assert.equal(world.recovered, 1);
  assert.equal(world.outages, 0);
  assert.equal(player.queue.current.info.title, 'song2');
  assert.deepEqual(titles(), ['song3']);
});

test('a connection that comes and goes keeps one count and one message', async (t) => {
  const { world, player, pass, outages } = await setUp(t, { songs: 6 });
  await player.play();
  await settled();
  for (let round = 0; round < 5; round += 1) {
    world.online = true;
    t.mock.timers.tick(30_000);
    world.online = true;
    await new Promise((resolve) => setImmediate(resolve));
    world.online = false;
    await settled();
  }
  assert.equal(world.destroyed, null);
  assert.equal(world.outages, 1);
  assert.ok(outages.isHolding('guild'));
  world.online = true;
  await pass(60_000);
  assert.equal(player.queue.current.info.title, 'song1');
});

test('it gives up after a while, unless told to stay in the channel', async (t) => {
  const first = await setUp(t);
  await first.player.play();
  await settled();
  await first.pass(GIVE_UP_AFTER + 60_000);
  assert.equal(first.world.gaveUp, 1);
  assert.equal(first.outages.isHolding('guild'), false);
  t.mock.timers.reset();

  const second = await setUp(t, { stays: true });
  await second.player.play();
  await settled();
  await second.pass(60 * 60_000);
  assert.equal(second.world.gaveUp, 0);
  second.world.online = true;
  await second.pass(3 * 60_000);
  assert.equal(second.player.queue.current.info.title, 'song1');
});

test('stopping during an outage is final', async (t) => {
  const { world, player, outages, pass } = await setUp(t, { songs: 3 });
  await player.play();
  await settled();
  markPlayerStopping(player);
  await player.destroy('stop');
  world.online = true;
  await pass(GIVE_UP_AFTER);
  assert.equal(world.played.length, 1);
  assert.equal(outages.isHolding('guild'), false);
});

test('a song put on by hand during the wait plays the queue on without losing anything', async (t) => {
  const { world, player, song, titles, pass } = await setUp(t, { songs: 2 });
  await player.play();
  await settled();
  await player.queue.add(song('mine'));
  world.online = true;
  await player.play();
  await settled();
  assert.equal(player.queue.current.info.title, 'song1');
  assert.deepEqual(titles(), ['song2', 'mine']);
  await pass(60_000);
  assert.equal(world.played.length, 2, 'the wait is over and does not start the song again');
});

test('autoplay that ran dry during an outage picks a song afterwards', async (t) => {
  const { world, player, node, pass } = await setUp(t);
  world.online = true;
  await player.play();
  await settled();
  world.online = false;
  void node.trackEnd(player, player.queue.current, { type: 'TrackEndEvent', reason: 'finished' });
  await settled();
  assert.equal(world.outages, 1);
  world.online = true;
  await pass(20_000);
  assert.equal(world.autoplay, 1);
  assert.equal(player.queue.current.info.title, 'picked');
});

test('the check needs one search to find something, and servers share it', async () => {
  let asked = 0;
  const node = (answer) => ({ search: async ({ query }) => { asked += 1; return answer(query); } });
  const oneSource = createProbe(() => node((query) => (query.startsWith('sc') ? { tracks: [{}] } : { loadType: 'error', tracks: [] })));
  assert.deepEqual(await Promise.all([oneSource(), oneSource(), oneSource()]), [true, true, true]);
  assert.equal(asked, 2);
  assert.equal(await createProbe(() => node(() => ({ loadType: 'error', tracks: [] })))(), false);
  assert.equal(await createProbe(() => null)(), false);
  assert.equal(await createProbe(() => node(() => new Promise(() => {})), { timeout: 5 })(), false);
});
