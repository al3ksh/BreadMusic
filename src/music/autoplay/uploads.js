// @ts-check
const { cleanTitle, logAutoplay, normalizeComparable, normalizeTrack, isStreamTrack } = require('./normalize');
const { searchTracks } = require('./sources');
const { isUnknownTrackAuthor } = require('../trackLabels');
const { primaryArtistName } = require('../../utils/trackTitles');

const LENGTH_TOLERANCE_MS = 4000;
const RESULTS_PER_QUERY = 6;
// "Local upload" is what the bot itself writes when a file names no artist.
const PLACEHOLDER_AUTHOR = /^(local upload|various artists?)$/i;
const FILE_EXTENSION = /\.[a-z0-9]{2,4}$/i;
// Another version of the song can last just as long, so the file has to say it is one.
const VERSION_WORDS = ['remix', 'live', 'cover', 'karaoke', 'instrumental', 'nightcore', 'slowed', 'sped', 'acoustic', 'demo'];

function words(value) {
  return normalizeComparable(value).split(' ').filter(Boolean);
}

function cleanFileName(value) {
  return String(value || '')
    .replace(FILE_EXTENSION, '')
    .replace(/_+/g, ' ')
    .replace(/^\s*\d{1,3}\s*[.)-]\s*/, '')
    .trim();
}

function describeUpload(track) {
  const info = track?.info ?? {};
  const author = isUnknownTrackAuthor(info.author) || PLACEHOLDER_AUTHOR.test(String(info.author || '').trim())
    ? ''
    : String(info.author).trim();
  // A file without a title tag carries its own name, or Lavalink's placeholder.
  const title = /^unknown( title)?$/i.test(String(info.title || '').trim()) ? '' : cleanFileName(info.title);
  return { author, title, fileName: cleanFileName(track?.localUpload?.fileName) };
}

function uploadQueries({ author, title, fileName }) {
  const queries = [];
  for (const text of [title && `${author} ${title}`, fileName]) {
    const query = cleanTitle(text || '');
    if (words(query).length >= 2 && !queries.some((entry) => normalizeComparable(entry) === normalizeComparable(query))) queries.push(query);
  }
  return queries;
}

// Tags on files are often junk, so they are only a hint. A search result counts when the file names
// both its title and its artist and the two last equally long.
function matchesUpload(track, candidate, described = describeUpload(track)) {
  const found = normalizeTrack(candidate);
  if (!found || isStreamTrack(candidate)) return false;

  const length = Number(track?.info?.duration ?? track?.info?.length) || 0;
  if (!length || Math.abs(found.duration - length) > LENGTH_TOLERANCE_MS) return false;

  const said = new Set(words(`${described.author} ${described.title} ${described.fileName}`));
  const named = (list) => list.length > 0 && list.every((word) => said.has(word));
  // Files often name only the first of several artists.
  const artist = [words(found.artist), words(primaryArtistName(found.author))].find(named);
  if (!artist) return false;
  const title = words(found.cleanTitle.replace(/[[(][^\])]*[\])]/g, ' ')).filter((word) => !artist.includes(word));
  // A song named after its artist leaves no words of its own.
  if (title.length ? !named(title) : !words(described.title || described.fileName).length) return false;

  const version = new Set(words(found.title));
  return VERSION_WORDS.every((word) => version.has(word) === said.has(word));
}

// The song an uploaded file holds, as a track autoplay can continue from, or null.
async function recognizeUpload(node, track, requester = null) {
  const described = describeUpload(track);
  for (const query of uploadQueries(described)) {
    const results = await searchTracks(node, query, { requester, limit: RESULTS_PER_QUERY });
    const match = results.find((candidate) => matchesUpload(track, candidate, described));
    if (match) {
      logAutoplay('debug', `Uploaded file recognized as "${match.info.title}" by ${match.info.author || 'unknown'}`);
      return match;
    }
  }
  return null;
}

module.exports = { recognizeUpload, matchesUpload, uploadQueries, describeUpload };
