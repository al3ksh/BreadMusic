// @ts-check
const FRESH_MS = 60_000;
const MAX_QUERIES = 200;

/**
 * What /play suggests while somebody types. Everybody typing the same thing within a minute shares one search.
 * @param {{ now?: () => number }} [options]
 */
function createSuggestions({ now = Date.now } = {}) {
  /** @type {Map<string, { at: number, tracks: Promise<any[]> }>} */
  const recent = new Map();

  /**
   * @param {string} key
   * @param {() => Promise<any[]>} search
   */
  return function suggest(key, search) {
    const known = recent.get(key);
    if (known && now() - known.at < FRESH_MS) return known.tracks;
    const entry = { at: now(), tracks: search() };
    recent.delete(key);
    recent.set(key, entry);
    if (recent.size > MAX_QUERIES) recent.delete(/** @type {string} */ (recent.keys().next().value));
    // A search that failed or found nothing is worth another try.
    entry.tracks.then((tracks) => tracks.length > 0, () => false).then((useful) => {
      if (!useful && recent.get(key) === entry) recent.delete(key);
    });
    return entry.tracks;
  };
}

module.exports = { createSuggestions };
