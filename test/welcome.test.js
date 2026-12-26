const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { ChannelType, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const sharp = require('sharp');
const { buildWelcome, firstChannel, sendWelcome } = require('../src/welcome');
const { textOf } = require('./helpers/cards');

const { AttachFiles, SendMessages, ViewChannel } = PermissionFlagsBits;
const ALL = [ViewChannel, SendMessages, AttachFiles];
const client = { application: { commands: { fetch: async () => new Map([['1', { name: 'play', id: '111', options: [] }]]) } } };

function channel(name, position, allowed, type = ChannelType.GuildText) {
  const sent = [];
  return { name, rawPosition: position, type, sent, permissionsFor: () => new PermissionsBitField(allowed), send: async (message) => { sent.push(message); } };
}
const guildOf = (channels, systemChannel = null) => ({
  id: 'guild', systemChannel, members: { me: {} }, channels: { cache: new Map(channels.map((entry) => [entry.name, entry])) },
});

test('the hello goes where the bot may really write', () => {
  const rules = channel('rules', 0, [ViewChannel]);
  const voice = channel('voice', 1, ALL, ChannelType.GuildVoice);
  const general = channel('general', 2, ALL);
  const memes = channel('memes', 3, ALL);
  assert.equal(firstChannel(guildOf([memes, general, voice, rules], rules)), general);
  assert.equal(firstChannel(guildOf([general, memes], memes)), memes);
  assert.equal(firstChannel(guildOf([rules, voice], rules)), null);
});

test('it is one message with clickable commands, the picture and the way to the settings', async () => {
  const general = channel('general', 0, ALL);
  assert.equal(await sendWelcome(guildOf([general]), client), true);
  assert.equal(general.sent.length, 1);
  const [message] = general.sent;
  assert.match(textOf(message), /<\/play:111>/);
  assert.match(textOf(message), /`\/work`/);
  assert.match(JSON.stringify(message.components), /dashboard\/guild/);
  assert.deepEqual(message.files.map(({ name }) => name), ['welcome.gif']);
  assert.deepEqual(message.allowedMentions, { parse: [] });
});

test('without the right to send files it says hello without the picture', async () => {
  const general = channel('general', 0, [ViewChannel, SendMessages]);
  await sendWelcome(guildOf([general]), client);
  assert.deepEqual(general.sent[0].files, []);
  assert.doesNotMatch(JSON.stringify(general.sent[0].components), /attachment:/);
});

test('a server without a place to write, or a refusal from Discord, is no error', async () => {
  assert.equal(await sendWelcome(guildOf([]), client), false);
  const general = channel('general', 0, ALL);
  general.send = async () => { throw new Error('Missing Access'); };
  assert.equal(await sendWelcome(guildOf([general]), client), false);
});

test('the picture moves, repeats for ever and stays light', async () => {
  const file = path.join(__dirname, '../assets/welcome.gif');
  const { width, pageHeight, pages, loop } = await sharp(file, { animated: true }).metadata();
  assert.deepEqual([width, pageHeight, pages, loop], [800, 372, 60, 0]);
  assert.ok(fs.statSync(file).size < 4_000_000);
  assert.equal(path.resolve(buildWelcome('guild').files[0].attachment), path.resolve(file));
  assert.match(fs.readFileSync(path.join(__dirname, '../Dockerfile'), 'utf8'), /COPY .*assets\/welcome\.gif/);
});
