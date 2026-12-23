const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-help-'));
process.env.BREAD_DATA_DIR = dataDir;

const { commands, buildHelpEmbed, HELP_CATEGORIES, HELP_PAGE_COUNT } = require('../src/commands');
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

test('every help page fits a Discord embed', () => {
  for (let page = 0; page < HELP_PAGE_COUNT; page += 1) {
    assert.ok((buildHelpEmbed(page).toJSON().fields ?? []).length <= 25);
  }
});

test('no two commands claim the same buttons', () => {
  const prefixes = commands.map((command) => command.componentPrefix).filter(Boolean);
  for (const prefix of [...prefixes, 'blackjack', 'arcade:replay:', 'rps']) {
    assert.equal(prefixes.filter((other) => prefix.startsWith(other)).length, prefixes.includes(prefix) ? 1 : 0, prefix);
  }
});
