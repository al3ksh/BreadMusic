// @ts-check
const { cleanArtist } = require('../utils/trackTitles');

// "Artist - Title", with the separators uploaders actually use.
const ARTIST_SEPARATOR = /\s+[-–—|]\s+|:\s+/;
const CO_ARTIST_SEPARATOR = /\s*(?:,|&|\+|\bx\b|\bvs\.?|\band\b|\b(?:ft|feat|featuring)\b\.?)\s*/i;

const nameKey = (value) => cleanArtist(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function isLocalUploadTrack(track) {
  const info = track?.info || {};
  return Boolean(
    track?.localUpload ||
      info.localUpload ||
      info.isLocalUpload ||
      info.sourceName === 'localUpload' ||
      (typeof info.uri === 'string' && info.uri.includes('/api/uploads/')),
  );
}

function isUnknownTrackAuthor(author) {
  if (typeof author !== 'string') return true;
  const normalized = author.trim().toLowerCase();
  return !normalized || normalized === 'unknown' || normalized === 'unknown artist';
}

function formatTrackAuthor(track) {
  const author = track?.info?.author;
  if (isUnknownTrackAuthor(author)) return isLocalUploadTrack(track) ? 'Local upload' : 'Unknown';
  return author.replace(/\s+-\s+topic$/i, '');
}

function splitTitle(track) {
  const title = track?.info?.title || track?.localUpload?.fileName || 'Unknown title';
  const match = title.match(ARTIST_SEPARATOR);
  const author = nameKey(track?.info?.author);
  if (!match?.index || !author) return { title, namesArtist: false };
  const head = title.slice(0, match.index);
  const rest = title.slice(match.index + match[0].length).trim();
  if (rest && nameKey(head) === author) return { title: rest, namesArtist: false };
  return { title, namesArtist: head.split(CO_ARTIST_SEPARATOR).some((name) => nameKey(name) === author) };
}

// The title on its own, for places that show the artist next to it. "Daft Punk - One More Time"
// by Daft Punk reads as "One More Time"; a title that credits more people is left whole.
function formatTrackTitle(track) {
  return splitTitle(track).title;
}

// "Artist - Title" on one line, naming the artist once.
function formatTrackLabel(track) {
  const { title, namesArtist } = splitTitle(track);
  return namesArtist || isUnknownTrackAuthor(track?.info?.author) ? title : `${formatTrackAuthor(track)} - ${title}`;
}

// Upload addresses are signed and internal, so they never become links.
function formatTrackLink(track, label) {
  const uri = track?.info?.uri;
  if (!uri || isLocalUploadTrack(track)) return label;
  return `[${label}](${uri})`;
}

module.exports = {
  formatTrackAuthor,
  formatTrackLabel,
  formatTrackLink,
  formatTrackTitle,
  isLocalUploadTrack,
  isUnknownTrackAuthor,
};
