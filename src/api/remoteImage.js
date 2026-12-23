// @ts-check
const IMAGE_CONTENT_TYPE = /^image\/(jpeg|png|webp|gif|avif)(;|$)/i;

/** Fetches a picture and serves it from our own origin. The caller checks that the host is a trusted one. */
async function sendRemoteImage(res, url, { maxBytes, label }) {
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

    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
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

module.exports = { sendRemoteImage };
