// @ts-check
// /sleep: the music fades out and Bread leaves at the chosen time. Kept in a store, so a restart of the bot
// does not leave a 24/7 server playing all night.
const { FileStore } = require('../state/fileStore');
const { savePlayerState } = require('../state/queueStore');
const { clearAutoplayState } = require('./autoplay');
const { markPlayerStopping } = require('./playerLifecycle');

const MINUTE = 60_000;
const MAX_MINUTES = 12 * 60;
const FADE_STEPS = 15;
const FADE_STEP_MS = 2000;
const FADE_MS = FADE_STEPS * FADE_STEP_MS;
/** A timer that ran out while the bot was away still gets this long, so nobody is cut off mid-song by a restart. */
const LATE_MS = MINUTE;

/** @typedef {{ at: number, client: any, timer?: NodeJS.Timeout, fading?: boolean }} Entry */
/** @type {Map<string, Entry>} */
const timers = new Map();
/** @type {FileStore | undefined} */
let shared;
const store = () => (shared ||= new FileStore('sleep.json', {}));

/** When the music stops in a server, or null when no timer is set. @param {string} guildId */
const getSleepTime = (guildId) => timers.get(guildId)?.at ?? null;

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms).unref?.(); });

/** Turns the sound down in Lavalink only. The volume people see and change stays as it is. */
async function setLevel(player, level) {
  const { volume, lavalinkVolume } = player;
  // The library writes the volume it sends onto the player before its first await.
  const sent = player.node.updatePlayer({ guildId: player.guildId, playerOptions: { volume: Math.round(lavalinkVolume * level) } });
  player.volume = volume;
  player.lavalinkVolume = lavalinkVolume;
  await sent;
}

/** The same ending as /stop. */
async function finish(player, client) {
  clearAutoplayState(player.guildId);
  markPlayerStopping(player);
  await player.stopPlaying(true);
  player.queue.tracks.splice(0, player.queue.tracks.length);
  await player.destroy('sleep-timer', true);
  await savePlayerState(player).catch(() => {});
  await client.musicUI.clear(player.guildId);
}

/** @param {string} guildId @param {Entry} entry */
async function fallAsleep(guildId, entry) {
  entry.fading = true;
  for (let step = 1; step <= FADE_STEPS; step += 1) {
    const player = entry.client.lavalink.getPlayer(guildId);
    // Turned off or moved meanwhile; whoever did that has already brought the sound back.
    if (timers.get(guildId) !== entry) return;
    if (!player) break;
    // A step that fails is only a rougher fade.
    await setLevel(player, 1 - step / FADE_STEPS).catch(() => {});
    await wait(FADE_STEP_MS);
  }
  if (timers.get(guildId) !== entry) return;
  forget(guildId);
  const player = entry.client.lavalink.getPlayer(guildId);
  if (player) await finish(player, entry.client);
}

function forget(guildId) {
  clearTimeout(timers.get(guildId)?.timer);
  timers.delete(guildId);
  store().delete(guildId);
}

/** Turns the timer off. Returns whether there was one. @param {string} guildId */
function clearSleep(guildId) {
  const entry = timers.get(guildId);
  if (!entry) return false;
  forget(guildId);
  const player = entry.fading && entry.client.lavalink.getPlayer(guildId);
  if (player) setLevel(player, 1).catch((error) => console.error('Could not bring the volume back:', error?.message ?? error));
  return true;
}

/** Stops the music at `at`, replacing any earlier timer. @param {any} client @param {string} guildId @param {number} at */
function setSleep(client, guildId, at) {
  clearSleep(guildId);
  /** @type {Entry} */
  const entry = { at, client };
  entry.timer = setTimeout(() => {
    fallAsleep(guildId, entry).catch((error) => console.error('Sleep timer failed:', error));
  }, Math.max(0, at - FADE_MS - Date.now()));
  entry.timer.unref?.();
  timers.set(guildId, entry);
  store().set(guildId, at);
  return at;
}

/** Picks the timers up again after a restart, for the players that came back. @param {any} client */
function restoreSleep(client, saved = store()) {
  for (const [guildId, at] of saved.entries()) {
    if (timers.has(guildId)) continue;
    if (client.lavalink.getPlayer(guildId)) setSleep(client, guildId, Math.max(at, Date.now() + LATE_MS));
    else saved.delete(guildId);
  }
}

module.exports = { FADE_MS, LATE_MS, MAX_MINUTES, MINUTE, clearSleep, getSleepTime, restoreSleep, setSleep };
