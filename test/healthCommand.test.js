const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Collection, ContainerBuilder, MessageFlags, PermissionFlagsBits, PermissionsBitField, SlashCommandBuilder } = require('discord.js');
const { createHealthCommands } = require('../src/commands/domains/health');
const { CommandError } = require('../src/utils/commandError');

const ALL = Object.values(PermissionFlagsBits);
const OWNER = 'owner';

function createScene({ config = {}, denied = {}, admin = true, userId = 'mod', guild: inGuild = true, node = true } = {}) {
  const channel = (id) => ({ id, permissionsFor: () => new PermissionsBitField(ALL.filter((one) => !(denied[id] ?? []).includes(one) && one !== PermissionFlagsBits.Administrator)) });
  const guild = {
    id: 'g', name: 'The *Bakery*', members: { me: {} }, roles: { cache: new Map([['dj', {}]]) },
    channels: { cache: new Map(['text', 'voice', 'town'].map((id) => [id, channel(id)])) },
  };
  const client = {
    isReady: () => true, uptime: 60_000, guilds: { cache: new Collection([['g', guild]]) }, ws: { ping: 41.6, shards: new Map([[0, { status: 0 }]]) },
    lavalink: { players: new Map(), nodeManager: { nodes: new Map([['main', { connected: node }]]) } },
  };
  const quiet = [];
  const incident = { key: 'lavalink', startedAt: 1000, endedAt: null, detail: '', sent: { messageId: 'alert' }, times: 1 };
  const monitor = {
    isOwner: async (id) => id === OWNER,
    playback: { today: () => ({ played: 12, replaced: 2, lost: 1 }), status: () => ({ failing: false }) },
    machine: async () => ({ memory: '80 MB of memory', disk: '8 GB free' }),
    geminiStatuses: () => [{ enabled: true, consecutiveFailures: 0 }, { enabled: true, consecutiveFailures: 0, dailyCount: 4, dailyLimit: 200 }],
    incidents: {
      current: () => [], last: () => null, quietUntil: () => 0, about: () => ({ week: 1 }),
      quiet: (ms) => { quiet.push(ms); return ms ? Date.now() + ms : 0; },
      find: (id) => (id === 'alert' ? incident : null),
    },
  };
  const [command] = createHealthCommands({
    SlashCommandBuilder, CommandError, monitor, getConfig: () => config, buildDashboardUrl: () => 'https://example.test/settings',
  });
  const calls = [];
  const record = (name) => async (payload) => { calls.push({ name, payload }); };
  const interaction = {
    client, guild: inGuild ? guild : null, user: { id: userId }, message: { id: 'alert' },
    member: inGuild ? { voice: {}, permissions: new PermissionsBitField(admin ? [PermissionFlagsBits.ManageGuild, PermissionFlagsBits.Administrator] : []), roles: { cache: new Map() } } : null,
    deferReply: record('deferReply'), deferUpdate: record('deferUpdate'), editReply: record('editReply'), update: record('update'), reply: record('reply'),
  };
  const read = () => JSON.stringify(new ContainerBuilder(calls.at(-1).payload.components[0]).toJSON());
  return { calls, command, interaction, press: (action) => command.handleComponent({ ...interaction, customId: `health:${action}` }), quiet, read };
}

test('a server in order gets a short card only the moderator sees', async () => {
  const scene = createScene({ config: { playerTextChannelId: 'text', djRoleId: 'dj' } });
  await scene.command.execute(scene.interaction);
  assert.equal(scene.calls[0].payload.flags, MessageFlags.Ephemeral);
  const card = scene.read();
  assert.match(card, /Everything is in order/);
  assert.match(card, /42 ms/);
  assert.match(card, /12 started, 2 swapped for another copy, 1 could not be played/);
  assert.doesNotMatch(card, /The machine|undefined/);
});

test('what is broken comes first, with what to do about it', async () => {
  const scene = createScene({
    node: false,
    denied: { text: [PermissionFlagsBits.AttachFiles, PermissionFlagsBits.SendMessages], voice: [PermissionFlagsBits.Speak] },
    config: { playerTextChannelId: 'text', twentyFourSevenChannelId: 'voice', townChannelId: 'deleted', djRoleId: 'gone' },
  });
  await scene.command.execute(scene.interaction);
  const card = scene.read();
  assert.match(card, /5 things need a hand/);
  assert.match(card, /In <#text> I am missing Send Messages and Attach Files/);
  assert.match(card, /In <#voice> I am missing Speak/);
  assert.match(card, /channel in the settings is gone/);
  assert.match(card, /role in the settings was deleted/);
});

test('it is not for everybody, and the machine is only for the owner', async () => {
  const stranger = createScene({ admin: false });
  await assert.rejects(stranger.command.execute(stranger.interaction), CommandError);

  const owner = createScene({ admin: false, userId: OWNER });
  await owner.command.execute(owner.interaction);
  assert.match(owner.read(), /The machine.*80 MB of memory.*DMs 4 of 200 today/);

  const alone = createScene({ userId: OWNER, guild: false });
  await alone.command.execute(alone.interaction);
  assert.match(alone.read(), /health:owner-again/);
  const lost = createScene({ guild: false });
  await assert.rejects(lost.command.execute(lost.interaction), /on a server you manage/);
});

test('the owner can silence the alerts from the alert itself, nobody else can', async () => {
  const scene = createScene({ userId: OWNER, guild: false });
  await scene.press('quiet');
  assert.deepEqual(scene.quiet, [60 * 60_000]);
  assert.equal(scene.calls.at(-1).name, 'update');
  assert.match(scene.read(), /Tell me again.*No new alerts until/);
  await scene.press('loud');
  assert.deepEqual(scene.quiet, [60 * 60_000, 0]);
  await scene.press('owner');
  assert.match(scene.read(), /The machine/);

  const other = createScene({ guild: false });
  await assert.rejects(other.press('quiet'), CommandError);
  assert.deepEqual(other.quiet, []);
});
