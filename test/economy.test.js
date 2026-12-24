const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-economy-'));
process.chdir(tempDir);
const { addBalance, charge, hasBalance, placeStake, refundOpenStakes, removeBalance, DEBT_LIMIT, claimHourly, getBalance, getListeningEarned, getRunEarned, rewardListening, rewardRun, LISTENING_DAILY_CAP, RUN_DAILY_CAP, RUN_POINTS_PER_BREAD } = require('../src/games/economy');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const MINUTE = 60_000;

test('listening pays for whole minutes', () => {
  assert.equal(rewardListening('u1', 5 * MINUTE), 10);
  assert.equal(rewardListening('u1', 30_000), 0);
  assert.equal(getBalance('u1'), 10);
  assert.equal(getListeningEarned('u1'), 10);
});

test('only a fine goes below zero, and nothing but earning pays it off', () => {
  addBalance('debt', 50);
  assert.equal(removeBalance('debt', 80), 0, 'a price stops at zero');
  assert.equal(charge('debt', 300), 300);
  assert.equal(getBalance('debt'), -300);
  assert.equal(removeBalance('debt', 40), -300, 'losing more does not wipe a debt');
  placeStake('debt', 40);
  assert.equal(getBalance('debt'), -300);
  refundOpenStakes();
  assert.equal(getBalance('debt'), -260);
  assert.deepEqual([hasBalance('debt', 1), hasBalance('debt', 0)], [false, true]);
  assert.equal(charge('debt', 5000), DEBT_LIMIT - 260);
  assert.equal(charge('debt', 5), 0);
  assert.equal(addBalance('debt', DEBT_LIMIT + 7), 7);
});

test('the daily limit stops the pay and a new day starts it again', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-10T20:00:00Z') });
  assert.equal(rewardListening('u2', 179 * MINUTE), LISTENING_DAILY_CAP - 2);
  assert.equal(rewardListening('u2', 10 * MINUTE), 2);
  assert.equal(rewardListening('u2', 10 * MINUTE), 0);
  assert.equal(getBalance('u2'), LISTENING_DAILY_CAP);
  t.mock.timers.setTime(Date.parse('2026-06-11T00:01:00Z'));
  assert.equal(getListeningEarned('u2'), 0);
  assert.equal(rewardListening('u2', MINUTE), 2);
});

test('spending and the hourly claim leave the daily count alone', () => {
  rewardListening('u3', 10 * MINUTE);
  addBalance('u3', -20);
  assert.equal(claimHourly('u3').success, true);
  assert.equal(getListeningEarned('u3'), 20);
});

test('a run pays by the points, and next to nothing for burning at once', () => {
  assert.equal(rewardRun('u4', RUN_POINTS_PER_BREAD - 1), 0);
  assert.equal(rewardRun('u4', RUN_POINTS_PER_BREAD * 23 + 5), 23);
  assert.equal(getBalance('u4'), 23);
  assert.equal(getRunEarned('u4'), 23);
});

test('running has a daily limit of its own, next to the one for listening', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-10T20:00:00Z') });
  assert.equal(rewardRun('u5', 150 * RUN_POINTS_PER_BREAD), 150);
  assert.equal(rewardRun('u5', 1e9), RUN_DAILY_CAP - 150, 'however far an endless run goes');
  assert.equal(rewardRun('u5', 1e9), 0);
  assert.equal(getBalance('u5'), RUN_DAILY_CAP);

  assert.equal(getListeningEarned('u5'), 0);
  assert.equal(rewardListening('u5', 1000 * MINUTE), LISTENING_DAILY_CAP);
  assert.equal(getRunEarned('u5'), RUN_DAILY_CAP);

  t.mock.timers.setTime(Date.parse('2026-06-11T00:01:00Z'));
  assert.equal(getRunEarned('u5'), 0);
  assert.equal(rewardRun('u5', 10 * RUN_POINTS_PER_BREAD), 10);
  assert.equal(getListeningEarned('u5'), 0);
});

test('the economy cards use BREAD, the brand colour and grouped numbers', async (t) => {
  const discord = require('discord.js');
  const { createEconomyCommands } = require('../src/commands/domains/economy');
  t.mock.method(console, 'error', () => {});
  let board = [{ userId: '900000000000000001', balance: 12_500 }];
  let bag = [];
  const commands = Object.fromEntries(createEconomyCommands({
    ...discord,
    BRAND_COLORS: { primary: '#5a5494' },
    getBalance: () => 12_500,
    claimHourly: () => ({ success: true, reward: 50, newBalance: 12_550 }),
    getListeningEarned: () => 0,
    getSaved: () => 0,
    getRunEarned: () => 0,
    LISTENING_DAILY_CAP,
    RUN_DAILY_CAP,
    getLeaderboard: () => board,
    crime: { bag: () => bag }, alley: { held: () => [] },
  }).map((command) => [command.data.name, command]));

  const run = async (name, guildName = 'Toast Club') => {
    const sent = [];
    await commands[name].execute({
      user: { id: '900000000000000001', username: 'alex', displayAvatarURL: () => 'https://img.example/a.png' },
      options: { getUser: () => null },
      guild: { name: guildName, iconURL: () => null, members: { fetch: async () => new Map([['900000000000000001', {}]]) } },
      client: { users: { fetch: async () => ({ username: 'alex' }) } },
      reply: async (payload) => sent.push(payload),
      deferReply: async () => {},
      editReply: async (payload) => sent.push(payload),
      deleteReply: async () => sent.push('deleted'),
      followUp: async (payload) => sent.push(payload),
    });
    return sent;
  };

  const [hourly] = await run('hourly');
  assert.equal(hourly.embeds[0].data.title, '💰 Hourly reward');
  assert.equal(hourly.embeds[0].data.color, 0x5a5494);
  assert.equal(hourly.embeds[0].data.fields[0].value, `${(12_550).toLocaleString()} 🍞`);
  const [balance] = await run('balance');
  assert.equal(balance.embeds[0].data.description, `**${(12_500).toLocaleString()}** 🍞`);

  assert.match(balance.embeds[0].data.fields.at(-1).value, /Nothing yet/);
  bag = [{ id: 'plan', label: 'a raccoon with a floor plan', left: null }, { id: 'duck', label: 'a debt to a duck', left: 1 }, { id: 'respect', label: 'respect', left: 3 }];
  const [carrying] = await run('balance');
  const things = carrying.embeds[0].data.fields.at(-1).value;
  assert.match(things, /🦝 \*\*a raccoon with a floor plan\*\*\n-# In a `\/heist` it steals/);
  assert.match(things, /🦆 .*\(1 more story\)/);
  assert.match(things, /respect\*\* \(3 more stories\)$/);

  const [leaderboard] = await run('leaderboard');
  const card = leaderboard.embeds[0].toJSON();
  assert.equal(card.title, '🏆 BREAD leaderboard');
  assert.equal(card.color, 0x5a5494);
  assert.equal(card.author.name, 'Toast Club');
  assert.doesNotMatch(card.description, /```/);

  board = [];
  assert.deepEqual(await run('leaderboard'), ['Nobody on this server has any BREAD yet.']);

  board = null;
  const [removed, failure] = await run('leaderboard');
  assert.equal(removed, 'deleted');
  assert.equal(failure.flags, discord.MessageFlags.Ephemeral);
});
