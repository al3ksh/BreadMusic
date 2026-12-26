const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.BREAD_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-library-'));

const library = require('../src/music/library');
const { closeDatabases } = require('../src/state/sqliteStore');

test.after(() => {
  closeDatabases();
  fs.rmSync(process.env.BREAD_DATA_DIR, { recursive: true, force: true });
});

function track(title, identifier, extra = {}) {
  return {
    encoded: `enc-${identifier}`,
    info: {
      title,
      author: 'Bread Band',
      identifier,
      uri: `https://www.youtube.com/watch?v=${identifier}`,
      duration: 200_000,
      sourceName: 'youtube',
      ...extra,
    },
  };
}

let userCounter = 0;
const nextUser = () => `user-${++userCounter}`;

test('libraries kept in one row move to a row each, and a like writes only its own', () => {
  const { getDatabase } = require('../src/state/sqliteStore');
  const rows = () => Object.fromEntries(getDatabase()
    .prepare("SELECT store_key, value, updated_at FROM key_value_store WHERE namespace LIKE 'userLibrary%'").all()
    .map((row) => [row.store_key, row]));
  const [ann, ben, cat] = [nextUser(), nextUser(), nextUser()];
  const old = { [ann]: { liked: [], playlists: [{ id: 'p1', name: 'Mine', tracks: [], createdAt: 1, updatedAt: 1 }] }, [ben]: { liked: [] } };
  library.__testing.resetForTesting();
  getDatabase().prepare("INSERT INTO key_value_store VALUES ('userLibrary', 'root', ?, 1)").run(JSON.stringify(old));

  assert.deepEqual(library.listPlaylists(ann).map(({ name }) => name), ['Mine']);
  assert.deepEqual(Object.keys(rows()).sort(), [ann, ben].sort(), 'the shared row is gone');

  getDatabase().prepare("UPDATE key_value_store SET updated_at = 1 WHERE namespace = 'userLibrary:rows'").run();
  library.toggleLiked(ben, track('One', 'aaaaaaaaaa1'));
  library.createPlaylist(cat, 'New', []);
  library.flush();
  assert.equal(rows()[ann].updated_at, 1, 'nobody else is written again');
  assert.equal(JSON.parse(rows()[ben].value).liked.length, 1);
  assert.equal(JSON.parse(rows()[cat].value).playlists.length, 1);

  library.forgetLibrary(ann);
  library.flush();
  assert.equal(rows()[ann], undefined);
});

test('likes toggle per user and survive a restart', () => {
  const alice = nextUser();
  const bob = nextUser();
  assert.deepEqual(library.toggleLiked(alice, track('One', 'aaaaaaaaaa1')), { liked: true });
  library.toggleLiked(alice, track('Two', 'aaaaaaaaaa2'));
  assert.equal(library.isLiked(alice, track('One', 'aaaaaaaaaa1')), true);
  assert.equal(library.isLiked(bob, track('One', 'aaaaaaaaaa1')), false);

  library.flush();
  library.__testing.resetForTesting();

  assert.deepEqual(library.listLiked(alice).map((entry) => entry.title), ['Two', 'One']);
  assert.deepEqual(library.toggleLiked(alice, track('One', 'aaaaaaaaaa1')), { liked: false });
  assert.deepEqual(library.listLiked(alice).map((entry) => entry.title), ['Two']);
  assert.equal(library.removeLiked(alice, 'id:aaaaaaaaaa2'), true);
  assert.deepEqual(library.listLiked(alice), []);
});

test('uploads, streams and tracks without encoded data cannot be saved', () => {
  const user = nextUser();
  assert.equal(library.toggleLiked(user, track('Live', 'live0000001', { isStream: true })), null);
  assert.equal(library.toggleLiked(user, track('Upload', 'up', { uri: 'https://bread.test/api/uploads/x.mp3' })), null);
  assert.equal(library.toggleLiked(user, { info: track('Raw', 'raw00000001').info }), null);
  assert.deepEqual(library.listLiked(user), []);
});

test('setLiked is idempotent and the liked list is capped', () => {
  const user = nextUser();
  library.setLiked(user, track('Same', 'same0000001'), true);
  library.setLiked(user, track('Same', 'same0000001'), true);
  assert.equal(library.listLiked(user).length, 1);

  for (let index = 0; index < library.LIBRARY_LIMITS.liked + 5; index += 1) {
    library.setLiked(user, track(`Song ${index}`, `cap${index}`), true, index);
  }
  const liked = library.listLiked(user);
  assert.equal(liked.length, library.LIBRARY_LIMITS.liked);
  assert.equal(liked[0].title, `Song ${library.LIBRARY_LIMITS.liked + 4}`);
});

test('playlists are created, found by name, extended without duplicates and deleted', () => {
  const user = nextUser();
  const created = library.createPlaylist(user, '  Road   trip ', [track('A', 'a'), track('B', 'b'), track('A', 'a')], 1);
  assert.equal(created.ok, true);
  assert.equal(created.playlist.name, 'Road trip');
  assert.equal(created.added, 2);
  assert.equal(created.skipped, 1);

  assert.deepEqual(library.createPlaylist(user, 'road TRIP'), { ok: false, reason: 'exists' });
  assert.deepEqual(library.createPlaylist(user, '   '), { ok: false, reason: 'name' });

  const added = library.addToPlaylist(user, 'ROAD TRIP', [track('B', 'b'), track('C', 'c')], 2);
  assert.equal(added.added, 1);
  assert.equal(added.playlist.trackCount, 3);
  assert.equal(added.playlist.duration, 600_000);

  const playlist = library.getPlaylist(user, created.playlist.id);
  assert.deepEqual(playlist.tracks.map((entry) => entry.title), ['A', 'B', 'C']);
  assert.equal(library.removeFromPlaylist(user, created.playlist.id, 1), true);
  assert.equal(library.removeFromPlaylist(user, created.playlist.id, 9), false);
  assert.deepEqual(library.getPlaylist(user, 'road trip').tracks.map((entry) => entry.title), ['A', 'C']);

  assert.equal(library.getPlaylist(nextUser(), created.playlist.id), null);
  assert.equal(library.deletePlaylist(user, 'Road trip'), true);
  assert.deepEqual(library.listPlaylists(user), []);
});

test('playlists are renamed, reordered, and a removed track can be put back', () => {
  const user = nextUser();
  const { playlist } = library.createPlaylist(user, 'Road trip', ['a', 'b', 'c'].map((id) => track(id.toUpperCase(), id)), 1);
  library.createPlaylist(user, 'Evening', [], 1);
  const titles = () => library.getPlaylist(user, playlist.id).tracks.map((entry) => entry.title).join('');
  const keyOf = (title) => library.getPlaylist(user, playlist.id).tracks.find((entry) => entry.title === title).key;

  assert.equal(library.renamePlaylist(user, playlist.id, '  ROAD trip ').playlist.name, 'ROAD trip');
  assert.deepEqual(library.renamePlaylist(user, playlist.id, 'evening'), { ok: false, reason: 'exists' });
  assert.deepEqual(library.renamePlaylist(user, playlist.id, ' '), { ok: false, reason: 'name' });
  assert.deepEqual(library.renamePlaylist(nextUser(), playlist.id, 'Mine'), { ok: false, reason: 'missing' });

  assert.equal(library.moveInPlaylist(user, playlist.id, keyOf('C'), 0), true);
  assert.equal(titles(), 'CAB');
  assert.equal(library.moveInPlaylist(user, playlist.id, keyOf('C'), 3), false);
  assert.equal(library.moveInPlaylist(user, playlist.id, 'id:nope', 0), false);

  library.removeFromPlaylist(user, playlist.id, 1);
  assert.equal(titles(), 'CB');
  assert.equal(library.restoreRemoved(user, library.LIKED_ID), null);
  assert.equal(library.restoreRemoved(user, playlist.id).title, 'A');
  assert.equal(titles(), 'CAB');
  assert.equal(library.restoreRemoved(user, playlist.id), null);
});

test('a removed like goes back to its old place', () => {
  const user = nextUser();
  ['a', 'b', 'c'].forEach((id, index) => library.setLiked(user, track(id.toUpperCase(), id), true, index));
  const [, middle] = library.listLiked(user);
  assert.equal(library.removeLiked(user, middle.key), true);
  assert.equal(library.removeLiked(user, middle.key), false);
  library.restoreRemoved(user, library.LIKED_ID);
  assert.deepEqual(library.listLiked(user).map((entry) => entry.title), ['C', 'B', 'A']);
});

test('playlist count is limited', () => {
  const user = nextUser();
  for (let index = 0; index < library.LIBRARY_LIMITS.playlists; index += 1) {
    assert.equal(library.createPlaylist(user, `List ${index}`).ok, true);
  }
  assert.deepEqual(library.createPlaylist(user, 'One too many'), { ok: false, reason: 'limit' });
});

test('resolvePlayable returns liked or playlist entries that turn back into tracks', () => {
  const user = nextUser();
  library.setLiked(user, track('Fav', 'fav00000001'), true);
  library.createPlaylist(user, 'Mix', [track('M1', 'm1'), track('M2', 'm2')]);

  assert.deepEqual(library.resolvePlayable(user, library.LIKED_ID).tracks.map((entry) => entry.title), ['Fav']);
  const mix = library.resolvePlayable(user, 'mix');
  assert.equal(mix.name, 'Mix');
  const rebuilt = library.entryToTrack(mix.tracks[0], { id: user });
  assert.equal(rebuilt.encoded, 'enc-m1');
  assert.equal(rebuilt.info.identifier, 'm1');
  assert.equal(rebuilt.requester.id, user);
  assert.equal(library.resolvePlayable(user, 'missing'), null);
});

test('shuffled keeps every item', () => {
  const items = [1, 2, 3, 4, 5];
  const result = library.shuffled(items, () => 0);
  assert.deepEqual([...result].sort(), items);
  assert.deepEqual(items, [1, 2, 3, 4, 5]);
});

test('share codes copy a playlist to another user and can be revoked', () => {
  const owner = nextUser();
  const friend = nextUser();
  library.createPlaylist(owner, 'Party', [track('P1', 'pppppppppp1'), track('P2', 'pppppppppp2')]);
  assert.deepEqual(library.setPlaylistShared(owner, 'missing'), { ok: false, reason: 'missing' });

  const shared = library.setPlaylistShared(owner, 'party');
  assert.match(shared.code, /^[A-HJ-KM-NP-Z2-9]{8}$/);
  assert.equal(library.setPlaylistShared(owner, 'Party').code, shared.code);
  assert.equal(library.listPlaylists(owner)[0].shareCode, shared.code);
  assert.equal(library.parseShareCode(`${shared.code.slice(0, 4).toLowerCase()}-${shared.code.slice(4)}`), shared.code);
  assert.equal(library.parseShareCode('https://example.com'), null);

  assert.deepEqual(library.importShared(owner, shared.code), { ok: false, reason: 'own' });
  const copied = library.importShared(friend, shared.code);
  assert.equal(copied.ok, true);
  assert.equal(copied.added, 2);
  assert.equal(copied.playlist.shareCode, null);
  assert.deepEqual(library.getPlaylist(friend, 'Party').tracks.map((entry) => entry.encoded), ['enc-pppppppppp1', 'enc-pppppppppp2']);
  assert.equal(library.importShared(friend, shared.code).playlist.name, 'Party (2)');

  // The copy is independent of later edits, and a revoked code stops working.
  library.removeFromPlaylist(owner, 'Party', 0);
  assert.equal(library.getPlaylist(friend, 'Party').trackCount, 2);
  assert.equal(library.setPlaylistShared(owner, 'Party', false).code, null);
  assert.deepEqual(library.importShared(friend, shared.code), { ok: false, reason: 'unknown' });
});

test('saved radio stations: newest first, toggled off, capped', () => {
  const station = (id, name = id) => ({ id, source: 'radio-browser', name, url: 'http://secret/stream', tags: ['pop'], favicon: 'http://insecure/icon.png' });
  assert.equal(library.saveStation('station-user', { id: '' }).reason, 'invalid');
  assert.deepEqual(library.saveStation('station-user', station('a', 'Alpha'), 1), { ok: true, saved: true });
  library.saveStation('station-user', station('garden:b', 'Beta'), 2);
  const [first, second] = library.listStations('station-user');
  assert.equal(first.id, 'garden:b');
  assert.equal(second.name, 'Alpha');
  assert.equal(second.url, undefined, 'the stream link is resolved again at play time');
  assert.equal(second.favicon, '');
  assert.equal(library.isStationSaved('station-user', 'a'), true);
  assert.equal(library.getLibrarySnapshot('station-user').stations.length, 2);

  assert.equal(library.removeStation('station-user', 'a'), true);
  assert.equal(library.removeStation('station-user', 'a'), false);
  assert.equal(library.isStationSaved('station-user', 'a'), false);

  for (let i = 0; i < library.LIBRARY_LIMITS.stations - 1; i += 1) library.saveStation('station-user', station(`s${i}`));
  assert.equal(library.saveStation('station-user', station('one-too-many')).reason, 'limit');
  assert.equal(library.saveStation('station-user', station('garden:b', 'Beta again')).ok, true, 'saving again only refreshes it');
});

test('saved sound presets: normalized, overwritten by name, capped', () => {
  const user = 'sound-user';
  assert.equal(library.saveSound(user, '   ', {}).reason, 'name');
  const first = library.saveSound(user, '  Night   drive ', { preset: 'nightcore', eq: [3, 99], speed: 7 }, 1);
  assert.equal(first.ok, true);
  assert.equal(first.entry.name, 'Night drive');
  assert.equal(first.entry.sound.preset, 'nightcore');
  assert.equal(first.entry.sound.eq[1], 6, 'EQ is clamped to the slider range');
  assert.equal(first.entry.sound.speed <= 2, true);

  const again = library.saveSound(user, 'night DRIVE', { eq: [1] }, 2);
  assert.equal(again.replaced, true);
  assert.equal(again.entry.id, first.entry.id);
  assert.equal(library.listSounds(user).length, 1);
  assert.equal(library.findSound(user, 'Night Drive').sound.eq[0], 1);
  assert.equal(library.getLibrarySnapshot(user).sounds.length, 1);

  for (let i = 1; i < library.LIBRARY_LIMITS.sounds; i += 1) library.saveSound(user, `p${i}`, {});
  assert.equal(library.saveSound(user, 'one more', {}).reason, 'limit');
  assert.equal(library.saveSound(user, 'p1', { speed: 1.5 }).ok, true, 'overwriting still works at the cap');
  assert.equal(library.listSounds(user)[0].name, 'p1', 'newest first');

  assert.equal(library.removeSound(user, first.entry.id).name, 'night DRIVE');
  assert.equal(library.removeSound(user, first.entry.id), null);
});

test('the heart on a radio track follows the saved station', () => {
  const alice = nextUser();
  const radioTrack = { ...track('Live FM', 'radio000001', { isStream: true, duration: 0 }), radioStation: { id: 'garden:abc', source: 'garden' } };
  assert.equal(library.canSaveTrack(radioTrack), false);
  assert.equal(library.canHeartTrack(radioTrack), true);
  assert.equal(library.canHeartTrack(track('Live', 'stream00001', { isStream: true })), false);
  assert.equal(library.isHearted(alice, radioTrack), false);
  library.saveStation(alice, { id: 'garden:abc', name: 'Live FM' });
  assert.equal(library.isHearted(alice, radioTrack), true);
});

test('a menu can ask where a track is saved', () => {
  const user = nextUser();
  const kept = track('Kept', 'kept0000001');
  assert.deepEqual(library.whereSaved(user, kept.info.uri), { likedKey: null, playlists: [] });

  library.setLiked(user, kept, true);
  const { playlist } = library.createPlaylist(user, 'Mix', [kept]);
  library.createPlaylist(user, 'Other', [track('Else', 'else0000001')]);
  const saved = library.whereSaved(user, kept.info.uri);
  assert.deepEqual(saved.playlists, [playlist.id]);
  assert.equal(library.removeLiked(user, saved.likedKey) !== false, true);
  assert.equal(library.whereSaved(user, kept.info.uri).likedKey, null);

  // The same video under a shorter link, while it is in the queue.
  const short = { ...kept, info: { ...kept.info, uri: 'https://youtu.be/kept0000001' } };
  assert.deepEqual(library.whereSaved(user, short.info.uri, short).playlists, [playlist.id]);
  assert.deepEqual(library.whereSaved(user, ''), { likedKey: null, playlists: [] });
});
