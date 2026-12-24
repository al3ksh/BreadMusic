const test = require('node:test');
const assert = require('node:assert/strict');
const { ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { buildTrackCard, buildPlaylistCard } = require('../src/music/trackCards');
const { withoutButtons } = require('../src/cards');
const { textOf, pictureOf, controlsOf } = require('./helpers/cards');

const makeTrack = (info = {}) => ({
  info: { title: 'Bubbletea', author: 'Quebonafide', uri: 'https://www.youtube.com/watch?v=track123', duration: 180_000, sourceName: 'youtube', ...info },
});
const radio = () => makeTrack({ title: 'RMF FM', author: 'Radio', uri: 'http://stream.example/rmf', duration: Number.MAX_SAFE_INTEGER, sourceName: 'http', isStream: true });
const playerWith = (current, tracks = [], position = 0) => ({ position, queue: { current, tracks } });

test('an added track says where it waits and when it starts', () => {
  const [now, one, two] = [makeTrack(), makeTrack({ title: 'One' }), makeTrack({ title: 'Two', artworkUrl: 'https://img.example/two.jpg' })];
  const player = playerWith(now, [one, two], 60_000);

  const card = buildTrackCard(player, two);
  assert.equal(card.flags, MessageFlags.IsComponentsV2);
  assert.deepEqual(card.allowedMentions, { parse: [] });
  assert.equal(pictureOf(card), 'https://img.example/two.jpg');
  assert.equal(textOf(card), [
    '-# ➕ Added to the queue',
    '### [Two](https://www.youtube.com/watch?v=track123)',
    'Quebonafide · 3:00',
    '-# Number 2 in line, plays in 5:00',
  ].join('\n'));
  assert.match(textOf(buildTrackCard(player, one, { next: true })), /^-# ⏭️ Playing next\n[\s\S]*\n-# Next in line, plays in 2:00$/);
  assert.match(textOf(buildTrackCard(player, now)), /^-# 💿 Playing now\n[\s\S]*3:00$/);
});

test('nothing behind a live stream gets a start time, and the stream itself reads Live', () => {
  const next = makeTrack({ title: 'After' });
  const current = radio();
  const player = playerWith(current, [next]);
  assert.match(textOf(buildTrackCard(player, next)), /\n-# Next in line$/);
  assert.match(textOf(buildTrackCard(player, current)), /\nRadio · Live$/);
});

test('an uploaded file is named without its signed address', () => {
  const upload = makeTrack({
    title: 'private-song.flac',
    author: 'Local upload',
    uri: 'http://bot:3001/api/uploads/guild/upload/private-song.flac?expires=1&signature=redacted',
    sourceName: 'localUpload',
    isLocalUpload: true,
  });
  const card = buildTrackCard(playerWith(upload), upload);
  assert.match(textOf(card), /### private-song\.flac\nUploaded file · 3:00$/);
  assert.doesNotMatch(JSON.stringify(card), /bot:3001/);
});

test('buttons sit inside the card and can be taken off again', () => {
  const track = makeTrack();
  const undo = new ButtonBuilder().setCustomId('undo:1').setLabel('Undo').setStyle(ButtonStyle.Secondary);
  const card = buildTrackCard(playerWith(makeTrack(), [track]), track, { buttons: [undo] });
  assert.equal(controlsOf(card)[0][0].custom_id, 'undo:1');

  const cleared = { components: withoutButtons(card.components) };
  assert.deepEqual(controlsOf(cleared), []);
  assert.equal(textOf(cleared), textOf(card));
});

test('a playlist card shows cover, count, total length and what was left out', () => {
  const tracks = [makeTrack({ artworkUrl: 'https://img.example/one.jpg' }), makeTrack()];
  const card = buildPlaylistCard(playerWith(makeTrack(), tracks), tracks, {
    name: 'Road [2026] *mix*', url: 'https://open.spotify.com/playlist/abc', skipped: 3, limit: 2,
  });

  assert.equal(pictureOf(card), 'https://img.example/one.jpg');
  assert.equal(textOf(card), [
    '-# ➕ Playlist added to the queue',
    '### [Road (2026) \\*mix\\*](https://open.spotify.com/playlist/abc)',
    '2 tracks · 6:00',
    '-# The first one plays in 3:00',
    '-# 3 more left out: the limit is 2 waiting tracks per person.',
  ].join('\n'));
});

test('a playlist card drops a total it cannot know, a search as a link and missing artwork', () => {
  const live = radio();
  const card = buildPlaylistCard(playerWith(live), [live], { name: 'x'.repeat(500), url: 'lofi beats' });

  assert.equal(textOf(card), `-# ➕ Playlist added to the queue\n### ${'x'.repeat(199)}…\n1 track`);
  assert.equal(pictureOf(card), undefined);
});
