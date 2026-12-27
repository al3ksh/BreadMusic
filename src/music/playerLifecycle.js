// @ts-check
const VOICE_READY_TIMEOUT_MS = 5_000;
const intentionallyStoppedPlayers = new WeakSet();

function markPlayerStopping(player) {
  if (player && typeof player === 'object') intentionallyStoppedPlayers.add(player);
}

function isPlayerStopping(player) {
  return Boolean(player && intentionallyStoppedPlayers.has(player));
}

/** Resolves to whether Discord has finished connecting the player. */
function waitForPlayerVoice(player, timeoutMs = VOICE_READY_TIMEOUT_MS) {
  if (player?.voice?.sessionId && player.voice.token && player.voice.endpoint) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const startedAt = Date.now();
    const check = () => {
      if (player?.voice?.sessionId && player.voice.token && player.voice.endpoint) {
        resolve(true);
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(check, 100).unref?.();
    };
    check();
  });
}

module.exports = {
  isPlayerStopping,
  markPlayerStopping,
  waitForPlayerVoice,
};
