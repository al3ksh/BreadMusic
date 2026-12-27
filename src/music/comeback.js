// @ts-check
// A restart of the bot is a pause, not an ending: whatever was playing is written down on the way out and
// picked up at the same second. Unlike the saved queue this needs no setting, and it is used only once.
const { getConfig } = require('../state/guildConfig');
const { hydratePlayer, saveRestart, takeRestarts } = require('../state/queueStore');
const { channelHasListeners } = require('./idleTracker');
const { isPlayerStopping, waitForPlayerVoice } = require('./playerLifecycle');
const { applySound, getSoundState, isDefaultSound } = require('./sound');

/** After a longer break nobody expects the music to jump back in. */
const MAX_AWAY_MS = 10 * 60_000;

/** @param {any[]} players */
function rememberPlayers(players) {
  for (const player of players) {
    if (!player.queue?.current || !player.voiceChannelId || isPlayerStopping(player)) continue;
    const sound = getSoundState(player);
    saveRestart(player, { sound: isDefaultSound(sound) ? null : sound });
  }
}

/** @param {any} client @param {string} guildId @param {any} saved */
async function comeBack(client, guildId, saved) {
  const { stayInChannel, defaultVolume } = getConfig(guildId);
  const place = { guildId, voiceChannelId: saved.voiceChannelId };
  if (!client.guilds.cache.get(guildId)?.channels.cache.has(saved.voiceChannelId)) return false;
  if (!stayInChannel && !channelHasListeners(place, client)) return false;

  const player = client.lavalink.createPlayer({
    ...place,
    textChannelId: saved.textChannelId,
    selfDeaf: true,
    volume: saved.volume ?? defaultVolume ?? 60,
  });
  try {
    await player.connect();
    await waitForPlayerVoice(player);
    if (saved.sound) {
      await applySound(player, saved.sound).catch((error) => console.warn('Could not bring the sound back:', error?.message ?? error));
    }
    await hydratePlayer(player, client, saved);
    if (!player.queue.current && !player.queue.tracks.length) throw new Error('none of the saved songs could be loaded');
    // The card went up with the first note, before the loop and the pause were back.
    await client.musicUI?.refresh(player).catch(() => {});
    return true;
  } catch (error) {
    await player.destroy('comeback-failed', true).catch(() => {});
    throw error;
  }
}

/**
 * Brings back what a restart cut off. The notes are used once, whether it works or not.
 * @param {any} client
 * @param {(guildId: string) => boolean} isAllowed
 * @returns {Promise<number>} how many servers play again
 */
async function comeBackAfterRestart(client, isAllowed = () => true) {
  const results = await Promise.all(takeRestarts().map(async ([guildId, saved]) => {
    const away = Date.now() - saved.timestamp;
    if (!(away <= MAX_AWAY_MS) || !isAllowed(guildId) || client.lavalink.getPlayer(guildId)) return false;
    return comeBack(client, guildId, saved).catch((error) => {
      console.error(`Could not bring the music back in ${guildId}:`, error?.message ?? error);
      return false;
    });
  }));
  return results.filter(Boolean).length;
}

module.exports = { MAX_AWAY_MS, comeBackAfterRestart, rememberPlayers };
