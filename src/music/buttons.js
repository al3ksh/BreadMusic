// @ts-check
const { MessageFlags } = require('discord.js');
const { CommandError, ensurePlayer, ensureVoice } = require('./utils');
const { BUTTONS } = require('./ui');
const { handleSkipRequest, describeSkip, clearVoteSkip, getTrackKey, getTrackToken } = require('./skipManager');
const { markPlayerStopping } = require('./playerLifecycle');
const { savePlayerState } = require('../state/queueStore');
const { withGuildMutex } = require('./guildMutex');
const { getConfig, assertDJ, canActAsDJ } = require('../state/guildConfig');
const { buildQueueCard } = require('./queueFormatter');
const {
  handleAutoplay,
  setAutoplay,
  addManualSeed,
  clearAutoplayState,
  likeTrack,
  dislikeTrack,
  undislikeTrack,
  rerollNext,
  REROLL_FAILURES,
} = require('./autoplay');
const { toggleLiked, stationIdOf, LIBRARY_LIMITS } = require('./library');
const { toggleStationHeart } = require('./radioPlayback');
const { clearVoiceTrackStatus } = require('./voiceStatus');
const { queueRequestedTracks } = require('./queueInsert');
const { classifyPlaybackError } = require('./playbackErrors');
const { getPlayedTrack } = require('../state/analyticsStore');
const { tagOrigin } = require('./trackOrigin');
const { withNotice } = require('../utils/notice');

// Buttons on the player, queue and vote-skip messages.
function createMusicButtons({ client, broadcastPlayerUpdate }) {
  async function handleMusicButton(interaction) {
    const [, action, guildId] = interaction.customId.split(':');
    if (!guildId || guildId !== interaction.guildId) {
      await interaction.reply({ content: '⚠️ Invalid button.', flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }

    if (action === BUTTONS.ACTIVITY) {
      await interaction.launchActivity();
      return;
    }

    const handlers = {
      [BUTTONS.PLAY_PAUSE]: togglePlayPause,
      [BUTTONS.SKIP]: skipTrack,
      [BUTTONS.STOP]: stopPlayback,
      [BUTTONS.BACK]: playPrevious,
      [BUTTONS.LOOP]: toggleLoop,
      [BUTTONS.SHUFFLE]: shuffleQueue,
      [BUTTONS.LYRICS]: showLyrics,
      [BUTTONS.HEART]: heartCurrent,
      [BUTTONS.LIKE]: likeCurrent,
      [BUTTONS.DISLIKE]: dislikeCurrent,
      [BUTTONS.REROLL]: rerollAutoplay,
      [BUTTONS.AGAIN]: playAgain,
      [BUTTONS.AUTOPLAY]: continueWithAutoplay,
      [BUTTONS.FAVOURITE]: playFavourite,
    };

    const handler = handlers[action];
    if (!handler) return;
    await handler(interaction);
  }

  async function handleQueueButton(interaction) {
    const [, action, guildId, pageString, ownerId] = interaction.customId.split(':');
    if (ownerId && ownerId !== interaction.user.id) {
      await interaction.reply({ content: '⚠️ Only the author can use this pagination.', flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }

    const page = Number(pageString ?? '0');
    const direction = action === 'next' ? 1 : -1;

    const { player } = await ensurePlayer(interaction, { allowCreate: false });
    await interaction.update(buildQueueCard(player, page + direction, { guildId, userId: ownerId ?? interaction.user.id })).catch(() => {});
  }

  // Every change is told to the Activity and the dashboard first; redrawing the message takes longer.
  async function togglePlayPause(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    assertDJ(interaction, config);
    await interaction.deferUpdate();
    if (player.paused) await player.resume();
    else await player.pause();
    broadcastPlayerUpdate(player.guildId);
    await savePlayerState(player).catch(() => {});
    await client.musicUI.refresh(player);
  }

  async function skipTrack(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    await interaction.deferUpdate();
    if (player.repeatMode === 'track' && canControlPlayer(interaction, config)) {
      const restarted = await restartCurrent(player);
      if (!restarted) {
        await interaction
          .followUp({ content: '⚠️ Nothing is playing to restart.', flags: MessageFlags.Ephemeral })
          .catch(() => {});
      }
      return;
    }
    const result = await withGuildMutex(interaction.guildId, () =>
      handleSkipRequest(interaction, player, config, client),
    );
    broadcastPlayerUpdate(interaction.guildId);
    if (result.skipped) {
      if (result.needsAutoplay && result.lastTrack) {
        await handleAutoplay(player, result.lastTrack, client);
      }
      await savePlayerState(player).catch(() => {});
    } else {
      await interaction.followUp({ content: describeSkip(result), flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }

  // The heart saves the track to the listener's own Liked list, so only they see the confirmation.
  // On radio it saves the station instead, and once the music is over the song that ended.
  async function heartCurrent(interaction) {
    const { player } = await ensurePlayer(interaction, { requireSameChannel: true });
    const track = player.queue.current ?? client.musicUI.lastTrack(player.guildId);
    if (stationIdOf(track)) {
      const station = await toggleStationHeart(interaction.user.id, track);
      if (!station.ok) {
        throw new CommandError(station.reason === 'limit'
          ? `You can save up to ${LIBRARY_LIMITS.stations} stations. Remove one in the Activity first.`
          : 'This station cannot be saved.');
      }
      broadcastPlayerUpdate(interaction.guildId);
      await interaction.reply({
        content: station.saved
          ? `⭐ Saved **${station.name}**. Find it at the top of \`/radio\` and in the Activity radio tab.`
          : `🗑️ Removed **${station.name}** from your saved stations.`,
        flags: MessageFlags.Ephemeral,
      });
      await client.musicUI.refresh(player);
      return;
    }
    const result = toggleLiked(interaction.user.id, track);
    if (!result) throw new CommandError('This track cannot be saved.');
    broadcastPlayerUpdate(interaction.guildId);
    await interaction.reply({
      content: result.liked ? `❤️ Saved **${track.info.title}** to your Library.` : `💔 Removed **${track.info.title}** from your Library.`,
      flags: MessageFlags.Ephemeral,
    });
    await client.musicUI.refresh(player);
  }

  // Autoplay likes and dislikes are the listener's own and only steer autoplay.
  async function likeCurrent(interaction) {
    const { player } = await ensurePlayer(interaction, { requireSameChannel: true });
    const track = player.queue.current;
    const result = likeTrack(interaction.user.id, track);
    if (!result) throw new CommandError('This track cannot be liked.');
    broadcastPlayerUpdate(interaction.guildId);
    await interaction.reply({
      content: result.liked ? `👍 Liked **${track.info.title}**. Autoplay will pick more like it.` : `↩️ Removed your like from **${track.info.title}**.`,
      flags: MessageFlags.Ephemeral,
    });
    await client.musicUI.refresh(player);
  }

  // The dislike does not skip, that is the skip button's job. Pressing it again takes it back.
  async function dislikeCurrent(interaction) {
    const { player } = await ensurePlayer(interaction, { requireSameChannel: true });
    const track = player.queue.current;
    if (undislikeTrack(interaction.user.id, track)) {
      broadcastPlayerUpdate(interaction.guildId);
      await interaction.reply({ content: `↩️ Removed your dislike from **${track.info.title}**.`, flags: MessageFlags.Ephemeral });
      await client.musicUI.refresh(player);
      return;
    }
    if (!dislikeTrack(interaction.guildId, interaction.user.id, track)) {
      throw new CommandError('This track cannot be disliked.');
    }
    broadcastPlayerUpdate(interaction.guildId);
    await interaction.reply({
      content: `👎 Disliked **${track.info.title}**. Autoplay will steer clear of it.`,
      flags: MessageFlags.Ephemeral,
    });
    await client.musicUI.refresh(player);
  }

  async function rerollAutoplay(interaction) {
    const { player } = await ensurePlayer(interaction, { requireSameChannel: true });
    await interaction.deferUpdate();
    const result = await rerollNext(player, client);
    if (!result.ok) {
      await interaction
        .followUp({ content: withNotice(REROLL_FAILURES[result.reason] ?? 'Could not reroll.'), flags: MessageFlags.Ephemeral })
        .catch(() => {});
      return;
    }
    broadcastPlayerUpdate(interaction.guildId);
    await client.musicUI.refresh(player);
  }

  // The three ways on from the card that stays when the music ends. The new song brings its own player.
  async function startRequested(player, track) {
    addManualSeed(player.guildId, track);
    await queueRequestedTracks(player, track);
    if (!player.playing && !player.paused) await player.play();
    await savePlayerState(player).catch(() => {});
    broadcastPlayerUpdate(player.guildId);
  }

  async function playAgain(interaction) {
    const { player } = await ensurePlayer(interaction, { requireSameChannel: true });
    const last = client.musicUI.lastTrack(player.guildId);
    if (!last) throw new CommandError('I no longer remember the last song. Use `/history` to find it.');
    await interaction.deferUpdate();
    await withGuildMutex(player.guildId, async () => {
      // Two people pressed it, or a new song came in first.
      if (player.queue.current) return;
      // Now it is this person's request, whoever or whatever picked it before.
      const { isAutoplay: _picked, origin: _origin, ...track } = last;
      await startRequested(player, tagOrigin({ ...track, requester: interaction.user }, 'history'));
    });
  }

  async function continueWithAutoplay(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    assertDJ(interaction, config);
    await interaction.deferUpdate();
    setAutoplay(player.guildId, true);
    const last = client.musicUI.lastTrack(player.guildId);
    const started = !player.queue.current && last && await handleAutoplay(player, last, client);
    broadcastPlayerUpdate(player.guildId);
    if (started || player.queue.current) return;
    await client.musicUI.refresh(player);
    await interaction
      .followUp({ content: '🤖 Autoplay is on. Put on a song and it takes over from there.', flags: MessageFlags.Ephemeral })
      .catch(() => {});
  }

  async function playFavourite(interaction) {
    const favourite = getPlayedTrack(interaction.guildId, interaction.values?.[0]);
    if (!favourite?.uri) throw new CommandError('That song is no longer in the history.');
    const { player } = await ensureVoice(interaction, { requireSameChannel: true, createPlayer: true });
    await interaction.deferUpdate();
    const refuse = (content) => interaction.followUp({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
    let track;
    try {
      track = (await player.search(favourite.uri, interaction.user))?.tracks?.[0];
    } catch (error) {
      const failure = classifyPlaybackError(error);
      await refuse(`⚠️ **${failure.title}**\n${failure.description}`);
      return;
    }
    if (!track) {
      await refuse(`⚠️ Could not load **${favourite.title}** again.`);
      return;
    }
    await withGuildMutex(player.guildId, () => startRequested(player, tagOrigin(track, 'history')));
  }

  async function stopPlayback(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    assertDJ(interaction, config);
    await interaction.deferUpdate();
    clearAutoplayState(player.guildId);
    markPlayerStopping(player);
    await clearVoiceTrackStatus(client, player);
    await player.stopPlaying(true);
    player.queue.tracks.splice(0, player.queue.tracks.length);
    await player.destroy('Stopped via UI', true);
    await savePlayerState(player).catch(() => {});
    await client.musicUI.clear(player.guildId);
  }

  async function playPrevious(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    assertDJ(interaction, config);
    await interaction.deferUpdate();
    if (player.repeatMode === 'track') {
      const restarted = await restartCurrent(player);
      if (!restarted) {
        await interaction
          .followUp({ content: '⚠️ Nothing is playing to restart.', flags: MessageFlags.Ephemeral })
          .catch(() => {});
      }
      return;
    }
    const current = player.queue.current;
    const previous = await player.queue.shiftPrevious();
    if (!previous) {
      await interaction.followUp({ content: '⚠️ No previous track.', flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }
    if (current) {
      await player.queue.add(current, 0);
    }
    await player.play({ clientTrack: previous });
    await savePlayerState(player).catch(() => {});
    await client.musicUI.refresh(player);
  }

  async function toggleLoop(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    assertDJ(interaction, config);
    await interaction.deferUpdate();
    const order = ['off', 'track', 'queue'];
    const currentIndex = order.indexOf(player.repeatMode ?? 'off');
    const nextMode = order[(currentIndex + 1) % order.length];
    await player.setRepeatMode(nextMode);
    broadcastPlayerUpdate(player.guildId);
    await savePlayerState(player).catch(() => {});
    await client.musicUI.refresh(player);
  }

  async function shuffleQueue(interaction) {
    const { player, config } = await ensurePlayer(interaction, { requireSameChannel: true });
    assertDJ(interaction, config);
    await interaction.deferUpdate();
    if (player.queue.tracks.length === 0) {
      await interaction.followUp({ content: '⚠️ No tracks to shuffle.', flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }
    await player.queue.shuffle();
    broadcastPlayerUpdate(player.guildId);
    await savePlayerState(player).catch(() => {});
    await client.musicUI.refresh(player);
  }

  async function handleVoteSkipButton(interaction) {
    const [, guildId, trackToken] = interaction.customId.split(':');
    if (!guildId || guildId !== interaction.guildId) {
      await interaction.reply({ content: '⚠️ This vote is no longer valid.', flags: MessageFlags.Ephemeral });
      return;
    }

    const player = client.lavalink?.getPlayer(guildId);
    if (!player?.queue?.current || getTrackToken(getTrackKey(player.queue.current)) !== trackToken) {
      await interaction.reply({ content: '⚠️ This track is no longer playing.', flags: MessageFlags.Ephemeral });
      await clearVoteSkip(guildId);
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const config = getConfig(guildId);
    const result = await withGuildMutex(guildId, () =>
      handleSkipRequest(interaction, player, config, client),
    );
    broadcastPlayerUpdate(guildId);
    if (result.needsAutoplay && result.lastTrack) {
      await handleAutoplay(player, result.lastTrack, client);
    }
    if (result.skipped) await savePlayerState(player).catch(() => {});
    await interaction.editReply(describeSkip(result));
  }

  async function showLyrics(interaction) {
    const { player } = await ensurePlayer(interaction, { allowCreate: false });
    const track = player.queue.current;
    if (!track) {
      throw new CommandError('Nothing is playing.');
    }
    await client.lyricsUI.send(interaction, player, track);
  }

  async function restartCurrent(player) {
    const current = player.queue.current;
    if (!current) return false;
    await player.play({ clientTrack: current, startTime: 0 });
    broadcastPlayerUpdate(player.guildId);
    await savePlayerState(player).catch(() => {});
    await client.musicUI.refresh(player);
    return true;
  }

  function canControlPlayer(interaction, guildConfig) {
    return canActAsDJ(interaction.member, guildConfig);
  }

  return { handleMusicButton, handleQueueButton, handleVoteSkipButton };
}

module.exports = { createMusicButtons };
