const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const http = require('node:http');
const { WebSocketServer } = require('ws');
const { LavalinkManager } = require('lavalink-client');
const { createNodeRecovery } = require('../src/music/nodeRecovery');

function setup({ playerOverrides = {}, recoveryOptions = {} } = {}) {
  const updates = [];
  const node = {
    id: 'main',
    connected: true,
    sessionId: 'session-2',
    updatePlayer: async (data) => updates.push(data),
  };
  const player = {
    guildId: 'guild',
    node,
    position: 61_000,
    lastPosition: 60_000,
    lastPositionChange: 1,
    lavalinkVolume: 45,
    paused: false,
    playing: true,
    voice: { token: 't', endpoint: 'e', sessionId: 's', channelId: 'c' },
    queue: { current: { encoded: 'abc', info: { title: 'Song', duration: 200_000 } } },
    filterManager: { applyPlayerFilters: async () => updates.push('filters') },
    ...playerOverrides,
  };
  const nodeManager = new EventEmitter();
  nodeManager.nodes = new Map([['main', node]]);
  const lavalink = { nodeManager, players: new Map([['guild', player]]) };
  return { updates, node, player, lavalink, recovery: createNodeRecovery({ lavalink, ...recoveryOptions }) };
}

test('a new Lavalink session gets the playing track back where it stopped', async () => {
  const { updates, node, player, recovery } = setup();
  recovery.handleDisconnect(node);
  player.playing = false;
  // Failed reconnects report more disconnects while the wall clock moves on.
  player.position = 95_000;
  recovery.handleDisconnect(node);
  await recovery.handleReady(node);

  assert.equal(updates.length, 2);
  assert.equal(updates[0].playerOptions.position, 61_000);
  assert.deepEqual(updates[0].playerOptions.track, { encoded: 'abc' });
  assert.equal(updates[0].playerOptions.volume, 45);
  assert.deepEqual(updates[0].playerOptions.voice, player.voice);
  assert.equal(updates[1], 'filters');
  assert.equal(player.playing, true);
});

test('a paused player stays paused and an idle one only gets its voice connection', async () => {
  const paused = setup({ playerOverrides: { paused: true, playing: false } });
  await paused.recovery.handleReady(paused.node);
  assert.equal(paused.updates[0].playerOptions.paused, true);
  assert.equal(paused.player.playing, false);

  const idle = setup({ playerOverrides: { queue: { current: null } } });
  await idle.recovery.handleReady(idle.node);
  assert.deepEqual(Object.keys(idle.updates[0].playerOptions), ['voice']);
});

test('resumed sessions, stopping players and missing voice data are left alone', async () => {
  const resumed = setup();
  await resumed.recovery.handleReady(resumed.node, { resumed: true });
  assert.deepEqual(resumed.updates, []);

  const stopping = setup({ recoveryOptions: { isPlayerStopping: () => true } });
  await stopping.recovery.handleReady(stopping.node);
  assert.deepEqual(stopping.updates, []);

  const noVoice = setup({ playerOverrides: { voice: {} } });
  await noVoice.recovery.handleReady(noVoice.node);
  assert.deepEqual(noVoice.updates, []);
});

test('whenReady waits for a session, not just an open socket', async () => {
  const { node, lavalink, recovery } = setup();
  node.sessionId = null;
  recovery.attach();
  let ready = false;
  const waiting = recovery.whenReady().then(() => { ready = true; });
  await new Promise(setImmediate);
  assert.equal(ready, false);

  lavalink.nodeManager.emit('raw', node, { op: 'ready', resumed: false });
  node.sessionId = 'session-2';
  await waiting;
  await recovery.whenReady();
});

test('playback survives an outage longer than the library default gives up after', async () => {
  const playerUpdates = [];
  const sockets = new Set();
  let session = 0;
  function startServer(port) {
    const server = http.createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        response.setHeader('content-type', 'application/json');
        if (request.method === 'PATCH') {
          playerUpdates.push({ url: request.url, body: JSON.parse(body) });
          response.end(JSON.stringify({ guildId: 'guild', voice: {}, state: {} }));
          return;
        }
        response.end(JSON.stringify({ sourceManagers: ['youtube'], filters: [], plugins: [], version: { semver: '4.0.0' } }));
      });
    });
    const wss = new WebSocketServer({ server });
    wss.on('connection', (socket) => {
      sockets.add(socket);
      session += 1;
      socket.send(JSON.stringify({ op: 'ready', resumed: false, sessionId: `session-${session}` }));
    });
    return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
  }
  async function until(check) {
    for (let i = 0; i < 400 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok(check());
  }

  const first = await startServer(0);
  const { port } = first.address();
  const lavalink = new LavalinkManager({
    nodes: [{ id: 'main', host: '127.0.0.1', port, authorization: 'x', retryAmount: Infinity, retryDelay: 10 }],
    sendToShard: () => {},
    playerOptions: { volumeDecrementer: 0.75 },
  });
  let failures = 0;
  lavalink.nodeManager.on('error', () => { failures += 1; });
  // Emitted once the library has read /info; cutting the server off before that rejects inside the library.
  let connects = 0;
  lavalink.nodeManager.on('connect', () => { connects += 1; });
  const recovery = createNodeRecovery({ lavalink });
  recovery.attach();
  await lavalink.init({ id: '1', username: 'bread' });
  await recovery.whenReady();
  await until(() => connects === 1);

  const player = lavalink.createPlayer({ guildId: 'guild', voiceChannelId: 'c', volume: 60 });
  player.voice = { token: 't', endpoint: 'e', sessionId: 's', channelId: 'c' };
  player.queue.current = { encoded: 'abc', info: { title: 'Song', duration: 200_000 } };
  player.volume = 200;
  player.lastPosition = 42_000;
  player.playing = true;

  for (const socket of sockets) socket.terminate();
  await new Promise((resolve) => first.close(resolve));
  await until(() => failures >= 8);
  assert.equal(lavalink.nodeManager.nodes.size, 1);

  const second = await startServer(port);
  await until(() => playerUpdates.some(({ body }) => body.filters));
  const restored = playerUpdates.find(({ body }) => body.track);
  assert.match(restored.url, /session-2/);
  assert.deepEqual(restored.body.track, { encoded: 'abc' });
  assert.equal(restored.body.position, 42_000);
  assert.equal(player.volume, 200);
  assert.equal(player.playing, true);

  await until(() => connects === 2);
  // A node destroys its players over REST before it lets go of the socket, so take the player out first.
  lavalink.players.delete('guild');
  lavalink.nodeManager.nodes.get('main').destroy('done');
  for (const socket of sockets) socket.terminate();
  await new Promise((resolve) => second.close(resolve));
});
