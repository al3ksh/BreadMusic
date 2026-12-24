// @ts-check
const { ButtonBuilder, ButtonStyle } = require('discord.js');
const { card, divider, row, text, withPicture } = require('../cards');
const { formatDuration } = require('../utils/time');
const { BRAND_COLORS } = require('../theme');
const { isStreamTrack } = require('./autoplay/normalize');
const { formatAuthor, formatTitleLink, resolveArtwork } = require('./trackCards');

const PAGE_SIZE = 10;
const QUEUE_BUTTON_PREFIX = 'queue';
const TITLE_MAX_LENGTH = 70;
const AUTHOR_MAX_LENGTH = 40;
const LINK_MAX_LENGTH = 140;

const lengthOf = (track) => Number(track.info.duration ?? track.info.length) || 0;
// Ten rows share one 4000 character card, so names are short and a very long address stays a plain title.
const titleLink = (track) => formatTitleLink(track, { max: TITLE_MAX_LENGTH, link: LINK_MAX_LENGTH });
const authorOf = (track) => formatAuthor(track, AUTHOR_MAX_LENGTH);

/** Two arrows for a list that goes on. Nothing when everything fits on one page. */
function pageArrows(idFor, page, totalPages) {
  if (totalPages <= 1) return null;
  return row(
    new ButtonBuilder().setCustomId(idFor(-1)).setEmoji('⬅️').setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
    new ButtonBuilder().setCustomId(idFor(1)).setEmoji('➡️').setStyle(ButtonStyle.Secondary).setDisabled(page >= totalPages - 1),
  );
}

/**
 * @param {any} player
 * @param {number} [page]
 * @param {{ guildId?: string, userId?: string, pageSize?: number }} [options] Who may turn the pages.
 */
function buildQueueCard(player, page = 0, { guildId = player.guildId, userId, pageSize = PAGE_SIZE } = {}) {
  const tracks = player.queue.tracks ?? [];
  const current = player.queue.current;
  const totalPages = Math.max(1, Math.ceil(Math.max(1, tracks.length) / pageSize));
  const shown = Math.min(Math.max(page, 0), totalPages - 1);
  const startIndex = shown * pageSize;

  const currentLive = Boolean(current) && isStreamTrack(current);
  const currentLeft = current && !currentLive ? Math.max(0, lengthOf(current) - (player.position ?? 0)) : 0;

  // A live stream never ends on its own, so nothing behind one has a start time.
  let startsIn = currentLive ? null : currentLeft;
  let total = currentLeft;
  const rows = tracks.map((track, index) => {
    const live = isStreamTrack(track);
    const details = [authorOf(track), live ? '⏺️ Live' : formatDuration(lengthOf(track))];
    if (startsIn !== null && startsIn > 0) details.push(`in ${formatDuration(startsIn)}`);
    if (live) startsIn = null;
    else {
      total += lengthOf(track);
      if (startsIn !== null) startsIn += lengthOf(track);
    }
    return `\`${index + 1}.\` ${titleLink(track)}\n-# ${details.join(' · ')}`;
  });

  const nowPlaying = current
    ? `-# ${player.paused ? '📀 Paused' : '💿 Playing now'}\n### ${titleLink(current)}\n${authorOf(current)} · ${currentLive ? '⏺️ Live' : `${formatDuration(currentLeft)} left`}`
    : '### Nothing is playing';
  const upNext = rows.length
    ? rows.slice(startIndex, startIndex + pageSize).join('\n')
    : 'Nothing queued yet. Add something with `/play`.';

  const summary = [`${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} waiting`];
  if (total > 0) summary.push(`${formatDuration(total)} left`);
  if (totalPages > 1) summary.push(`page ${shown + 1} of ${totalPages}`);

  return card([
    withPicture(nowPlaying, current ? resolveArtwork(current) : null),
    divider(),
    text(upNext),
    rows.length > 0 && text(`-# 📜 ${summary.join(' · ')}`),
    pageArrows((step) => `${QUEUE_BUTTON_PREFIX}:${step < 0 ? 'prev' : 'next'}:${guildId}:${shown}:${userId}`, shown, totalPages),
  ], BRAND_COLORS.secondary);
}

module.exports = { buildQueueCard, pageArrows, PAGE_SIZE, QUEUE_BUTTON_PREFIX };
