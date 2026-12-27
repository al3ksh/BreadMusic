const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, beforeEach, test } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-comeback-'));
const originalDbPath = process.env.BREAD_DB_PATH;
process.env.BREAD_DB_PATH = path.join(dataDir, 'bread.sqlite');

const { MAX_AWAY_MS, comeBackAfterRestart, rememberPlayers } = require('../src/music/comeback');
const { getStoredLocalUploadPaths, saveRestart, takeRestarts } = require('../src/state/queueStore');
const { markPlayerStopping } = require('../src/music/playerLifecycle');
const { closeDatabases } = require('../src/state/sqliteStore');
const { setConfig } = require('../src/state/guildConfig');

const GUILD = 'guild';
const song = (name, extra = {}) => ({ encoded: name, info: { title: name, identifier: name, duration: 200_000, ...extra }, requester: { id: 'someone', username: 'Someone' } });

beforeEach(() => { takeRestarts(); setConfig(GUILD, { stayInChannel: false }); });
after(() => {
  closeDatabases();
  if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
  else process.env.BREAD_DB_PATH = originalDbPath;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function playing(overrides = {}) {
  return {
    guildId: GUILD, voiceChannelId: 'voice', textChannelId: 'text', position: 83_000, paused: false, volume: 45, repeatMode: 'queue',
    queue: { current: song('now'), tracks: [song('next'), song('later')], previous: [song('before')] },
    ...overrides,
  };
}

/** A bot that has just started, with these people on the voice channel. */
function freshBot({ listeners = ['someone'], broken = false } = {}) {
  const log = [];
  let player;
  const states = new Map(listeners.map((id) => [id, { id, channelId: 'voice', member: { user: { bot: false } } }]));
  states.filter = (keep) => new Map([...states].filter(([, state]) => keep(state)));
  const guild = { channels: { cache: new Map([['voice', {}]]) }, voiceStates: { cache: states }, members: { cache: new Map() } };
  const client = {
    user: { id: 'bot' },
    guilds: { cache: new Map([[GUILD, guild]]) },
    musicUI: { refresh: async () => { log.push('card'); } },
    lavalink: {
      getPlayer: () => player,
      createPlayer: (options) => {
        const tracks = [];
        player = {
          ...options, playing: false, paused: false, voice: { sessionId: 's', token: 't', endpoint: 'e' },
          filterManager: { filters: {}, data: {}, applyPlayerFilters: async () => { log.push('sound'); } },
          queue: { current: null, tracks, previous: [], add: async (added) => { tracks.push(...added); } },
          node: { decode: { singleTrack: async (encoded) => { if (broken) throw new Error('no'); return { encoded, info: {} }; } } },
          connect: async () => { log.push('connect'); },
          destroy: async () => { log.push('destroy'); player = undefined; },
          play: async (options) => {
            log.push('play');
            player.started = options;
            player.queue.current = options.clientTrack;
            // As the library does when Lavalink reports the start.
            setTimeout(() => { player.playing = true; player.paused = false; }, 20);
          },
          pause: async () => { player.paused = true; player.playing = false; },
          setVolume: async (volume) => { player.volume = volume; },
          setRepeatMode: async (mode) => { player.repeatMode = mode; },
        };
        return player;
      },
    },
  };
  return { client, log, player: () => player };
}

test('after a restart the music carries on from the same second without any setting', async () => {
  rememberPlayers([playing()]);
  const bot = freshBot();
  assert.equal(await comeBackAfterRestart(bot.client), 1);

  const player = bot.player();
  assert.equal(player.voiceChannelId, 'voice');
  assert.equal(player.textChannelId, 'text');
  assert.equal(player.started.position, 83_000);
  assert.equal(player.started.paused, undefined);
  assert.equal(player.queue.current.info.title, 'now');
  assert.equal(player.queue.current.requester.id, 'someone');
  assert.deepEqual(player.queue.tracks.map((track) => track.info.title), ['next', 'later']);
  assert.deepEqual(player.queue.previous.map((track) => track.info.title), ['before']);
  assert.equal(player.volume, 45);
  assert.equal(player.repeatMode, 'queue');
  assert.deepEqual(bot.log, ['connect', 'play', 'card']);

  assert.equal(await comeBackAfterRestart(freshBot().client), 0, 'the note is used once');
});

test('a paused song comes back silent and stays paused', async () => {
  rememberPlayers([playing({ paused: true })]);
  const bot = freshBot();
  await comeBackAfterRestart(bot.client);
  assert.equal(bot.player().started.paused, true);
  assert.equal(bot.player().paused, true);
  assert.equal(bot.player().playing, false);
});

test('the sound settings are back before the first note, and a live stream starts live', async () => {
  const filterManager = { soundState: { preset: null, eq: [0, 0, 0, 0, 0, 0], speed: 1.25, pitch: 1 } };
  const radio = song('radio', { isStream: true, duration: 0 });
  rememberPlayers([playing({ filterManager, queue: { current: radio, tracks: [], previous: [] } })]);
  const bot = freshBot();
  await comeBackAfterRestart(bot.client);
  assert.equal(bot.player().filterManager.soundState.speed, 1.25);
  assert.ok(bot.log.indexOf('sound') < bot.log.indexOf('play'));
  assert.equal(bot.player().started.position, 0);
});

test('nobody is surprised by music: an empty channel, a long break and a blocked server stay quiet', async () => {
  rememberPlayers([playing()]);
  const empty = freshBot({ listeners: [] });
  assert.equal(await comeBackAfterRestart(empty.client), 0);
  assert.deepEqual(empty.log, []);

  saveRestart(playing(), { timestamp: Date.now() - MAX_AWAY_MS - 1000 });
  assert.equal(await comeBackAfterRestart(freshBot().client), 0);

  rememberPlayers([playing()]);
  assert.equal(await comeBackAfterRestart(freshBot().client, () => false), 0);
});

test('a 24/7 server gets its music back even with nobody listening', async () => {
  setConfig(GUILD, { stayInChannel: true });
  rememberPlayers([playing()]);
  assert.equal(await comeBackAfterRestart(freshBot({ listeners: [] }).client), 1);
});

test('a silent or stopping player is not written down', () => {
  const stopping = playing();
  markPlayerStopping(stopping);
  rememberPlayers([stopping, playing({ queue: { current: null, tracks: [], previous: [] } })]);
  assert.deepEqual(takeRestarts(), []);
});

test('songs that cannot be loaded do not leave the bot sitting in the channel', async () => {
  rememberPlayers([playing()]);
  const bot = freshBot({ broken: true });
  assert.equal(await comeBackAfterRestart(bot.client), 0);
  assert.equal(bot.log.at(-1), 'destroy');
});

test('an uploaded file that waits for the restart is not cleaned up', () => {
  const filePath = path.join(dataDir, 'song.mp3');
  rememberPlayers([playing({ queue: { current: { ...song('mine'), localUpload: { filePath } }, tracks: [], previous: [] } })]);
  assert.ok(getStoredLocalUploadPaths().has(filePath));
});
