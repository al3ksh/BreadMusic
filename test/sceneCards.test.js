const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const discord = require('discord.js');
const sharp = require('sharp');
const { clearing, text } = require('../src/cards');
const { SCENES, sceneCard } = require('../src/games/sceneCard');
const { createBankCommands } = require('../src/commands/domains/bank');
const { createWorkCommands } = require('../src/commands/domains/work');
const { buttonsOf, sceneOf, textOf } = require('./helpers/cards');

const { MessageFlags, MessageFlagsBitField } = discord;
const old = { flags: new MessageFlagsBitField(MessageFlags.Ephemeral), embeds: [{}] };
const current = { flags: new MessageFlagsBitField(MessageFlags.IsComponentsV2) };

test('every ready-made picture exists, is wide and light, and gets into the image that runs', async () => {
  const folder = path.join(__dirname, '../assets/scenes');
  assert.deepEqual(fs.readdirSync(folder).filter((file) => file !== 'welcome.gif').sort(), Object.keys(SCENES).map((name) => `${name}.png`).sort());
  for (const name of Object.keys(SCENES)) {
    const made = sceneCard(name, [text('Words')]);
    const [{ attachment }] = made.files;
    const { width, height } = await sharp(attachment).metadata();
    assert.deepEqual([width, height], [1200, 504]);
    assert.ok(fs.statSync(attachment).size < 20_000);
    assert.equal(sceneOf(made), `attachment://${made.files[0].name}`);
  }
  assert.match(fs.readFileSync(path.join(__dirname, '../Dockerfile'), 'utf8'), /^COPY assets\/scenes\/ \.\/assets\/scenes\/\r?$/m);
});

test('two cards never share the list of attachments, because discord.js writes into it', () => {
  assert.notEqual(sceneCard('rob', []).attachments, sceneCard('rob', []).attachments);
});

test('only a message of the older kind is cleared on its way to a card', () => {
  assert.deepEqual(clearing(old), { content: null, embeds: [] });
  assert.deepEqual(clearing(current), {});
  assert.deepEqual(clearing(undefined), {});
});

test('/bank shows both pockets under its picture, and an old bank message turns into the new one', async () => {
  const bank = {
    summary: () => ({ hand: 120, saved: 30 }),
    deposit: () => ({ ok: true, moved: 120 }),
  };
  const [command] = createBankCommands({ ...discord, bank });
  const seen = [];
  await command.execute({ user: { id: '1' }, options: { getString: () => null }, reply: async (payload) => { seen.push(payload); } });
  assert.equal(seen[0].flags, MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral);
  assert.equal(sceneOf(seen[0]), 'attachment://bank.png');
  assert.match(textOf(seen[0]), /\*\*In hand\*\* · 120 🍞\n\*\*In the bank\*\* · 30 🍞/);
  const [{ custom_id: customId }] = buttonsOf(seen[0]);
  for (const message of [old, current]) await command.handleComponent({ customId, message, user: { id: '1' }, update: async (payload) => { seen.push(payload); } });
  assert.deepEqual([seen[1].content, seen[1].embeds], [null, []]);
  assert.ok(!('content' in seen[2]) && !('embeds' in seen[2]));
  assert.match(textOf(seen[1]), /Put \*\*120\*\* 🍞 away\./);
});

test('coffee under a refusal stays a line of text, and the shift after it clears that line', async () => {
  const energy = { left: 3, max: 6 };
  const view = { id: 's', game: { kind: 'oven', waited: 0, smell: 'Dough.' }, rank: { title: 'Trainee', pay: 10 }, rush: false, streak: 0, energy };
  const [command] = createWorkCommands({ ...discord, work: { coffee: () => ({ ok: true, energy, shifts: 2 }), start: () => ({ ok: true, view }), expire: () => ({ ok: false }) } });
  const press = async (action, message) => {
    let shown;
    await command.handleComponent({ customId: `work:1:${action}:2`, message, user: { id: '1' }, update: async (payload) => { shown = payload; } });
    return shown;
  };
  const line = await press('coffee', { ...old, embeds: [] });
  assert.match(line.content, /^☕ The coffee is terrible/);
  assert.equal(line.flags, undefined);
  assert.deepEqual(buttonsOf(line).map(({ label }) => label), ['Next shift']);
  const next = await press('next', { ...old, embeds: [] });
  assert.equal(next.content, null);
  assert.match(textOf(next), /^## The oven\nDough\./);
});
