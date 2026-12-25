// @ts-check
const express = require('express');
const { createThumbnails, sendRemoteImage } = require('../api/remoteImage');
const { getRequestUser, resolveRequestAuth } = require('../api/requestAuth');
const { createFixedWindowRateLimiter } = require('../utils/rateLimit');

const DEBUG_FAILURE_KINDS = new Set(['discord', 'lavalink', 'voice', 'auth', 'access', 'generic']);

function createActivityRouter({
  discordApi,
  artworkMaxBytes,
  artworkRateLimit,
  tokenRateLimit,
  isAllowedArtworkHost,
  giftedBreads,
  shop,
  requireAuth,
  requireTrustedOrigin,
  resolveAuth = resolveRequestAuth,
}) {
  const router = express.Router();
  const thumbnails = createThumbnails();
  const buyLimit = createFixedWindowRateLimiter({ windowMs: 60_000, max: 10 });

  /** What the game's shelf needs to sell a bread: today's prices and what the player can pay. */
  const shopFor = (userId) => ({ balance: shop.balance(userId), prices: shop.prices() });

  router.get('/api/activity/config', (_req, res) => {
    const debugFailure = String(process.env.ACTIVITY_DEBUG_FAILURE || '').trim();
    res.json({
      enabled: process.env.ACTIVITY_ENABLED !== 'false',
      clientId: process.env.DISCORD_CLIENT_ID || null,
      debugFailure: DEBUG_FAILURE_KINDS.has(debugFailure) ? debugFailure : null,
    });
  });

  // Breads for the Activity runner that are handed out or bought rather than won, and what the rest cost.
  router.get('/api/activity/breads', async (req, res) => {
    const auth = await resolveAuth(req);
    if (auth.error) return res.status(401).json({ error: auth.error });
    const userId = String(auth.activityUser?.id ?? auth.sessionUser?.id ?? '');
    let breads;
    try {
      breads = await giftedBreads(userId);
    } catch {
      // No answer beats a short one: the client keeps the breads it already has.
      return res.status(503).json({ error: 'Could not look up breads' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ breads: [...breads, ...shop.owned(userId)], shop: shopFor(userId) });
  });

  router.post('/api/activity/breads/buy', requireAuth, requireTrustedOrigin, (req, res) => {
    const userId = String(getRequestUser(req).id);
    const limit = buyLimit.check(userId);
    if (!limit.allowed) {
      res.setHeader('Retry-After', Math.ceil(limit.retryAfterMs / 1000));
      return res.status(429).json({ error: 'Too many requests. Slow down a little.' });
    }
    const { bread, price } = req.body ?? {};
    if (typeof bread !== 'string' || !Number.isFinite(price)) return res.status(400).json({ error: 'Invalid purchase' });
    const result = shop.buy(userId, bread, { expected: price });
    // Already owned is what the player wanted, so a repeated press is no error.
    if (!result.ok && result.reason !== 'owned') {
      const status = { unknown: 404, funds: 402 }[result.reason] ?? 409;
      return res.status(status).json({ error: result.reason, shop: shopFor(userId) });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ bread, shop: shopFor(userId) });
  });

  router.get('/api/activity/artwork', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    let artworkUrl;

    try {
      artworkUrl = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Invalid artwork URL' });
    }

    if (artworkUrl.protocol !== 'https:' || !isAllowedArtworkHost(artworkUrl.hostname)) {
      return res.status(403).json({ error: 'Artwork host is not allowed' });
    }

    const small = req.query.size === 'small';
    if (small && thumbnails.send(res, artworkUrl)) return undefined;

    const artworkLimit = artworkRateLimit.check(req.ip || req.socket.remoteAddress);
    if (!artworkLimit.allowed) {
      res.setHeader('Retry-After', Math.ceil(artworkLimit.retryAfterMs / 1000));
      return res.status(429).json({ error: 'Too many artwork requests' });
    }
    return sendRemoteImage(res, artworkUrl, { maxBytes: artworkMaxBytes, label: 'artwork', thumbnails: small ? thumbnails : null });
  });

  router.post('/api/activity/token', async (req, res) => {
    if (process.env.ACTIVITY_ENABLED === 'false') {
      return res.status(404).json({ error: 'Activity is disabled' });
    }

    const tokenLimit = tokenRateLimit.check(req.ip || req.socket.remoteAddress);
    if (!tokenLimit.allowed) {
      res.setHeader('Retry-After', Math.ceil(tokenLimit.retryAfterMs / 1000));
      return res.status(429).json({ error: 'Too many authorization attempts' });
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code || code.length > 512) {
      return res.status(400).json({ error: 'Activity authorization code is required' });
    }

    try {
      const tokenRes = await fetch(`${discordApi}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.DISCORD_CLIENT_ID,
          client_secret: process.env.DISCORD_CLIENT_SECRET,
          grant_type: 'authorization_code',
          code,
        }),
      });
      /** @type {any} */
      const payload = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !payload.access_token) {
        return res.status(401).json({ error: 'Activity authorization failed' });
      }

      return res.json({
        access_token: payload.access_token,
        expires_in: payload.expires_in || 604800,
      });
    } catch (error) {
      console.error('Activity token exchange failed:', error.message);
      return res.status(502).json({ error: 'Could not reach Discord authorization service' });
    }
  });

  return router;
}

module.exports = { createActivityRouter };
