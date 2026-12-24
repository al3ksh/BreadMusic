const test = require('node:test');
const assert = require('node:assert/strict');
const discord = require('discord.js');
const { buildQueueCard } = require('../src/music/queueFormatter');
const { textOf, controlsOf } = require('./helpers/cards');
const { createMusicCommands } = require('../src/commands/domains/music');
const { CommandError } = require('../src/utils/commandError');

const MAX_LONG = Number.MAX_SAFE_INTEGER;
const song = (title, minutes, extra = {}) => ({ info: { title, author: 'Band', uri: `https://youtu.be/${title}`, duration: minutes * 60_000, ...extra } });
const radio = () => song('RMF FM', 0, { author: 'Radio', duration: MAX_LONG, isStream: true });
const render = (current, tracks, position = 0, page = 0) => buildQueueCard({ guildId: 'g', queue: { current, tracks }, position }, page, { userId: 'u' });

test('each queued track shows its length and when it starts', () => {
  const card = render(song('Now', 3), [song('One', 4), song('Two', 5)], 60_000);
  const content = textOf(card);
  assert.match(content, /^-# 💿 Playing now\n### \[Now\]\(https:\/\/youtu\.be\/Now\)\nBand · 2:00 left\n/);
  assert.match(content, /`1\.` \[One\]\(\S+\)\n-# Band · 4:00 · in 2:00\n/);
  assert.match(content, /`2\.` \[Two\]\(\S+\)\n-# Band · 5:00 · in 6:00\n/);
  assert.match(content, /\n-# 📜 2 tracks waiting · 11:00 left$/);
  assert.deepEqual(controlsOf(card), [], 'one page needs no arrows');
});

test('live radio never turns into a start time or a total', () => {
  const playing = textOf(render(radio(), [song('One', 4)]));
  assert.match(playing, /\nRadio · ⏺️ Live\n/);
  assert.match(playing, /-# Band · 4:00\n/);
  assert.match(playing, /1 track waiting · 4:00 left$/);

  const queued = textOf(render(song('Now', 3), [radio(), song('After', 2)]));
  assert.match(queued, /-# Radio · ⏺️ Live · in 3:00\n/);
  assert.match(queued, /\[After\]\(\S+\)\n-# Band · 2:00\n/);
  assert.match(queued, /2 tracks waiting · 5:00 left$/);
});

test('uploads are named without their signed address', () => {
  const upload = song('demo.mp3', 2, { author: undefined, uri: 'http://bot:3001/api/uploads/g/u/demo.mp3?signature=x' });
  const content = textOf(render(upload, [upload]));
  assert.doesNotMatch(content, /http/);
  assert.match(content, /`1\.` demo\.mp3\n-# Uploaded file · 2:00/);
});

test('later pages keep the numbering and start times, and arrows lead back', () => {
  const tracks = Array.from({ length: 12 }, (_, index) => song(`T${index + 1}`, 1));
  const card = render(song('Now', 1), tracks, 0, 1);
  assert.match(textOf(card), /`11\.` \[T11\]\(\S+\)\n-# Band · 1:00 · in 11:00\n/);
  assert.doesNotMatch(textOf(card), /`10\.`/);
  assert.match(textOf(card), /12 tracks waiting · 13:00 left · page 2 of 2$/);
  const [[back, forward]] = controlsOf(card);
  assert.deepEqual([back.custom_id, back.disabled, forward.disabled], ['queue:prev:g:1:u', false, true]);
});

test('an empty queue says what to do', () => {
  assert.equal(textOf(render(null, [])), '### Nothing is playing\nNothing queued yet. Add something with `/play`.');
});

test('a page of very long links still fits in one card', () => {
  const long = song('x'.repeat(200), 3, { author: 'a'.repeat(120), uri: `https://example.com/${'q'.repeat(600)}` });
  const edge = song('*'.repeat(200), 3, { author: '_'.repeat(120), uri: `https://example.com/${'q'.repeat(120)}` });
  for (const track of [long, edge]) {
    const { length } = textOf(render(track, Array.from({ length: 12 }, () => track)));
    assert.ok(length <= 4000, `${length} characters`);
  }
});

test('queue editing replies count tracks properly and say which positions exist', async () => {
  const player = { queue: { tracks: [song('One', 1), song('Two', 1), song('Three', 1)] } };
  const remove = createMusicCommands({
    ...discord,
    CommandError,
    ensurePlayer: async () => ({ player, config: {} }),
    assertDJ: () => {},
    queuePersist: async () => {},
  }).find((command) => command.data.name === 'remove');
  const run = async (start, end = null) => {
    let reply;
    await remove.execute({
      options: { getInteger: (name) => (name === 'start' ? start : end) },
      deferReply: async () => {},
      editReply: async (value) => { reply = value; },
    });
    return reply;
  };

  await assert.rejects(run(9), { message: 'Pick a position from 1 to 3, with the end no earlier than the start.' });
  assert.equal(await run(1, 2), '🗑️ Removed 2 tracks from the queue.');
  assert.equal(await run(1), '🗑️ Removed 1 track from the queue.');
  await assert.rejects(run(1), { message: 'The queue is empty.' });
});
