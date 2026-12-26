const test = require('node:test');
const assert = require('node:assert/strict');
const { createSearchGate, createSearchMemory, AT_ONCE, FAILURES, REST_MS, MEMORY_MS } = require('../src/music/autoplay/searchGate');
const { searchTracks, wakeSearches } = require('../src/music/autoplay/sources');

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

  node.search = async () => ({ loadType: 'search', tracks: [{ encoded: 'a', info: { title: 'A' } }] });
  assert.deepEqual(await searchTracks(node, 'later'), []);
  wakeSearches(node);
  assert.equal((await searchTracks(node, 'later')).length, 1, 'the connection is back, so there is nothing to wait for');
});

test('the same search is sent once, and nobody gets a track somebody else has changed', async () => {
  let time = 0;
  let asked = 0;
  const mark = Symbol('track');
  const { recall } = createSearchMemory({ now: () => time });
  const ask = async () => {
    asked += 1;
    const track = { encoded: 'a', info: { title: 'A' }, requester: 'bot' };
    Object.defineProperty(track, mark, { value: true });
    return [track];
  };
  const [first, second] = await Promise.all([recall('q', 'ann', ask), recall('q', 'ben', ask)]);
  assert.equal(asked, 1);
  assert.deepEqual([first[0].requester, second[0].requester], ['ann', 'ben']);
  first[0].info.title = 'changed';
  const [third] = await recall('q', null, ask);
  assert.equal(third.info.title, 'A');
  assert.equal(third.requester, 'bot');
  assert.equal(third[mark], true, 'the library still knows it for a track');
  time += MEMORY_MS;
  await recall('q', null, ask);
  assert.equal(asked, 2);

  let empty = 0;
  const nothing = async () => { empty += 1; return []; };
  await recall('none', null, nothing);
  await recall('none', null, nothing);
  await assert.rejects(recall('bad', null, async () => { throw new Error('no'); }), /no/);
  assert.equal(empty, 2, 'only answers are remembered');
  assert.equal((await recall('bad', null, ask)).length, 1);
});
