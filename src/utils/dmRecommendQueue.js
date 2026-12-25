// @ts-check
// The buttons under songs Bread suggests in a private message: queue one, queue all, or keep them in a playlist.
const { ComponentType, escapeMarkdown } = require('discord.js');
const { getSelection: defaultGetSelection } = require('../state/searchCache');
const { getConfig: defaultGetConfig } = require('../state/guildConfig');
const defaultLibrary = require('../music/library');
const { applyPreferredSource, findUsableNode } = require('../music/searchUtils');
const { describeQueuedCopy, findQueuedCopy, fitQueueLimit, queueRequestedTracks } = require('../music/queueInsert');
const { tagOrigin } = require('../music/trackOrigin');
const { addManualSeed: defaultAddManualSeed } = require('../music/autoplay');
const { savePlayerState } = require('../state/queueStore');
const { CommandError } = require('./commandError');
const { findSharedVoiceSession } = require('./dmPersona');

const DM_RECOMMEND_PREFIX = 'dmrec:';
const DM_RECOMMEND_TTL_MS = 30 * 60 * 1000;
const PLAYLIST_NAME = 'Bread picks';

const songs = (count) => `${count} ${count === 1 ? 'song' : 'songs'}`;
const titles = (picks) => picks.map(({ title }) => `**${escapeMarkdown(title)}**`).join(', ');

/** The card with the used buttons greyed out. */
function disableUsed(components, isUsed) {
  return components.map((component) => {
    const plain = component.toJSON?.() ?? component;
    const next = { ...plain };
    if (plain.type === ComponentType.Button) next.disabled = Boolean(plain.disabled) || isUsed(plain.custom_id);
    if (plain.accessory) [next.accessory] = disableUsed([plain.accessory], isUsed);
    if (plain.components) next.components = disableUsed(plain.components, isUsed);
    return next;
  });
}

/** @param {Record<string, any>} [deps] */
function createDmRecommendHandler({
  getSelection = defaultGetSelection,
  getConfig = defaultGetConfig,
  library = defaultLibrary,
  addManualSeed = defaultAddManualSeed,
  queuePersist = savePlayerState,
} = {}) {
  const search = async (source, pick, user, config, fallback) => {
    const query = applyPreferredSource(`${pick.title} ${pick.artist || ''}`.trim(), config, fallback);
    const result = await source.search({ query }, user).catch(() => null);
    return result?.tracks?.[0] ?? null;
  };

  async function find(source, picks, user, config, client) {
    const fallback = client.lavalink?.options?.playerOptions?.defaultSearchPlatform;
    const found = await Promise.all(picks.map((pick) => search(source, pick, user, config, fallback)));
    const missing = picks.filter((_, index) => !found[index]);
    if (missing.length === picks.length) throw new CommandError(`Could not find a playable match for ${titles(missing)}.`);
    return { tracks: found.filter(Boolean), missing };
  }

  async function queue(client, user, picks, broadcast) {
    // Never joins voice from a DM: only a player already running in the person's own channel counts.
    const session = findSharedVoiceSession(client, user.id);
    if (!session?.player) throw new CommandError('Join a voice channel where I am already playing first.');
    const { player, member } = session;
    const { guildId } = player;
    const config = getConfig(guildId);
    const limits = { userId: user.id, member, config };
    // Refuses before the search when there is no room at all.
    fitQueueLimit(player, [{}], limits);

    const { tracks, missing } = await find(player, picks, user, config, client);
    const copies = tracks.map((track) => ({ track, position: findQueuedCopy(player, track) })).filter(({ position }) => position !== null);
    const fresh = tracks.filter((track) => !copies.some((copy) => copy.track === track));
    const notes = copies.map(({ track, position }) => describeQueuedCopy(track, position));
    if (missing.length) notes.push(`Could not find ${titles(missing)}.`);
    if (!fresh.length) return notes.join('\n');

    const { tracks: fitting, skipped } = fitQueueLimit(player, fresh, limits);
    for (const track of fitting) {
      track.requester ??= user;
      tagOrigin(track, 'search');
      addManualSeed(guildId, track);
    }
    await queueRequestedTracks(player, fitting, { fair: config.fairQueue, next: false });
    if (!player.playing && !player.paused) await player.play();
    await queuePersist(player);
    await client.musicUI?.refresh?.(player)?.catch?.(() => {});
    broadcast?.(guildId);

    const position = player.queue.tracks.indexOf(fitting[0]) + 1;
    const place = position > 0 ? ` at #${position}` : '';
    if (skipped) notes.push(`${songs(skipped)} did not fit in your queue limit.`);
    return [fitting.length === 1
      ? `Queued **${escapeMarkdown(fitting[0].info?.title || picks[0].title)}**${place}.`
      : `Queued ${songs(fitting.length)}, the first one${place}.`, ...notes].join('\n');
  }

  async function save(client, user, picks) {
    const node = findUsableNode(client);
    if (!node) throw new CommandError('The music server is not reachable right now. Try again in a minute.');
    const { tracks, missing } = await find(node, picks, user, {}, client);
    const result = library.getPlaylist(user.id, PLAYLIST_NAME)
      ? library.addToPlaylist(user.id, PLAYLIST_NAME, tracks)
      : library.createPlaylist(user.id, PLAYLIST_NAME, tracks);
    if (!result.ok) {
      throw new CommandError(result.reason === 'full'
        ? `**${PLAYLIST_NAME}** is full. Rename it, and the next picks start a new one.`
        : `You can keep up to ${library.LIBRARY_LIMITS.playlists} playlists, and you have them all.`);
    }
    return [
      result.added
        ? `Saved ${songs(result.added)} to **${PLAYLIST_NAME}**. Play it on a server with \`/playlist play\`.`
        : `**${PLAYLIST_NAME}** already has ${picks.length === 1 ? 'it' : 'them'}.`,
      missing.length && `Could not find ${titles(missing)}.`,
    ].filter(Boolean).join('\n');
  }

  /** @param {any} interaction @param {{ client?: any, broadcastPlayerUpdate?: (guildId: string) => void }} [context] */
  return async function handleDmRecommendButton(interaction, { client = interaction.client, broadcastPlayerUpdate } = {}) {
    await interaction.deferUpdate();
    const say = (content) => interaction.followUp({ content, allowedMentions: { parse: [] } }).catch(() => {});
    const [selectionId, what] = interaction.customId.slice(DM_RECOMMEND_PREFIX.length).split(':');
    const selection = getSelection(selectionId);
    const { user } = interaction;
    if (!selection) {
      await say('Those suggestions went stale. Ask me for fresh ones.');
      return false;
    }
    if (selection.userId !== user.id) {
      await say('Those picks were baked for someone else.');
      return false;
    }

    /** @type {Set<string>} What was already done with these picks. Two quick clicks both look here. */
    const used = selection.used ??= new Set();
    const all = selection.tracks.map((_, index) => String(index));
    const wanted = what === 'all' ? all.filter((index) => !used.has(index)) : [what];
    if (wanted.every((one) => used.has(one)) || (what !== 'save' && !wanted.every((one) => selection.tracks[Number(one)]))) return false;
    wanted.forEach((one) => used.add(one));

    let answer;
    try {
      answer = what === 'save'
        ? await save(client, user, selection.tracks)
        : await queue(client, user, wanted.map((index) => selection.tracks[Number(index)]), broadcastPlayerUpdate);
    } catch (error) {
      wanted.forEach((one) => used.delete(one));
      const known = error instanceof CommandError;
      if (!known) console.warn('[DM] Could not use the suggested songs:', error?.message ?? error);
      await say(known ? error.message : 'That did not work right now. Try again in a moment.');
      return false;
    }

    const isUsed = (customId) => {
      const [, id, one] = String(customId ?? '').split(':');
      return id === selectionId && (one === 'all' ? all.every((index) => used.has(index)) : used.has(one));
    };
    await interaction.editReply({ components: disableUsed(interaction.message.components, isUsed) }).catch(() => {});
    await say(answer);
    return true;
  };
}

module.exports = {
  DM_RECOMMEND_PREFIX,
  DM_RECOMMEND_TTL_MS,
  createDmRecommendHandler,
  handleDmRecommendButton: createDmRecommendHandler(),
};
