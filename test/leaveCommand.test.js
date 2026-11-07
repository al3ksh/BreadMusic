const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-leave-'));
process.env.BREAD_DATA_DIR = dataDir;

const { commands } = require('../src/commands');
const { closeDatabases } = require('../src/state/sqliteStore');

test.after(() => {
  closeDatabases();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function setup({ memberChannel, permissions = [] }) {
  const calls = [];
  const player = {
    guildId: 'guild',
    voiceChannelId: 'bot-channel',
    textChannelId: 'text',
    destroy: async (reason) => calls.push(reason),
  };
  const interaction = {
    guildId: 'guild',
    channelId: 'text',
    guild: { channels: { cache: new Map() } },
    member: {
      voice: { channelId: memberChannel, channel: memberChannel ? { id: memberChannel } : null },
      permissions: { has: (name) => permissions.includes(name) },
      roles: { cache: new Map() },
    },
    client: {
      lavalink: { useable: true, getPlayer: () => player, players: new Map([['guild', player]]) },
      musicUI: { clear: async () => {} },
    },
    deferReply: async () => {},
    deleteReply: async () => {},
  };
  const leave = [...commands.values()].find((command) => command.data.name === 'leave');
  return { calls, run: () => leave.execute(interaction) };
}

test('only listeners and moderators can make the bot leave', async () => {
  const outsider = setup({ memberChannel: 'elsewhere' });
  await assert.rejects(outsider.run(), /same voice channel/);
  assert.deepEqual(outsider.calls, []);

  const absent = setup({ memberChannel: null });
  await assert.rejects(absent.run(), /voice channel/);

  const listener = setup({ memberChannel: 'bot-channel' });
  await listener.run();
  assert.deepEqual(listener.calls, ['manual-leave']);

  const moderator = setup({ memberChannel: null, permissions: ['ManageGuild'] });
  await moderator.run();
  assert.deepEqual(moderator.calls, ['manual-leave']);
});
