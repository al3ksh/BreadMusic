const test = require('node:test');
const assert = require('node:assert/strict');
const { ComponentType, MessageFlags } = require('discord.js');
const { buildNowPlayingMessage } = require('../src/music/nowPlayingMessage');
const { MusicUI } = require('../src/music/ui');
const { ICON_NAMES, __testing: emojis } = require('../src/music/playerEmojis');

const makeTrack = (info = {}, rest = {}) => ({
  info: { identifier: 'track123', title: 'Bogini', author: 'Quebonafide - Topic', uri: 'https://www.youtube.com/watch?v=track123', duration: 240_000, sourceName: 'youtube', ...info },
  requester: { username: 'alex' },
  ...rest,
});
const makePlayer = (overrides = {}) => ({ guildId: 'now-playing', position: 0, volume: 100, repeatMode: 'off', paused: false, queue: { current: null, tracks: [] }, ...overrides });
const partsOf = (message) => message.components[0].components;
const textOf = (message) => partsOf(message).flatMap((part) => (part.type === ComponentType.Section ? part.components : [part])).map((part) => part.content).filter(Boolean).join('\n');

test('the player shows the song, its cover and who asked, and leaves defaults out', () => {
  const message = buildNowPlayingMessage(makePlayer(), makeTrack());
  const [head] = partsOf(message);

  assert.equal(message.flags, MessageFlags.IsComponentsV2);
  assert.equal(head.type, ComponentType.Section);
  assert.equal(head.accessory.media.url, 'https://img.youtube.com/vi/track123/hqdefault.jpg');
  assert.match(textOf(message), /^### \[Bogini\]\(https:\/\/www\.youtube\.com\/watch\?v=track123\)\nQuebonafide\n-# Requested by alex\n/);
  assert.doesNotMatch(textOf(message), /Volume|Loop|Up next/);
});

test('volume, loop and the queue appear once they say something', () => {
  const player = makePlayer({ volume: 60, repeatMode: 'queue', queue: { tracks: [makeTrack({ title: 'Candy' }), makeTrack(), makeTrack()] } });
  const content = textOf(buildNowPlayingMessage(player, makeTrack()));

  assert.match(content, /-# Requested by alex · Volume 60% · Looping the queue/);
  assert.match(content, /-# Up next: \[Candy\]\(\S+\) · Quebonafide · 2 more/);
});

test('the end is a clock time that knows the speed, and pausing stops it', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const at = (overrides) => textOf(buildNowPlayingMessage(makePlayer({ position: 60_000, ...overrides }), makeTrack()));

  assert.match(at({}), /1:00 \/ 4:00 · ends at <t:1180:t>/);
  assert.match(at({ filterManager: { data: { timescale: { speed: 2, rate: 1 } } } }), /ends at <t:1090:t>/);
  assert.match(at({ paused: true }), /1:00 \/ 4:00 · paused$/);
});

test('the bar uses its emojis once all of them are uploaded', () => {
  emojis.emojiIds.clear();
  const bar = (position) => textOf(buildNowPlayingMessage(makePlayer({ position }), makeTrack())).split('\n')[3];
  assert.match(bar(0), /^🔘▬+$/);

  for (const name of ICON_NAMES) emojis.emojiIds.set(name, { name: `bread_${name}`, id: '1' });
  try {
    const cells = (position) => [...bar(position).matchAll(/<:bread_bar_(\w+):1>/g)].map((match) => match[1]);
    assert.deepEqual(cells(0), ['left_knob1', ...Array(10).fill('mid_empty'), 'right_empty']);
    assert.deepEqual(cells(120_000), ['left_full', ...Array(5).fill('mid_full'), 'mid_knob1', ...Array(4).fill('mid_empty'), 'right_empty']);
    assert.deepEqual(cells(240_000), ['left_full', ...Array(10).fill('mid_full'), 'right_knob3']);
    for (let position = 0; position <= 240_000; position += 5_000) assert.equal(cells(position).length, 12);
  } finally {
    emojis.emojiIds.clear();
  }
});

test('radio reads Live with the song on air, and uploads never leak their address', () => {
  const radio = makeTrack({ title: 'RMF FM', author: 'Radio', duration: Number.MAX_SAFE_INTEGER, isStream: true }, { radioStation: { id: 's', nowPlaying: 'Evanescence - Bring Me To Life' } });
  const content = textOf(buildNowPlayingMessage(makePlayer(), radio));
  assert.match(content, /♪ Evanescence \\?- Bring Me To Life\n🔴 Live$/);
  assert.doesNotMatch(content, /<t:/);

  const upload = makeTrack({ title: 'private.flac', author: 'Local upload', uri: 'http://bot:3001/api/uploads/g/u/private.flac?signature=x', sourceName: 'localUpload', isLocalUpload: true });
  const uploaded = buildNowPlayingMessage(makePlayer(), upload);
  assert.doesNotMatch(JSON.stringify(uploaded), /bot:3001/);
  assert.match(textOf(uploaded), /### private\.flac\nUploaded file/);
});

test('a title cannot ping anyone or break its link, and an empty player says so', () => {
  const message = buildNowPlayingMessage(makePlayer(), makeTrack({ title: '@everyone [free] *nitro*' }));
  assert.deepEqual(message.allowedMentions, { parse: [] });
  assert.match(textOf(message), /### \[@everyone \(free\) \\\*nitro\\\*\]\(/);
  assert.equal(textOf(buildNowPlayingMessage(makePlayer(), null)), '### Nothing playing\nThe queue is empty.');
});

function setupUi() {
  const edits = [];
  const sent = [];
  const track = makeTrack();
  const player = makePlayer({ textChannelId: 'text', queue: { current: track, tracks: [] } });
  const message = { channelId: 'text', edit: async (payload) => { edits.push(payload); }, delete: async () => {} };
  const channel = { isTextBased: () => true, send: async (payload) => { sent.push(payload); return message; } };
  const client = { channels: { cache: new Map([['text', channel]]) }, lavalink: { players: new Map([[player.guildId, player]]) } };
  return { ui: new MusicUI(client), player, track, message, edits, sent };
}

test('the player keeps its buttons inside the card and moves its bar only while it plays', async () => {
  const { ui, player, track, message, edits, sent } = setupUi();
  await ui.sendNowPlaying(player, track);
  assert.equal(sent.length, 1);
  assert.equal(partsOf(sent[0]).filter((part) => part.type === ComponentType.ActionRow).length, 2);
  assert.ok(partsOf(sent[0]).at(-1).components[0].custom_id.startsWith('music:'));

  await ui.moveProgress();
  assert.equal(edits.length, 1);
  player.paused = true;
  await ui.moveProgress();
  player.paused = false;
  player.queue.current = makeTrack({ identifier: 'other' });
  await ui.moveProgress();
  assert.equal(edits.length, 1, 'paused or already on another track');

  player.queue.current = track;
  message.edit = async () => { throw Object.assign(new Error('Unknown Message'), { code: 10008 }); };
  await ui.moveProgress();
  assert.equal(sent.length, 1, 'a deleted player does not come back on its own');
  assert.equal(ui.messages.size, 0);
  await ui.moveProgress();
  assert.equal(ui.progressTimer, null, 'nothing left to move');
});
