// @ts-check
// Keeps music going through a Lavalink restart. A new Lavalink session knows nothing about the
// players the bot still has, so their voice connection, track, position and filters are sent again.

const { resetSongClock } = require('./songClock');

function isNodeReady(node) {
  return Boolean(node?.connected && node?.sessionId);
}

function playersOf(lavalink, node) {
  return [...(lavalink.players?.values() ?? [])].filter((player) => player?.node?.id === node.id);
}

/**
 * @param {{
 *   lavalink: any,
 *   isPlayerStopping?: (player: any) => boolean,
 *   onPlayerRestored?: (player: any) => void,
 *   onError?: (error: any, guildId: string) => void,
 * }} options
 */
function createNodeRecovery({
  lavalink,
  isPlayerStopping = () => false,
  onPlayerRestored = () => {},
  onError = (error, guildId) => console.error(`Failed to resume playback in ${guildId}:`, error.message),
}) {
  /** @type {WeakMap<object, number>} */
  const pausedAt = new WeakMap();
  /** @type {Array<() => void>} */
  let readyWaiters = [];

  // The library keeps counting the position by the wall clock, so it is pinned at the first
  // disconnect; the failed reconnects that follow must not move it.
  function handleDisconnect(node) {
    for (const player of playersOf(lavalink, node)) {
      if (pausedAt.has(player) || !player.queue?.current) continue;
      const position = Math.max(0, Number(player.position) || 0);
      pausedAt.set(player, position);
      player.lastPosition = position;
      player.lastPositionChange = null;
    }
  }

  async function restorePlayer(node, player) {
    const position = pausedAt.get(player);
    pausedAt.delete(player);
    const { token, endpoint, sessionId, channelId } = player.voice ?? {};
    if (isPlayerStopping(player) || !token || !endpoint || !sessionId) return;

    const track = player.queue?.current;
    const duration = Number(track?.info?.duration) || 0;
    const startAt = track?.info?.isStream
      ? 0
      : Math.min(position ?? (Number(player.lastPosition) || 0), Math.max(0, duration - 1_000));
    // The library derives the volume from what it sends, which is capped at unity for loud settings.
    const { volume } = player;
    resetSongClock(player);
    await node.updatePlayer({
      guildId: player.guildId,
      noReplace: false,
      playerOptions: {
        ...(track && {
          track: { encoded: track.encoded },
          position: startAt,
          volume: player.lavalinkVolume,
          paused: Boolean(player.paused),
        }),
        voice: { token, endpoint, sessionId, channelId },
      },
    });
    player.volume = volume;
    if (track) player.playing = !player.paused;
    if (player.paused) player.lastPositionChange = null;
    await player.filterManager?.applyPlayerFilters?.();
    onPlayerRestored(player);
  }

  async function handleReady(node, { resumed = false } = {}) {
    const waiters = readyWaiters;
    readyWaiters = [];
    for (const resolve of waiters) resolve();

    const players = playersOf(lavalink, node);
    if (resumed) {
      for (const player of players) pausedAt.delete(player);
      return;
    }
    await Promise.all(players.map((player) =>
      restorePlayer(node, player).catch((error) => onError(error, player.guildId))));
  }

  /** Resolves once any node can take players. */
  function whenReady() {
    if ([...(lavalink.nodeManager?.nodes?.values() ?? [])].some(isNodeReady)) return Promise.resolve();
    return new Promise((resolve) => readyWaiters.push(() => resolve(undefined)));
  }

  function attach() {
    lavalink.nodeManager.on('disconnect', handleDisconnect);
    // The library has no event for a fresh session. The raw message arrives just before the
    // session id is stored, hence the short wait.
    lavalink.nodeManager.on('raw', (node, payload) => {
      if (payload?.op === 'ready') setImmediate(() => void handleReady(node, { resumed: payload.resumed === true }));
    });
  }

  return { attach, handleDisconnect, handleReady, whenReady };
}

module.exports = { createNodeRecovery };
