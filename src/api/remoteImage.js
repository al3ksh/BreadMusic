// @ts-check
const sharp = require('sharp');

const IMAGE_CONTENT_TYPE = /^image\/(jpeg|png|webp|gif|avif)(;|$)/i;

const CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';
// Rows show covers at up to 56 px, which is 168 on a phone screen.
const THUMBNAIL_SIDE = 168;
const THUMBNAIL_CACHE_BYTES = 8 * 1024 * 1024;

/** Small covers for lists, remembered so that the same playlist costs one download, not one per listener. */
function createThumbnails({ maxBytes = THUMBNAIL_CACHE_BYTES } = {}) {
  /** @type {Map<string, Buffer>} */
  const kept = new Map();
  let bytes = 0;

  const answer = (res, picture) => {
    res.setHeader('Cache-Control', CACHE_CONTROL);
    res.setHeader('Content-Type', 'image/webp');
    res.send(picture);
  };

  return {
    /** Answers from memory. Returns false when the cover is not there. */
    send(res, url) {
      const picture = kept.get(url.href);
      if (!picture) return false;
      kept.delete(url.href);
      kept.set(url.href, picture);
      answer(res, picture);
      return true;
    },
    async make(res, url, original) {
      // "outside" keeps the shape, so a cover is cropped by the page exactly like the full one.
      const picture = await sharp(original, { limitInputPixels: 25_000_000 })
        .resize(THUMBNAIL_SIDE, THUMBNAIL_SIDE, { fit: 'outside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      bytes += picture.length - (kept.get(url.href)?.length ?? 0);
      kept.set(url.href, picture);
      for (const [key, old] of kept) {
        if (bytes <= maxBytes) break;
        kept.delete(key);
        bytes -= old.length;
      }
      answer(res, picture);
    },
  };
}

/**
 * Fetches a picture and serves it from our own origin. The caller checks that the host is a trusted one.
 * @param {any} res
 * @param {string | URL} url
 * @param {{ maxBytes: number, label: string, thumbnails?: ReturnType<typeof createThumbnails> | null }} options
 */
async function sendRemoteImage(res, url, { maxBytes, label, thumbnails = null }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const name = label[0].toUpperCase() + label.slice(1);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'error',
      headers: { 'User-Agent': 'Bread Discord Activity' },
    });
    const contentType = response.headers.get('content-type') || '';
    const contentLength = Number(response.headers.get('content-length') || 0);

    // Raster formats only: an SVG served from our own origin could carry script.
    if (!response.ok || !IMAGE_CONTENT_TYPE.test(contentType)) {
      return res.status(404).json({ error: `${name} unavailable` });
    }
    if (contentLength > maxBytes) {
      return res.status(413).json({ error: `${name} is too large` });
    }

    const payload = Buffer.from(await response.arrayBuffer());
    if (payload.length > maxBytes) {
      return res.status(413).json({ error: `${name} is too large` });
    }

    if (thumbnails) return await thumbnails.make(res, url, payload);
    res.setHeader('Cache-Control', CACHE_CONTROL);
    res.setHeader('Content-Type', contentType);
    return res.send(payload);
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.warn(`Activity ${label} proxy failed:`, error.message);
    }
    return res.status(502).json({ error: `Could not load ${label}` });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { createThumbnails, sendRemoteImage };
