// @ts-check
// YouTube turns a whole address away for an hour when too many searches come from it, and every search
// sent during that hour is one more reason to. So autoplay sends a few at a time, and stops when they fail.

const MINUTE = 60_000;
const AT_ONCE = 6;
/** This many failures with no success between them are not about the songs. */
const FAILURES = 5;
const REST_MS = 5 * MINUTE;
const LONGEST_REST_MS = 30 * MINUTE;

function createSearchGate({ now = Date.now, onRest = (/** @type {number} */ _ms) => {} } = {}) {
  let running = 0;
  let failed = 0;
  let restUntil = 0;
  let rest = REST_MS;
  /** @type {Array<() => void>} */
  const line = [];

  const resting = () => now() < restUntil;

  function failure() {
    failed += 1;
    // Searches that were already out when the rest began say nothing new.
    if (failed < FAILURES || resting()) return;
    restUntil = now() + rest;
    onRest(rest);
    rest = Math.min(rest * 2, LONGEST_REST_MS);
    // The first failure after the rest is enough for the next one.
    failed = FAILURES - 1;
  }

  /**
   * @template T
   * @param {() => Promise<T>} search
   * @returns {Promise<T>}
   */
  async function run(search) {
    if (running >= AT_ONCE) await new Promise((resolve) => { line.push(() => resolve(undefined)); });
    else running += 1;
    try {
      if (resting()) throw new Error('searches are resting');
      try {
        const result = await search();
        failed = 0;
        rest = REST_MS;
        return result;
      } catch (error) {
        failure();
        throw error;
      }
    } finally {
      const next = line.shift();
      if (next) next();
      else running -= 1;
    }
  }

  /** Something was reached another way, so whatever the failures were about is over. */
  function wake() {
    restUntil = 0;
    failed = 0;
    rest = REST_MS;
  }

  return { run, wake };
}

/** Skipping through songs asks for the same few searches again and again; the answers do not change that fast. */
const MEMORY_MS = 30 * MINUTE;
const REMEMBERED = 200;

/** The library marks its tracks with a hidden property, which a plain copy would lose. */
const copyTrack = (track, requester) => {
  /** @type {any} */
  const copy = Object.defineProperties({}, Object.getOwnPropertyDescriptors(track));
  if (track.info) copy.info = { ...track.info };
  if (requester) copy.requester = requester;
  return copy;
};

function createSearchMemory({ now = Date.now } = {}) {
  /** @type {Map<string, { at: number, tracks: any[] }>} */
  const found = new Map();
  /** @type {Map<string, Promise<any[]>>} */
  const asking = new Map();

  /**
   * Every caller gets copies, so nobody changes a track for the others.
   * @param {string} query
   * @param {any} requester
   * @param {() => Promise<any[]>} ask
   */
  async function recall(query, requester, ask) {
    const known = found.get(query);
    let tracks = known && now() - known.at < MEMORY_MS ? known.tracks : null;
    if (!tracks) {
      if (!asking.has(query)) asking.set(query, ask().finally(() => asking.delete(query)));
      tracks = await /** @type {Promise<any[]>} */ (asking.get(query));
      found.delete(query);
      if (tracks.length) found.set(query, { at: now(), tracks });
      if (found.size > REMEMBERED) found.delete(found.keys().next().value ?? '');
    }
    return tracks.map((track) => copyTrack(track, requester));
  }

  return { recall };
}

module.exports = {
  createSearchMemory,
  MEMORY_MS,
  createSearchGate,
  AT_ONCE,
  FAILURES,
  REST_MS,
  LONGEST_REST_MS,
};
