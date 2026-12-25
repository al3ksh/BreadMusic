const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.BREAD_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-autoplay-uploads-'));

const { recognizeUpload, matchesUpload, uploadQueries, describeUpload } = require('../src/music/autoplay/uploads');
const { clearAutoplayState, addManualSeed, __testing } = require('../src/music/autoplay');
const { setConfig } = require('../src/state/guildConfig');
const { closeDatabases } = require('../src/state/sqliteStore');

test.after(() => {
  closeDatabases();
  fs.rmSync(process.env.BREAD_DATA_DIR, { recursive: true, force: true });
});

function upload(title, author, fileName, duration = 200_000) {
  return {
    info: { title, author, duration, uri: 'https://bread.test/api/uploads/file', identifier: 'file', sourceName: 'localUpload', isLocalUpload: true },
    localUpload: { fileName },
  };
}

function song(title, author, identifier = 'aaaaaaaaaaa', duration = 201_000) {
  return { info: { title, author, identifier, uri: `https://www.youtube.com/watch?v=${identifier}`, duration, sourceName: 'youtube' } };
}

function nodeWith(tracks) {
  const queries = [];
  return { connected: true, queries, search: async ({ query }) => { queries.push(query); return { tracks }; } };
}

test('a well tagged file is recognized', () => {
  assert.ok(matchesUpload(upload('Night Drive', 'Neon Harbour', 'x.mp3'), song('Night Drive', 'Neon Harbour - Topic')));
  assert.ok(matchesUpload(upload('Night Drive', 'Neon Harbour', 'x.mp3'), song('Night Drive', 'Neon Harbour, Mira Vale')));
});

test('a good file name makes up for junk tags', () => {
  const file = upload('Track 01', 'www.free-mp3.example', '03. Neon Harbour - Night Drive (Official Video).mp3');
  assert.deepEqual(uploadQueries(describeUpload(file)).at(-1), 'Neon Harbour - Night Drive');
  assert.ok(matchesUpload(file, song('Night Drive', 'Neon Harbour')));
});

test('a doubtful result is turned down', () => {
  const file = upload('Night Drive', 'Neon Harbour', 'x.mp3');
  assert.equal(matchesUpload(file, song('Night Drive', 'Someone Else')), false, 'another artist');
  assert.equal(matchesUpload(file, song('Slow Tide', 'Neon Harbour')), false, 'another song');
  assert.equal(matchesUpload(file, song('Night Drive', 'Neon Harbour', 'aaaaaaaaaaa', 240_000)), false, 'another length');
  assert.equal(matchesUpload(file, song('Night Drive (Live)', 'Neon Harbour')), false, 'another version');
  assert.equal(matchesUpload(upload('Night Drive', 'Local upload', 'x.mp3'), song('Night Drive', 'Neon Harbour')), false, 'no artist named');
});

test('a file that says nothing is not searched for', async () => {
  const node = nodeWith([song('Audio', 'Unknown')]);
  assert.equal(await recognizeUpload(node, upload('Unknown title', 'Unknown artist', 'audio.mp3')), null);
  assert.deepEqual(node.queries, []);
});

for (const [name, title, expected] of [
  ['autoplay continues from the song in an uploaded file', 'Night Drive', ['Night Drive']],
  ['autoplay guesses nothing from a file it cannot place', 'asdf rip 128kbps', []],
]) {
  test(name, async () => {
    const guildId = `upload-${expected.length}`;
    clearAutoplayState(guildId);
    setConfig(guildId, { autoplay: true });
    const track = upload(title, 'Neon Harbour', 'x.mp3');
    const player = { guildId, node: nodeWith([song('Night Drive', 'Neon Harbour')]), queue: { current: track, tracks: [] } };
    await __testing.prepareNext(player, track, null, { useAi: false });
    assert.deepEqual(__testing.getManualSeedPool(guildId).map((seed) => seed.title), expected);
    clearAutoplayState(guildId);
  });
}

test('songs people added stay the only start, whatever file plays after them', async () => {
  const guildId = 'upload-with-seeds';
  clearAutoplayState(guildId);
  setConfig(guildId, { autoplay: true });
  addManualSeed(guildId, song('Slow Tide', 'Coast Radio', 'bbbbbbbbbbb'));
  const track = upload('Night Drive', 'Neon Harbour', 'x.mp3');
  const player = { guildId, node: nodeWith([song('Night Drive', 'Neon Harbour')]), queue: { current: track, tracks: [] } };
  await __testing.prepareNext(player, track, null, { useAi: false });
  assert.deepEqual(__testing.getManualSeedPool(guildId).map((seed) => seed.title), ['Slow Tide']);
  clearAutoplayState(guildId);
});
