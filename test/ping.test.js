const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const discord = require('discord.js');

const originalCwd = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-ping-'));
process.chdir(temp);

const { TIERS, tierOf, buildPingSvg, renderPingImage } = require('../src/games/pingRenderer');
const { createSystemCommands } = require('../src/commands/domains/system');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(temp, { recursive: true, force: true });
});

function run(extra, latency = 162) {
  const edits = [];
  const [command] = createSystemCommands({ ...discord, outfitOf: () => 'toast', ...extra });
  const interaction = {
    createdTimestamp: 1000,
    client: { ws: { ping: 41 } },
    user: { id: 'someone' },
    reply: async () => ({ resource: { message: { createdTimestamp: 1000 + latency } } }),
    editReply: async (payload) => { edits.push(payload); },
  };
  return command.execute(interaction).then(() => edits);
}

test('the slower the ping, the slower the courier', () => {
  assert.deepEqual([0, 119, 120, 219, 220, 399, 400, 899, 900, 60_000].map((ms) => tierOf(ms).id),
    ['rocket', 'rocket', 'board', 'board', 'walk', 'walk', 'snail', 'snail', 'fossil', 'fossil']);
  assert.equal(new Set([50, 150, 300, 600, 2000].map((latency) => buildPingSvg({ latency }).match(/<g [\s\S]*?<\/g>/)[0])).size, TIERS.length);
});

test('every line fits the panel, and a heartbeat nobody measured is not a number', () => {
  for (const line of TIERS.flatMap(({ lines }) => lines)) assert.ok(line.length <= 40, line);
  assert.match(buildPingSvg({ latency: 90, gateway: -1 }), /No heartbeat measured yet/);
});

test('the card says which half of the way was slow, and only when the clocks agree', () => {
  assert.match(buildPingSvg({ latency: 535, there: 120.4 }), /120 ms to get here, 415 ms to answer/);
  for (const there of [undefined, 600]) assert.match(buildPingSvg({ latency: 535, there }), /There and back, message to message/);
  assert.match(buildPingSvg({ latency: 535, line: 'x'.repeat(40) }), /font-size: 17\.\dpx/);
});

test('/ping sends the picture with the numbers read out', async () => {
  const [card] = await run({ renderPingImage: async () => Buffer.from('png') });
  assert.equal(card.content, '');
  assert.match(card.files[0].description, /^Pong! 162 ms there and back, heartbeat 41 ms\./);
  assert.equal((await renderPingImage({ latency: 90 })).subarray(1, 4).toString(), 'PNG');
});

test('/ping draws the bread somebody really wears, with nothing stood in for the shop', async () => {
  const [card] = await run({ outfitOf: undefined });
  assert.equal(card.content, '');
  assert.equal(card.files[0].attachment.subarray(1, 4).toString(), 'PNG');
});

test('/ping still answers when the picture cannot be drawn', async (t) => {
  t.mock.method(console, 'warn', () => {});
  assert.deepEqual(await run({ renderPingImage: async () => { throw new Error('no sharp'); } }), ['Pong! 162 ms there and back, heartbeat 41 ms.']);
});
