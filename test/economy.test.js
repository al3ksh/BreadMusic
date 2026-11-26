const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-economy-'));
process.chdir(tempDir);
const { addBalance, claimHourly, getBalance, getListeningEarned, rewardListening, LISTENING_DAILY_CAP } = require('../src/games/economy');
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
