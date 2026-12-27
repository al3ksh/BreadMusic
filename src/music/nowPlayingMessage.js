// @ts-check
const { escapeMarkdown } = require('discord.js');
const { card, divider, text, withPicture } = require('../cards');
const { formatDuration } = require('../utils/time');
const { isAutoplayEnabled, getAutoplayNext } = require('./autoplay');
const { isStreamTrack } = require('./autoplay/normalize');
const { progressBar } = require('./progressBar');
const { getSleepTime } = require('./sleepTimer');
const { formatAuthor, formatTitleLink, resolveArtwork } = require('./trackCards');
const { BRAND_COLORS } = require('../theme');

const TITLE_MAX_LENGTH = 100;
const UP_NEXT_MAX_LENGTH = 60;
const LINE_MAX_LENGTH = 120;

const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

function timeline(player, track) {
  if (isStreamTrack(track)) {
    const onAir = track.radioStation?.nowPlaying;
    const live = player.paused ? 'Paused' : '⏺️ Live';
    return onAir ? `♪ ${escapeMarkdown(clip(onAir, LINE_MAX_LENGTH))}\n${live}` : live;
  }
  const duration = Number(track.info.duration ?? track.info.length) || 0;
  const position = Math.min(player.position ?? 0, duration || Infinity);
  if (!duration) return formatDuration(position);
  const clock = `${formatDuration(position)} / ${formatDuration(duration)}`;
  return `${progressBar(position, duration)}\n${clock}${player.paused ? ' · paused' : ''}`;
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
  const sleepAt = getSleepTime(player.guildId);
  if (sleepAt) parts.push(`Stops <t:${Math.round(sleepAt / 1000)}:R>`);
  return parts.filter(Boolean).join(' · ');
}

function named(track) {
  return `${formatTitleLink(track, { max: UP_NEXT_MAX_LENGTH })} · ${formatAuthor(track, UP_NEXT_MAX_LENGTH)}`;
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
 * @param {any} track The one playing. With none there is buildMusicOverCard.
 * @param {any[]} [rows] Button rows, shown inside the card.
 */
function buildNowPlayingMessage(player, track, rows = []) {
  const extra = details(player, track);
  const next = upNext(player, track);
  return card([
    withPicture([
      // The record spins while the music does.
      `### ${player.paused ? '📀' : '💿'} ${formatTitleLink(track, { max: TITLE_MAX_LENGTH })}`,
      formatAuthor(track, LINE_MAX_LENGTH),
      ...(extra ? [`-# ${extra}`] : []),
    ].join('\n'), resolveArtwork(track)),
    text(timeline(player, track)),
    next && text(`-# ${next}`),
    ...(rows.length ? [divider(), ...rows] : []),
  ], player.paused ? BRAND_COLORS.secondary : BRAND_COLORS.primary);
}

module.exports = { buildNowPlayingMessage };
