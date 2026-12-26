const test = require('node:test');
const assert = require('node:assert/strict');
const { createSearchGate, AT_ONCE, FAILURES, REST_MS } = require('../src/music/autoplay/searchGate');
const { searchTracks } = require('../src/music/autoplay/sources');

test('a few searches go out at a time, and all of them get their turn', async () => {
  const { run } = createSearchGate();
  let out = 0;
  let most = 0;
  const results = await Promise.all(Array.from({ length: 30 }, (_, index) => run(async () => {
    out += 1;
    most = Math.max(most, out);
    await new Promise((resolve) => { setImmediate(resolve); });
    out -= 1;
    return index;
  })));
  assert.equal(most, AT_ONCE);
  assert.deepEqual(results, Array.from({ length: 30 }, (_, index) => index));
});

test('failures in a row stop the searches, longer every time, and one success puts it right', async () => {
  let time = 0;
  let sent = 0;
  const rests = [];
  const { run } = createSearchGate({ now: () => time, onRest: (ms) => rests.push(ms) });
  const bad = () => run(async () => { sent += 1; throw new Error('timeout'); }).catch(() => {});
  const good = () => run(async () => { sent += 1; });

  for (let index = 0; index < FAILURES - 1; index += 1) await bad();
  await good();
  await Promise.all(Array.from({ length: 30 }, bad));
  assert.ok(sent < FAILURES + FAILURES + AT_ONCE, `the ones in line are not sent, ${sent} were`);
  assert.deepEqual(rests, [REST_MS]);
  const before = sent;
  await assert.rejects(good(), /resting/);
  assert.equal(sent, before);

  time += REST_MS;
  await bad();
  assert.deepEqual(rests, [REST_MS, REST_MS * 2], 'one try is enough to see it is not over');
  time += REST_MS * 2;
  await good();
  for (let index = 0; index < FAILURES; index += 1) await bad();
  assert.deepEqual(rests.at(-1), REST_MS);
});

test('autoplay stops asking a node that answers with nothing but errors', async () => {
  let asked = 0;
  const node = { connected: true, search: async () => { asked += 1; return { loadType: 'error', tracks: [], exception: { message: 'Sorry' } }; } };
  for (let index = 0; index < 20; index += 1) assert.deepEqual(await searchTracks(node, `song ${index}`), []);
  assert.equal(asked, FAILURES);
});
