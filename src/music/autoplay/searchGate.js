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

  return { run };
}

module.exports = { createSearchGate, AT_ONCE, FAILURES, REST_MS, LONGEST_REST_MS };
