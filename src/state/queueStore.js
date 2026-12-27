// @ts-check
const fs = require('fs');
const { FileStore } = require('./fileStore');
const { getConfig } = require('./guildConfig');
const { createSignedUploadUrl, getUploadPlaybackBaseUrl } = require('../music/uploadUrls');
const { artworkPath, uploadArtworkUrl } = require('../music/uploadArtworkUrls');
const { setPlayerVolume } = require('../music/volume');

const queueStore = new FileStore('queues.json', {});
// What was playing when the bot went down. Kept for every server, saved queue or not, and read once.
const restartStore = new FileStore('restart.json', {});

const START_TIMEOUT_MS = 5_000;
const START_CHECK_MS = 100;

function packTrack(track) {
  if (!track || !track.encoded) return null;
  return {
    encoded: track.encoded,
    info: track.info,
    requester: packRequester(track.requester),
    localUpload: packLocalUpload(track.localUpload),
    isAutoplay: Boolean(track.isAutoplay),
    origin: typeof track.origin === 'string' ? track.origin : null,
    radioStation: typeof track.radioStation?.id === 'string' ? { id: track.radioStation.id, source: track.radioStation.source ?? '', url: track.radioStation.url ?? '' } : null,
  };
}

function packRequester(requester) {
  if (!requester || typeof requester !== 'object') return null;
  return {
    id: requester.id || null,
    username: requester.username || requester.global_name || requester.globalName || requester.tag || null,
    globalName: requester.globalName || requester.global_name || null,
    global_name: requester.global_name || requester.globalName || null,
    tag: requester.tag || null,
    avatar: requester.avatar || null,
    bot: Boolean(requester.bot),
  };
}

function packLocalUpload(localUpload) {
  if (!localUpload || typeof localUpload !== 'object') return null;
  return {
    guildId: localUpload.guildId || null,
    uploadId: localUpload.uploadId || null,
    fileName: localUpload.fileName || null,
    filePath: localUpload.filePath || null,
    expiresAt: localUpload.expiresAt || null,
    cached: Boolean(localUpload.cached),
  };
}

async function decodeTrack(node, entry, fallbackRequester) {
  if (entry?.localUpload) {
    const refreshed = await refreshLocalUploadTrack(node, entry, fallbackRequester);
    if (refreshed) return refreshed;
  }

  const encoded = typeof entry === 'string' ? entry : entry?.encoded;
  if (!encoded) return null;
  try {
    const requester = entry?.requester || fallbackRequester;
    const decoded = await node.decode.singleTrack(encoded, requester);
    if (!decoded) return null;

    if (entry?.info) {
      decoded.info = {
        ...decoded.info,
        ...entry.info,
      };
    }
    if (entry?.requester) decoded.requester = entry.requester;
    if (entry?.localUpload) decoded.localUpload = entry.localUpload;
    if (entry?.isAutoplay) decoded.isAutoplay = true;
    if (entry?.origin) decoded.origin = entry.origin;
    if (entry?.radioStation?.id) decoded.radioStation = entry.radioStation;
    return decoded;
  } catch {
    return null;
  }
}

async function refreshLocalUploadTrack(node, entry, fallbackRequester) {
  const localUpload = entry?.localUpload;
  if (!localUpload || typeof localUpload !== 'object') return null;
  if (!localUpload.guildId || !localUpload.uploadId || !localUpload.fileName) return null;

  try {
    await fs.promises.access(localUpload.filePath, fs.constants.R_OK);
    const playbackUrl = createSignedUploadUrl({
      baseUrl: getUploadPlaybackBaseUrl(),
      guildId: localUpload.guildId,
      uploadId: localUpload.uploadId,
      fileName: localUpload.fileName,
    });
    const requester = entry.requester || fallbackRequester;
    const result = await node.search({ query: playbackUrl }, requester);
    const track = result?.tracks?.[0];
    if (!track) return null;

    const cover = await fs.promises.stat(artworkPath(localUpload.filePath)).catch(() => null);
    const uploadArtwork = cover?.size > 0 ? entry.info?.uploadArtwork : null;

    return {
      ...track,
      info: {
        ...track.info,
        ...entry.info,
        uri: playbackUrl,
        sourceName: 'localUpload',
        isLocalUpload: true,
        uploadArtwork,
        artworkUrl: uploadArtwork ? uploadArtworkUrl(uploadArtwork, { publicUrl: true }) : null,
      },
      requester: entry.requester || track.requester,
      localUpload,
      isAutoplay: Boolean(entry.isAutoplay),
      origin: entry.origin || 'upload',
    };
  } catch {
    return null;
  }
}

async function decodeTracks(node, entries, requester) {
  const tracks = [];
  for (const entry of entries ?? []) {
    const decoded = await decodeTrack(node, entry, requester);
    if (decoded) tracks.push(decoded);
  }
  return tracks;
}

async function savePlayerState(player) {
  const config = getConfig(player.guildId);
  if (!config.persistentQueue) {
    queueStore.delete(player.guildId);
    return;
  }

  queueStore.set(player.guildId, packPlayer(player));
}

function packPlayer(player) {
  return {
    voiceChannelId: player.voiceChannelId,
    textChannelId: player.textChannelId,
    current: packTrack(player.queue.current),
    tracks: player.queue.tracks.map((track) => packTrack(track)).filter(Boolean),
    previous: player.queue.previous.map((track) => packTrack(track)).filter(Boolean),
    position: player.position,
    paused: Boolean(player.paused),
    repeatMode: player.repeatMode || 'off',
    volume: Number.isFinite(player.volume) ? player.volume : null,
    filterPreset: player.filterManager?.activePreset || null,
    timestamp: Date.now(),
  };
}

/** Writes down a player that a restart is about to cut off. @param {any} player @param {object} [extra] */
function saveRestart(player, extra = {}) {
  restartStore.set(player.guildId, { ...packPlayer(player), ...extra });
}

/** Everything saved by the last shutdown, and forgets it. @returns {Array<[string, any]>} */
function takeRestarts() {
  const saved = [...restartStore.entries()];
  for (const [guildId] of saved) restartStore.delete(guildId);
  return saved;
}

/** The library marks a player as playing when its song starts, whatever it was told before that. */
async function pauseOnceStarted(player) {
  for (let waited = 0; !player.playing && waited < START_TIMEOUT_MS; waited += START_CHECK_MS) {
    await new Promise((resolve) => { setTimeout(resolve, START_CHECK_MS); });
  }
  if (player.playing) await player.pause();
}

/** Fills a new player from the saved queue, or from `saved` when a restart is being undone. */
async function hydratePlayer(player, client, saved = null) {
  const payload = saved ?? (getConfig(player.guildId).persistentQueue ? queueStore.get(player.guildId) : null);
  if (!payload) return;

  const requester = client.user ?? { id: '0', username: 'Bot' };
  const decodedQueue = await decodeTracks(player.node, payload.tracks, requester);
  const decodedPrevious = await decodeTracks(player.node, payload.previous, requester);
  const current = await decodeTrack(player.node, payload.current, requester);

  if (decodedQueue.length) {
    await player.queue.add(decodedQueue);
  }

  if (decodedPrevious.length) {
    player.queue.previous.splice(0, player.queue.previous.length, ...decodedPrevious);
  }

  if (current) {
    const duration = Number(current.info?.duration ?? current.info?.length ?? 0);
    const requestedPosition = Number(payload.position) || 0;
    // A live stream has no place to go back to.
    const position = current.info?.isStream ? 0 : Math.max(0, duration > 0 ? Math.min(duration - 1_000, requestedPosition) : requestedPosition);
    // Continues a play the stats already know about.
    if (position > 0) current.resumed = true;
    await player.play({
      clientTrack: current,
      position,
      // Silent from the first moment, not after half a second of music.
      ...(payload.paused && { paused: true }),
    });
  } else if (player.queue.tracks.length > 0) {
    await player.play();
  }

  if (Number.isFinite(payload.volume)) {
    await setPlayerVolume(player, Math.max(0, Math.min(500, payload.volume)));
  }
  if (['off', 'track', 'queue'].includes(payload.repeatMode)) {
    await player.setRepeatMode(payload.repeatMode);
  }
  if (payload.paused && player.queue.current) await pauseOnceStarted(player);
}

function clearStoredQueue(guildId) {
  queueStore.delete(guildId);
}

function getStoredLocalUploadPaths() {
  const paths = new Set();
  for (const [, payload] of [...queueStore.entries(), ...restartStore.entries()]) {
    const tracks = [payload?.current, ...(payload?.tracks || []), ...(payload?.previous || [])];
    for (const track of tracks) {
      const filePath = track?.localUpload?.filePath;
      if (typeof filePath === 'string' && filePath) paths.add(filePath);
    }
  }
  return paths;
}

function flushQueueStore() {
  return Promise.all([queueStore.flush(), restartStore.flush()]);
}

module.exports = {
  savePlayerState,
  saveRestart,
  takeRestarts,
  hydratePlayer,
  refreshLocalUploadTrack,
  clearStoredQueue,
  getStoredLocalUploadPaths,
  flushQueueStore,
};
