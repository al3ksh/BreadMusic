const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-bets-'));
process.chdir(tempDir);
// A heist takes minutes, so this clock can jump ahead.
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;
const economy = require('../src/games/economy');
const robbery = require('../src/games/robbery');
const heist = require('../src/games/heist');
const { getCrime } = require('../src/games/crime');
const { getWork } = require('../src/games/work');
const { parseAmount, readBet, suggestBet } = require('../src/games/bets');
const { playSlots } = require('../src/games/gambling');
const { clearPlayerCooldowns, clearGuildCooldown } = require('../src/games/cooldowns');
const { createArcadeCommands } = require('../src/commands/domains/arcade');
const { createBlackjackCommands } = require('../src/commands/domains/games');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  Date.now = realNow;
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const holding = (balance) => ({ getBalance: () => balance });
const asking = (bet, focused) => ({
  user: { id: 'u1', username: 'ada' },
  guildId: 'g1',
  options: { get: (name) => (name === 'bet' && bet !== undefined ? { value: bet } : null), getFocused: () => focused, getString: () => 'red' },
});

test('a bet is a number, everything in hand, or nothing at all', () => {
  assert.equal(parseAmount(' ALL '), 'all');
  assert.equal(parseAmount('1,500'), 1500);
  assert.ok(Number.isNaN(parseAmount('half')));
  assert.deepEqual(readBet(asking(undefined), holding(70)), { bet: 0 });
  assert.deepEqual(readBet(asking('all'), holding(70)), { bet: 70 });
  assert.deepEqual(readBet(asking('25'), holding(70)), { bet: 25 });
  assert.deepEqual(readBet(asking(25), holding(70)), { bet: 25 }, 'a client that has not refreshed the command');
  assert.match(readBet(asking('all'), holding(0)).error, /no 🍞 in hand/);
  for (const wrong of ['0', '-5', '1.5', 'lots', '99999999999999999999']) assert.match(readBet(asking(wrong), holding(70)).error, /whole number/, wrong);
});

test('typing a bet offers all of it, and never instead of a number', async () => {
  const offered = async (typed, balance) => {
    let choices;
    await suggestBet({ ...asking(undefined, typed), respond: async (list) => { choices = list; } }, holding(balance));
    return choices.map((choice) => choice.value);
  };
  assert.deepEqual(await offered('', 1234), ['all']);
  assert.deepEqual(await offered('Al', 1234), ['all']);
  assert.deepEqual(await offered('100', 1234), ['100']);
  assert.deepEqual(await offered('', 0), []);
  assert.deepEqual(await offered('zzz', 1234), []);
});

test('every game with a bet takes "all"', async () => {
  const commands = [...createArcadeCommands(discord), ...createBlackjackCommands(discord)];
  const withBet = commands.filter((command) => JSON.stringify(command.data.toJSON()).includes('"name":"bet"'));
  assert.deepEqual(withBet.map((command) => command.data.name).sort(), ['blackjack', 'coinflip', 'roulette', 'rps', 'slots']);
  for (const { data, autocomplete } of withBet) {
    assert.equal(typeof autocomplete, 'function', data.name);
    assert.match(JSON.stringify(data.toJSON()), /"autocomplete":true/, data.name);
  }
});

test('/slots all puts everything in hand on the machine, up to what it takes', async () => {
  const placed = [];
  let balance = 340;
  const slots = createArcadeCommands({
    ...discord,
    getBalance: () => balance,
    playSlots: (_userId, bet) => { placed.push(bet); return { success: false, error: 'stop here' }; },
  }).find((command) => command.data.name === 'slots');
  const replies = [];
  await slots.execute({ ...asking('all'), reply: async (message) => replies.push(message.content) });
  await slots.execute({ ...asking('banana'), reply: async (message) => replies.push(message.content) });
  assert.deepEqual(placed, [340]);
  assert.equal(replies.length, 2);
  balance = 9000;
  await slots.execute({ ...asking('all'), reply: async () => {} });
  assert.deepEqual(placed, [340, 500]);
  const offers = [];
  for (const typed of ['', '9000', '20']) await slots.autocomplete({ ...asking(undefined, typed), respond: async (list) => { offers.push(...list); } });
  assert.deepEqual(offers.map((offer) => offer.value), ['all', '500', '20']);
  assert.match(offers[0].name, /most it takes: 500/);
});

test('a spin above the limit takes nothing, whoever asks for it', () => {
  economy.addBalance('high-roller', 5000);
  assert.match(playSlots('high-roller', 501).error, /up to \*\*500\*\*/);
  assert.equal(economy.getBalance('high-roller'), 5000);
  assert.equal(playSlots('high-roller', 500).success, true);
});

test('the owner can end every wait of a player, and nobody else\'s', () => {
  const [ada, bob] = ['w1', 'w2'];
  for (const id of [ada, bob]) economy.addBalance(id, 5000);
  const { crew } = heist.open('g1', ada, 'Ada');
  heist.join('g1', crew.id, bob, 'Bob');
  let scene = heist.begin('g1', crew.id, { by: ada });
  while (!scene.done) {
    assert.equal(scene.ok, true);
    const { game } = heist.getCrew('g1');
    ahead = heist.wakeAt(game) - realNow();
    scene = heist.tick('g1', crew.id, game.step);
  }
  assert.equal(heist.open('g1', ada, 'Ada').reason, 'guild-cooldown');
  for (const id of [ada, bob]) {
    robbery.seen(id);
    robbery.seen(id);
    assert.equal(economy.claimHourly(id).success, true);
    for (let shift = getWork().start(id); shift.ok; shift = getWork().start(id)) getWork().expire(id, shift.view.id);
    assert.equal(getWork().start(id).reason, 'tired');
    assert.equal(getCrime().deal(id).ok, true);
  }
  assert.equal(robbery.rob('g1', ada, bob).ok, true);

  clearPlayerCooldowns(ada);
  clearGuildCooldown('g1');
  assert.equal(economy.claimHourly(ada).success, true);
  assert.equal(getWork().start(ada).ok, true);
  assert.equal(getCrime().deal(ada).ok, true);
  assert.notEqual(robbery.check('g1', ada, bob).reason, 'cooldown');
  assert.equal(heist.open('g1', bob, 'Bob').reason, 'player-cooldown');
  assert.equal(heist.open('g1', ada, 'Ada').ok, true);
  assert.equal(economy.claimHourly(bob).success, false);
  assert.equal(getWork().start(bob).reason, 'tired');
  clearPlayerCooldowns('nobody');
});
