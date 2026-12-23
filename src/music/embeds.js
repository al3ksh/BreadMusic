// @ts-check
const { EmbedBuilder, escapeMarkdown } = require('discord.js');
const { formatDuration, buildProgressBar } = require('../utils/time');
const { isAutoplayEnabled, getAutoplayNext } = require('./autoplay');
const { isStreamTrack } = require('./autoplay/normalize');
const { formatSourceLabel, normalizeSourceName } = require('./sourceNames');
const {
  formatTrackAuthor,
  formatTrackLabel,
  formatTrackLink,
  formatTrackTitle,
  isLocalUploadTrack,
} = require('./trackLabels');
const { BRAND_COLORS } = require('../theme');
const { uploadArtworkUrl } = require('./uploadArtworkUrls');

const LABELS = {
  TITLE: '🎶',
  ARTIST: '🎙️ Artist',
  DURATION: '⏱️ Duration',
  VOLUME: '🔊 Volume',
  LOOP: '🔁 Loop',
  SOURCE: '📡 Source',
  CHANNEL: '🔈 Channel',
  UP_NEXT: '📻 Up next',
};
const UP_NEXT_MAX_LENGTH = 200;
const PLAYLIST_NAME_MAX_LENGTH = 200;
const TITLE_MAX_LENGTH = 80;
const TITLE_LINK_MAX_LENGTH = 180;
const PLAYLIST_LINK_MAX_LENGTH = 1000;

const isWebUrl = (value) => typeof value === 'string' && /^https?:\/\/\S+$/i.test(value);
const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);
// Square brackets would end a masked link early, so they become round ones.
const escapeLabel = (value, max) => escapeMarkdown(clip(value, max)).replace(/\[/g, '(').replace(/\]/g, ')');
const requesterName = (requester) => requester?.tag ?? requester?.username ?? requester?.id ?? 'Unknown user';

// A track title that is safe inside an embed: escaped, clipped and linked when the address allows it.
function formatTitleLink(track, { max = TITLE_MAX_LENGTH } = {}) {
  const label = escapeLabel(formatTrackTitle(track), max);
  const uri = track?.info?.uri;
  if (!isWebUrl(uri) || uri.length > TITLE_LINK_MAX_LENGTH) return label;
  return formatTrackLink(track, label);
}

// Null when a live or unknown length would make the sum wrong.
function totalDuration(tracks) {
  let total = 0;
  for (const track of tracks) {
    const length = Number(track.info.duration ?? track.info.length);
    if (isStreamTrack(track) || !(length > 0)) return null;
    total += length;
  }
  return total;
}

/**
 * @param {any[]} tracks
 * @param {any} requester
 * @param {string | null | undefined} voiceChannelId
 * @param {{ title?: string, name?: string, url?: string, artworkUrl?: string, skipped?: number, limit?: number }} [details]
 */
function buildPlaylistEmbed(tracks, requester, voiceChannelId, {
  title = 'Playlist queued', name, url, artworkUrl, skipped = 0, limit,
} = {}) {
  const label = `**${escapeLabel(name || 'Playlist', PLAYLIST_NAME_MAX_LENGTH)}**`;
  const linked = isWebUrl(url) && url.length <= PLAYLIST_LINK_MAX_LENGTH;
  const total = totalDuration(tracks);
  const footer = [`Requested by ${requesterName(requester)}`];
  if (skipped > 0) footer.push(`${skipped} more left out: the limit is ${limit} waiting tracks per person.`);

  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(linked ? `[${label}](${url})` : label)
    .addFields(
      { name: 'Tracks', value: `${tracks.length}`, inline: true },
      ...(total ? [{ name: LABELS.DURATION, value: formatDuration(total), inline: true }] : []),
      { name: LABELS.CHANNEL, value: voiceChannelId ? `<#${voiceChannelId}>` : 'Not connected', inline: true },
    )
    .setColor(BRAND_COLORS.primary)
    .setTimestamp()
    .setFooter({ text: footer.join(' · ') });

  const cover = isWebUrl(artworkUrl) ? artworkUrl : resolveArtwork(tracks[0]);
  if (cover) embed.setThumbnail(cover);
  return embed;
}

function buildTrackEmbed(track, requester, voiceChannelId, { next = false } = {}) {
  const requesterLabel = requesterName(requester);
  const trackTitle = formatTrackTitle(track);
  const trackAuthor = formatTrackAuthor(track);
  const description = formatTrackLink(track, trackTitle);

  const embed = new EmbedBuilder()
    .setTitle(next ? '⏭️ Playing next' : '➕ Added to queue')
    .setDescription(description)
    .addFields(
      { name: LABELS.ARTIST, value: trackAuthor, inline: true },
      {
        name: LABELS.DURATION,
        value: formatTrackDuration(track),
        inline: true,
      },
      {
        name: LABELS.CHANNEL,
        value: voiceChannelId ? `<#${voiceChannelId}>` : 'Not connected',
        inline: true,
      },
    )
    .setColor(BRAND_COLORS.primary)
    .setTimestamp()
    .setFooter({ text: `Requested by ${requesterLabel}` });

  const artworkUrl = resolveArtwork(track);
  if (artworkUrl) {
    embed.setThumbnail(artworkUrl);
  }

  return embed;
}

function buildNowPlayingEmbed(player, track) {
  if (!track) {
    return new EmbedBuilder()
      .setTitle('Nothing playing')
      .setDescription('Queue is empty.')
      .setColor(BRAND_COLORS.secondary);
  }

  const duration = track.info.duration ?? track.info.length ?? 0;
  const position = player?.position ?? 0;
  const live = isStreamTrack(track);
  const onAir = track.radioStation?.nowPlaying;
  const timeline = live
    ? `${onAir ? `🎵 **${escapeMarkdown(onAir)}**
` : ''}🔴 Live`
    : `${buildProgressBar(position, duration, 18)}
${formatDuration(position)} / ${formatDuration(duration)}`;

  const autoplayOn = player?.guildId && isAutoplayEnabled(player.guildId);
  const title = formatNowPlayingTitle(track, autoplayOn);
  const trackTitle = formatTrackTitle(track);
  const trackAuthor = formatTrackAuthor(track);
  const source = formatTrackSource(track);

  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(`${formatTrackLink(track, trackTitle)}
${timeline}`)
    .setColor(player?.paused ? BRAND_COLORS.secondary : BRAND_COLORS.primary)
    .addFields(
      { name: LABELS.ARTIST, value: trackAuthor, inline: true },
      { name: LABELS.DURATION, value: formatTrackDuration(track), inline: true },
      { name: LABELS.VOLUME, value: formatVolume(player?.volume), inline: true },
      { name: LABELS.LOOP, value: formatLoopMode(player?.repeatMode), inline: true },
      {
        name: LABELS.SOURCE,
        value: source,
        inline: true,
      },
      {
        name: LABELS.CHANNEL,
        value: player?.voiceChannelId ? `<#${player.voiceChannelId}>` : 'Not connected',
        inline: true,
      },
    )
    .setFooter({ text: formatRequester(track) })
    .setTimestamp();

  const upNext = autoplayOn ? formatUpNext(player, track) : null;
  if (upNext) {
    embed.addFields({ name: LABELS.UP_NEXT, value: upNext, inline: false });
  }

  const artworkUrl = resolveArtwork(track);
  if (artworkUrl) {
    embed.setThumbnail(artworkUrl);
  }

  return embed;
}

function formatNowPlayingTitle(track, autoplayOn) {
  if (track.radioStation) return 'Now Playing · Radio';
  if (isStreamTrack(track)) return 'Now Playing · Live';
  return autoplayOn ? 'Now Playing · Autoplay' : 'Now Playing';
}

// Streams report a huge or missing length, so they read as Live instead of a timestamp.
function formatTrackDuration(track) {
  if (isStreamTrack(track)) return 'Live';
  return formatDuration(track.info.duration ?? track.info.length ?? 0);
}

function formatRequester(track) {
  if (track.isAutoplay) return 'Picked by autoplay';
  return track.requester
    ? `Requested by ${track.requester.username ?? track.requester.tag ?? track.requester.id}`
    : 'Requested by Unknown';
}

// What autoplay will play once the queue runs out. Only shown when nothing else is queued.
function formatUpNext(player, track) {
  if (player.queue?.tracks?.length || isStreamTrack(track)) return null;
  const next = getAutoplayNext(player.guildId);
  if (!next) return '*Picking a track…*';
  let label = formatTrackLabel({ info: next });
  if (label.length > UP_NEXT_MAX_LENGTH) label = `${label.slice(0, UP_NEXT_MAX_LENGTH - 1)}…`;
  return next.uri ? `[${label.replace(/[[\]]/g, '')}](${next.uri})` : label;
}

function formatLoopMode(mode) {
  if (!mode || mode === 'off') return 'Off';
  if (mode === 'track') return 'Track';
  if (mode === 'queue') return 'Queue';
  return mode;
}

function formatVolume(volume) {
  if (!Number.isFinite(volume)) return '100%';
  return `${volume}%`;
}

function formatTrackSource(track) {
  if (isLocalUploadTrack(track)) return 'Upload';
  if (track?.radioStation) return 'Radio';
  return formatSourceLabel(normalizeSourceName(track?.info));
}

function resolveArtwork(track) {
  if (track?.info?.uploadArtwork) return uploadArtworkUrl(track.info.uploadArtwork, { publicUrl: true });
  if (track?.info?.artworkUrl) return track.info.artworkUrl;
  const identifier = track?.info?.identifier;
  if (
    identifier &&
    (track.info.sourceName === 'youtube' ||
      (track.info.uri && /youtu(\.be|be\.com)/i.test(track.info.uri)))
  ) {
    return `https://img.youtube.com/vi/${identifier}/hqdefault.jpg`;
  }
  return null;
}

module.exports = {
  buildTrackEmbed,
  buildNowPlayingEmbed,
  buildPlaylistEmbed,
  formatTitleLink,
  resolveArtwork,
};
