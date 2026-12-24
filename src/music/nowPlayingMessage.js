// @ts-check
const { ComponentType, MessageFlags, escapeMarkdown } = require('discord.js');
const { formatDuration, buildProgressBar } = require('../utils/time');
const { isAutoplayEnabled, getAutoplayNext } = require('./autoplay');
const { isStreamTrack } = require('./autoplay/normalize');
const { formatTitleLink, resolveArtwork } = require('./embeds');
const { playerEmoji } = require('./playerEmojis');
const { playbackSpeed } = require('./songClock');
const { formatTrackAuthor, isLocalUploadTrack } = require('./trackLabels');
const { BRAND_COLORS } = require('../theme');

const TITLE_MAX_LENGTH = 100;
const UP_NEXT_MAX_LENGTH = 60;
const LINE_MAX_LENGTH = 120;
// Twelve emojis fill a phone. The knob has three places in each.
const BAR_CELLS = 12;
const KNOB_PLACES = 3;

const text = (content) => ({ type: ComponentType.TextDisplay, content });
const colorOf = (hex) => Number.parseInt(hex.slice(1), 16);
const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

// The bar is drawn from uploaded emojis. Until all of them are there, plain characters stand in.
function progressBar(position, duration) {
  const places = BAR_CELLS * KNOB_PLACES;
  const ratio = Math.max(0, Math.min(1, position / duration)) || 0;
  const knob = Math.min(places - 1, Math.floor(ratio * places));
  const knobCell = Math.floor(knob / KNOB_PLACES);
  const cells = [];
  for (let index = 0; index < BAR_CELLS; index += 1) {
    const side = index === 0 ? 'left' : index === BAR_CELLS - 1 ? 'right' : 'mid';
    const fill = index < knobCell ? 'full' : index > knobCell ? 'empty' : `knob${(knob % KNOB_PLACES) + 1}`;
    const emoji = playerEmoji(`bar_${side}_${fill}`, null);
    if (!emoji) return buildProgressBar(position, duration, 14);
    cells.push(`<:${emoji.name}:${emoji.id}>`);
  }
  return cells.join('');
}

function timeline(player, track) {
  if (isStreamTrack(track)) {
    const onAir = track.radioStation?.nowPlaying;
    const live = player.paused ? 'Paused' : '🔴 Live';
    return onAir ? `♪ ${escapeMarkdown(clip(onAir, LINE_MAX_LENGTH))}\n${live}` : live;
  }
  const duration = Number(track.info.duration ?? track.info.length) || 0;
  const position = Math.min(player.position ?? 0, duration || Infinity);
  if (!duration) return formatDuration(position);
  const clock = `${formatDuration(position)} / ${formatDuration(duration)}`;
  // A clock time reads the same in every Discord language. A relative one arrives translated, in the middle of an English line.
  const endsAt = Math.round((Date.now() + (duration - position) / playbackSpeed(player)) / 1000);
  return `${progressBar(position, duration)}\n${clock} · ${player.paused ? 'paused' : `ends at <t:${endsAt}:t>`}`;
}

function requestedBy(track) {
  if (track.isAutoplay) return 'Picked by autoplay';
  const name = track.requester?.username ?? track.requester?.tag;
  return name ? `Requested by ${escapeMarkdown(String(name))}` : null;
}

// Volume and loop only speak up when someone changed them.
function details(player, track) {
  const parts = [requestedBy(track)];
  if (track.radioStation) parts.push('Radio');
  if (Number.isFinite(player.volume) && player.volume !== 100) parts.push(`Volume ${player.volume}%`);
  if (player.repeatMode === 'track') parts.push('Looping this track');
  if (player.repeatMode === 'queue') parts.push('Looping the queue');
  return parts.filter(Boolean).join(' · ');
}

function named(track) {
  return `${formatTitleLink(track, { max: UP_NEXT_MAX_LENGTH })} · ${escapeMarkdown(clip(formatTrackAuthor(track), UP_NEXT_MAX_LENGTH))}`;
}

function upNext(player, track) {
  const waiting = player.queue?.tracks ?? [];
  if (waiting.length) return `Up next: ${named(waiting[0])}${waiting.length > 1 ? ` · ${waiting.length - 1} more` : ''}`;
  if (isStreamTrack(track) || !player.guildId || !isAutoplayEnabled(player.guildId)) return null;
  const next = getAutoplayNext(player.guildId);
  return next ? `Autoplay next: ${named({ info: next })}` : 'Autoplay is picking the next track…';
}

/**
 * @param {any} player
 * @param {any} track
 * @param {any[]} [rows] Button rows, shown inside the card.
 */
function buildNowPlayingMessage(player, track, rows = []) {
  const components = [];
  if (!track) {
    components.push(text('### Nothing playing\nThe queue is empty.'));
  } else {
    const author = isLocalUploadTrack(track) ? 'Uploaded file' : escapeMarkdown(clip(formatTrackAuthor(track), LINE_MAX_LENGTH));
    const extra = details(player, track);
    const heading = text([
      `### ${formatTitleLink(track, { max: TITLE_MAX_LENGTH })}`,
      author,
      ...(extra ? [`-# ${extra}`] : []),
    ].join('\n'));
    const cover = resolveArtwork(track);
    components.push(/^https?:\/\//i.test(cover ?? '')
      ? { type: ComponentType.Section, components: [heading], accessory: { type: ComponentType.Thumbnail, media: { url: cover } } }
      : heading);
    components.push(text(timeline(player, track)));
    const next = upNext(player, track);
    if (next) components.push(text(`-# ${next}`));
    if (rows.length) components.push({ type: ComponentType.Separator, divider: true, spacing: 1 }, ...rows);
  }
  return {
    components: [{
      type: ComponentType.Container,
      accent_color: colorOf(!track || player.paused ? BRAND_COLORS.secondary : BRAND_COLORS.primary),
      components,
    }],
    flags: /** @type {const} */ (MessageFlags.IsComponentsV2),
    // Unlike an embed, this text could ping people from a song title.
    allowedMentions: { parse: [] },
  };
}

module.exports = { buildNowPlayingMessage };
