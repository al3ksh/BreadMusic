const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-dm-'));
process.env.BREAD_DATA_DIR = dataDir;

const { commands, DM_COMMANDS } = require('../src/commands');
const { addBalance } = require('../src/games/economy');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const USER = 'dm-user';
const user = { id: USER, username: 'baker', displayName: 'Baker', bot: false, displayAvatarURL: () => null, avatarURL: () => null };
const ANSWERS = { bet: '10', amount: '10', dice: '2d6', question: 'Is this a private chat?', choice: 'red', side: 'heads', space: 'red', color: 'red' };

/** What Discord sends from a private chat: a user, and no server or member. */
function createInteraction(data, sub) {
  const known = (sub ?? data).options ?? [];
  const value = (name, required) => {
    const option = known.find((one) => one.name === name);
    if (option?.choices?.length) return option.choices[0].value;
    return required || option?.required ? ANSWERS[name] ?? 'bread' : null;
  };
  const sent = [];
  const record = async (payload) => { sent.push(payload); return { id: 'm', edit: record, createdTimestamp: Date.now(), resource: { message: { id: 'm' } } }; };
  const interaction = {
    commandName: data.name, id: 'i', user, member: null, guild: null, guildId: null, channelId: 'dm', channel: null, sent,
    createdTimestamp: Date.now(), inGuild: () => false, deferred: false, replied: false,
    client: { ws: { ping: 20 }, uptime: 1000, user: { displayAvatarURL: () => null }, application: { commands: { fetch: async () => new Map() } }, guilds: { cache: new Map() } },
    options: {
      getSubcommand: () => sub?.name ?? null, getSubcommandGroup: () => null, getUser: () => null, getMember: () => null, getBoolean: () => null,
      get: (name) => (value(name) === null ? null : { value: value(name) }), getString: value, getInteger: (name, required) => (value(name, required) === null ? null : 10), getNumber: () => null, getFocused: () => '',
    },
    deferReply: async () => { interaction.deferred = true; },
    reply: record, editReply: record, followUp: record, fetchReply: async () => ({ id: 'm', createdTimestamp: Date.now() }), deleteReply: async () => {},
  };
  return interaction;
}

test('Discord offers a command in private chats only when it is on the list', () => {
  const offered = commands.filter(({ data }) => data.toJSON().dm_permission !== false).map(({ data }) => data.name);
  assert.deepEqual(new Set(offered), DM_COMMANDS);
  assert.ok(!DM_COMMANDS.has('play') && !DM_COMMANDS.has('leaderboard') && !DM_COMMANDS.has('rob'));
});

for (const command of commands.filter(({ data }) => DM_COMMANDS.has(data.name))) {
  const data = command.data.toJSON();
  const subs = (data.options ?? []).filter(({ type }) => type === 1);
  for (const sub of subs.length ? subs : [undefined]) {
    test(`/${data.name}${sub ? ` ${sub.name}` : ''} answers in a private chat`, async () => {
      addBalance(USER, 10_000);
      const interaction = createInteraction(data, sub);
      try {
        await command.execute(interaction);
        assert.ok(interaction.sent.length, 'no answer');
      } catch (error) {
        // A sentence for the person is an answer too; anything else is a crash.
        assert.equal(error.name, 'CommandError', error.stack);
      }
    });
  }
}
