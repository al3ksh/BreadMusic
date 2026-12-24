// @ts-check
const { escapeMarkdown } = require('discord.js');
const { card, row, text, withPicture } = require('../cards');
const { formatDuration } = require('../utils/time');
const { isStreamTrack } = require('./autoplay/normalize');
const { formatTrackAuthor, formatTrackLink, formatTrackTitle, isLocalUploadTrack } = require('./trackLabels');
const { uploadArtworkUrl } = require('./uploadArtworkUrls');

const PLAYLIST_NAME_MAX_LENGTH = 200;
const AUTHOR_MAX_LENGTH = 120;
const TITLE_MAX_LENGTH = 80;
const TITLE_LINK_MAX_LENGTH = 180;
const PLAYLIST_LINK_MAX_LENGTH = 1000;

const isWebUrl = (value) => typeof value === 'string' && /^https?:\/\/\S+$/i.test(value);
const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);
// Square brackets would end a masked link early, so they become round ones.
const escapeLabel = (value, max) => escapeMarkdown(clip(value, max)).replace(/\[/g, '(').replace(/\]/g, ')');
const lengthOf = (track) => Number(track.info?.duration ?? track.info?.length) || 0;

// A track title that is safe inside a card: escaped, clipped and linked when the address allows it.
function formatTitleLink(track, { max = TITLE_MAX_LENGTH, link = TITLE_LINK_MAX_LENGTH } = {}) {
  const label = escapeLabel(formatTrackTitle(track), max);
  const uri = track?.info?.uri;
  if (!isWebUrl(uri) || uri.length > link) return label;
  return formatTrackLink(track, label);
}

function formatAuthor(track, max = AUTHOR_MAX_LENGTH) {
  return isLocalUploadTrack(track) ? 'Uploaded file' : escapeMarkdown(clip(formatTrackAuthor(track), max));
}

// Null when a live or unknown length would make the sum wrong.
function totalDuration(tracks) {
  let total = 0;
  for (const track of tracks) {
    if (isStreamTrack(track) || !(lengthOf(track) > 0)) return null;
    total += lengthOf(track);
  }
  return total;
}

/** Where a track waits, and in how long it starts when that can be known. Null while it plays. */
function placeInLine(player, track) {
  const { current, tracks = [] } = player?.queue ?? {};
  const index = tracks.indexOf(track);
  if (index === -1) return null;
  const ahead = totalDuration([...(current ? [current] : []), ...tracks.slice(0, index)]);
  return { number: index + 1, startsIn: ahead === null ? null : Math.max(0, ahead - (current ? player.position ?? 0 : 0)) };
}

function describePlace(place, { first = false } = {}) {
  if (!place) return null;
  const time = place.startsIn ? formatDuration(place.startsIn) : null;
  if (first) return time && `The first one plays in ${time}`;
  const line = place.number === 1 ? 'Next in line' : `Number ${place.number} in line`;
  return time ? `${line}, plays in ${time}` : line;
}

/**
 * The answer to a track somebody added.
 * @param {any} player
 * @param {any} track
 * @param {{ next?: boolean, buttons?: any[] }} [options]
 */
function buildTrackCard(player, track, { next = false, buttons = [] } = {}) {
  const place = placeInLine(player, track);
  const label = !place ? '💿 Playing now' : next ? '⏭️ Playing next' : '➕ Added to the queue';
  const length = isStreamTrack(track) ? 'Live' : formatDuration(lengthOf(track));
  const line = describePlace(place);
  return card([
    withPicture([
      `-# ${label}`,
      `### ${formatTitleLink(track)}`,
      `${formatAuthor(track)} · ${length}`,
      ...(line ? [`-# ${line}`] : []),
    ].join('\n'), resolveArtwork(track)),
    buttons.length > 0 && row(...buttons),
  ]);
}

/**
 * @param {any} player
 * @param {any[]} tracks
 * @param {{ title?: string, name?: string, url?: string, artworkUrl?: string, skipped?: number, limit?: number }} [details]
 */
function buildPlaylistCard(player, tracks, { title = 'Playlist added to the queue', name, url, artworkUrl, skipped = 0, limit } = {}) {
  const label = escapeLabel(name || 'Playlist', PLAYLIST_NAME_MAX_LENGTH);
  const linked = isWebUrl(url) && url.length <= PLAYLIST_LINK_MAX_LENGTH;
  const total = totalDuration(tracks);
  const line = describePlace(placeInLine(player, tracks[0]), { first: true });
  return card([
    withPicture([
      `-# ➕ ${title}`,
      `### ${linked ? `[${label}](${url})` : label}`,
      `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}${total ? ` · ${formatDuration(total)}` : ''}`,
      ...(line ? [`-# ${line}`] : []),
    ].join('\n'), isWebUrl(artworkUrl) ? artworkUrl : resolveArtwork(tracks[0])),
    skipped > 0 && text(`-# ${skipped} more left out: the limit is ${limit} waiting tracks per person.`),
  ]);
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

module.exports = { buildTrackCard, buildPlaylistCard, formatAuthor, formatTitleLink, resolveArtwork };
