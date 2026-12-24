const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-balance-'));
process.chdir(tempDir);
const { closeDatabases } = require('../src/state/sqliteStore');
const { createBalanceCommands } = require('../src/commands/domains/balance');
const { itemOf } = require('../src/games/plot');
const { titleOf, TITLES } = require('../src/games/titles');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function setup(extra = {}) {
  const drawn = [];
  const told = [];
  const [command] = createBalanceCommands({
    ...discord,
    BRAND_COLORS: { primary: '#5a5494' },
    getBalance: () => 12_500,
    getSaved: () => 300,
    getListeningEarned: () => 20,
    getRunEarned: () => 5,
    LISTENING_DAILY_CAP: 200,
    RUN_DAILY_CAP: 300,
    town: { record: (guildId, event) => told.push([guildId, event]) },
    renderPlayerCard: async (input) => { drawn.push(input); return Buffer.from('png'); },
    ...extra,
  });
  const run = async (target = null) => {
    let sent;
    await command.execute({
      guildId: 'g', user: { id: 'me', username: 'alex' }, member: { displayName: 'Alex' },
      options: { getUser: () => target, getMember: () => ({ displayName: 'Jan' }) },
      deferReply: async () => {}, editReply: async (payload) => { sent = payload; },
    });
    return sent;
  };
  return { drawn, told, run };
}

test('/balance draws a card out of everything somebody has, with nothing stood in', async () => {
  const { run } = setup({ renderPlayerCard: undefined });
  const card = await run();
  assert.equal(card.files[0].attachment.subarray(1, 4).toString(), 'PNG');
  assert.match(card.embeds[0].toJSON().description, /^-# Today: 20 of 200 🍞 from listening, 5 of 300 from playing$/);
});

test('/balance says what each thing somebody carries is for', async () => {
  const bag = [{ id: 'plan', label: 'a raccoon with a floor plan', left: null }, { id: 'respect', label: 'respect', left: 3 }];
  const { drawn, run } = setup({
    crime: { bag: () => bag, carrying: () => ['plan', 'respect'] },
    alley: { held: () => [{ emoji: '🧾', name: 'An alibi', does: 'Helps once.' }] },
  });
  const { description } = (await run({ id: 'jan', username: 'jan' })).embeds[0].toJSON();
  assert.match(description, /🦝 \*\*a raccoon with a floor plan\*\*\n-# In a `\/heist` it steals/);
  assert.match(description, /respect\*\* \(3 more stories\)\n🧾 \*\*An alibi\*\*\n-# Helps once\./);
  assert.equal(drawn[0].name, 'Jan');
  assert.deepEqual(drawn[0].carrying, ['a raccoon with a floor plan', 'respect', 'an alibi']);
});

test('/balance passes on the bailiff\'s visit, and the paper hears about it', async () => {
  const item = itemOf('flamingos');
  const view = { placed: {}, owned: [item], seized: item, news: { kind: 'seized', item } };
  const { drawn, told, run } = setup({ getBalance: () => -40, plot: { view: () => view } });
  assert.match((await run()).embeds[0].toJSON().description, /^🚨 The bailiff has been.*Plastic flamingos/);
  assert.deepEqual(told, [['g', { type: 'bailiff', userId: 'me', name: 'Alex', item: 'plastic flamingos' }]]);
  assert.equal(drawn[0].title, '');
});

test('/balance shows a prank on the card and says who signed it and until when', async () => {
  const asked = [];
  const standing = { goose: { until: 1_800_000_000_000, by: '*Ola*' }, sign: { until: 1_800_000_060_000, text: 'AS SEEN IN COURT' } };
  const { drawn, run } = setup({ pranks: { active: (...who) => { asked.push(who); return standing; } } });
  const { description } = (await run({ id: 'jan', username: 'jan' })).embeds[0].toJSON();
  assert.match(description, /^-# The goose is from \*\*\\\*Ola\\\*\*\*\. It leaves <t:1800000000:R>\. Nobody admits to the sign\. It comes down <t:1800000060:R>\.\n/);
  assert.deepEqual(asked, [['g', 'jan']]);
  assert.equal(drawn[0].prank, standing);
});

test('/balance still tells the numbers when the card cannot be drawn', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { run } = setup({ renderPlayerCard: async () => { throw new Error('no sharp'); } });
  const { fields } = (await run()).embeds[0].toJSON();
  assert.deepEqual(fields.map(({ value }) => value), ['12,500 🍞', '300 🍞']);
});

test('/balance shows what somebody won at auction, the latest first', async () => {
  const won = ['duck', 'air', 'rock', 'cat'].map((id) => ({ id, name: `lot ${id}` }));
  const { drawn, run } = setup({ auction: { trophies: () => [...won] } });
  assert.match((await run()).embeds[0].toJSON().description, /Won at auction: \*\*lot cat\*\*, \*\*lot rock\*\*, \*\*lot air\*\* and 1 more/);
  assert.equal(drawn[0].trophy, 'cat');
});

test('everybody has a title, and it fits the card', () => {
  assert.equal(titleOf({}), 'Between fortunes');
  assert.equal(titleOf({ worth: 500 }), 'Has potential, says mum');
  assert.equal(titleOf({ worth: 500, pets: ['goose'] }), 'Friend of geese');
  assert.equal(titleOf({ worth: 500, pets: ['goose'], owns: (id) => id === 'moon' }), 'Owner of the other moon');
  for (const [, title] of TITLES) assert.ok(title.length <= 27, title);
});
