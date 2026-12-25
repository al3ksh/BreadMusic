const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.BREAD_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-privacy-'));

const { MessageFlags, SlashCommandBuilder } = require('discord.js');
const library = require('../src/music/library');
const taste = require('../src/music/autoplay/userTaste');
const analytics = require('../src/state/analyticsStore');
const { addBalance, getBalance } = require('../src/games/economy');
const { createRunnerBoard } = require('../src/games/runnerBoard');
const { createPrivacyCommands } = require('../src/commands/domains/privacy');
const { closeDatabases } = require('../src/state/sqliteStore');
const { textOf, controlsOf } = require('./helpers/cards');

test.after(() => {
  closeDatabases();
  fs.rmSync(process.env.BREAD_DATA_DIR, { recursive: true, force: true });
});

const track = (id, requester) => ({
  encoded: `enc-${id}`,
  info: { identifier: id, title: `Song ${id}`, author: 'Bread Band', uri: `https://www.youtube.com/watch?v=${id}`, duration: 200_000, sourceName: 'youtube' },
  requester,
});
const person = (id) => ({ id, username: id, globalName: id, bot: false });

test('/privacy asks once more, then forgets one person everywhere and nobody else', async () => {
  const board = createRunnerBoard();
  for (const id of ['ann', 'bob']) {
    library.toggleLiked(id, track('one'));
    taste.recordLike(id, { key: 'one' });
    analytics.recordTrackPlay('g1', track('one', person(id)));
    analytics.recordTrackPlay('g2', track('two', person(id)));
    board.setHidden({ id, name: id, avatar: null }, true);
    addBalance(id, 100);
  }

  const [command] = createPrivacyCommands({ SlashCommandBuilder });
  const shown = [];
  const press = (customId) => command.handleComponent({ customId, user: { id: 'ann' }, update: async (message) => shown.push(message) });

  await command.execute({ user: { id: 'ann' }, reply: async (message) => shown.push(message) });
  assert.ok(shown[0].flags & MessageFlags.Ephemeral);
  await press(controlsOf(shown[0])[0][0].custom_id);
  assert.match(textOf(shown[1]), /for good/);
  await press(controlsOf(shown[1])[0][1].custom_id);
  assert.equal(textOf(shown[2]), textOf(shown[0]));
  assert.equal(library.isLiked('ann', track('one')), true, 'nothing goes without a second yes');

  await press(controlsOf(shown[1])[0][0].custom_id);
  assert.match(textOf(shown[3]), /All gone/);

  assert.equal(library.isLiked('ann', track('one')), false);
  assert.equal(taste.isLiked('ann', 'one'), false);
  assert.equal(board.readBoard(null, 'ann').hidden, false);
  assert.equal(getBalance('ann'), 100, 'BREAD stays');

  assert.equal(library.isLiked('bob', track('one')), true);
  assert.equal(taste.isLiked('bob', 'one'), true);
  assert.equal(board.readBoard(null, 'bob').hidden, true);
  for (const guildId of ['g1', 'g2']) {
    const { items, total } = analytics.getGuildHistory(guildId, { page: 0, limit: 10 });
    assert.equal(total, 2, 'the songs themselves stay in the history');
    assert.deepEqual(items.map((item) => item.requester?.displayName ?? null).sort(), ['bob', null].sort());
    assert.equal(JSON.stringify(items).includes('ann'), false);
  }
});

test('history older than it may be goes away on servers where nobody plays any more', () => {
  analytics.recordTrackPlay('quiet', track('old', person('cat')));
  analytics.pruneHistory();
  assert.equal(analytics.getGuildHistory('quiet', { page: 0, limit: 10 }).total, 1);
  analytics.pruneHistory(Date.now() + 40 * 24 * 60 * 60 * 1000);
  assert.equal(analytics.getGuildHistory('quiet', { page: 0, limit: 10 }).total, 0);
});

test('a play still knows its song and its person after both fell off the lists', () => {
  analytics.recordTrackPlay('busy', track('first', person('first')));
  for (let i = 0; i < 1300; i += 1) {
    analytics.recordTrackPlay('busy', track(`t${i}`, person(`u${i}`)));
  }
  const { items, total } = analytics.getGuildHistory('busy', { page: 0, limit: 5000 });
  assert.ok(total > 1200);
  assert.ok(items.every((item) => item.track.title.startsWith('Song ') && item.requester?.displayName));
});
