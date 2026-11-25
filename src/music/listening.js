// @ts-check
// Follows what is really being heard. Lavalink announces a start on every loop repeat and after
// every restore, so a "start" alone says nothing about how many plays there were or how long
// anyone listened. Time counts only while music plays and someone in the channel can hear it.

const { isStreamTrack } = require('./autoplay/normalize');

const TICK_MS = 5_000;
// A tick that comes this late means the process slept; that time was not listened to.
const MAX_STEP_MS = TICK_MS * 4;
const REWARD_STEP_MS = 60_000;

/**
 * @param {{
 *   listenersOf: (player: any) => string[] | null,
 *   recordPlay: (guildId: string, track: any) => any,
 *   resumePlay: (guildId: string, track: any) => any,
 *   addListened: (guildId: string, play: any, ms: number) => void,
 *   saveListened: (guildId: string) => void,
 *   reward?: (userId: string, ms: number) => void,
 *   now?: () => number,
 * }} options
 */
function createListening({
  listenersOf,
  recordPlay,
  resumePlay,
  addListened,
  saveListened,
  reward = () => {},
  now = Date.now,
}) {
  /** @type {Map<string, { player: any, track: any, play: any, since: number | null, unsaved: boolean, heard: Map<string, number> }>} */
  const current = new Map();
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;

  function settle(guildId, entry) {
    if (entry.since === null) return;
    const at = now();
    const elapsed = Math.min(MAX_STEP_MS, Math.max(0, at - entry.since));
    entry.since = at;
    const { player } = entry;
    if (!elapsed || player.paused || player.node?.connected === false) return;

    // null means the channel is not known, which is no reason to drop the time.
    const listeners = listenersOf(player);
    if (listeners && listeners.length === 0) return;
    if (entry.play) {
      addListened(guildId, entry.play, elapsed);
      entry.unsaved = true;
    }
    for (const userId of listeners ?? []) {
      const heard = (entry.heard.get(userId) || 0) + elapsed;
      const due = heard - (heard % REWARD_STEP_MS);
      if (due > 0) reward(userId, due);
      entry.heard.set(userId, heard - due);
    }
  }

  function save(guildId, entry) {
    if (!entry.unsaved) return;
    entry.unsaved = false;
    saveListened(guildId);
  }

  /** @returns {boolean} whether this start is a new play rather than a repeat or a restore */
  function start(player, track) {
    const { guildId } = player;
    const previous = current.get(guildId);
    if (previous) settle(guildId, previous);
    if (previous && previous.track === track) {
      previous.since = now();
      previous.player = player;
      return false;
    }
    if (previous) save(guildId, previous);

    let play = null;
    let isNew = true;
    if (!isStreamTrack(track)) {
      // Set by the saved queue after a bot restart; the play was counted before it.
      const resumed = track?.resumed ? resumePlay(guildId, track) : null;
      isNew = !resumed;
      play = resumed ?? recordPlay(guildId, track);
    }
    if (track?.resumed) delete track.resumed;
    current.set(guildId, { player, track, play, since: now(), unsaved: false, heard: previous?.heard ?? new Map() });
    return isNew;
  }

  // The entry stays, so a repeat of the same track is recognised when it starts again.
  function end(player) {
    const entry = current.get(player.guildId);
    if (!entry) return;
    settle(player.guildId, entry);
    entry.since = null;
    save(player.guildId, entry);
  }

  function forget(guildId) {
    const entry = current.get(guildId);
    if (!entry) return;
    settle(guildId, entry);
    save(guildId, entry);
    current.delete(guildId);
  }

  function tick() {
    for (const [guildId, entry] of current) settle(guildId, entry);
  }

  function run() {
    if (timer) return;
    timer = setInterval(tick, TICK_MS);
    timer.unref?.();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    for (const guildId of [...current.keys()]) forget(guildId);
  }

  return { start, end, forget, tick, run, stop };
}

module.exports = { createListening };
