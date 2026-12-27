const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, beforeEach, afterEach, mock, test } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-sleep-'));
const originalDbPath = process.env.BREAD_DB_PATH;
process.env.BREAD_DB_PATH = path.join(dataDir, 'bread.sqlite');

const { FADE_MS, LATE_MS, MINUTE, clearSleep, getSleepTime, restoreSleep, setSleep } = require('../src/music/sleepTimer');
const { buildNowPlayingMessage } = require('../src/music/nowPlayingMessage');
const { FileStore } = require('../src/state/fileStore');
const { closeDatabases } = require('../src/state/sqliteStore');
const { textOf } = require('./helpers/cards');

const GUILD = 'sleepy';
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 }));
afterEach(() => { clearSleep(GUILD); mock.timers.reset(); });
after(() => {
  closeDatabases();
  if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
  else process.env.BREAD_DB_PATH = originalDbPath;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function room() {
  const levels = [];
  const log = [];
  const player = {
    guildId: GUILD, volume: 80, lavalinkVolume: 60, queue: { current: null, tracks: [1, 2] },
    stopPlaying: async () => { log.push('stopped'); },
    destroy: async (reason) => { log.push(reason); client.gone = true; },
  };
  // The library puts whatever it sends onto the player at once.
  player.node = { updatePlayer: async ({ playerOptions }) => { levels.push(playerOptions.volume); player.volume = playerOptions.volume; player.lavalinkVolume = playerOptions.volume; } };
  const client = { gone: false, lavalink: { getPlayer: () => (client.gone ? undefined : player) }, musicUI: { clear: async () => { log.push('cleared'); } } };
  return { client, player, levels, log };
}

/** Lets the promises between two timers finish. */
async function pass(ms, step = 1000) {
  for (let done = 0; done < ms; done += step) {
    mock.timers.tick(step);
    for (let turn = 0; turn < 12; turn += 1) await Promise.resolve();
  }
}

test('the music fades out and the bot leaves at the chosen time', async () => {
  const { client, player, levels, log } = room();
  const at = setSleep(client, GUILD, Date.now() + 5 * MINUTE);
  assert.equal(getSleepTime(GUILD), at);
  await pass(5 * MINUTE - FADE_MS - 1000);
  assert.deepEqual(levels, []);
  await pass(FADE_MS - 1000);
  assert.deepEqual(log, []);
  assert.equal(player.volume, 80);
  assert.equal(player.lavalinkVolume, 60);
  assert.equal(levels.at(-1), 0);
  assert.deepEqual(levels, [...levels].sort((a, b) => b - a));
  await pass(4000);
  assert.deepEqual(log.slice(0, 2), ['stopped', 'sleep-timer']);
  assert.equal(player.queue.tracks.length, 0);
  assert.equal(getSleepTime(GUILD), null);
});

test('turning it off during the fade brings the sound back', async () => {
  const { client, levels, log } = room();
  setSleep(client, GUILD, Date.now() + MINUTE);
  await pass(MINUTE - FADE_MS + 10_000);
  assert.ok(levels.length > 2);
  assert.equal(clearSleep(GUILD), true);
  assert.equal(levels.at(-1), 60);
  const sent = levels.length;
  await pass(2 * MINUTE);
  assert.equal(levels.length, sent);
  assert.deepEqual(log, []);
  assert.equal(clearSleep(GUILD), false);
});

test('a new time replaces the old one', async () => {
  const { client, log } = room();
  setSleep(client, GUILD, Date.now() + MINUTE);
  setSleep(client, GUILD, Date.now() + 10 * MINUTE);
  await pass(5 * MINUTE);
  assert.deepEqual(log, []);
  assert.ok(getSleepTime(GUILD));
});

test('a restart keeps the timer, gives a late one a minute and forgets servers without music', () => {
  const { client } = room();
  const saved = new FileStore('sleep.json', {});
  saved.set(GUILD, Date.now() - 5 * MINUTE);
  restoreSleep(client, saved);
  assert.equal(getSleepTime(GUILD), Date.now() + LATE_MS);
  clearSleep(GUILD);
  client.gone = true;
  saved.set(GUILD, Date.now() + MINUTE);
  restoreSleep(client, saved);
  assert.equal(getSleepTime(GUILD), null);
  assert.deepEqual(saved.entries(), []);
});

test('the player card says when the music stops, and nothing without a timer', () => {
  const { client } = room();
  const track = { info: { title: 'Song', author: 'Artist', uri: 'https://example.com/a', duration: 200_000 } };
  const say = () => textOf(buildNowPlayingMessage({ guildId: GUILD, volume: 100, queue: { tracks: [track] } }, track));
  assert.doesNotMatch(say(), /Stops/);
  setSleep(client, GUILD, Date.now() + MINUTE);
  assert.match(say(), /Stops <t:\d+:R>/);
});
