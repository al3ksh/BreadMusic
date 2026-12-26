const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-tidy-'));
process.env.BREAD_DATA_DIR = dataDir;

const { commands } = require('../src/commands');
const { createMessageTidy, keepMessage, keepBigWin, WAITS, STAYS, MINUTE } = require('../src/utils/messageTidy');
const { getConfig, setConfig } = require('../src/state/guildConfig');
const { FileStore } = require('../src/state/fileStore');
const { closeDatabases, flushPendingSaves } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function table({ fail } = {}) {
  const deleted = [];
  const clock = { time: 1_000_000 };
  const data = new Map();
  const store = { get: (key, none) => (data.has(key) ? JSON.parse(data.get(key)) : none), set: (key, value) => data.set(key, JSON.stringify(value)), delete: (key) => data.delete(key) };
  const rest = { delete: async (route, options) => { deleted.push(route); assert.equal(options.auth, false); if (fail) throw fail; } };
  const state = { on: true };
  const make = () => createMessageTidy({ rest, store, enabled: () => state.on, now: () => clock.time });
  const tidy = make();
  const pass = async (minutes, one = tidy) => { clock.time += minutes * MINUTE; await one.sweep(); return deleted.length; };
  return { tidy, make, deleted, clock, data, state, pass };
}

const command = (name, more = {}) => ({ id: `c-${name}`, applicationId: 'app', token: `t-${name}`, guildId: 'g', commandName: name, isChatInputCommand: () => true, replied: true, deferred: false, ephemeral: false, ...more });
/** A press that changes the message it is on, unless told otherwise. */
const press = (parent, token, more = {}) => ({ id: `p-${token}`, applicationId: 'app', token, guildId: 'g', message: { interactionMetadata: { id: parent } }, replied: true, deferred: false, ephemeral: null, ...more });

test('every command either cleans up after itself or is on the list of those that stay', () => {
  const names = commands.map(({ data }) => data.name);
  assert.deepEqual([...Object.keys(WAITS), ...STAYS].sort(), names.sort());
});

test('an answer goes away after five minutes and a game after ten', async () => {
  const { tidy, deleted, pass } = table();
  tidy.touch(command('hourly'));
  tidy.touch(command('rent'));
  assert.equal(await pass(4.9), 0);
  assert.equal(await pass(0.2), 1);
  assert.equal(await pass(4.8), 1);
  assert.equal(await pass(0.2), 2);
  assert.deepEqual(deleted, ['/webhooks/app/t-hourly/messages/%40original', '/webhooks/app/t-rent/messages/%40original']);
  assert.equal(tidy.size(), 0);
});

test('a press starts the wait over and brings a key that still works', async () => {
  const { tidy, deleted, pass } = table();
  tidy.touch(command('rent'));
  for (let count = 0; count < 4; count += 1) {
    assert.equal(await pass(9), 0);
    tidy.touch(press('c-rent', `t${count}`));
  }
  // A whisper to somebody else is not a press on the game.
  await pass(5);
  tidy.touch(press('c-rent', 'nosy', { ephemeral: true }));
  assert.equal(await pass(5), 1);
  assert.deepEqual(deleted, ['/webhooks/app/t3/messages/%40original']);
});

test('a press that sends a new message leaves both in line', async () => {
  const { tidy, deleted, pass } = table();
  tidy.touch(command('work'));
  tidy.touch(press('c-work', 'second', { ephemeral: false }));
  assert.equal(await pass(10), 2);
  assert.equal(deleted.length, 2);
});

test('what only one person sees, private chats, other messages and commands that stay are left alone', async () => {
  const { tidy } = table();
  tidy.touch(command('hourly', { ephemeral: true }));
  tidy.touch(command('hourly', { guildId: null }));
  tidy.touch(command('hourly', { replied: false }));
  tidy.touch(command('heist'));
  tidy.touch(press('somebody-else', 'x'));
  tidy.touch(press(undefined, 'player'));
  assert.equal(tidy.size(), 0);
});

test('a big win stays, and playing on from it puts the message back in line', async () => {
  const { tidy, pass } = table();
  const [jackpot, small, long, even] = [command('slots'), command('roulette'), command('coinflip'), command('rps')];
  keepBigWin(jackpot, 10, 1000);
  keepBigWin(small, 100, 200);
  keepBigWin(long, 1000, 2000);
  keepBigWin(even, 1, 35);
  for (const one of [jackpot, small, long, even]) tidy.touch(one);
  assert.equal(await pass(10), 2);
  assert.equal(tidy.size(), 2);
  tidy.touch(press('c-slots', 'again'));
  assert.equal(await pass(10), 3);
  assert.equal(await pass(60), 3);
  assert.equal(tidy.size(), 0);
  const won = press('c-rent', 'won');
  tidy.touch(command('rent'));
  keepMessage(won);
  tidy.touch(won);
  assert.equal(await pass(20), 3);
});

test('a restart carries the list over once, and gives up on what Discord no longer lets go', async () => {
  const { tidy, make, data, deleted, clock, pass } = table();
  tidy.touch(command('hourly'));
  clock.time += 2 * MINUTE;
  tidy.touch(command('rent'));
  tidy.stop();
  const next = make();
  assert.equal(data.size, 0);
  assert.equal(await pass(3, next), 1);
  assert.equal(await pass(20, next), 1, 'the key is only good for fifteen minutes');
  assert.deepEqual(deleted, ['/webhooks/app/t-hourly/messages/%40original']);
  assert.equal(next.size(), 0);
});

test('a server can turn it off, and an error never prints the address', async (t) => {
  const off = table();
  off.state.on = false;
  off.tidy.touch(command('hourly'));
  assert.equal(await off.pass(5), 0);

  const warned = [];
  t.mock.method(console, 'warn', (...words) => warned.push(words.join(' ')));
  const gone = table({ fail: Object.assign(new Error('Unknown Message'), { code: 10008 }) });
  gone.tidy.touch(command('hourly'));
  await gone.pass(5);
  assert.equal(warned.length, 0);
  const broken = table({ fail: Object.assign(new Error('https://discord.com/webhooks/app/t-hourly'), { code: 50013 }) });
  broken.tidy.touch(command('hourly'));
  await broken.pass(5);
  assert.deepEqual(warned, ['Failed to tidy up a message: 50013']);
});

test('it is on until a server says otherwise, with the real config and store', async () => {
  assert.equal(getConfig('g1').tidyMessages, true);
  setConfig('g2', { tidyMessages: false });
  const deleted = [];
  const rest = { delete: async (route) => { deleted.push(route); } };
  let time = 5_000_000;
  const now = () => time;
  const tidy = createMessageTidy({ rest, now });
  tidy.touch(command('hourly', { guildId: 'g1', token: 'on' }));
  tidy.touch(command('hourly', { id: 'other', guildId: 'g2', token: 'off' }));
  tidy.stop();
  flushPendingSaves();
  const next = createMessageTidy({ rest, now });
  flushPendingSaves();
  assert.equal(new FileStore('tidy.json', {}).get('waiting'), undefined);
  time += 5 * MINUTE;
  await next.sweep();
  assert.deepEqual(deleted, ['/webhooks/app/on/messages/%40original']);
});
