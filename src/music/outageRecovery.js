// @ts-check
// When the internet drops, every song fails, and the library throws the player out after four failures
// in a row. So a failure first holds the queue still while we check whether anything can be reached.
// If not, the queue waits and the music carries on by itself once the connection is back.

const { sourceOf } = require('./playbackFallback');

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const PROBES = ['ytsearch:music', 'scsearch:music'];
const PROBE_TIMEOUT = 8 * SECOND;
// Further apart each time: when it is YouTube that turned us away, asking often keeps it that way.
const WAITS = [5, 10, 20, 40, 60].map((seconds) => seconds * SECOND);
/** How long to keep trying where the bot is not told to stay in the channel. */
const GIVE_UP_AFTER = 10 * MINUTE;
const SLOW_WAIT = 3 * MINUTE;
/** A song that fails this soon after a comeback still belongs to the same outage. */
const SAME_OUTAGE = 30 * SECOND;
/** The end of a failed song follows its failure at once; past this it is not coming. */
const END_TIMEOUT = SECOND;
/** Songs cut off later than this go on from where they stopped. */
const WORTH_RESUMING = 10 * SECOND;

/**
 * True when a search through Lavalink finds anything, which is the same road the songs take.
 * @param {() => any} getNode
 */
function createProbe(getNode, { timeout = PROBE_TIMEOUT, requester = () => null } = {}) {
  let running = null;
  async function look() {
    const node = getNode();
    if (!node) return false;
    /** @type {NodeJS.Timeout | undefined} */
    let timer;
    const tooLate = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeout); });
    const found = PROBES.map(async (query) => {
      const result = await node.search({ query }, requester());
      if (!result?.tracks?.length) throw new Error('nothing found');
    });
    try {
      await Promise.race([Promise.any(found), tooLate]);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  // Every server fails at once, and one answer serves them all.
  return () => {
    running ??= look().finally(() => { running = null; });
    return running;
  };
}

/**
 * @typedef {{
 *   player: any, failed: any, payload: any, rest: any[], position: number, since: number,
 *   attempt: number, waiting: boolean, timer: NodeJS.Timeout | null, ended: Promise<void>, end: () => void,
 * }} Hold
 *
 * @param {{
 *   canReach: () => Promise<boolean>,
 *   isPlayerStopping: (player: any) => boolean,
 *   stays: (guildId: string) => boolean,
 *   continueAutoplay: (player: any, lastTrack: any) => Promise<boolean>,
 *   onOutage: (player: any) => void | Promise<void>,
 *   onGiveUp: (player: any, failed: any, payload: any) => void | Promise<void>,
 *   now?: () => number,
 * }} options
 */
function createOutageRecovery({ canReach, isPlayerStopping, stays, continueAutoplay, onOutage, onGiveUp, now = Date.now }) {
  /** @type {Map<string, Hold>} */
  const holds = new Map();
  /** The last comeback of each server, until it proves to have worked. */
  const comebacks = new Map();

  const isHolding = (guildId) => holds.has(guildId);

  /** The library says the queue is over. @returns {boolean} True when its songs are only put aside. */
  function handleQueueEnd(guildId) {
    holds.get(guildId)?.end();
    return isHolding(guildId);
  }

  function forget(guildId) {
    const hold = holds.get(guildId);
    if (hold?.timer) clearTimeout(hold.timer);
    holds.delete(guildId);
    comebacks.delete(guildId);
  }

  /** @returns {Hold} */
  function open(player, { failed = null, payload = null, rest = [], position = 0 }) {
    const last = comebacks.get(player.guildId);
    comebacks.delete(player.guildId);
    const same = last && now() - last.at < SAME_OUTAGE ? last : null;
    let end = () => {};
    /** @type {Promise<void>} */
    const ended = new Promise((resolve) => { end = resolve; });
    const hold = {
      player,
      ended,
      end,
      failed,
      payload,
      rest,
      // A comeback that failed at once has no position of its own.
      position: same?.failed === failed ? Math.max(position, same?.position ?? 0) : position,
      since: same?.since ?? now(),
      attempt: same?.attempt ?? 0,
      waiting: false,
      timer: null,
    };
    holds.set(player.guildId, hold);
    return hold;
  }

  const stillOpen = (hold) => holds.get(hold.player.guildId) === hold && !isPlayerStopping(hold.player);

  function wait(hold) {
    const delay = now() - hold.since < GIVE_UP_AFTER ? WAITS[Math.min(hold.attempt, WAITS.length - 1)] : SLOW_WAIT;
    hold.attempt += 1;
    hold.timer = setTimeout(() => {
      hold.timer = null;
      tryAgain(hold).catch((error) => console.error(`[Outage] Comeback failed for guild ${hold.player.guildId}:`, error));
    }, delay);
    hold.timer.unref?.();
  }

  /** The songs may only go back in line once the library is done with the failed one, or it would play the next. */
  async function letGo(hold) {
    const { player, failed } = hold;
    if (!failed || player.queue.current !== failed) return;
    /** @type {NodeJS.Timeout | undefined} */
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, END_TIMEOUT); });
    await Promise.race([hold.ended, late]);
    clearTimeout(timer);
    if (player.queue.current === failed) {
      await player.stopPlaying(false, false).catch(() => {});
      player.queue.current = null;
    }
  }

  async function settle(hold) {
    const { player } = hold;
    await letGo(hold);
    if (!stillOpen(hold)) return;
    hold.waiting = true;
    // The failures so far were the network's, not the songs'.
    player.setData?.('internal_erroredTracksTimestamps', []);
    if (hold.failed) {
      if (player.queue.previous?.[0] === hold.failed) player.queue.previous.shift();
      player.queue.tracks.unshift(hold.failed, ...hold.rest);
    }
    if (hold.attempt === 0) {
      console.warn(`[Outage] Nothing can be reached; guild ${player.guildId} waits with ${player.queue.tracks.length} songs`);
      await onOutage(player);
    }
    if (stillOpen(hold)) wait(hold);
  }

  async function tryAgain(hold) {
    if (!stillOpen(hold)) return;
    const { player } = hold;
    const { guildId } = player;
    const reached = await canReach();
    if (!stillOpen(hold)) return;
    if (!reached) {
      if (now() - hold.since >= GIVE_UP_AFTER && !stays(guildId)) {
        console.warn(`[Outage] Gave up on guild ${guildId}`);
        forget(guildId);
        await onGiveUp(player, hold.failed, hold.payload);
        return;
      }
      wait(hold);
      return;
    }
    holds.delete(guildId);
    comebacks.set(guildId, { ...hold, at: now() });
    console.log(`[Outage] Back after ${Math.round((now() - hold.since) / SECOND)}s; guild ${guildId} plays on`);
    if (player.queue.current || player.playing) return;
    const next = player.queue.tracks[0];
    if (!next) {
      if (!await continueAutoplay(player, hold.failed ?? hold.payload?.lastTrack)) await onGiveUp(player, null, null);
      return;
    }
    const duration = Number(next.info?.duration) || 0;
    const resumes = next === hold.failed && !next.info?.isStream
      && hold.position >= WORTH_RESUMING && hold.position < duration - WORTH_RESUMING;
    try {
      if (player.connected === false) await player.connect?.();
      await player.play(resumes ? { position: Math.round(hold.position) } : {});
    } catch (error) {
      // Lavalink went away between the check and the song.
      console.warn(`[Outage] Could not play on in guild ${guildId}:`, error.message);
      if (isHolding(guildId) || isPlayerStopping(player) || player.playing) return;
      const again = open(player, { payload: hold.payload, position: hold.position });
      again.waiting = true;
      wait(again);
    }
  }

  /**
   * Takes over a failed song when the network is down. Call it before anything is awaited: the library
   * moves on to the next song in the very next message, and that one would fail as well.
   * @param {{ player: any, track: any, payload: any }} failure
   * @param {() => Promise<boolean>} recover What to do when only the song is broken.
   */
  async function handleFailure({ player, track, payload }, recover) {
    const guildId = player?.guildId;
    if (!guildId || !track || isPlayerStopping(player) || sourceOf(track) === 'upload') return recover();

    const rest = player.queue.tracks.splice(0, player.queue.tracks.length);
    const running = holds.get(guildId);
    if (running && !running.waiting) {
      running.rest.push(track, ...rest);
      return true;
    }
    if (running?.timer) clearTimeout(running.timer);
    // On repeat the library would put the failed song straight back on.
    if (player.repeatMode && player.repeatMode !== 'off') player.setData?.('internal_stopPlaying', true);
    const hold = open(player, { failed: track, payload, rest, position: Number(player.position) || 0 });

    const reached = await canReach();
    if (!stillOpen(hold)) return true;
    if (!reached) {
      await settle(hold);
      return true;
    }
    holds.delete(guildId);
    player.queue.tracks.unshift(...hold.rest);
    const recovered = await recover();
    if (!recovered && !isPlayerStopping(player) && !player.queue.current && player.queue.tracks.length) await player.play();
    return recovered;
  }

  /**
   * The queue has run out and autoplay found nothing. That may be the network as well.
   * @returns {Promise<boolean>} True when the silence is only a wait for the connection.
   */
  async function handleSilence(player, lastTrack) {
    if (!lastTrack || isHolding(player.guildId) || isPlayerStopping(player) || await canReach()) return false;
    if (isHolding(player.guildId) || isPlayerStopping(player) || player.queue.current || player.queue.tracks.length) return false;
    await settle(open(player, { payload: { lastTrack } }));
    return true;
  }

  /** Something plays, put on by us or by hand. Songs still held during the first check go back in line. */
  function handleStart(player) {
    const hold = holds.get(player.guildId);
    if (!hold) return;
    if (hold.timer) clearTimeout(hold.timer);
    holds.delete(player.guildId);
    if (!hold.waiting) player.queue.tracks.push(...hold.rest);
  }

  return { forget, handleFailure, handleQueueEnd, handleSilence, handleStart, isHolding };
}

module.exports = { createOutageRecovery, createProbe, GIVE_UP_AFTER, WAITS };
