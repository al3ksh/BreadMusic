// @ts-check
// Whether songs actually play. Discord and Lavalink can both be fine while every single song fails.

const WINDOW_MS = 15 * 60 * 1000;
/** A song that lasted this long counts as one that plays. */
const PLAYS_AFTER_MS = 20 * 1000;
const MIN_FAILURES = 5;
/** One broken song that somebody keeps queueing is not an outage. */
const MIN_SONGS = 3;
/** This many good songs in a row end it. */
const GOOD_STREAK = 3;

const dayOf = (at) => new Date(at).toISOString().slice(0, 10);
const songOf = (track) => track?.info?.identifier || track?.info?.uri || track?.info?.title || 'unknown';
const EMPTY = { played: 0, replaced: 0, failed: 0 };

/**
 * @param {{ store: { get: (key: string, fallback?: any) => any, set: (key: string, value: any) => any }, now?: () => number }} options
 */
function createPlaybackHealth({ store, now = Date.now }) {
  /** @type {{ at: number, ok: boolean, song: string, reason: string }[]} */
  let outcomes = [];
  const waiting = new Map();
  let failing = false;

  function count(guildId, field) {
    const day = dayOf(now());
    const saved = store.get('songs');
    const songs = saved?.day === day ? saved : { day, guilds: {} };
    const guild = { ...EMPTY, ...songs.guilds[guildId] };
    guild[field] += 1;
    songs.guilds[guildId] = guild;
    store.set('songs', songs);
  }

  function note(ok, track, reason = '') {
    const at = now();
    outcomes = [...outcomes.filter((one) => one.at > at - WINDOW_MS), { at, ok, song: songOf(track), reason }];
    if (failing) {
      const last = outcomes.slice(-GOOD_STREAK);
      if (last.length === GOOD_STREAK && last.every((one) => one.ok)) failing = false;
      return;
    }
    const bad = outcomes.filter((one) => !one.ok);
    failing = bad.length >= MIN_FAILURES
      && bad.length * 2 >= outcomes.length
      && new Set(bad.map((one) => one.song)).size >= MIN_SONGS;
  }

  function forget(guildId) {
    clearTimeout(waiting.get(guildId));
    waiting.delete(guildId);
  }

  return {
    started(guildId, track) {
      forget(guildId);
      count(guildId, 'played');
      const timer = setTimeout(() => {
        waiting.delete(guildId);
        note(true, track);
      }, PLAYS_AFTER_MS);
      timer.unref?.();
      waiting.set(guildId, timer);
    },
    /** The song ended or was skipped. Too soon to say anything about it if it was still waiting. */
    ended: forget,
    failed(guildId, track, reason) {
      forget(guildId);
      count(guildId, 'failed');
      note(false, track, String(reason || '').slice(0, 160));
    },
    replaced: (guildId) => count(guildId, 'replaced'),
    status() {
      const bad = outcomes.filter((one) => !one.ok);
      return { failing, failures: bad.length, songs: outcomes.length, reason: bad.at(-1)?.reason || '' };
    },
    /** @returns {{ played: number, replaced: number, lost: number }} */
    today(guildId) {
      const saved = store.get('songs');
      const songs = { ...EMPTY, ...(saved?.day === dayOf(now()) ? saved.guilds[guildId] : null) };
      return { played: songs.played, replaced: songs.replaced, lost: Math.max(0, songs.failed - songs.replaced) };
    },
  };
}

module.exports = { MIN_FAILURES, PLAYS_AFTER_MS, createPlaybackHealth };
