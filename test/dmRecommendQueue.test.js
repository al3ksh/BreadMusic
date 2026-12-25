const test = require('node:test');
const assert = require('node:assert/strict');
const { ComponentType } = require('discord.js');
const { DM_RECOMMEND_PREFIX, createDmRecommendHandler } = require('../src/utils/dmRecommendQueue');

const PICKS = [
  { title: 'Digital Love', artist: 'Daft Punk' },
  { title: 'Aerodynamic', artist: 'Daft Punk' },
  { title: 'Veridis Quo', artist: 'Daft Punk' },
];
const trackOf = ({ title, artist }) => ({
  encoded: `enc-${title}`,
  info: { title, author: artist, identifier: title, uri: `https://track.example/${encodeURIComponent(title)}`, sourceName: 'youtube', duration: 1000 },
});

/** One person's private chat with a card of picks, and a player on the server they listen on. */
function createScene({ picks = PICKS, waiting = [], playing = true, missing = [], config = {}, userId = 'user-1' } = {}) {
  const selection = { tracks: picks, userId: 'user-1' };
  const searches = [];
  const search = async ({ query }) => {
    searches.push(query);
    const pick = picks.find(({ title }) => query.includes(title));
    return { tracks: missing.includes(pick.title) ? [] : [trackOf(pick)] };
  };
  const player = {
    guildId: 'guild-1', voiceChannelId: 'vc-1', playing: true, paused: false, search,
    queue: {
      current: { info: { title: 'Now' } },
      tracks: [...waiting],
      async add(item, index) { this.tracks.splice(index ?? this.tracks.length, 0, ...[item].flat()); },
    },
  };
  const client = {
    guilds: { cache: new Map([['guild-1', { id: 'guild-1', name: 'HQ', voiceStates: { cache: new Map([['user-1', { id: 'user-1', channelId: 'vc-1' }]]) } }]]) },
    lavalink: {
      players: new Map(playing ? [['guild-1', player]] : []),
      createPlayer() { throw new Error('a private chat never starts a player'); },
      nodeManager: { nodes: new Map([['main', { connected: true, search }]]) },
    },
  };
  const playlists = new Map();
  const library = {
    LIBRARY_LIMITS: { playlists: 25 },
    getPlaylist: (_, name) => playlists.get(name) ?? null,
    createPlaylist(_, name, tracks) { playlists.set(name, [...tracks]); return { ok: true, added: tracks.length }; },
    addToPlaylist(_, name, tracks) {
      const known = new Set(playlists.get(name).map(({ encoded }) => encoded));
      const fresh = tracks.filter(({ encoded }) => !known.has(encoded));
      playlists.get(name).push(...fresh);
      return { ok: true, added: fresh.length };
    },
  };
  const said = [];
  const edits = [];
  const handle = createDmRecommendHandler({
    library, getSelection: (id) => (id === 'sel' ? selection : null), addManualSeed() {}, queuePersist: async () => {},
    getConfig: () => ({ preferredSource: 'spotify', maxQueuedPerUser: 0, fairQueue: false, ...config }),
  });
  const button = (what) => ({ type: ComponentType.Button, custom_id: `${DM_RECOMMEND_PREFIX}sel:${what}`, label: what });
  const components = [{
    type: ComponentType.Container,
    components: [
      ...picks.map((_, index) => ({ type: ComponentType.Section, components: [], accessory: button(index) })),
      { type: ComponentType.ActionRow, components: [button('all'), button('save')] },
    ],
  }];
  const click = (what, id = 'sel') => handle({
    customId: `${DM_RECOMMEND_PREFIX}${id}:${what}`, user: { id: userId }, client, message: { components },
    async deferUpdate() {},
    async editReply(payload) { edits.push(payload); },
    async followUp({ content }) { said.push(content); },
  });
  const disabled = () => {
    const [{ components: parts }] = edits.at(-1).components;
    return parts.flatMap((part) => part.accessory ?? part.components).filter((one) => one.disabled).map(({ label }) => String(label));
  };
  return { click, disabled, edits, player, playlists, said, searches };
}

test('one song is queued from the preferred source and its button greys out', async () => {
  const scene = createScene({ waiting: [{ info: { title: 'Intro' } }] });
  assert.equal(await scene.click('0'), true);
  assert.deepEqual(scene.searches, ['spsearch:Digital Love Daft Punk']);
  assert.equal(scene.player.queue.tracks[1].info.title, 'Digital Love');
  assert.equal(scene.player.queue.tracks[1].requester.id, 'user-1');
  assert.deepEqual(scene.said, ['Queued **Digital Love** at #2.']);
  assert.deepEqual(scene.disabled(), ['0']);
});

test('the rest is queued in order with one button, and a second click does nothing', async () => {
  const scene = createScene();
  await scene.click('1');
  await Promise.all([scene.click('all'), scene.click('all')]);
  assert.deepEqual(scene.player.queue.tracks.map(({ info }) => info.title), ['Aerodynamic', 'Digital Love', 'Veridis Quo']);
  assert.equal(scene.said.at(-1), 'Queued 2 songs, the first one at #2.');
  assert.deepEqual(scene.disabled(), ['0', '1', '2', 'all']);
  assert.equal(await scene.click('all'), false);
  assert.equal(scene.player.queue.tracks.length, 3);
});

test('songs without a match, already waiting or over the limit are named and the others still queue', async () => {
  const scene = createScene({ missing: ['Aerodynamic'], waiting: [trackOf(PICKS[2])] });
  await scene.click('all');
  assert.equal(scene.said[0], 'Queued **Digital Love** at #2.\n**Veridis Quo** is already in the queue at #1.\nCould not find **Aerodynamic**.');

  const tight = createScene({ config: { maxQueuedPerUser: 2 } });
  await tight.click('all');
  assert.match(tight.said[0], /^Queued 2 songs, the first one at #1\.\n1 song did not fit/);
});

test('a refusal says why and leaves the button working', async () => {
  const away = createScene({ playing: false });
  assert.equal(await away.click('0'), false);
  assert.match(away.said[0], /Join a voice channel/);
  assert.equal(away.edits.length, 0);

  const full = createScene({ config: { maxQueuedPerUser: 1 }, waiting: [{ info: {}, requester: { id: 'user-1' } }] });
  await full.click('0');
  assert.match(full.said[0], /already have 1 track waiting/);
  full.player.queue.tracks = [];
  assert.equal(await full.click('0'), true);

  const unknown = createScene({ missing: ['Digital Love'] });
  assert.equal(await unknown.click('0'), false);
  assert.match(unknown.said[0], /Could not find .*Digital Love/);
});

test('saving needs no voice channel, and later picks land in the same playlist', async () => {
  const scene = createScene({ playing: false });
  await scene.click('save');
  assert.equal(scene.playlists.get('Bread picks').length, 3);
  assert.match(scene.said[0], /^Saved 3 songs to \*\*Bread picks\*\*/);
  assert.deepEqual(scene.disabled(), ['save']);
});

test('old picks and picks for somebody else are turned away', async () => {
  const scene = createScene();
  assert.equal(await scene.click('0', 'gone'), false);
  assert.match(scene.said[0], /stale/);
  const other = createScene({ userId: 'user-2' });
  assert.equal(await other.click('0'), false);
  assert.match(other.said[0], /someone else/);
  assert.equal(await scene.click('9'), false, 'a button that was never there');
});
