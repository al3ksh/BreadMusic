const test = require('node:test');
const assert = require('node:assert/strict');
const discord = require('discord.js');

const { createHistoryCommands, buildHistoryPanel, PAGE_SIZE } = require('../src/commands/domains/history');
const { textOf, controlsOf } = require('./helpers/cards');
const { buildTrackCard } = require('../src/music/trackCards');

class CommandError extends Error {}

function makeHistory(count) {
  const events = Array.from({ length: count }, (_, index) => ({
    id: `e${index}`,
    playedAt: 1_700_000_000_000 - index * 60_000,
    autoplay: index === 1,
    track: { title: `Song ${index + 1}`, author: 'Band', uri: index === 2 ? '' : `https://youtu.be/s${index + 1}` },
  }));
  return (guildId, { page = 0, limit = 30 } = {}) => ({
    items: events.slice(page * limit, page * limit + limit),
    page,
    limit,
    total: events.length,
    totalPages: Math.max(1, Math.ceil(events.length / limit)),
  });
}

function setup(count = 12) {
  const calls = [];
  const queue = { tracks: [{ isAutoplay: true }], add: async () => calls.push('add') };
  const player = {
    guildId: 'g1',
    playing: true,
    paused: false,
    queue,
    search: async (query) => {
      calls.push(['search', query]);
      return { tracks: [{ info: { title: 'Song 4' } }] };
    },
    play: async () => calls.push('play'),
  };
  const [command] = createHistoryCommands({
    ...discord,
    CommandError,
    history: makeHistory(count),
    ensureVoice: async () => ({ player, voiceChannelId: 'v1' }),
    addManualSeed: () => calls.push('seed'),
    buildTrackCard,
    classifyPlaybackError: () => ({ title: 'x', description: 'y' }),
    queuePersist: async () => calls.push('persist'),
  });
  return { command, calls, player };
}

test('/history shows the latest page with a queue-again menu and paging', async () => {
  const { command } = setup();
  let reply;
  await command.execute({ guildId: 'g1', reply: async (value) => { reply = value; } });
  const content = textOf(reply);
  assert.equal(content.match(/^`\d+\.` /gm).length, PAGE_SIZE);
  assert.match(content, /\n`1\.` \[Song 1\]\(https:\/\/youtu\.be\/s1\)\n-# Band · <t:\d+:R>\n/);
  assert.match(content, /\n-# Band · <t:\d+:R> · 🤖 autoplay\n`3\.` Song 3\n/, 'no link, no markdown link');
  assert.match(content, /\n-# 12 plays · page 1 of 2$/);
  const [[menu], [newer, older]] = controlsOf(reply);
  assert.equal(menu.custom_id, 'history:g1:play:0');
  assert.equal(menu.options.length, PAGE_SIZE - 1, 'entries without a link cannot be queued');
  assert.equal(newer.disabled, true);
  assert.equal(older.custom_id, 'history:g1:page:1');
});

test('/history paging and queue again', async () => {
  const { command, calls, player } = setup();
  let panel;
  await command.handleComponent({ guildId: 'g1', customId: 'history:g1:page:1', update: async (value) => { panel = value; } });
  assert.match(textOf(panel), /\n`11\.` \[Song 11\]\(/);

  let reply;
  await command.handleComponent({
    guildId: 'g1',
    customId: 'history:g1:play:0',
    values: [String(1_700_000_000_000 - 3 * 60_000)],
    user: { id: 'u1' },
    deferReply: async () => {},
    editReply: async (value) => { reply = value; },
  });
  assert.deepEqual(calls, [['search', 'https://youtu.be/s4'], 'seed', 'persist']);
  assert.equal(player.queue.tracks[0].info.title, 'Song 4', 'goes in front of autoplay picks');
  assert.match(textOf(reply), /### Song 4\n/);

  await assert.rejects(command.handleComponent({
    guildId: 'g1',
    customId: 'history:g1:play:0',
    values: ['123'],
    deferReply: async () => {},
  }), /no longer in the history/);
});

test('/history says "1 play" and keeps ten long linked rows inside one card', async () => {
  const single = setup(1);
  let reply;
  await single.command.execute({ guildId: 'g1', reply: async (value) => { reply = value; } });
  assert.match(textOf(reply), /\n-# 1 play$/);

  const long = { playedAt: 1_700_000_000_000, autoplay: true, track: { title: '*'.repeat(90), author: '_'.repeat(60), uri: `https://youtu.be/${'a'.repeat(130)}` } };
  const items = Array.from({ length: PAGE_SIZE }, () => long);
  const panel = buildHistoryPanel(discord, 'g1', 0, {
    history: () => ({ items, page: 0, total: PAGE_SIZE, totalPages: 1 }),
  });
  const content = textOf(panel);
  assert.ok(content.length <= 4000, `${content.length} characters`);
  assert.equal(content.match(/youtu\.be/g).length, PAGE_SIZE);
});
