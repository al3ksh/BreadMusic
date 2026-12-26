const test = require('node:test');
const assert = require('node:assert/strict');
const {
  clearVoiceTrackStatus,
  formatVoiceTrackStatus,
  handleVoiceStatusGatewayEvent,
  setVoiceTrackStatus,
} = require('../src/music/voiceStatus');

test('a radio station status leads with the song it is airing', () => {
  const track = { info: { title: 'RMF FM', author: 'Radio', isStream: true }, radioStation: { id: 's1', nowPlaying: 'Linkin Park - Numb' } };
  assert.equal(formatVoiceTrackStatus(track), '♪ Linkin Park - Numb · RMF FM');
  delete track.radioStation.nowPlaying;
  assert.equal(formatVoiceTrackStatus(track), '♪ Radio - RMF FM');
});

test('with our own pictures a record spins next to the song, and Discord may still say no', async () => {
  const { emojiIds } = require('../src/emojis').__testing;
  emojiIds.set('record_spin', { name: 'bread_record_spin', id: '1', animated: true });
  emojiIds.set('radio', { name: 'bread_radio', id: '2' });
  try {
    const song = { info: { title: 'x'.repeat(200), sourceName: 'youtube' } };
    const status = formatVoiceTrackStatus(song);
    assert.match(status, /^<a:bread_record_spin:1> x+…$/);
    assert.equal(status.replace(/<.*>/, '♪').length, 100);
    assert.equal(formatVoiceTrackStatus({ info: { title: 'RMF FM' }, radioStation: { nowPlaying: 'Numb' } }), '<:bread_radio:2> Numb · RMF FM');

    // What Bread wrote before a restart is not somebody's own status.
    const sent = [];
    const player = { guildId: 'guild-own-picture', voiceChannelId: 'channel-own-picture' };
    const client = {
      guilds: { cache: new Map([[player.guildId, { shardId: 0 }]]) },
      rest: { async put(route, { body }) { if (body.status?.includes('<')) throw Object.assign(new Error('Invalid Form Body'), { status: 400 }); sent.push(body.status); } },
      ws: { shards: new Map([[0, { send() {
        setImmediate(() => handleVoiceStatusGatewayEvent({ t: 'CHANNEL_INFO', d: { guild_id: player.guildId, channels: [{ id: player.voiceChannelId, status: '<a:bread_record_spin:1> Old song' }] } }));
      } }]]) },
    };
    assert.equal(await setVoiceTrackStatus(client, player, { info: { title: 'New song', sourceName: 'youtube' } }), true);
    await clearVoiceTrackStatus(client, player);
    assert.deepEqual(sent, ['♪ New song', null]);
    assert.equal(formatVoiceTrackStatus({ info: { title: 'Next', sourceName: 'youtube' } }), '♪ Next');
  } finally {
    emojiIds.clear();
  }
});

test('voice status preserves and restores an existing channel status', async () => {
  const updates = [];
  const guildId = 'guild-status-test';
  const channelId = 'channel-status-test';
  const client = {
    guilds: { cache: new Map([[guildId, { shardId: 0 }]]) },
    rest: {
      async put(route, payload) {
        updates.push({ route, status: payload.body.status });
      },
    },
    ws: {
      shards: new Map([[0, {
        send() {
          setImmediate(() => handleVoiceStatusGatewayEvent({
            t: 'CHANNEL_INFO',
            d: {
              guild_id: guildId,
              channels: [{ id: channelId, status: 'Gaming night' }],
            },
          }));
        },
      }]]),
    },
  };
  const player = { guildId, voiceChannelId: channelId };
  const track = { info: { title: 'Test track', sourceName: 'youtube' } };

  await setVoiceTrackStatus(client, player, track);
  await clearVoiceTrackStatus(client, player);
  await clearVoiceTrackStatus(client, player);

  assert.deepEqual(updates, [
    { route: `/channels/${channelId}/voice-status`, status: 'Gaming night • ♪ Bread' },
    { route: `/channels/${channelId}/voice-status`, status: 'Gaming night' },
  ]);
});
