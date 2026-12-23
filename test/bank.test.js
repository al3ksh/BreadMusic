const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-bank-'));
process.chdir(tempDir);
const economy = require('../src/games/economy');
const { createBank, getSaved } = require('../src/games/bank');
const { createBankCommands, parseAmount } = require('../src/commands/domains/bank');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const OWNER = '900000000000000001';
const OTHER = '900000000000000002';

test('money moves between hand and bank and is never made or lost', () => {
  const bank = createBank();
  economy.addBalance('a', 500);
  assert.deepEqual(bank.deposit('a', 200), { ok: true, moved: 200, hand: 300, saved: 200 });
  assert.equal(bank.deposit('a', 301).reason, 'short');
  assert.equal(bank.deposit('a', 'all').moved, 300);
  assert.equal(bank.deposit('a', 'all').reason, 'empty', 'a second press does nothing');
  assert.equal(bank.withdraw('a', 501).reason, 'short');
  for (const bad of [0, -5, 1.5, NaN]) assert.equal(bank.withdraw('a', bad).reason, 'amount');
  assert.equal(bank.withdraw('a', 'all').moved, 500);
  assert.equal(economy.getBalance('a'), 500);
  assert.equal(bank.getSaved('a'), 0);
  assert.equal(getSaved('nobody'), 0);
});

test('the leaderboard counts what is in the bank', () => {
  const bank = createBank();
  economy.addBalance('spender', 900);
  economy.addBalance('saver', 1000);
  bank.deposit('saver', 'all');
  const board = bank.getLeaderboard(50).filter((entry) => ['spender', 'saver'].includes(entry.userId));
  assert.deepEqual(board, [{ userId: 'saver', balance: 1000 }, { userId: 'spender', balance: 900 }]);
});

test('amounts are read strictly', () => {
  assert.equal(parseAmount(' All '), 'all');
  assert.equal(parseAmount('1,500'), 1500);
  for (const bad of ['', '-3', '1.5', '1e3', 'half']) assert.ok(Number.isNaN(parseAmount(bad)), bad);
});

function fakeInteraction(userId, extra = {}) {
  const calls = [];
  const record = (kind) => async (payload) => { calls.push([kind, payload]); };
  return {
    calls,
    user: { id: userId },
    reply: record('reply'),
    update: record('update'),
    showModal: record('modal'),
    ...extra,
  };
}

test('the command and its buttons answer only the owner and survive a double press', async () => {
  const bank = createBank();
  const [command] = createBankCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, bank });
  economy.addBalance(OWNER, 400);

  const open = fakeInteraction(OWNER, { options: { getString: () => null } });
  await command.execute(open);
  assert.equal(open.calls[0][1].flags, discord.MessageFlags.Ephemeral);

  const stranger = fakeInteraction(OTHER, { customId: `bank:depositall:${OWNER}` });
  await command.handleComponent(stranger);
  assert.equal(economy.getBalance(OWNER), 400);

  const press = () => fakeInteraction(OWNER, { customId: `bank:depositall:${OWNER}` });
  const first = press();
  const second = press();
  await Promise.all([command.handleComponent(first), command.handleComponent(second)]);
  assert.equal(bank.getSaved(OWNER), 400);
  assert.equal(first.calls[0][0], 'update');
  assert.equal(second.calls[0][0], 'reply');

  const modal = fakeInteraction(OWNER, { customId: `bank:withdraw:${OWNER}` });
  await command.handleComponent(modal);
  assert.equal(modal.calls[0][0], 'modal');
  const submit = fakeInteraction(OWNER, {
    customId: `bank:withdrawmodal:${OWNER}`,
    fields: { getTextInputValue: () => '150' },
  });
  await command.handleComponent(submit);
  assert.equal(economy.getBalance(OWNER), 150);

  const direct = fakeInteraction(OWNER, { options: { getString: (name) => (name === 'withdraw' ? 'all' : null) } });
  await command.execute(direct);
  assert.equal(economy.getBalance(OWNER), 400);
});
