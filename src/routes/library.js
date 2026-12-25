// @ts-check
const express = require('express');
const defaultUserTaste = require('../music/autoplay/userTaste');
const defaultRadio = require('../music/radio');
const { publicStation } = require('../music/radioPlayback');
const { withoutTopic } = require('../utils/trackTitles');

// The client never needs the encoded Lavalink blob, only what it shows.
function publicEntry(entry) {
  const { encoded: _encoded, identifier: _identifier, ...rest } = entry;
  return { ...rest, author: withoutTopic(rest.author) };
}

function publicSnapshot(snapshot) {
  return { ...snapshot, liked: snapshot.liked.map(publicEntry), stations: (snapshot.stations ?? []).map(publicStation) };
}

const CREATE_FAILURES = {
  name: 'Give the playlist a name.',
  exists: 'You already have a playlist with that name.',
  limit: 'You have reached the playlist limit.',
};

const SHARE_FAILURES = {
  unknown: 'No shared playlist has that code.',
  own: 'That is your own playlist.',
};

const ADD_FAILURES = {
  missing: 'Playlist not found.',
  full: 'This playlist is full.',
};

function isPlaylistUrl(value) {
  if (typeof value !== 'string' || value.length > 500) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function createLibraryRouter({
  client,
  library,
  requireAuth,
  requirePlayerAccess,
  requireTrustedOrigin,
  requireDashboardActionRateLimit,
  getRequestUser,
  getDashboardRequester,
  getUsableNode,
  userTaste = defaultUserTaste,
  radio = defaultRadio,
}) {
  const router = express.Router();
  const base = '/api/guilds/:guildId/library';
  const mutate = [requireAuth, requirePlayerAccess, requireTrustedOrigin, requireDashboardActionRateLimit];
  const userIdOf = (req) => getRequestUser(req)?.id;

  // The tracks a save request refers to: what is playing now, or that plus the queue.
  function sourceTracks(guildId, from) {
    const player = client.lavalink?.players?.get(guildId);
    const current = player?.queue?.current ? [player.queue.current] : [];
    if (from === 'current') return current;
    if (from === 'queue') return [...current, ...(player?.queue?.tracks ?? [])];
    return [];
  }

  router.get(base, requireAuth, requirePlayerAccess, (req, res) => {
    res.json(publicSnapshot(library.getLibrarySnapshot(userIdOf(req))));
  });

  // What a menu about a track needs to know before it offers to save it.
  router.get(`${base}/saved`, requireAuth, requirePlayerAccess, (req, res) => {
    const uri = typeof req.query.uri === 'string' ? req.query.uri.slice(0, 500) : '';
    const known = sourceTracks(req.params.guildId, 'queue').find((track) => track.info?.uri === uri);
    res.json(library.whereSaved(userIdOf(req), uri, known));
  });

  router.get(`${base}/playlists/:playlistId`, requireAuth, requirePlayerAccess, (req, res) => {
    const playlist = library.getPlaylist(userIdOf(req), req.params.playlistId);
    if (!playlist) return res.status(404).json({ error: 'Playlist not found.' });
    return res.json({ ...playlist, tracks: playlist.tracks.map(publicEntry) });
  });

  // The Activity only knows a track's link. What plays, waits or is saved already is at hand;
  // anything else (history, search results) is loaded back through Lavalink.
  async function resolveSingle(req, res) {
    const uri = typeof req.body?.uri === 'string' ? req.body.uri.trim() : '';
    if (!isPlaylistUrl(uri)) {
      res.status(400).json({ error: 'This track has no link to save.' });
      return null;
    }
    const known = sourceTracks(req.params.guildId, 'queue').find((track) => track.info?.uri === uri && library.canSaveTrack(track));
    if (known) return known;
    const saved = library.findSavedByUri(userIdOf(req), uri);
    if (saved) return library.entryToTrack(saved, null);
    const node = getUsableNode(client);
    if (!node) {
      res.status(503).json({ error: 'No Lavalink node available' });
      return null;
    }
    try {
      const result = await node.search({ query: uri }, getDashboardRequester(req, client));
      const track = result?.tracks?.[0];
      if (track && library.canSaveTrack(track)) return track;
    } catch (error) {
      console.warn('[Library] Track lookup failed:', error.message);
    }
    res.status(404).json({ error: 'This track cannot be saved.' });
    return null;
  }

  router.post(`${base}/liked/add`, ...mutate, async (req, res) => {
    const track = await resolveSingle(req, res);
    if (!track) return undefined;
    library.setLiked(userIdOf(req), track, true);
    return res.json({ success: true, liked: true, title: track.info.title });
  });

  router.post(`${base}/liked/remove`, ...mutate, (req, res) => {
    const key = typeof req.body?.key === 'string' ? req.body.key : '';
    if (!library.removeLiked(userIdOf(req), key)) return res.status(404).json({ error: 'Track is not in your Liked list.' });
    return res.json({ success: true, ...publicSnapshot(library.getLibrarySnapshot(userIdOf(req))) });
  });

  router.get(`${base}/dislikes`, requireAuth, requirePlayerAccess, (req, res) => {
    res.json(userTaste.getDislikes(userIdOf(req)));
  });

  const stringField = (req, name) => (typeof req.body?.[name] === 'string' ? req.body[name].trim().slice(0, 300) : '');

  router.post(`${base}/dislikes/remove`, ...mutate, (req, res) => {
    if (!userTaste.removeDislike(userIdOf(req), stringField(req, 'key'))) {
      return res.status(404).json({ error: 'That track is not disliked.' });
    }
    return res.json({ success: true, ...userTaste.getDislikes(userIdOf(req)) });
  });

  router.post(`${base}/dislikes/block`, ...mutate, (req, res) => {
    const artistKey = stringField(req, 'artistKey');
    if (!artistKey) return res.status(400).json({ error: 'Pick an artist to block.' });
    userTaste.blockArtist(userIdOf(req), { artistKey, author: stringField(req, 'author') || artistKey });
    return res.json({ success: true, ...userTaste.getDislikes(userIdOf(req)) });
  });

  // Unblocking also forgets the artist's disliked tracks, otherwise two of them would block it again.
  router.post(`${base}/dislikes/unblock`, ...mutate, (req, res) => {
    if (!userTaste.unblockArtist(userIdOf(req), stringField(req, 'artistKey'))) {
      return res.status(404).json({ error: 'That artist is not blocked.' });
    }
    return res.json({ success: true, ...userTaste.getDislikes(userIdOf(req)) });
  });

  router.post(`${base}/liked/restore`, ...mutate, (req, res) => {
    if (!library.restoreRemoved(userIdOf(req), library.LIKED_ID)) return res.status(409).json({ error: 'That track cannot be put back.' });
    return res.json({ success: true, ...publicSnapshot(library.getLibrarySnapshot(userIdOf(req))) });
  });

  router.post(`${base}/playlists`, ...mutate, async (req, res) => {
    const from = req.body?.from;
    let tracks = sourceTracks(req.params.guildId, from);
    if (from === 'uri') {
      const track = await resolveSingle(req, res);
      if (!track) return undefined;
      tracks = [track];
    }
    if ((from === 'current' || from === 'queue') && tracks.length === 0) {
      return res.status(409).json({ error: 'Nothing is playing right now.' });
    }
    const result = library.createPlaylist(userIdOf(req), req.body?.name, tracks);
    if (!result.ok) return res.status(result.reason === 'limit' ? 409 : 400).json({ error: CREATE_FAILURES[result.reason], reason: result.reason });
    return res.json({ success: true, playlist: result.playlist, added: result.added, skipped: result.skipped });
  });

  router.post(`${base}/playlists/:playlistId/add`, ...mutate, async (req, res) => {
    let tracks;
    if (req.body?.from === 'uri') {
      const track = await resolveSingle(req, res);
      if (!track) return undefined;
      tracks = [track];
    } else {
      tracks = sourceTracks(req.params.guildId, req.body?.from === 'queue' ? 'queue' : 'current');
      if (tracks.length === 0) return res.status(409).json({ error: 'Nothing is playing right now.' });
    }
    const result = library.addToPlaylist(userIdOf(req), req.params.playlistId, tracks);
    if (!result.ok) return res.status(result.reason === 'missing' ? 404 : 409).json({ error: ADD_FAILURES[result.reason], reason: result.reason });
    return res.json({ success: true, playlist: result.playlist, added: result.added, skipped: result.skipped });
  });

  const sendPlaylist = (req, res) => {
    const playlist = library.getPlaylist(userIdOf(req), req.params.playlistId);
    return res.json({ success: true, playlist: { ...playlist, tracks: playlist.tracks.map(publicEntry) } });
  };

  router.post(`${base}/playlists/:playlistId/remove`, ...mutate, (req, res) => {
    const index = Number(req.body?.index);
    if (!library.removeFromPlaylist(userIdOf(req), req.params.playlistId, index)) {
      return res.status(404).json({ error: 'Track not found in this playlist.' });
    }
    return sendPlaylist(req, res);
  });

  router.post(`${base}/playlists/:playlistId/restore`, ...mutate, (req, res) => {
    if (!library.restoreRemoved(userIdOf(req), req.params.playlistId)) return res.status(409).json({ error: 'That track cannot be put back.' });
    return sendPlaylist(req, res);
  });

  router.post(`${base}/playlists/:playlistId/move`, ...mutate, (req, res) => {
    const key = typeof req.body?.key === 'string' ? req.body.key : '';
    if (!library.moveInPlaylist(userIdOf(req), req.params.playlistId, key, Number(req.body?.to))) {
      return res.status(404).json({ error: 'Track not found in this playlist.' });
    }
    return sendPlaylist(req, res);
  });

  router.post(`${base}/playlists/:playlistId/rename`, ...mutate, (req, res) => {
    const result = library.renamePlaylist(userIdOf(req), req.params.playlistId, req.body?.name);
    if (!result.ok) {
      const missing = result.reason === 'missing';
      return res.status(missing ? 404 : 400).json({ error: missing ? ADD_FAILURES.missing : CREATE_FAILURES[result.reason], reason: result.reason });
    }
    return res.json({ success: true, playlist: result.playlist });
  });

  router.post(`${base}/playlists/:playlistId/delete`, ...mutate, (req, res) => {
    if (!library.deletePlaylist(userIdOf(req), req.params.playlistId)) return res.status(404).json({ error: 'Playlist not found.' });
    return res.json({ success: true });
  });

  router.post(`${base}/playlists/:playlistId/share`, ...mutate, (req, res) => {
    const result = library.setPlaylistShared(userIdOf(req), req.params.playlistId, req.body?.enabled !== false);
    if (!result.ok) return res.status(404).json({ error: ADD_FAILURES.missing });
    return res.json({ success: true, playlist: result.playlist, code: result.code });
  });

  // Loads a Spotify / YouTube / SoundCloud playlist link through Lavalink and saves it,
  // or copies another user's playlist from its share code.
  router.post(`${base}/import`, ...mutate, async (req, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const shareCode = library.parseShareCode(url);
    if (shareCode) {
      const copied = library.importShared(userIdOf(req), shareCode, req.body?.name);
      if (!copied.ok) {
        const status = copied.reason === 'unknown' ? 404 : 409;
        return res.status(status).json({ error: SHARE_FAILURES[copied.reason] ?? CREATE_FAILURES[copied.reason], reason: copied.reason });
      }
      return res.json({ success: true, playlist: copied.playlist, added: copied.added, skipped: copied.skipped });
    }
    if (!isPlaylistUrl(url)) return res.status(400).json({ error: 'Paste a playlist link or a share code.' });
    const node = getUsableNode(client);
    if (!node) return res.status(503).json({ error: 'No Lavalink node available' });

    let result;
    try {
      result = await node.search({ query: url }, getDashboardRequester(req, client));
    } catch (error) {
      console.warn('[Library] Import failed:', error.message);
      return res.status(502).json({ error: 'Could not load that link.' });
    }
    const tracks = result?.tracks ?? [];
    if (tracks.length === 0) return res.status(404).json({ error: 'No tracks found at that link.' });

    const created = library.createPlaylistWithFreeName(userIdOf(req), req.body?.name || result?.playlist?.name || 'Imported', tracks);
    if (!created.ok) return res.status(created.reason === 'limit' ? 409 : 400).json({ error: CREATE_FAILURES[created.reason], reason: created.reason });
    return res.json({ success: true, playlist: created.playlist, added: created.added, skipped: created.skipped });
  });

  // Radio Browser search for the Activity radio tab; stream links stay on the server.
  router.get('/api/guilds/:guildId/radio/search', requireAuth, requirePlayerAccess, async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    try {
      const stations = await radio.searchStations(query, { limit: 20 });
      return res.json({ stations: stations.map(publicStation) });
    } catch (error) {
      console.warn('[Radio] Search failed:', error.message);
      return res.status(502).json({ error: 'The radio directory is not answering right now.' });
    }
  });

  router.post(`${base}/stations/add`, ...mutate, async (req, res) => {
    const stationId = typeof req.body?.stationId === 'string' ? req.body.stationId.trim() : '';
    if (!stationId) return res.status(400).json({ error: 'Pick a station to save.' });
    let station;
    try {
      station = await radio.resolveStation(stationId);
    } catch (error) {
      return res.status(404).json({ error: error instanceof radio.RadioError ? error.message : 'Could not look up that station.' });
    }
    const result = library.saveStation(userIdOf(req), station);
    if (!result.ok) {
      return res.status(result.reason === 'limit' ? 409 : 400).json({
        error: result.reason === 'limit' ? `You can save up to ${library.LIBRARY_LIMITS.stations} stations.` : 'This station cannot be saved.',
        reason: result.reason,
      });
    }
    return res.json({ success: true, stations: library.listStations(userIdOf(req)).map(publicStation) });
  });

  router.post(`${base}/stations/remove`, ...mutate, (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    if (!library.removeStation(userIdOf(req), id)) return res.status(404).json({ error: 'That station is not saved.' });
    return res.json({ success: true, stations: library.listStations(userIdOf(req)).map(publicStation) });
  });

  router.post(`${base}/sounds/save`, ...mutate, (req, res) => {
    const sound = req.body?.sound;
    if (!sound || typeof sound !== 'object' || Array.isArray(sound)) return res.status(400).json({ error: 'Nothing to save.' });
    const result = library.saveSound(userIdOf(req), req.body?.name, sound);
    if (!result.ok) {
      return res.status(result.reason === 'limit' ? 409 : 400).json({
        error: result.reason === 'limit' ? `You can keep up to ${library.LIBRARY_LIMITS.sounds} saved sounds.` : 'Give the sound a name.',
        reason: result.reason,
      });
    }
    return res.json({ success: true, replaced: result.replaced, sound: result.entry, sounds: library.listSounds(userIdOf(req)) });
  });

  router.post(`${base}/sounds/remove`, ...mutate, (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    if (!library.removeSound(userIdOf(req), id)) return res.status(404).json({ error: 'That sound is not saved.' });
    return res.json({ success: true, sounds: library.listSounds(userIdOf(req)) });
  });

  return router;
}

module.exports = { createLibraryRouter, publicEntry, isPlaylistUrl };
