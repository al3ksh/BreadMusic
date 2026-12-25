// @ts-check
const net = require('node:net');
const sharp = require('sharp');

// Cover art for the /stats images, fetched once and kept small as data URIs.
const FETCH_TIMEOUT_MS = 2500;
const MAX_BYTES = 2 * 1024 * 1024;
const CACHE_LIMIT = 200;
const COVER_SIZE = 256;
const cache = new Map();

function isSafeArtworkUrl(value) {
  let url;
  try {
    url = new URL(String(value || ''));
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
  return net.isIP(host) === 0;
}

function remember(url, value) {
  cache.set(url, value);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return value;
}

async function fetchArtwork(url, { fetchImpl = fetch } = {}) {
  if (!isSafeArtworkUrl(url)) return null;
  if (cache.has(url)) return cache.get(url);
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: 'error' });
    if (!response.ok) return remember(url, null);
    if (Number(response.headers.get('content-length')) > MAX_BYTES) return remember(url, null);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_BYTES) return remember(url, null);
    const jpeg = await sharp(buffer).resize(COVER_SIZE, COVER_SIZE, { fit: 'cover' }).flatten({ background: '#1a1626' }).jpeg({ quality: 86 }).toBuffer();
    return remember(url, `data:image/jpeg;base64,${jpeg.toString('base64')}`);
  } catch {
    // Timeouts are not cached so a slow CDN gets another chance next time.
    return null;
  }
}

async function attachArtwork(tracks, options) {
  const art = await Promise.all(tracks.map((track) => fetchArtwork(track.artwork, options)));
  return tracks.map((track, index) => ({ ...track, art: art[index] }));
}

/**
 * A cover turned into a small wash of its own colours, to stretch over a whole card. Shrinking it first does
 * most of the blurring, so it costs next to nothing.
 * @param {string | null | undefined} art a data URI
 * @returns {Promise<string | null>}
 */
async function ambientOf(art) {
  const data = String(art ?? '').split(';base64,')[1];
  if (!data) return null;
  try {
    const few = await sharp(Buffer.from(data, 'base64')).resize(24, 14, { fit: 'cover' }).removeAlpha().toColourspace('srgb').png().toBuffer();
    const { channels } = await sharp(few).stats();
    const light = channels.reduce((sum, { mean }) => sum + mean, 0) / channels.length;
    // A white cover is turned down and a black one up, so the words on top are always as easy to read.
    const brightness = Math.min(1.8, Math.max(0.45, 105 / Math.max(1, light)));
    const wash = await sharp(few).resize(300, 175, { kernel: 'cubic', fit: 'fill' }).blur(14).modulate({ brightness, saturation: 1.35 }).jpeg({ quality: 82 }).toBuffer();
    return `data:image/jpeg;base64,${wash.toString('base64')}`;
  } catch {
    return null;
  }
}

module.exports = { ambientOf, attachArtwork, fetchArtwork, isSafeArtworkUrl };
