const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-lottery-'));
process.chdir(tempDir);
const { createLottery, nextDraw } = require('../src/games/lottery');
const { createLotteryCommands, winnerLabel } = require('../src/commands/domains/lottery');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const WEDNESDAY = Date.parse('2026-06-10T12:00:00Z');
const SUNDAY = Date.parse('2026-06-14T18:00:00Z');
const WEEK = 7 * 24 * 60 * 60 * 1000;
const A = '900000000000000001';
const B = '900000000000000002';

function memoryStore() {
  const data = new Map();
  return { get: (key) => data.get(key), set: (key, value) => data.set(key, value), delete: (key) => data.delete(key) };
}

function wallet(balance = 5000) {
  const balances = new Map();
  const getBalance = (id) => balances.get(id) ?? balance;
  const addBalance = (id, amount) => {
    balances.set(id, Math.max(0, getBalance(id) + amount));
    return getBalance(id);
  };
  return { getBalance, addBalance, removeBalance: (id, amount) => addBalance(id, -amount), hasBalance: (id, amount) => getBalance(id) >= amount };
}

function setup({ balance, roll = 0 } = {}) {
  const clock = { time: WEDNESDAY };
  const store = memoryStore();
  const economy = wallet(balance);
  const options = { store, economy, now: () => clock.time, random: () => roll };
  return { clock, store, economy, options, lottery: createLottery(options) };
}

test('draws fall on Sundays at 18:00 UTC', () => {
  assert.equal(nextDraw(WEDNESDAY), SUNDAY);
  assert.equal(nextDraw(SUNDAY - 1), SUNDAY);
  assert.equal(nextDraw(SUNDAY), SUNDAY + WEEK);
});

test('one winner takes 90% of the pot, once, however late the draw', () => {
  const { clock, economy, options, lottery } = setup({ roll: 0.99 });
  lottery.buy(A, 3);
  lottery.buy(B, 1);
  assert.equal(lottery.view(A).pot, 600);
  clock.time = SUNDAY - 1;
  assert.equal(lottery.draw(), null);

  clock.time = SUNDAY + 3 * WEEK + 5000;
  const restarted = createLottery(options);
  const result = restarted.draw();
  assert.deepEqual(result, { drawAt: SUNDAY, winnerId: B, prize: 540, pot: 600 });
  assert.equal(restarted.draw(), null);
  assert.equal(lottery.draw(), null);
  assert.equal(economy.getBalance(B), 5000 - 100 + 540);
  assert.equal(economy.getBalance(A), 5000 - 300);
  const view = restarted.view(B);
  assert.equal(view.pot, 100);
  assert.equal(view.drawAt, SUNDAY + 4 * WEEK);
  assert.deepEqual(view.news, [{ drawAt: SUNDAY, prize: 540 }]);
  restarted.markNewsSeen(B);
  assert.deepEqual(restarted.view(B).news, []);
});

test('a lone player rolls over with their tickets, and the house adds only once', () => {
  const { clock, economy, lottery } = setup();
  lottery.buy(A, 10);
  clock.time = SUNDAY;
  assert.equal(lottery.draw().winnerId, null);
  let view = lottery.view(A);
  assert.deepEqual([view.pot, view.tickets, view.bought], [1100, 10, 0]);
  clock.time = SUNDAY + WEEK;
  lottery.draw();
  assert.equal(lottery.view(A).pot, 1100);
  lottery.buy(B, 1);
  clock.time = SUNDAY + 2 * WEEK;
  assert.equal(lottery.draw().prize, 1170);
  assert.equal(economy.getBalance(A), 5000 - 1000 + 1170);
});

test('an empty week leaves the pot as it was and records nothing', () => {
  const { clock, lottery } = setup();
  lottery.view(A);
  clock.time = SUNDAY + 10 * WEEK;
  const view = lottery.view(A);
  assert.equal(view.pot, 100);
  assert.deepEqual(view.results, []);
});

test('the house adds for players, not for tickets, and only up to its limit', () => {
  const { store, lottery } = setup();
  const pots = [];
  for (let player = 1; player <= 7; player += 1) {
    lottery.buy(`player-${player}`, 1);
    lottery.buy(`player-${player}`, 1);
    pots.push(lottery.view(A).pot - player * 200);
  }
  assert.deepEqual(pots, [100, 200, 300, 400, 500, 500, 500]);

  store.set('round', { drawAt: SUNDAY, pot: 700, entries: { [A]: 2 }, bought: { [A]: 2 } });
  lottery.buy(B, 1);
  assert.equal(lottery.view(A).pot, 800, 'a round from before already holds the whole stake');
});

test('ten a week, no credit, and a ticket bought at the draw goes to the next one', () => {
  const { clock, economy, lottery } = setup({ balance: 1050 });
  assert.equal(lottery.buy(A, 11).reason, 'limit');
  assert.equal(lottery.buy(A, 10).ok, true);
  assert.equal(lottery.buy(A, 1).reason, 'limit');
  assert.equal(lottery.buy(B, 0).reason, 'amount');
  assert.equal(economy.getBalance(A), 50);
  clock.time = SUNDAY;
  assert.equal(lottery.buy(A, 1).reason, 'funds');
  assert.equal(economy.getBalance(A), 50);
  assert.equal(lottery.buy(B, 2).ok, true);
  assert.equal(lottery.view(B).drawAt, SUNDAY + WEEK);
});

function guildWith(members) {
  const map = new Map(Object.entries(members).map(([id, displayName]) => [id, { displayName }]));
  return { members: { cache: new Map(), fetch: async (id) => map.get(id) ?? Promise.reject(new Error('unknown')) } };
}

test('a winner is only named in their own server', async () => {
  assert.equal(await winnerLabel(guildWith({ [B]: 'Rye_Guy' }), B, A), '**Rye\\_Guy**');
  assert.equal(await winnerLabel(guildWith({}), B, A), 'Somebody on another server');
  assert.equal(await winnerLabel(null, B, A), 'Somebody else');
  assert.equal(await winnerLabel(guildWith({}), A, A), 'You');
});

const flat = (component) => [component, ...(component.components ?? []).flatMap(flat)];
const parts = (payload) => payload.components.flatMap(flat);
const words = (payload) => parts(payload).map((part) => part.content).filter(Boolean).join('\n');

function press(customId, userId, sent) {
  return {
    customId,
    user: { id: userId },
    guild: guildWith({}),
    reply: async (payload) => sent.push(['reply', payload]),
    deferUpdate: async () => {},
    deferReply: async () => {},
    editReply: async (payload) => sent.push(['edit', payload]),
  };
}

test('a double click buys once, and only the owner may press', async () => {
  const { economy, lottery } = setup();
  const [command] = createLotteryCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, lottery });
  assert.equal(command.data.toJSON().name, 'lottery');
  const sent = [];
  await command.execute(press('', A, sent));
  const buttonId = parts(sent[0][1]).find((part) => part.custom_id).custom_id;
  assert.ok(buttonId.startsWith(command.componentPrefix) && buttonId.length <= 100);

  await command.handleComponent(press(buttonId, B, sent));
  assert.equal(sent.at(-1)[1].flags, discord.MessageFlags.Ephemeral);
  assert.equal(economy.getBalance(B), 5000);

  await Promise.all([command.handleComponent(press(buttonId, A, sent)), command.handleComponent(press(buttonId, A, sent))]);
  assert.equal(economy.getBalance(A), 4900);
  assert.equal(lottery.view(A).tickets, 1);
});

test('the ready picture leads the card, and an old message without one can still turn into it', async () => {
  const { lottery } = setup();
  const [command] = createLotteryCommands({ ...discord, lottery });
  const sent = [];
  await command.execute(press('', A, sent));
  const [, payload] = sent[0];
  assert.equal(payload.components[0].components[0].items[0].media.url, `attachment://${payload.files[0].name}`);
  assert.ok(fs.existsSync(payload.files[0].attachment));
  assert.deepEqual(payload.attachments, []);
  assert.deepEqual(payload.allowedMentions, { parse: [] });
  assert.match(words(payload), /90 BREAD for one winner[\s\S]*Your tickets[\s\S]*Last draws/);
});

test('the winner is told once, on their next look', async () => {
  const { clock, lottery } = setup();
  lottery.buy(A, 1);
  lottery.buy(B, 1);
  clock.time = SUNDAY;
  const [command] = createLotteryCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, lottery });
  const look = async (userId) => {
    const sent = [];
    await command.execute(press('', userId, sent));
    return words(sent[0][1]);
  };
  const loser = await look(B);
  assert.ok(loser.includes('Somebody on another server won 360') && !loser.includes(A));
  assert.ok((await look(A)).includes('You won 360 BREAD'));
  assert.ok(!(await look(A)).includes('**You won'));
});
