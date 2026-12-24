// @ts-check
function createPlaybackRecovery({
  recoverySet,
  isPlayerStopping,
  sendPlaybackError,
  handleAutoplay,
  clearVoiceTrackStatus,
  refreshPlayer,
  scheduleIdleLeave,
  broadcastPlayerUpdate,
  suspendAutoplay = (_guildId, _context) => {},
  findReplacement = null,
  notifyReplacement = null,
  advanceGraceMs = 250,
  onError = (error, label, guildId) => console.error(`[${label}] Failed to recover guild ${guildId}:`, error),
}) {
  if (!(recoverySet instanceof Set)) {
    throw new TypeError('recoverySet must be a Set');
  }

  // lavalink-client moves past a failed track by itself, usually while the notice is being sent.
  // Skipping again would then throw away the healthy track that has just started.
  async function hasMovedOn(player, track) {
    if (track && player.queue?.current === track) {
      await new Promise((resolve) => setTimeout(resolve, advanceGraceMs));
    }
    const current = player.queue?.current;
    return Boolean(current && track && current !== track);
  }

  return async function recoverPlaybackFailure({ player, track, payload, label = 'Playback' }) {
    const guildId = player?.guildId;
    if (!guildId || isPlayerStopping(player) || recoverySet.has(guildId)) return false;

    recoverySet.add(guildId);
    try {
      suspendAutoplay(guildId, { player, track, payload, label });

      await Promise.resolve(sendPlaybackError(player, track, payload)).catch((error) => {
        console.warn(`[${label}] Failed to send playback error for guild ${guildId}:`, error.message);
      });

      if (findReplacement) {
        let replacement = null;
        try {
          replacement = await findReplacement({ player, track, payload });
        } catch (error) {
          console.warn(`[${label}] Replacement lookup failed for guild ${guildId}:`, error.message);
        }

        if (replacement && !isPlayerStopping(player)) {
          // A stand-in keeps the original request's origin for the stats.
          if (track?.origin && !replacement.origin) replacement.origin = track.origin;
          const movedOn = await hasMovedOn(player, track);
          const upcomingBeforeAdd = player.queue?.tracks?.length ?? 0;
          await player.queue.add(replacement, upcomingBeforeAdd > 0 ? 0 : undefined);
          // Read after the add: with nothing current the replacement has to be started by hand.
          const idle = player.queue.current === null;

          await Promise.resolve(notifyReplacement?.(player, track, replacement)).catch((error) => {
            console.warn(`[${label}] Failed to send replacement notice for guild ${guildId}:`, error.message);
          });

          if (movedOn) return true;
          if (!idle && (upcomingBeforeAdd > 0 || player.playing || player.paused)) {
            await player.skip();
          } else {
            await player.play();
          }
          return true;
        }
      }

      if (await hasMovedOn(player, track)) return true;

      if (player.queue?.tracks?.length > 0) {
        await player.skip();
        return true;
      }

      if (player.queue?.current !== null) await player.stopPlaying(false, false);
      const recovered = await handleAutoplay(player, track);
      if (!recovered) {
        await clearVoiceTrackStatus(player);
        // First the timer: the card says when the bot leaves.
        scheduleIdleLeave(player);
        await refreshPlayer(player);
      }
      return true;
    } catch (error) {
      onError(error, label, guildId);
      return false;
    } finally {
      recoverySet.delete(guildId);
      broadcastPlayerUpdate(guildId);
    }
  };
}

module.exports = { createPlaybackRecovery };
