const test = require('node:test');
const assert = require('node:assert/strict');
const { createDeezerClient, BREAKER_MS, CACHE_TTL_MS } = require('../src/music/autoplay/deezer');
const { deezerSource, buildSimilarSuggestions, similarSeedQuery } = require('../src/music/autoplay/sources');
const { scoreCandidate } = require('../src/music/autoplay/scoring');
const { normalizeTrack } = require('../src/music/autoplay/normalize');

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const artist = (id, name) => ({ id, name });
const radioTrack = (by, title) => ({ title, artist: by });

const LP = artist(1, 'Linkin Park');
const ROACH = artist(2, 'Papa Roach');
const KNOT = artist(3, 'Slipknot');

// A fake api.deezer.com: routes by path, never touches the network.
function fakeDeezer({ search = [LP], artists = [LP], related = [ROACH, KNOT], radio = [] } = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    const { pathname, searchParams } = new URL(url);
    calls.push({ path: pathname.slice(1), q: searchParams.get('q'), limit: searchParams.get('limit') });
    if (pathname === '/search') return jsonResponse({ data: search.map((by) => radioTrack(by, 'Lost')) });
    if (pathname === '/search/artist') return jsonResponse({ data: artists });
    if (pathname.endsWith('/related')) return jsonResponse({ data: related });
    return jsonResponse({ data: radio });
  };
  return { calls, fetchImpl };
}

function clock(start = 1_000_000) {
  let value = start;
  const now = () => value;
  now.advance = (ms) => { value += ms; };
  return now;
}

const seedLost = { artist: 'Linkin Park', title: 'Lost' };

test('radio tracks skip the seed artist, rank by the related list and are cached', async () => {
  const now = clock();
  const { calls, fetchImpl } = fakeDeezer({
    radio: [
      radioTrack(artist(9, 'Stranger'), 'Far Away'),
      radioTrack(LP, 'Numb'),
      radioTrack(KNOT, 'Duality'),
      radioTrack(ROACH, 'Last Resort'),
      radioTrack(ROACH, ''),
    ],
  });
  const client = createDeezerClient({ fetchImpl, now });

  assert.deepEqual(await client.getSimilarTracks(seedLost), [
    { title: 'Last Resort', artist: 'Papa Roach', match: 1 },
    { title: 'Duality', artist: 'Slipknot', match: 0.95 },
    { title: 'Far Away', artist: 'Stranger', match: 0.35 },
  ]);
  assert.equal(calls[0].q, 'artist:"Linkin Park" track:"Lost"');
  assert.deepEqual(calls.map((call) => call.path), ['search', 'artist/1/related', 'artist/1/radio']);

  await client.getSimilarTracks({ artist: 'linkin park', title: 'LOST' });
  assert.equal(calls.length, 3, 'same seed is served from the cache');

  now.advance(CACHE_TTL_MS + 1);
  await client.getSimilarTracks(seedLost);
  assert.equal(calls.length, 6, 'cache expires after 6 hours');
});

test('similar artists keep the related order with a falling match', async () => {
  const related = Array.from({ length: 12 }, (_, index) => artist(index + 2, `Band ${index}`));
  const { fetchImpl } = fakeDeezer({ related });
  const similar = await createDeezerClient({ fetchImpl }).getSimilarArtists('Linkin Park');
  assert.equal(similar.length, 12);
  assert.deepEqual(similar[0], { name: 'Band 0', match: 1 });
  assert.deepEqual(similar.at(-1), { name: 'Band 11', match: 0.4 });
});

test('a wrong artist name is rejected and the miss is cached', async () => {
  const { calls, fetchImpl } = fakeDeezer({
    search: [artist(7, 'Linkin Park Tribute')],
    artists: [artist(8, 'Linkin Bridge')],
  });
  const client = createDeezerClient({ fetchImpl });
  assert.deepEqual(await client.getSimilarTracks(seedLost), []);
  assert.deepEqual(await client.getSimilarTracks(seedLost), []);
  assert.deepEqual(calls.map((call) => call.path), ['search', 'search/artist']);
});

test('artist names match across Polish letters, accents and spacing', async () => {
  const podsiadlo = artist(5, 'Dawid Podsiadło');
  for (const name of ['Dawid Podsiadlo', 'DawidPodsiadło']) {
    const { calls, fetchImpl } = fakeDeezer({ artists: [podsiadlo] });
    await createDeezerClient({ fetchImpl }).getSimilarArtists(name);
    assert.equal(calls.at(-1).path, 'artist/5/related');
  }
});

test('quota and busy errors, 429 and 5xx open a five minute breaker', async () => {
  const failures = [
    jsonResponse({ error: { code: 4, message: 'Quota limit exceeded' } }),
    jsonResponse({ error: { code: 700, message: 'Service busy' } }),
    jsonResponse({}, 429),
    jsonResponse({}, 503),
  ];
  for (const failure of failures) {
    const now = clock();
    let fail = true;
    const { calls, fetchImpl } = fakeDeezer();
    const client = createDeezerClient({ now, fetchImpl: async (url) => (fail ? failure : fetchImpl(url)) });

    assert.deepEqual(await client.getSimilarArtists('Linkin Park'), []);
    assert.deepEqual(client.getStatus(), { available: false, retryAt: now() + BREAKER_MS });

    fail = false;
    assert.deepEqual(await client.getSimilarArtists('Linkin Park'), []);
    assert.equal(calls.length, 0, 'no requests while the breaker is open');

    now.advance(BREAKER_MS + 1);
    assert.equal((await client.getSimilarArtists('Linkin Park')).length, 2);
    assert.deepEqual(client.getStatus(), { available: true, retryAt: null });
  }
});

test('network errors and timeouts return nothing without opening the breaker', async () => {
  const client = createDeezerClient({ fetchImpl: async () => { throw new Error('aborted'); } });
  assert.deepEqual(await client.getSimilarArtists('A'), []);
  assert.equal(client.getStatus().available, true);
});

function seed(title, author, identifier) {
  return normalizeTrack({ info: { title, author, identifier, uri: `https://youtu.be/${identifier}`, duration: 200_000 } });
}

function fakeClient({ tracks = {}, artists = {} } = {}) {
  return {
    getSimilarTracks: async ({ artist: by, title }) => tracks[`${by}|${title}`.toLowerCase()] ?? [],
    getSimilarArtists: async (by) => artists[by.toLowerCase()] ?? [],
  };
}

function context(activeSeeds, extra = {}) {
  return {
    activeSeeds,
    recent: [],
    taste: { dislikedArtistCounts: new Map() },
    ...extra,
  };
}

test('suggestions interleave both seeds, cap each artist and skip seed artists, disliked and recent', async () => {
  const first = seed('Lost', 'Linkin Park', 'lplplplplp1');
  const second = seed('Chop Suey', 'System Of A Down', 'soadsoadso1');
  const client = fakeClient({
    tracks: {
      'linkin park|lost': [
        { artist: 'Linkin Park', title: 'Numb', match: 1 },
        { artist: 'Papa Roach', title: 'Last Resort', match: 1 },
        { artist: 'Papa Roach', title: 'Scars', match: 0.9 },
        { artist: 'Papa Roach', title: 'Getting Away With Murder', match: 0.8 },
        { artist: 'Nickelback', title: 'Photograph', match: 0.7 },
        { artist: 'Staind', title: 'Outside', match: 0.6 },
      ],
      'system of a down|chop suey': [
        { artist: 'Slipknot', title: 'Duality', match: 1 },
        { artist: 'Korn', title: 'Freak On A Leash', match: 0.9 },
      ],
    },
  });
  const recent = [seed('Outside', 'Staind', 'stainds0001')];
  const ctx = context([first, second], {
    recent,
    taste: { dislikedArtistCounts: new Map([['nickelback', 1]]) },
  });

  const picked = await buildSimilarSuggestions(client, ctx);
  assert.deepEqual(picked.map((entry) => `${entry.artist} - ${entry.title}`), [
    'Papa Roach - Last Resort',
    'Slipknot - Duality',
    'Papa Roach - Scars',
    'Korn - Freak On A Leash',
  ]);
  assert.equal(picked[1].anchorKey, second.key);
  assert.equal(picked[1].anchorRank, 1);
});

test('a seed with no radio list falls back to similar artists', async () => {
  const client = fakeClient({ artists: { obscure: [{ name: 'Neighbour', match: 0.5 }] } });
  const picked = await buildSimilarSuggestions(client, context([seed('Unknown Song', 'Obscure', 'obscure0001')]));
  assert.deepEqual(picked, [{ artist: 'Neighbour', title: null, match: 0.4, anchorKey: picked[0].anchorKey, anchorRank: 0 }]);
});

test('similar artists fill up a short radio list', async () => {
  const client = fakeClient({
    tracks: { 'linkin park|lost': [{ artist: 'Slipknot', title: 'Duality', match: 0.9 }] },
    artists: { 'linkin park': [{ name: 'Slipknot', match: 1 }, { name: 'Korn', match: 0.5 }] },
  });
  const picked = await buildSimilarSuggestions(client, context([seed('Lost', 'Linkin Park', 'lplplplplp1')]));
  assert.deepEqual(picked.map((entry) => [entry.artist, entry.title]), [['Slipknot', 'Duality'], ['Korn', null]]);
});

test('deezer source resolves suggestions through music search and drops wrong matches', async () => {
  const queries = [];
  const node = {
    connected: true,
    async search({ query }) {
      queries.push(query);
      if (query === 'ytmsearch:Slipknot Duality') {
        return { tracks: [{ info: { title: 'Duality', author: 'Slipknot', identifier: 'duality0001', duration: 250_000 } }] };
      }
      return { tracks: [{ info: { title: 'Totally Different', author: 'Someone', identifier: 'differ00001', duration: 200_000 } }] };
    },
  };
  const client = fakeClient({
    tracks: { 'linkin park|lost': [{ artist: 'Slipknot', title: 'Duality', match: 0.75 }, { artist: 'Korn', title: 'Blind', match: 0.5 }] },
  });

  const source = deezerSource({ node, requester: null, context: context([seed('Lost', 'Linkin Park', 'lplplplplp1')]), client });
  const candidates = await source.run();

  assert.deepEqual(queries.sort(), ['ytmsearch:Korn Blind', 'ytmsearch:Slipknot Duality']);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].source, 'deezer');
  assert.equal(candidates[0].similarMatch, 0.75);
  assert.equal(candidates[0].track.info.identifier, 'duality0001');
});

test('the deezer bonus grows with the match', () => {
  const candidate = (similarMatch) => ({
    track: { info: { identifier: 'k1', title: 'Duality', author: 'Slipknot', duration: 200_000 } },
    normalized: normalizeTrack({ info: { identifier: 'k1', title: 'Duality', author: 'Slipknot', duration: 200_000 } }),
    source: 'deezer',
    sourceIndex: 0,
    anchorKeys: new Set(),
    anchorRank: 0,
    similarMatch,
  });
  const ctx = { manualSeeds: [], activeSeeds: [], recent: [], skipped: [], seedArtist: 'linkin park' };
  const weak = scoreCandidate(candidate(0), ctx).score;
  const strong = scoreCandidate(candidate(1), ctx).score;
  assert.equal(strong - weak, 12);
});

test('seed queries use real names and strip upload decorations', () => {
  const query = (title, author) => similarSeedQuery(seed(title, author, 'qqqqqqqqqqq'));
  assert.deepEqual(query('Dawid Podsiadło - Małomiasteczkowy (Official Video)', 'DawidPodsiadloVEVO'), { artist: 'Dawid Podsiadło', title: 'Małomiasteczkowy' });
  assert.deepEqual(query('Lost [Official Music Video] - Linkin Park', 'Linkin Park'), { artist: 'Linkin Park', title: 'Lost' });
  assert.deepEqual(query('Numb', 'Linkin Park - Topic'), { artist: 'Linkin Park', title: 'Numb' });
});
