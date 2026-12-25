// @ts-check
// Lavalink opens any link it is given, from inside our own network. Every link passes here first.
const { CommandError } = require('../utils/commandError');
const { isPublicUrl, publicLookup } = require('../utils/publicAddress');
const { isSupportedUrl } = require('./searchUtils');
const { getUploadPlaybackBaseUrl } = require('./uploadUrls');

const REFUSAL = 'That link cannot be played. Use a public link, or a song name.';

/** The bot's own uploads are the one thing on this network that Lavalink may fetch; their links are signed. */
const isOwnUpload = (url) => url.startsWith(`${getUploadPlaybackBaseUrl()}/api/uploads/`) && !/\.\.|%2e/i.test(url);

/** @param {string} url @param {typeof publicLookup} [lookup] */
async function assertPlayableLink(url, lookup = publicLookup) {
  if (isOwnUpload(url)) return;
  if (!isPublicUrl(url)) throw new CommandError(REFUSAL);
  if (isSupportedUrl(url)) return;
  const { hostname } = new URL(url);
  await new Promise((resolve, reject) => {
    lookup(hostname.replace(/^\[|\]$/g, ''), {}, (error) => (error ? reject(new CommandError(REFUSAL)) : resolve(undefined)));
  });
}

/** The link in a search, also behind a prefix such as `http:` or `link:`. */
function linkIn(query) {
  const text = String(typeof query === 'string' ? query : query?.query ?? '').trim();
  return /^(?:[a-z]+:)?((?:https?|icy):\/\/.*)$/is.exec(text)?.[1] ?? null;
}

/** Puts the check in front of every search, whichever command, button or route it comes from. */
function guardSearches(LavalinkNode, { lookup = publicLookup } = {}) {
  const search = LavalinkNode.prototype.search;
  LavalinkNode.prototype.search = async function guardedSearch(query, ...rest) {
    const link = linkIn(query);
    if (link) await assertPlayableLink(link, lookup);
    return search.call(this, query, ...rest);
  };
}

module.exports = { assertPlayableLink, guardSearches, linkIn };
