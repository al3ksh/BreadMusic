const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTrackEmbed, buildNowPlayingEmbed, buildPlaylistEmbed } = require('../src/music/embeds');

function makeTrack(overrides = {}) {
  return {
    info: {
      title: 'Bubbletea',
      author: 'Quebonafide',
      uri: 'https://www.youtube.com/watch?v=track123',
      duration: 180000,
      sourceName: 'youtube',
      ...overrides.info,
    },
    ...overrides,
  };
}

test('regular track titles remain clickable', () => {
  const embed = buildTrackEmbed(makeTrack(), { username: 'alex' }, 'voice').toJSON();

  assert.equal(embed.description, '[Bubbletea](https://www.youtube.com/watch?v=track123)');
});

test('local upload titles are plain text in queue and now playing embeds', () => {
  const localTrack = makeTrack({
    info: {
      title: 'private-song.flac',
      author: 'Local upload',
      uri: 'http://bot:3001/api/uploads/guild/upload/private-song.flac?expires=1&signature=redacted',
      sourceName: 'localUpload',
      isLocalUpload: true,
    },
    localUpload: { guildId: 'guild', uploadId: 'upload', fileName: 'private-song.flac' },
    requester: { username: 'alex' },
  });

  const addedEmbed = buildTrackEmbed(localTrack, { username: 'alex' }, 'voice').toJSON();
  const nowPlayingEmbed = buildNowPlayingEmbed({ position: 0, volume: 60, repeatMode: 'off' }, localTrack).toJSON();

  assert.equal(addedEmbed.description, 'private-song.flac');
  assert.match(nowPlayingEmbed.description, /^private-song\.flac\n/);
  assert.doesNotMatch(nowPlayingEmbed.description, /\]\(http:\/\/bot:3001/);
});

test('radio streams show Live instead of a duration and no progress bar', () => {
  const radioTrack = makeTrack({
    info: { title: 'RMF FM', author: 'Radio', uri: 'http://stream.example/rmf', duration: Number.MAX_SAFE_INTEGER, sourceName: 'http', isStream: true },
    radioStation: { id: 'station-1', source: 'radio-browser' },
    requester: { username: 'alex' },
  });

  const embed = buildNowPlayingEmbed({ position: 754000, volume: 60, repeatMode: 'off' }, radioTrack).toJSON();
  const field = (name) => embed.fields.find((entry) => entry.name.includes(name))?.value;

  assert.equal(embed.title, 'Now Playing · Radio');
  assert.equal(embed.description, '[RMF FM](http://stream.example/rmf)\n🔴 Live');
  assert.equal(field('Duration'), 'Live');
  assert.equal(field('Source'), 'Radio');
});

test('a station that reports its song shows it above the Live line', () => {
  const radioTrack = makeTrack({
    info: { title: 'RMF FM', author: 'Radio', uri: 'http://stream.example/rmf', duration: 0, sourceName: 'http', isStream: true },
    radioStation: { id: 'station-1', source: 'radio-browser', nowPlaying: 'Evanescence - Bring Me To Life' },
    requester: { username: 'alex' },
  });

  const embed = buildNowPlayingEmbed({ position: 0, volume: 60, repeatMode: 'off' }, radioTrack).toJSON();
  assert.equal(embed.description, '[RMF FM](http://stream.example/rmf)\n🎵 **Evanescence - Bring Me To Life**\n🔴 Live');
});

test('a plain live stream is labelled Live, not Autoplay', () => {
  const liveTrack = makeTrack({ info: { title: 'Lofi stream', duration: 0, isStream: true } });

  const embed = buildNowPlayingEmbed({ guildId: 'g', position: 0, volume: 60, repeatMode: 'off' }, liveTrack).toJSON();

  assert.equal(embed.title, 'Now Playing · Live');
  assert.equal(buildTrackEmbed(liveTrack, { username: 'alex' }, 'voice').toJSON().fields[1].value, 'Live');
});

test('now playing names the artist once and the source properly', () => {
  const track = makeTrack({ info: { title: 'Daft Punk - One More Time', author: 'Daft Punk', uri: 'https://youtu.be/x', duration: 180000, sourceName: 'youtube' } });
  const embed = buildNowPlayingEmbed({ position: 0, volume: 60, repeatMode: 'off' }, track).toJSON();
  const field = (name) => embed.fields.find((entry) => entry.name.includes(name))?.value;

  assert.match(embed.description, /^\[One More Time\]\(/);
  assert.equal(field('Artist'), 'Daft Punk');
  assert.equal(field('Source'), 'YouTube');
});

test('a playlist card shows cover, count, total length, requester and what was left out', () => {
  const tracks = [makeTrack(), makeTrack()];
  tracks[0].info.artworkUrl = 'https://img.example/one.jpg';
  const embed = buildPlaylistEmbed(tracks, { username: 'alex' }, 'voice', {
    name: 'Road [2026] *mix*', url: 'https://open.spotify.com/playlist/abc', skipped: 3, limit: 2,
  }).toJSON();

  assert.equal(embed.description, '[**Road (2026) \\*mix\\***](https://open.spotify.com/playlist/abc)');
  assert.equal(embed.thumbnail.url, 'https://img.example/one.jpg');
  assert.deepEqual(embed.fields.map((field) => field.value), ['2', '6:00', '<#voice>']);
  assert.equal(embed.footer.text, 'Requested by alex · 3 more left out: the limit is 2 waiting tracks per person.');
});

test('a playlist card drops a total it cannot know, a search as a link and missing artwork', () => {
  const live = makeTrack({ info: { isStream: true, sourceName: 'http', uri: 'http://stream.example/a' } });
  const embed = buildPlaylistEmbed([live], null, null, { name: 'x'.repeat(500), url: 'lofi beats' }).toJSON();

  assert.equal(embed.description, `**${'x'.repeat(199)}…**`);
  assert.equal(embed.thumbnail, undefined);
  assert.deepEqual(embed.fields.map((field) => field.name), ['Tracks', '🔈 Channel']);
  assert.equal(embed.footer.text, 'Requested by Unknown user');
});
