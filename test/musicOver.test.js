const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-music-over-'));
const originalDbPath = process.env.BREAD_DB_PATH;
process.env.BREAD_DB_PATH = path.join(tempDir, 'bread.sqlite');

const { ComponentType } = require('discord.js');
const { closeDatabases } = require('../src/state/sqliteStore');
const { setConfig } = require('../src/state/guildConfig');
const { recordTrackPlay, getFavouriteTracks } = require('../src/state/analyticsStore');
const { scheduleIdleLeave, clearIdleTimer } = require('../src/music/idleTracker');
const { MusicUI } = require('../src/music/ui');
const { toggleLiked } = require('../src/music/library');
const { likeTrack } = require('../src/music/autoplay');
const { partsOf, textOf } = require('./helpers/cards');

test.after(() => {
  closeDatabases();
  if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
  else process.env.BREAD_DB_PATH = originalDbPath;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const makeTrack = (id, info = {}, rest = {}) => ({
  encoded: `encoded-${id}`,
  info: { identifier: id, title: `Song ${id}`, author: 'Artist', uri: `https://www.youtube.com/watch?v=${id}`, duration: 200_000, sourceName: 'youtube', ...info },
  requester: { id: 'u', username: 'ann' },
  ...rest,
});
const makePlayer = (guildId) => ({ guildId, textChannelId: 'text', queue: { current: null, tracks: [] } });

function setup(guildId) {
  const sent = [];
  const channel = { isTextBased: () => true, send: async (payload) => { sent.push(payload); return { channelId: 'text', edit: async () => {}, delete: async () => {} }; } };
  const ui = new MusicUI({ channels: { cache: new Map([['text', channel]]) }, lavalink: { players: new Map() } });
  return { ui, sent, player: makePlayer(guildId) };
}
const controls = (message) => partsOf(message).filter((part) => part.type === ComponentType.ActionRow).map((part) => part.components);

test('when the music ends the last song stays, with ways on and the time the bot leaves', async () => {
  const { ui, sent, player } = setup('over-1');
  setConfig('over-1', { autoplay: false });
  await ui.sendNowPlaying(player, makeTrack('last'));
  for (const id of ['last', 'other', 'other', 'third']) recordTrackPlay('over-1', makeTrack(id));
  scheduleIdleLeave(player, {});
  try {
    await ui.refresh(player);
  } finally {
    clearIdleTimer('over-1');
  }
  const message = sent.at(-1);
  assert.match(textOf(message), /^### 📀 That was the last one\n\[Song last\]\(\S+\)\nArtist\n-# The queue is empty\. Bread leaves <t:\d+:R>\.$/);
  const [[menu], buttons] = controls(message);
  assert.deepEqual(menu.options.map((option) => option.label), ['Song other', 'Song third'], 'most asked for first, without the last song');
  assert.equal(menu.custom_id, 'music:favourite:over-1');
  assert.deepEqual(buttons.map((button) => button.label), ['Play again', 'Save', 'Autoplay on']);

  setConfig('over-1', { autoplay: true, stayInChannel: true });
  await ui.clear('over-1');
  ui.lastTracks.set('over-1', makeTrack('last'));
  await ui.refresh(player);
  assert.doesNotMatch(textOf(sent.at(-1)), /leaves/);
  assert.deepEqual(controls(sent.at(-1))[1].map((button) => button.label), ['Play again', 'Save']);
});

test('without a last song or a history the card points at /play and has no empty rows', async () => {
  const { ui, sent, player } = setup('over-2');
  await ui.refresh(player);
  assert.equal(textOf(sent[0]), '### 📀 Nothing playing\nPut something on with `/play`.\n-# The queue is empty.');
  assert.deepEqual(controls(sent[0]), []);
});

test('favourites are songs people asked for: no autoplay, radio or uploads', () => {
  recordTrackPlay('fav', makeTrack('picked', {}, { isAutoplay: true }));
  recordTrackPlay('fav', makeTrack('radio', { duration: Number.MAX_SAFE_INTEGER, isStream: true, uri: 'https://radio.example/live' }));
  recordTrackPlay('fav', makeTrack('upload', { uri: 'http://bot:3001/api/uploads/x', sourceName: 'localUpload' }));
  recordTrackPlay('fav', makeTrack('asked'));
  assert.deepEqual(getFavouriteTracks('fav').map((track) => track.title), ['Song asked']);
});

test('a button fills in when a listener pressed it, and with company it says how many did', () => {
  const guildId = 'pressed';
  setConfig(guildId, { autoplay: true });
  const { ui, player } = setup(guildId);
  const song = makeTrack('pressed0001');
  const members = new Map();
  const join = (id, voice = {}) => members.set(id, { id, user: { id, bot: false }, voice });
  ui.client.guilds = { cache: new Map([[guildId, { channels: { cache: new Map([['voice', { members }]]) } }]]) };
  player.voiceChannelId = 'voice';
  player.queue.current = song;
  const labels = () => ui.buildControlRows(player)[2].toJSON().components.slice(0, 3).map((button) => `${button.emoji.name}${button.label ?? ''}`);

  join('ann');
  toggleLiked('away', song);
  assert.deepEqual(labels(), ['🤍', '👍', '👎'], 'someone who is not listening does not count');
  toggleLiked('ann', song);
  assert.deepEqual(labels(), ['❤️', '👍', '👎'], 'alone there is nothing to count');
  join('ben');
  likeTrack('ben', song);
  assert.deepEqual(labels(), ['❤️1', '👍1', '👎']);
  toggleLiked('ben', song);
  assert.deepEqual(labels(), ['❤️2', '👍1', '👎']);

  player.queue.current = null;
  ui.lastTracks.set(guildId, song);
  const save = controls(ui.buildNowPlayingPayload(player, null)).at(-1).find((button) => button.custom_id.includes(':heart:'));
  assert.deepEqual([save.label, save.emoji.name], ['Saved', '❤️']);
});
