const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-robbery-'));
process.chdir(tempDir);
const economy = require('../src/games/economy');
const { createBank } = require('../src/games/bank');
const { createRobbery, RULES, LINES } = require('../src/games/robbery');
const { createRobberyCommands } = require('../src/commands/domains/robbery');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const HOUR = 3_600_000;
const G = 'guild';
let next = 0;

function world() {
  const clock = { at: Date.parse('2026-06-10T12:00:00Z'), roll: 0 };
  const bank = createBank();
  const robbery = createRobbery({ bank, now: () => clock.at, random: () => clock.roll });
  const player = (hand, joined = true) => {
    next += 1;
    const id = `p${next}`;
    economy.addBalance(id, hand);
    if (joined) robbery.join(G, id);
    return id;
  };
  return { clock, bank, robbery, player };
}

test('only people who joined, on that server, and were seen lately', () => {
  const { clock, robbery, player } = world();
  const robber = player(1000);
  const outsider = player(1000, false);
  robbery.seen(outsider);
  assert.equal(robbery.wasSeen(outsider), false, 'nothing is kept about people who never joined');
  assert.equal(robbery.rob(G, robber, outsider).reason, 'victim-out');
  assert.equal(robbery.rob(G, outsider, robber).reason, 'not-joined');
  const victim = player(1000);
  assert.equal(robbery.rob('elsewhere', robber, victim).reason, 'not-joined');
  assert.equal(robbery.rob(G, robber, robber).reason, 'self');
  clock.at += RULES.seenFor;
  assert.equal(robbery.rob(G, robber, victim).reason, 'away');
  robbery.seen(victim);
  assert.equal(robbery.check(G, robber, victim).ok, true);
  assert.equal(robbery.wasSeen('never'), false);
});

test('odds stay between 25 and 60 percent and count the bank', () => {
  const { bank, robbery, player } = world();
  const rich = player(100_000);
  const poor = player(200);
  assert.equal(robbery.oddsFor(rich, poor), 0.25);
  assert.equal(robbery.oddsFor(poor, rich), 0.6);
  const even = player(200);
  assert.equal(robbery.oddsFor(poor, even), 0.43);
  bank.deposit(rich, 'all');
  assert.equal(robbery.oddsFor(rich, poor), 0.25);
});

test('success takes a share of the hand, never the bank, at most 500', () => {
  const { clock, bank, robbery, player } = world();
  const robber = player(200);
  const victim = player(10_000);
  bank.deposit(victim, 4000);
  const result = robbery.rob(G, robber, victim);
  assert.equal(result.outcome, 'success');
  assert.equal(result.amount, 500);
  assert.equal(economy.getBalance(robber), 700);
  assert.equal(economy.getBalance(victim), 5500);
  assert.equal(bank.getSaved(victim), 4000);
  assert.ok(result.line.includes(`<@${victim}>`));

  const other = player(200);
  assert.equal(robbery.rob(G, other, victim).reason, 'shielded');
  assert.equal(robbery.rob(G, robber, victim).reason, 'cooldown');
  clock.at += RULES.victimShield;
  assert.equal(robbery.rob(G, other, victim).ok, true);
});

test('a failed attempt pays the victim within its limits', () => {
  const { clock, robbery, player } = world();
  clock.roll = 0.99;
  for (const [hand, fine] of [[200, 100], [999, 100], [2000, 200], [9000, 300]]) {
    const robber = player(hand);
    const victim = player(300);
    const result = robbery.rob(G, robber, victim);
    assert.deepEqual([result.outcome, result.amount], ['fail', fine]);
    assert.equal(economy.getBalance(robber), hand - fine);
    assert.equal(economy.getBalance(victim), 300 + fine);
  }
  assert.equal(robbery.rob(G, player(199), player(300)).reason, 'poor-robber');
  assert.equal(robbery.rob(G, player(500), player(199)).reason, 'poor-victim');
});

test('the same person at most twice a week', () => {
  const { clock, robbery, player } = world();
  clock.roll = 0.99;
  const robber = player(5000);
  const victim = player(1000);
  for (let i = 0; i < 2; i += 1) {
    robbery.seen(victim);
    assert.equal(robbery.rob(G, robber, victim).ok, true);
    clock.at += RULES.cooldown;
  }
  assert.equal(robbery.rob(G, robber, victim).reason, 'pair');
  clock.at += RULES.pairWindow;
  robbery.seen(victim);
  assert.equal(robbery.rob(G, robber, victim).ok, true);
});

test('leaving waits after a robbery, rejoining waits a day', () => {
  const { clock, robbery, player } = world();
  const robber = player(200);
  const victim = player(1000);
  robbery.rob(G, robber, victim);
  assert.equal(robbery.leave(G, robber).reason, 'just-robbed');
  assert.equal(robbery.leave(G, victim).ok, true);
  assert.equal(robbery.join(G, victim).reason, 'rejoin');
  assert.equal(robbery.join('elsewhere', victim).ok, true);
  clock.at += 24 * HOUR;
  assert.equal(robbery.join(G, victim).ok, true);
  assert.equal(robbery.leave(G, robber).ok, true);
  assert.equal(robbery.leave(G, robber).reason, 'not-joined');
});

test('one padlock, used up by the next successful attempt', () => {
  const { clock, robbery, player } = world();
  const robber = player(200);
  const victim = player(700);
  assert.equal(robbery.buyLock(G, victim).ok, true);
  assert.equal(robbery.buyLock(G, victim).reason, 'has-lock');
  assert.equal(economy.getBalance(victim), 400);
  assert.equal(robbery.buyLock(G, player(299)).reason, 'short');
  const stopped = robbery.rob(G, robber, victim);
  assert.equal(stopped.outcome, 'lock');
  assert.equal(economy.getBalance(victim), 400);
  clock.at += RULES.cooldown;
  assert.equal(robbery.rob(G, robber, victim).outcome, 'success');
});

test('there are enough lines and none has a stray placeholder or long dash', () => {
  assert.ok(LINES.success.length >= 20 && LINES.fail.length >= 20 && LINES.lock.length >= 6);
  for (const line of Object.values(LINES).flat()) {
    assert.doesNotMatch(line.replace(/\{(robber|victim|amount)\}/g, ''), /[{}\u2014!]/);
  }
});

test('two /rob at once pay once, and the odds come before the outcome', async () => {
  const { robbery, player } = world();
  const robber = player(200);
  const victim = player(1000);
  const [command] = createRobberyCommands({
    ...discord, BRAND_COLORS: { primary: '#5a5494' }, robbery, sleep: async () => {},
  });
  const fire = () => {
    const calls = [];
    const record = (kind) => async (payload) => { calls.push([kind, payload]); };
    const interaction = {
      guildId: G,
      user: { id: robber },
      options: { getSubcommand: () => 'user', getUser: () => ({ id: victim, bot: false }), getMember: () => ({}) },
      reply: record('reply'),
      editReply: record('edit'),
      deleteReply: record('delete'),
      followUp: record('followUp'),
    };
    return { calls, done: command.execute(interaction) };
  };
  const first = fire();
  const second = fire();
  await Promise.all([first.done, second.done]);
  assert.equal(economy.getBalance(robber) + economy.getBalance(victim), 1200);
  assert.equal(economy.getBalance(robber), 300);
  assert.deepEqual(first.calls.map(([kind]) => kind), ['reply', 'edit']);
  assert.match(first.calls[0][1].embeds[0].data.description, /Odds: \*\*\d+%/);
  assert.deepEqual(second.calls.map(([kind]) => kind), ['reply', 'delete', 'followUp']);
});

test('somebody who left the server is refused, though they joined while there', async () => {
  const { robbery, player } = world();
  const robber = player(500);
  const victim = player(1000);
  const [command] = createRobberyCommands({
    ...discord, BRAND_COLORS: { primary: '#5a5494' }, robbery, sleep: async () => {},
  });
  const replies = [];
  await command.execute({
    guildId: G,
    user: { id: robber },
    options: { getSubcommand: () => 'user', getUser: () => ({ id: victim, bot: false }), getMember: () => null },
    reply: async (payload) => { replies.push(payload); },
  });
  assert.deepEqual(replies.map((reply) => reply.content), ['They are not on this server any more.']);
  assert.equal(replies[0].flags, discord.MessageFlags.Ephemeral);
  assert.equal(economy.getBalance(robber), 500);
  assert.equal(economy.getBalance(victim), 1000);
});
