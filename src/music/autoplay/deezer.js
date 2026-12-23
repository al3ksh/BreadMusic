// @ts-check
const { logAutoplay } = require('./normalize');
const { stripFeaturedArtists } = require('../../utils/trackTitles');

const API_URL = 'https://api.deezer.com/';
const REQUEST_TIMEOUT_MS = 4000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const BREAKER_MS = 5 * 60 * 1000;
const SEARCH_LIMIT = 3;
const RELATED_LIMIT = 12;
const RADIO_LIMIT = 25;
const TOP_MATCH = 1;
const BOTTOM_MATCH = 0.4;
const UNRELATED_MATCH = 0.35;
// Deezer reports errors with HTTP 200: 4 is the quota limit, 700 a busy service.
const PAUSE_ERROR_CODES = [4, 700];
const NO_DATA_CODE = 800;
// Letters that Unicode decomposition leaves alone.
const PLAIN_LETTERS = { ł: 'l', ø: 'o', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' };

class DeezerUnavailableError extends Error {}

// Compares artist names regardless of case, accents, spacing and punctuation, in any script.
function nameKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[łøđßæœ]/g, (letter) => PLAIN_LETTERS[letter])
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const quoted = (value) => `"${String(value).replace(/"/g, ' ').trim()}"`;

// Deezer only feeds metadata (artist + title); every suggestion is resolved to a playable
// track through the normal search.
function createDeezerClient({
  fetchImpl = globalThis.fetch,
  now = Date.now,
  timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
  const cache = new Map();
  let breakerUntil = 0;

  function getStatus() {
    const open = now() < breakerUntil;
    return { available: !open, retryAt: open ? breakerUntil : null };
  }

  function pause(reason) {
    breakerUntil = now() + BREAKER_MS;
    logAutoplay('warn', `Deezer ${reason}; pausing it for 5 minutes`);
    return new DeezerUnavailableError(reason);
  }

  async function request(path, params) {
    if (now() < breakerUntil) throw new DeezerUnavailableError('circuit open');

    const url = new URL(path, API_URL);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));

    let response;
    /** @type {any} */
    let body;
    try {
      response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.status === 429 || response.status >= 500) throw pause(`returned HTTP ${response.status}`);
      body = response.ok ? await response.json() : null;
    } catch (error) {
      if (error instanceof DeezerUnavailableError) throw error;
      throw new DeezerUnavailableError(`request failed: ${error.message}`);
    }

    const code = body?.error?.code;
    if (PAUSE_ERROR_CODES.includes(code)) throw pause(`error ${code}`);
    if (!response.ok || body?.error) {
      if (code !== NO_DATA_CODE) logAutoplay('debug', `Deezer ${path}: ${body?.error?.message || `HTTP ${response.status}`}`);
      return [];
    }
    return Array.isArray(body?.data) ? body.data : [];
  }

  // Failed requests throw past this, so only real answers (empty ones too) are cached.
  async function cached(key, load) {
    const entry = cache.get(key);
    if (entry && now() - entry.at <= CACHE_TTL_MS) return entry.value;
    const value = await load();
    cache.delete(key);
    cache.set(key, { at: now(), value });
    if (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
    return value;
  }

  // Only an artist whose name really matches counts: a wrong artist is worse than none.
  async function searchArtistId(artist, title) {
    const wanted = nameKey(artist);
    if (!wanted) return null;
    const matches = (candidate) => candidate?.id && nameKey(candidate.name) === wanted;

    if (title) {
      const tracks = await request('search', { limit: SEARCH_LIMIT, q: `artist:${quoted(artist)} track:${quoted(title)}` });
      const hit = tracks.map((track) => track?.artist).find(matches);
      if (hit) return hit.id;
    }
    const artists = await request('search/artist', { limit: SEARCH_LIMIT, q: artist });
    return artists.find(matches)?.id ?? null;
  }

  async function findArtistId(artist, title) {
    const lookup = (name) => cached(`id|${nameKey(name)}`, () => searchArtistId(name, title));
    const id = await lookup(artist);
    const solo = stripFeaturedArtists(artist);
    return id || !solo || solo === artist ? id : lookup(solo);
  }

  const relatedArtists = (id) => cached(`related|${id}`, async () => (
    parseRelatedArtists(await request(`artist/${id}/related`, { limit: RELATED_LIMIT }))
  ));

  const radioTracks = (id) => cached(`radio|${id}`, () => request(`artist/${id}/radio`, { limit: RADIO_LIMIT }));

  async function quietly(load) {
    try {
      return await load();
    } catch (error) {
      if (!(error instanceof DeezerUnavailableError)) throw error;
      logAutoplay('debug', `Deezer skipped: ${error.message}`);
      return [];
    }
  }

  function getSimilarTracks({ artist, title }) {
    if (!artist || !title) return Promise.resolve([]);
    return quietly(async () => {
      const id = await findArtistId(artist, stripFeaturedArtists(title));
      if (!id) return [];
      const [related, radio] = await Promise.all([relatedArtists(id), radioTracks(id)]);
      return parseRadioTracks(radio, { id, name: artist }, related);
    });
  }

  function getSimilarArtists(artist) {
    if (!artist) return Promise.resolve([]);
    return quietly(async () => {
      const id = await findArtistId(artist);
      if (!id) return [];
      return (await relatedArtists(id)).map(({ name, match }) => ({ name, match }));
    });
  }

  return { getStatus, getSimilarTracks, getSimilarArtists };
}

// The related list comes most similar first, so the match falls with the rank.
function parseRelatedArtists(data) {
  const step = (TOP_MATCH - BOTTOM_MATCH) / (RELATED_LIMIT - 1);
  return data
    .map((entry) => ({ id: entry?.id, name: String(entry?.name || '').trim() }))
    .filter((entry) => entry.name)
    .map((entry, index) => ({ ...entry, match: Math.max(BOTTOM_MATCH, Math.round((TOP_MATCH - index * step) * 100) / 100) }));
}

// The radio is an unordered mix that includes the seed artist; keep only the neighbours.
function parseRadioTracks(data, seed, related) {
  const seedKey = nameKey(seed.name);
  const matchById = new Map(related.map((entry) => [entry.id, entry.match]));
  return data
    .filter((entry) => entry?.artist?.id !== seed.id && nameKey(entry?.artist?.name) !== seedKey)
    .map((entry) => ({
      title: String(entry?.title || '').trim(),
      artist: String(entry?.artist?.name || '').trim(),
      match: matchById.get(entry?.artist?.id) ?? UNRELATED_MATCH,
    }))
    .filter((entry) => entry.title && entry.artist)
    .sort((left, right) => right.match - left.match);
}

let defaultClient = null;

function getDeezerClient() {
  if (!defaultClient) defaultClient = createDeezerClient();
  return defaultClient;
}

module.exports = {
  CACHE_TTL_MS,
  BREAKER_MS,
  createDeezerClient,
  getDeezerClient,
};
