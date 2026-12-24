const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const express = require('express');
const { Collection, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { createControlRouter } = require('../src/routes/control');

const seen = new PermissionsBitField([PermissionFlagsBits.ViewChannel]);
const pass = (_req, _res, next) => next();

async function withApp(channels, callback) {
  const client = new EventEmitter();
  const list = [channels].flat().map((channel) => ({ permissionsFor: () => seen, ...channel }));
  const guild = {
    id: 'control-guild',
    members: { me: { id: 'bread' } },
    channels: { cache: new Collection(list.map((channel) => [channel.id, channel])) },
  };
  client.guilds = { cache: new Map([[guild.id, guild]]) };
  client.lavalink = { players: new Map() };

  const app = express();
  app.use(express.json());
  app.use(createControlRouter({
    client,
    requireAuth: pass,
    requireGuildAdmin: pass,
    requireTrustedOrigin: pass,
    requireDashboardActionRateLimit: pass,
    getConfig: () => ({}),
    getGuildMembersSnapshot: async () => new Map(),
    resolvePlayerTextChannelId: () => null,
    clearAutoplayState: () => {},
  }));

  const server = app.listen(0);
  try {
    await callback(`http://127.0.0.1:${server.address().port}/api/guilds/${guild.id}/control`);
  } finally {
    server.close();
  }
}

function post(url, body) {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

test('control say hides Discord error details from the dashboard', async () => {
  const channel = {
    id: 'text-1',
    isTextBased: () => true,
    send: async () => { throw new Error('Missing Access: internal detail'); },
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await withApp(channel, async (base) => {
      const response = await post(`${base}/say`, { channelId: channel.id, message: 'hi' });
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { error: 'Failed to send message' });
    });
  } finally {
    console.error = originalError;
  }
});

test('control say passes only the mentions the admin allowed', async () => {
  const sent = [];
  const channel = { id: 'text-2', isTextBased: () => true, send: async (payload) => { sent.push(payload); } };
  await withApp(channel, async (base) => {
    const response = await post(`${base}/say`, { channelId: channel.id, message: '@everyone', allowedMentions: { users: true } });
    assert.equal(response.status, 200);
  });
  assert.deepEqual(sent[0].allowedMentions, { parse: ['users'] });
});

test('control summon rejects channels that are not voice channels', async () => {
  const channel = { id: 'text-3', isTextBased: () => true, isVoiceBased: () => false };
  await withApp(channel, async (base) => {
    const response = await post(`${base}/action`, { type: 'summon', channelId: channel.id });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Invalid voice channel' });
  });
});

test('channels the bot has no access to are left out and refuse messages', async () => {
  const text = { type: 0, isTextBased: () => true, send: async () => assert.fail('must not send') };
  const channels = [
    { ...text, id: 'open', name: 'general' },
    { ...text, id: 'marked', name: '___hidden___', flags: { bitfield: 1 << 17 } },
    { ...text, id: 'closed', name: 'staff', permissionsFor: () => new PermissionsBitField() },
  ];
  await withApp(channels, async (base) => {
    const listed = await (await fetch(base.replace(/control$/, 'channels'))).json();
    assert.deepEqual(listed.map((channel) => channel.name), ['general']);
    for (const channelId of ['marked', 'closed']) {
      assert.equal((await fetch(`${base}/messages?channelId=${channelId}`)).status, 403);
      assert.equal((await post(`${base}/say`, { channelId, message: 'hi' })).status, 403);
    }
  });
});

test('a message built from components shows its text in the control room', async () => {
  const message = {
    id: '1',
    content: '',
    author: { username: 'Bread', bot: true, displayAvatarURL: () => null },
    attachments: new Collection(),
    embeds: [],
    components: [{ components: [{ components: [{ content: '### Bogini' }] }, { content: '1:00 / 4:00' }, { components: [{ customId: 'music:skip:1' }] }] }],
    mentions: { users: new Collection(), roles: new Collection(), channels: new Collection() },
  };
  const channel = { id: 'text-3', guildId: 'control-guild', isTextBased: () => true, messages: { fetch: async () => new Collection([['1', message]]) } };
  await withApp(channel, async (base) => {
    const [shown] = await (await fetch(`${base}/messages?channelId=${channel.id}`)).json();
    assert.equal(shown.content, '### Bogini\n1:00 / 4:00');
  });
});
