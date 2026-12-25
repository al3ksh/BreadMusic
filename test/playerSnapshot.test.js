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

test('the song comes with the picture of whoever asked for it', () => {
  const asked = (requester) => playerWith({ queue: { current: { ...song, requester }, tracks: [], previous: [] } });
  const picture = (client) => buildPlayerStatusSnapshot(client, 'snapshot-guild').currentTrack.requesterAvatar;
  assert.equal(picture(clientWith(asked({ id: '42', username: 'mia', avatar: 'abc' }))), 'https://cdn.discordapp.com/avatars/42/abc.png?size=64');
  assert.equal(picture(clientWith(asked({ id: '42', username: 'mia' }))), null);
  assert.equal(picture(clientWith(asked(undefined))), null);

  // After a restart only the id is left, but the server still knows the member.
  const client = clientWith(asked({ id: '42', username: 'mia' }));
  const member = { displayAvatarURL: ({ size }) => `https://cdn.discordapp.com/member.webp?size=${size}` };
  client.guilds.cache.set('snapshot-guild', { channels: { cache: new Map() }, members: { cache: new Map([['42', member]]) } });
  assert.equal(picture(client), 'https://cdn.discordapp.com/member.webp?size=64');
});

test('an artist channel made by YouTube goes by the name of the artist', () => {
  const topic = { info: { ...song.info, author: 'Bread Band - Topic' } };
  const client = clientWith(playerWith({ queue: { current: topic, tracks: [topic], previous: [topic] } }));
  const status = buildPlayerStatusSnapshot(client, 'snapshot-guild');
  assert.equal(status.currentTrack.author, 'Bread Band');
  assert.equal(status.sessionHistory[0].author, 'Bread Band');
  assert.equal(buildQueueSnapshot(client, 'snapshot-guild').tracks[0].author, 'Bread Band');
});
