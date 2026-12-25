// @ts-check
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { buildNowPlayingMessage } = require('./nowPlayingMessage');
const { buildMusicOverCard } = require('./musicOver');
const { buildPlaybackErrorEmbed, buildReplacementEmbed } = require('./playbackErrors');
const { isAutoplayEnabled, getAutoplayNext, getListenerIds, getTrackFeedback } = require('./autoplay');
const { isStreamTrack } = require('./autoplay/normalize');
const { playerEmoji } = require('../emojis');
const { canHeartTrack, isHearted } = require('./library');

const BUTTON_PREFIX = 'music';
const PLAYBACK_ERROR_TTL_MS = 30_000;
const AUTOPLAY_NOTICE_COLOR = '#f59e0b';
const AUTOPLAY_REFRESH_DELAY_MS = 750;
// How often the progress bar moves while a track plays.
const PROGRESS_INTERVAL_MS = 10_000;
const BUTTONS = {
  PLAY_PAUSE: 'playpause',
  SKIP: 'skip',
  STOP: 'stop',
  LOOP: 'loop',
  SHUFFLE: 'shuffle',
  BACK: 'back',
  LYRICS: 'lyrics',
  ACTIVITY: 'activity',
  HEART: 'heart',
  LIKE: 'like',
  DISLIKE: 'dislike',
  REROLL: 'reroll',
  // On the card that stays when the music ends.
  AGAIN: 'again',
  AUTOPLAY: 'autoplay',
  FAVOURITE: 'favourite',
};

const FALLBACK_EMOJI = {
  play: '▶️',
  pause: '⏸️',
  skip: '⏭️',
  stop: '⏹️',
  previous: '⏮️',
  loop: '🔁',
  shuffle: '🔀',
  lyrics: '📖',
  activity: '📺',
  heart: '🤍',
  like: '👍',
  dislike: '👎',
  reroll: '🎲',
  heart_on: '❤️',
  like_on: '👍',
  dislike_on: '👎',
};

// Resolved per render: the uploaded icons arrive after login.
function icon(name) {
  return playerEmoji(name, FALLBACK_EMOJI[name]);
}

class MusicUI {
  constructor(client) {
    this.client = client;
    this.messages = new Map(); 
    this.lastTracks = new Map(); // guildId -> the track that started last
    this.locks = new Map(); // guildId -> Promise (mutex to prevent race conditions)
    this.autoplayRefreshTimers = new Map();
    this.progressTimer = null;
  }

  buildNowPlayingPayload(player, track) {
    if (!track) {
      const last = this.lastTrack(player.guildId);
      const listeners = getListenerIds(player, this.client);
      return buildMusicOverCard(player, last, {
        customId: (action) => this.buildCustomId(action, player.guildId),
        saved: listeners.some((id) => isHearted(id, last)),
      });
    }
    const rows = this.buildControlRows(player).map((row) => row.toJSON());
    return buildNowPlayingMessage(player, track, rows);
  }

  // Everyone sees the same message, so a button fills in when anyone listening pressed it, and
  // with company it says how many did.
  showPressed(button, name, player, pressed) {
    const listeners = getListenerIds(player, this.client);
    const count = listeners.filter(pressed).length;
    button.setEmoji(icon(count ? `${name}_on` : name));
    if (count && listeners.length > 1) button.setLabel(String(count));
    return button;
  }

  buildControlRows(player) {
    const current = player.queue.current;
    const disabled = !current;
    const pauseEmoji = icon(player.paused ? 'play' : 'pause');
    const pauseStyle = player.paused ? ButtonStyle.Success : ButtonStyle.Secondary;
    const loopStyle =
      player.repeatMode && player.repeatMode !== 'off'
        ? ButtonStyle.Primary
        : ButtonStyle.Secondary;

    const rowOne = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.BACK, player.guildId))
        .setEmoji(icon('previous'))
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled),
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.PLAY_PAUSE, player.guildId))
        .setEmoji(pauseEmoji)
        .setStyle(pauseStyle)
        .setDisabled(disabled),
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.SKIP, player.guildId))
        .setEmoji(icon('skip'))
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled),
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.STOP, player.guildId))
        .setEmoji(icon('stop'))
        .setStyle(ButtonStyle.Danger)
        .setDisabled(disabled),
    );

    // Saves the track to the presser's own Liked list.
    const heart = this.showPressed(new ButtonBuilder()
      .setCustomId(this.buildCustomId(BUTTONS.HEART, player.guildId))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || !canHeartTrack(current)), 'heart', player, (id) => isHearted(id, current));

    // Every row holds four buttons. With autoplay on, the heart leads the feedback row and lyrics fit
    // here. Otherwise the heart takes their slot: lyrics stay in /lyrics and in the Activity.
    const live = !disabled && isStreamTrack(player.queue.current);
    const feedback = !disabled && !live && isAutoplayEnabled(player.guildId);
    const rowTwo = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.LOOP, player.guildId))
        .setEmoji(icon('loop'))
        .setStyle(loopStyle)
        .setDisabled(disabled),
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.SHUFFLE, player.guildId))
        .setEmoji(icon('shuffle'))
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled || player.queue.tracks.length === 0),
      feedback
        ? new ButtonBuilder()
          .setCustomId(this.buildCustomId(BUTTONS.LYRICS, player.guildId))
          .setEmoji(icon('lyrics'))
          .setStyle(ButtonStyle.Secondary)
        : heart,
      new ButtonBuilder()
        .setCustomId(this.buildCustomId(BUTTONS.ACTIVITY, player.guildId))
        .setEmoji(icon('activity'))
        .setStyle(ButtonStyle.Secondary),
    );

    const rows = [rowOne, rowTwo];
    // Autoplay feedback only appears while autoplay is on, so the player stays two rows otherwise.
    if (feedback) {
      const canReroll = player.queue.tracks.length === 0 && Boolean(getAutoplayNext(player.guildId));
      rows.push(new ActionRowBuilder().addComponents(
        heart,
        this.showPressed(new ButtonBuilder()
          .setCustomId(this.buildCustomId(BUTTONS.LIKE, player.guildId))
          .setStyle(ButtonStyle.Secondary), 'like', player, (id) => getTrackFeedback(id, current) === 'like'),
        this.showPressed(new ButtonBuilder()
          .setCustomId(this.buildCustomId(BUTTONS.DISLIKE, player.guildId))
          .setStyle(ButtonStyle.Secondary), 'dislike', player, (id) => getTrackFeedback(id, current) === 'dislike'),
        new ButtonBuilder()
          .setCustomId(this.buildCustomId(BUTTONS.REROLL, player.guildId))
          .setEmoji(icon('reroll'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!canReroll),
      ));
    }
    return rows;
  }

  buildCustomId(action, guildId) {
    return `${BUTTON_PREFIX}:${action}:${guildId}`;
  }

  lastTrack(guildId) {
    return this.lastTracks.get(guildId) ?? null;
  }

  async sendNowPlaying(player, track) {
    this.lastTracks.set(player.guildId, track);
    const payload = this.buildNowPlayingPayload(player, track);
    const trackId = track?.info?.identifier ?? null;
    await this.withLock(player.guildId, () => this.upsertMessage(player, payload, trackId));
  }

  async refresh(player) {
    const payload = this.buildNowPlayingPayload(player, player.queue.current);
    const trackId = player.queue.current?.info?.identifier ?? null;
    await this.withLock(player.guildId, () => this.upsertMessage(player, payload, trackId));
  }

  // The prepared autoplay track changes in bursts; only edit the message that already shows
  // the current track, never post a new one from here.
  scheduleAutoplayRefresh(player) {
    const guildId = player?.guildId;
    if (!guildId || this.autoplayRefreshTimers.has(guildId)) return;
    const timeout = setTimeout(() => {
      this.autoplayRefreshTimers.delete(guildId);
      const record = this.messages.get(guildId);
      const trackId = player.queue.current?.info?.identifier ?? null;
      if (!record || !trackId || record.trackId !== trackId) return;
      this.refresh(player).catch(() => {});
    }, AUTOPLAY_REFRESH_DELAY_MS);
    timeout.unref?.();
    this.autoplayRefreshTimers.set(guildId, timeout);
  }

  startProgress() {
    if (this.progressTimer) return;
    this.progressTimer = setInterval(() => { this.moveProgress().catch(() => {}); }, PROGRESS_INTERVAL_MS);
    this.progressTimer.unref?.();
  }

  // Moves the bar on every player message whose track is running. One edit per server, and never
  // a new message: a player somebody deleted stays gone until the next track. The edits are spread
  // out, so that many servers do not hit Discord in the same instant.
  async moveProgress() {
    if (!this.messages.size) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
      return;
    }
    const guildIds = [...this.messages.keys()];
    const gap = Math.min(250, (PROGRESS_INTERVAL_MS * 0.8) / guildIds.length);
    await Promise.all(guildIds.map(async (guildId, index) => {
      if (index) await new Promise((resolve) => { setTimeout(resolve, index * gap).unref?.(); });
      if (this.locks.has(guildId)) return;
      await this.withLock(guildId, async () => {
        const record = this.messages.get(guildId);
        const player = this.client.lavalink?.players?.get(guildId);
        const track = player?.queue?.current;
        if (!record || !track || player.paused || isStreamTrack(track)) return;
        if ((track.info?.identifier ?? null) !== record.trackId) return;
        try {
          await record.message.edit(this.buildNowPlayingPayload(player, track));
        } catch (error) {
          if (error.code === 10008) this.messages.delete(guildId);
        }
      });
    }));
  }

  async sendPlaybackError(player, track, payload) {
    const channelId = player?.textChannelId;
    if (!channelId) return;

    const channel =
      this.client.channels.cache.get(channelId) ??
      await this.client.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const { embed } = buildPlaybackErrorEmbed(track, payload);
    try {
      const message = await channel.send({ embeds: [embed] });
      const timeout = setTimeout(() => {
        message.delete().catch((error) => {
          if (error.code !== 10008) {
            console.warn('Failed to delete playback error message:', error.message);
          }
        });
      }, PLAYBACK_ERROR_TTL_MS);
      timeout.unref?.();
    } catch (error) {
      console.error('Failed to send playback error message:', error);
    }
  }

  async sendReplacementNotice(player, failedTrack, replacement) {
    const channelId = player?.textChannelId;
    if (!channelId) return;

    const channel =
      this.client.channels.cache.get(channelId) ??
      await this.client.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const embed = buildReplacementEmbed(failedTrack, replacement);
    try {
      const message = await channel.send({ embeds: [embed] });
      const timeout = setTimeout(() => {
        message.delete().catch((error) => {
          if (error.code !== 10008) {
            console.warn('Failed to delete replacement notice:', error.message);
          }
        });
      }, PLAYBACK_ERROR_TTL_MS);
      timeout.unref?.();
    } catch (error) {
      console.error('Failed to send replacement notice:', error);
    }
  }

  async sendAutoplayNotice(player, message) {
    const channelId = player?.textChannelId;
    if (!channelId || !message) return;

    const channel =
      this.client.channels.cache.get(channelId) ??
      await this.client.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setDescription(`📻 ${message}`)
      .setColor(AUTOPLAY_NOTICE_COLOR);
    try {
      const sent = await channel.send({ embeds: [embed] });
      const timeout = setTimeout(() => {
        sent.delete().catch((error) => {
          if (error.code !== 10008) {
            console.warn('Failed to delete autoplay notice:', error.message);
          }
        });
      }, PLAYBACK_ERROR_TTL_MS);
      timeout.unref?.();
    } catch (error) {
      console.error('Failed to send autoplay notice:', error);
    }
  }

  async withLock(guildId, fn) {
    const existing = this.locks.get(guildId);
    if (existing) {
      await existing.catch(() => {});
    }
    
    const promise = fn();
    this.locks.set(guildId, promise);
    
    try {
      return await promise;
    } finally {
      if (this.locks.get(guildId) === promise) {
        this.locks.delete(guildId);
      }
    }
  }

  async upsertMessage(player, payload, trackId) {
    const guildId = player.guildId;
    const record = this.messages.get(guildId);
    const existing = record?.message;
    const sameChannel = existing && existing.channelId === player.textChannelId;

    if (existing && sameChannel && record.trackId === trackId) {
      try {
        await existing.edit(payload);
        return;
      } catch (error) {
        if (error.code !== 10008 && error.code !== 50083) {
          console.error('Failed to edit now-playing message:', error);
          return;
        }
        this.messages.delete(guildId);
      }
    }

    const channelId = player.textChannelId;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) ??
      await this.client.channels.fetch(channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return;

    if (existing) {
      try {
        await existing.delete();
      } catch (error) {
        if (error.code !== 10008) {
          console.error('Failed to delete previous now-playing message:', error);
        }
      }
      this.messages.delete(guildId);
    }

    try {
      const message = await channel.send(payload);
      this.messages.set(guildId, { message, trackId });
      this.startProgress();
    } catch (error) {
      console.error('Failed to send now-playing message:', error);
    }
  }

  async clear(guildId) {
    this.lastTracks.delete(guildId);
    await this.withLock(guildId, async () => {
      const record = this.messages.get(guildId);
      if (record?.message) {
        try {
          await record.message.delete();
        } catch (error) {
          if (error.code !== 10008) {
            console.error('Failed to clear now-playing message:', error);
          }
        }
      }
      this.messages.delete(guildId);
    });
  }
}

module.exports = {
  MusicUI,
  BUTTONS,
  BUTTON_PREFIX,
};

