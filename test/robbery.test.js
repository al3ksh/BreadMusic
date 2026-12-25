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
const { FileStore } = require('../src/state/fileStore');
const { closeDatabases } = require('../src/state/sqliteStore');
const { textOf } = require('./helpers/cards');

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
  const store = new FileStore('robbery.json', {});
  const robbery = createRobbery({ store, bank, now: () => clock.at, random: () => clock.roll });
  const player = (hand, around = true) => {
    next += 1;
    const id = `p${next}`;
    economy.addBalance(id, hand);
    if (around) robbery.seen(id);
    return id;
  };
  return { clock, bank, store, robbery, player };
}

test('everybody who was around lately is in, without joining anything', () => {
  const { clock, robbery, player } = world();
  const robber = player(1000);
  const stranger = player(1000, false);
  assert.equal(robbery.rob(G, robber, stranger).reason, 'away');
  assert.equal(robbery.isFairGame(stranger, G), false, 'no jokes about people who never used the bot');
  const victim = player(1000);
  assert.equal(robbery.rob(G, robber, robber).reason, 'self');
  clock.at += RULES.seenFor;
  assert.equal(robbery.rob(G, robber, victim).reason, 'away');
  assert.equal(robbery.isFairGame(victim, G), true);
  robbery.seen(victim);
  assert.equal(robbery.check(G, robber, victim).ok, true);
  clock.at += RULES.knownFor;
  assert.equal(robbery.isFairGame(victim, G), false);
});

test('when somebody was here is written down once an hour at most', () => {
  const { clock, store, robbery, player } = world();
  const id = player(0);
  const first = store.get(id).seenAt;
  clock.at += RULES.seenEvery - 1;
  robbery.seen(id);
  assert.equal(store.get(id).seenAt, first);
  clock.at += 1;
  robbery.seen(id);
  assert.equal(store.get(id).seenAt, clock.at);
});

test('odds stay between 30 and 65 percent and count the bank', () => {
  const { bank, robbery, player } = world();
  const rich = player(100_000);
  const poor = player(200);
  assert.equal(robbery.oddsFor(rich, poor), 0.3);
  assert.equal(robbery.oddsFor(poor, rich), 0.65);
  const even = player(200);
  assert.equal(robbery.oddsFor(poor, even), 0.48);
  bank.deposit(rich, 'all');
  assert.equal(robbery.oddsFor(rich, poor), 0.3);
});

test('success takes a share of the hand, never the bank, at most 500', () => {
  const { clock, bank, robbery, player } = world();
  const robber = player(500);
  const victim = player(10_000);
  bank.deposit(victim, 4000);
  const result = robbery.rob(G, robber, victim);
  assert.equal(result.outcome, 'success');
  assert.equal(result.amount, 500);
  assert.equal(economy.getBalance(robber), 1000);
  assert.equal(economy.getBalance(victim), 5500);
  assert.equal(bank.getSaved(victim), 4000);
  assert.ok(result.line.includes(`<@${victim}>`));

  const other = player(500);
  assert.equal(robbery.rob(G, other, victim).reason, 'shielded');
  assert.equal(robbery.rob(G, robber, victim).reason, 'cooldown');
  clock.at += RULES.victimShield;
  assert.equal(robbery.rob(G, other, victim).ok, true);
});

test('getting caught costs what the robber was reaching for, within what they were told', () => {
  const { clock, robbery, player } = world();
  clock.roll = 0.99;
  for (const [hand, fine] of [[200, 100], [1000, 248], [9000, 500]]) {
    const robber = player(5000);
    const victim = player(hand);
    const { risk } = robbery.check(G, robber, victim);
    const result = robbery.rob(G, robber, victim);
    assert.deepEqual([result.outcome, result.amount, result.risk], ['fail', fine, risk]);
    assert.ok(fine <= risk);
    assert.equal(economy.getBalance(robber), 5000 - fine);
    assert.equal(economy.getBalance(victim), hand + fine);
  }
  assert.equal(robbery.rob(G, player(500), player(199)).reason, 'poor-victim');
});

test('somebody with nothing can try, and getting caught puts them in debt', () => {
  const { clock, robbery, player } = world();
  clock.roll = 0.99;
  const robber = player(0);
  const victim = player(1000);
  assert.deepEqual([robbery.check(G, robber, victim).odds, robbery.check(G, robber, victim).risk], [0.65, 250]);
  const result = robbery.rob(G, robber, victim);
  assert.deepEqual([result.outcome, result.amount, result.debt], ['fail', 248, 248]);
  assert.equal(economy.getBalance(robber), -248);
  assert.equal(result.received, 0);
  assert.equal(economy.getBalance(victim), 1000, 'a fine nobody has cannot be handed over');
  assert.match(result.line, /None of it was there to hand over\. .*248 BREAD in debt\.$/);

  const short = player(48);
  assert.equal(robbery.rob(G, short, player(1000)).received, 48);
  assert.equal(robbery.oddsFor(robber, victim), 0.65, 'a debt does not make the odds any better');
});

test('at the bottom of a debt there is nothing left to lose, so no robbing', () => {
  const { clock, robbery, player } = world();
  clock.roll = 0.99;
  const almost = player(0);
  economy.charge(almost, economy.DEBT_LIMIT - 150);
  const victim = player(5000);
  assert.equal(robbery.check(G, almost, victim).risk, 150, 'says what it can still cost');
  assert.equal(robbery.rob(G, almost, victim).amount, 150);
  assert.equal(economy.getBalance(almost), -economy.DEBT_LIMIT);
  clock.at += RULES.cooldown;
  assert.equal(robbery.rob(G, almost, victim).reason, 'broke');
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

test('peace works both ways, and robbers cannot hide in it the same day', () => {
  const { clock, robbery, player } = world();
  const robber = player(500);
  const victim = player(1000);
  robbery.rob(G, robber, victim);
  assert.equal(robbery.togglePeace(G, robber).reason, 'just-robbed');
  assert.deepEqual(robbery.togglePeace(G, victim), { ok: true, peace: true });
  assert.equal(robbery.isFairGame(victim, G), false);
  assert.equal(robbery.check(G, player(500), victim).reason, 'victim-out');
  assert.equal(robbery.check(G, victim, player(500)).reason, 'in-peace');
  assert.equal(robbery.buyLock(G, victim).reason, 'in-peace');
  assert.equal(robbery.takesPart(victim, 'elsewhere'), true, 'only on that server');
  assert.equal(robbery.togglePeace(G, victim).reason, 'return');
  clock.at += 24 * HOUR;
  assert.deepEqual(robbery.togglePeace(G, victim), { ok: true, peace: false });
  assert.equal(robbery.isFairGame(victim, G), true);
  assert.equal(robbery.togglePeace(G, robber).peace, true);
});

test('somebody who used the old /rob leave is still out', () => {
  const { store, robbery, player } = world();
  const gone = player(1000);
  store.set(gone, { ...store.get(gone), guilds: { [G]: { joined: false, leftAt: 0 } } });
  assert.equal(robbery.rob(G, player(500), gone).reason, 'victim-out');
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
  const robber = player(300);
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
  assert.equal(economy.getBalance(robber) + economy.getBalance(victim), 1300);
  assert.equal(economy.getBalance(robber), 400);
  assert.deepEqual(first.calls.map(([kind]) => kind), ['reply', 'edit']);
  assert.match(textOf(first.calls[0][1]), /\*\*57%\*\* to get away with up to 250 .*\*\*43%\*\* to get caught and pay up to 250/);
  assert.deepEqual(second.calls.map(([kind]) => kind), ['reply', 'delete', 'followUp']);
});

test('somebody who left the server is refused, though they used the bot while there', async () => {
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
  assert.deepEqual(replies.map((reply) => reply.content), ['⚠️ They are not on this server any more.']);
  assert.equal(replies[0].flags, discord.MessageFlags.Ephemeral);
  assert.equal(economy.getBalance(robber), 500);
  assert.equal(economy.getBalance(victim), 1000);
});

test('/rob peace says what it does, both ways', async () => {
  const { clock, robbery, player } = world();
  const id = player(500);
  const [command] = createRobberyCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, robbery });
  const run = async (action) => {
    let reply;
    await command.execute({
      guildId: G, user: { id }, options: { getSubcommand: () => action }, reply: async (message) => { reply = message; },
    });
    assert.equal(reply.flags, discord.MessageFlags.Ephemeral);
    return reply.content;
  };
  assert.deepEqual(command.data.toJSON().options.map(({ name }) => name), ['user', 'lock', 'peace']);
  assert.match(await run('peace'), /^🤝 Peace\./);
  assert.match(await run('lock'), /asked for peace/);
  assert.match(await run('peace'), /come back <t:\d+:R>/);
  clock.at += RULES.returnWait;
  assert.match(await run('peace'), /^⚔️ You are back/);
  assert.match(await run('lock'), /^🔒 Padlock on/);
});
