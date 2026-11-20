const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildPlayerStatusSnapshot, buildQueueSnapshot } = require('../src/api/playerSnapshot');

const LONGEST = Number.MAX_SAFE_INTEGER;
const song = { info: { title: 'Song', author: 'Artist', uri: 'https://example.com/song', duration: 180000 } };
const radio = { info: { title: 'Station', author: 'Radio', uri: 'https://example.com/live', duration: LONGEST, isStream: true } };

function clientWith(player) {
  return {
    guilds: { cache: new Map() },
    lavalink: { players: new Map([['snapshot-guild', player]]) },
  };
}

function playerWith(overrides = {}) {
  return {
    playing: true, paused: false, volume: 80, position: 1000, repeatMode: 'off',
    queue: { current: song, tracks: [radio, song], previous: [radio] },
    filterManager: { data: {} },
    ...overrides,
  };
}

test('the status says how fast the song is moving', () => {
  assert.equal(buildPlayerStatusSnapshot(clientWith(playerWith()), 'snapshot-guild').speed, 1);
  const nightcore = playerWith({ filterManager: { data: { timescale: { speed: 1.2, pitch: 1.2, rate: 1 } } } });
  assert.ok(Math.abs(buildPlayerStatusSnapshot(clientWith(nightcore), 'snapshot-guild').speed - 1.2) < 1e-9);
});

test('streams never report the largest long as their length', () => {
  const client = clientWith(playerWith());
  const [queuedRadio, queuedSong] = buildQueueSnapshot(client, 'snapshot-guild').tracks;
  assert.deepEqual([queuedRadio.duration, queuedRadio.isStream], [0, true]);
  assert.deepEqual([queuedSong.duration, queuedSong.isStream], [180000, false]);
  const [played] = buildPlayerStatusSnapshot(client, 'snapshot-guild').sessionHistory;
  assert.deepEqual([played.duration, played.isStream], [0, true]);
});
