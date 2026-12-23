const test = require('node:test');
const assert = require('node:assert/strict');
const discord = require('discord.js');
const { buildQueueEmbed } = require('../src/music/queueFormatter');
const { createMusicCommands } = require('../src/commands/domains/music');
const { CommandError } = require('../src/utils/commandError');

const MAX_LONG = Number.MAX_SAFE_INTEGER;
const song = (title, minutes, extra = {}) => ({ info: { title, author: 'Band', uri: `https://youtu.be/${title}`, duration: minutes * 60_000, ...extra } });
const radio = () => song('RMF FM', 0, { author: 'Radio', duration: MAX_LONG, isStream: true });
const render = (current, tracks, position = 0, page = 0) => buildQueueEmbed({ queue: { current, tracks }, position }, page).embed.toJSON();

test('each queued track shows its length and when it starts', () => {
  const embed = render(song('Now', 3), [song('One', 4), song('Two', 5)], 60_000);
  assert.match(embed.description, /\[Now\]\(https:\/\/youtu\.be\/Now\)\n-# Band · 2:00 left/);
  assert.match(embed.description, /`1\.` \[One\]\(\S+\)\n-# Band · 4:00 · in 2:00\n/);
  assert.match(embed.description, /`2\.` \[Two\]\(\S+\)\n-# Band · 5:00 · in 6:00$/);
  assert.equal(embed.footer.text, 'Page 1/1 · 2 tracks queued · 11:00 left');
});

test('live radio never turns into a start time or a total', () => {
  const playing = render(radio(), [song('One', 4)]);
  assert.match(playing.description, /-# Radio · 🔴 Live/);
  assert.match(playing.description, /-# Band · 4:00$/);
  assert.equal(playing.footer.text, 'Page 1/1 · 1 track queued · 4:00 left');

  const queued = render(song('Now', 3), [radio(), song('After', 2)]);
  assert.match(queued.description, /-# Radio · 🔴 Live · in 3:00\n/);
  assert.match(queued.description, /\[After\]\(\S+\)\n-# Band · 2:00$/);
  assert.equal(queued.footer.text, 'Page 1/1 · 2 tracks queued · 5:00 left');
});

test('uploads are named without their signed address', () => {
  const upload = song('demo.mp3', 2, { author: undefined, uri: 'http://bot:3001/api/uploads/g/u/demo.mp3?signature=x' });
  const embed = render(upload, [upload]);
  assert.doesNotMatch(embed.description, /http/);
  assert.match(embed.description, /`1\.` demo\.mp3\n-# Local upload · 2:00/);
});

test('later pages keep the numbering and start times', () => {
  const tracks = Array.from({ length: 12 }, (_, index) => song(`T${index + 1}`, 1));
  const embed = render(song('Now', 1), tracks, 0, 1);
  assert.match(embed.description, /`11\.` \[T11\]\(\S+\)\n-# Band · 1:00 · in 11:00\n/);
  assert.doesNotMatch(embed.description, /`10\.`/);
  assert.match(embed.footer.text, /^Page 2\/2 · 12 tracks queued/);
});

test('an empty queue says what to do', () => {
  const embed = render(null, []);
  assert.match(embed.description, /Nothing is playing\.[\s\S]*Nothing queued yet\. Add something with `\/play`\.$/);
  assert.equal(embed.footer.text, 'Page 1/1 · 0 tracks queued');
});

test('a page of very long links still fits in one embed', () => {
  const long = song('x'.repeat(200), 3, { author: 'a'.repeat(120), uri: `https://example.com/${'q'.repeat(600)}` });
  const edge = song('x'.repeat(200), 3, { author: 'a'.repeat(120), uri: `https://example.com/${'q'.repeat(160)}` });
  for (const track of [long, edge]) {
    assert.ok(render(track, Array.from({ length: 12 }, () => track)).description.length <= 4096);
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
  assert.equal(await run(1, 2), 'Removed 2 tracks from the queue.');
  assert.equal(await run(1), 'Removed 1 track from the queue.');
  await assert.rejects(run(1), { message: 'The queue is empty.' });
});
