// @ts-check
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { formatDuration } = require('../utils/time');
const { BRAND_COLORS } = require('../theme');
const { isStreamTrack } = require('./autoplay/normalize');
const { resolveArtwork } = require('./embeds');
const { formatTrackAuthor, formatTrackLink, formatTrackTitle } = require('./trackLabels');

const PAGE_SIZE = 10;
const QUEUE_BUTTON_PREFIX = 'queue';
const TITLE_MAX_LENGTH = 80;
const AUTHOR_MAX_LENGTH = 50;
const LINK_MAX_LENGTH = 180;

const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);
const lengthOf = (track) => Number(track.info.duration ?? track.info.length) || 0;
// Ten rows share one 4096 character description, so a very long address stays a plain title.
function titleLink(track) {
  const title = clip(formatTrackTitle(track), TITLE_MAX_LENGTH);
  return (track.info.uri?.length ?? 0) > LINK_MAX_LENGTH ? title : formatTrackLink(track, title);
}
const authorOf = (track) => clip(formatTrackAuthor(track), AUTHOR_MAX_LENGTH);

function buildQueueEmbed(player, page = 0, pageSize = PAGE_SIZE) {
  const tracks = player.queue.tracks ?? [];
  const current = player.queue.current;
  const totalPages = Math.max(1, Math.ceil(Math.max(1, tracks.length) / pageSize));
  const clampedPage = Math.min(Math.max(page, 0), totalPages - 1);
  const startIndex = clampedPage * pageSize;

  const currentLive = Boolean(current) && isStreamTrack(current);
  const currentLeft = current && !currentLive ? Math.max(0, lengthOf(current) - (player.position ?? 0)) : 0;

  // A live stream never ends on its own, so nothing behind one has a start time.
  let startsIn = currentLive ? null : currentLeft;
  let total = currentLeft;
  const rows = tracks.map((track, index) => {
    const live = isStreamTrack(track);
    const details = [authorOf(track), live ? '🔴 Live' : formatDuration(lengthOf(track))];
    if (startsIn !== null && startsIn > 0) details.push(`in ${formatDuration(startsIn)}`);
    if (live) startsIn = null;
    else {
      total += lengthOf(track);
      if (startsIn !== null) startsIn += lengthOf(track);
    }
    return `\`${index + 1}.\` ${titleLink(track)}\n-# ${details.join(' · ')}`;
  });

  const nowPlaying = current
    ? `${titleLink(current)}\n-# ${authorOf(current)} · ${currentLive ? '🔴 Live' : `${formatDuration(currentLeft)} left`}`
    : 'Nothing is playing.';
  const upNext = rows.length
    ? rows.slice(startIndex, startIndex + pageSize).join('\n')
    : 'Nothing queued yet. Add something with `/play`.';

  const footer = [`Page ${clampedPage + 1}/${totalPages}`, `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'} queued`];
  if (total > 0) footer.push(`${formatDuration(total)} left`);

  const embed = new EmbedBuilder()
    .setTitle('Queue')
    .setColor(BRAND_COLORS.secondary)
    .setDescription(`**Now playing**\n${nowPlaying}\n\n**Up next**\n${upNext}`)
    .setFooter({ text: footer.join(' · ') });

  const artworkUrl = current ? resolveArtwork(current) : null;
  if (artworkUrl) embed.setThumbnail(artworkUrl);

  return {
    embed,
    page: clampedPage,
    totalPages,
  };
}

function buildQueueComponents(guildId, page, totalPages, userId) {
  const prevDisabled = page <= 0;
  const nextDisabled = page >= totalPages - 1;

  return [
    new ActionRowBuilder().addComponents(
        new ButtonBuilder()
        .setCustomId(`${QUEUE_BUTTON_PREFIX}:prev:${guildId}:${page}:${userId}`)
        .setLabel('Previous')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(prevDisabled),
      new ButtonBuilder()
        .setCustomId(`${QUEUE_BUTTON_PREFIX}:next:${guildId}:${page}:${userId}`)
        .setLabel('Next')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(nextDisabled),
    ),
  ];
}

module.exports = {
  buildQueueEmbed,
  buildQueueComponents,
  PAGE_SIZE,
  QUEUE_BUTTON_PREFIX,
};
