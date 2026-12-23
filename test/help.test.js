const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-help-'));
process.env.BREAD_DATA_DIR = dataDir;

const { ContainerBuilder } = require('discord.js');

const { commands } = require('../src/commands');
const { HELP_CATEGORIES, buildHelpMessage } = require('../src/commands/help');
const { closeDatabases } = require('../src/state/sqliteStore');

test.after(() => {
  closeDatabases();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('help lists every slash command once', () => {
  const listed = HELP_CATEGORIES.flatMap((category) => category.commands.map((command) => command.name)).sort();
  const registered = [...commands.values()].map((command) => `/${command.data.name}`).sort();
  assert.deepEqual(listed, registered);
});

const HELP = commands.find((command) => command.data.name === 'help');

test('every help page is a message Discord accepts', () => {
  for (let page = 0; page <= HELP_CATEGORIES.length; page += 1) {
    // A real mention is longer than the plain name, so the limit is checked with one.
    const { components: [container], files } = buildHelpMessage(page, {
      dashboardUrl: 'https://example.com/dashboard',
      mention: (name) => `<${name}:1234567890123456789>`,
    });
    const parts = new ContainerBuilder(container).toJSON().components;
    const written = parts.map((part) => part.content ?? '').join('');
    assert.ok(written.length > 0 && written.length <= 4000, `page ${page} has ${written.length} characters`);
    assert.equal(files.length, page === 0 ? 1 : 0);
    for (const { attachment } of files) assert.ok(fs.existsSync(attachment));
  }
});

test('/help opens the welcome and its menu moves between the pages', async () => {
  const sent = [];
  const interaction = {
    guildId: '1',
    values: ['1'],
    client: { application: { commands: { fetch: async () => new Map([
      ['11', { id: '11', name: 'pause', options: [] }],
      ['12', { id: '12', name: 'playlist', options: [{ type: 1, name: 'play' }] }],
    ]) } } },
    reply: async (message) => sent.push(message),
    update: async (message) => sent.push(message),
  };
  await HELP.execute(interaction);
  await HELP.handleComponent(interaction);
  await HELP.handleComponent({ ...interaction, values: ['2'] });
  await HELP.handleComponent({ ...interaction, values: ['99'] });
  const [start, music, library, unknown] = sent.map((message) => JSON.stringify(message.components));
  assert.match(start, /help-banner/);
  assert.match(music, /<\/pause:11>/);
  assert.match(library, /`\/playlist`/);
  assert.match(unknown, /help-banner/);
});

test('help still opens when Discord does not say the command ids', async () => {
  const { createMentions } = require('../src/commands/help');
  const mention = await createMentions()({ application: { commands: { fetch: async () => { throw new Error('down'); } } } });
  assert.equal(mention('/play'), '`/play`');
});

test('no two commands claim the same buttons', () => {
  const prefixes = commands.map((command) => command.componentPrefix).filter(Boolean);
  for (const prefix of [...prefixes, 'blackjack', 'arcade:replay:', 'rps']) {
    assert.equal(prefixes.filter((other) => prefix.startsWith(other)).length, prefixes.includes(prefix) ? 1 : 0, prefix);
  }
});
