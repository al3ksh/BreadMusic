// @ts-check
// Who is making a request: dashboard session or Activity bearer token.
const { createFixedWindowRateLimiter } = require('../utils/rateLimit');

const DISCORD_API = 'https://discord.com/api/v10';
const SCOPES = ['identify', 'guilds'].join(' ');
const activityAuthCache = new Map();
const ACTIVITY_AUTH_CACHE_MAX_ENTRIES = 2_000;
const ACTIVITY_AUTH_LOOKUP_TIMEOUT_MS = 5_000;
const ACTIVITY_AUTH_REJECTED_TTL_MS = 60_000;
const ACTIVITY_AUTH_PAUSE_MS = 60_000;
const ACTIVITY_AUTH_SOURCE_LIMIT = createFixedWindowRateLimiter({ windowMs: 60_000, max: 40 });
// Discord bans an address for ten minutes after 10,000 rejected requests in ten, so all sources together stay far below.
const ACTIVITY_AUTH_TOTAL_LIMIT = createFixedWindowRateLimiter({ windowMs: 60_000, max: 400 });
/** Until when lookups wait, for one source or, under `*`, for everybody. */
const activityLookupPauses = new Map();

function getDashboardRequester(req, client) {
  const user = getRequestUser(req);
  if (user?.id) {
    return {
      id: user.id,
      username: user.username || user.global_name || 'Dashboard user',
      global_name: user.global_name || null,
      avatar: user.avatar || null,
      bot: false,
    };
  }

  return client.user ?? { id: '0', username: 'Bot', bot: true };
}

function getRequestUser(req) {
  return req.activityUser || req.session?.user || null;
}

async function resolveRequestAuth(req, resolveActivityUserImpl = resolveActivityUser) {
  const activityToken = readBearerToken(req);
  if (activityToken) {
    const activityUser = await resolveActivityUserImpl(activityToken, req.ip);
    return activityUser
      ? { activityUser }
      : { error: 'Activity authentication expired' };
  }
  return req.session?.user
    ? { sessionUser: req.session.user }
    : { error: 'Not authenticated' };
}

function readBearerToken(req) {
  const header = req.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function pruneActivityAuthCache(now) {
  if (activityAuthCache.size <= ACTIVITY_AUTH_CACHE_MAX_ENTRIES) return;
  for (const [token, entry] of activityAuthCache) {
    if (entry.expiresAt <= now) activityAuthCache.delete(token);
  }
  while (activityAuthCache.size > ACTIVITY_AUTH_CACHE_MAX_ENTRIES) {
    activityAuthCache.delete(activityAuthCache.keys().next().value);
  }
}

// Every lookup goes to Discord from the bot's own IP, and Discord bans IPs that send too many
// rejected requests. Rejected tokens are remembered, and a flood of them pauses lookups of
// unknown tokens from where it came; people already signed in keep working from the cache.
function rememberRejectedActivityToken(accessToken, source, now) {
  activityAuthCache.set(accessToken, { user: null, expiresAt: now + ACTIVITY_AUTH_REJECTED_TTL_MS });
  pruneActivityAuthCache(now);
  for (const [key, until] of activityLookupPauses) if (until <= now) activityLookupPauses.delete(key);
  if (!ACTIVITY_AUTH_SOURCE_LIMIT.check(source, now).allowed) activityLookupPauses.set(source, now + ACTIVITY_AUTH_PAUSE_MS);
  if (!ACTIVITY_AUTH_TOTAL_LIMIT.check('*', now).allowed) activityLookupPauses.set('*', now + ACTIVITY_AUTH_PAUSE_MS);
}

/** Who a token belongs to, or null. Only tokens handed out for Bread count: any app can ask people to sign in. */
async function resolveActivityUser(accessToken, source = 'unknown') {
  const now = Date.now();
  const cached = activityAuthCache.get(accessToken);
  if (cached && cached.expiresAt > now) return cached.user;
  if (cached) activityAuthCache.delete(accessToken);
  if (Math.max(activityLookupPauses.get(source) ?? 0, activityLookupPauses.get('*') ?? 0) > now) return null;

  try {
    const response = await fetch(`${DISCORD_API}/oauth2/@me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(ACTIVITY_AUTH_LOOKUP_TIMEOUT_MS),
    });
    if (response.status === 401) {
      rememberRejectedActivityToken(accessToken, source, Date.now());
      return null;
    }
    if (!response.ok) return null;

    /** @type {any} */
    const { application, user: profile } = await response.json();
    if (!process.env.DISCORD_CLIENT_ID || application?.id !== process.env.DISCORD_CLIENT_ID) {
      rememberRejectedActivityToken(accessToken, source, Date.now());
      return null;
    }
    if (!profile?.id) return null;

    const user = {
      id: profile.id,
      username: profile.username,
      discriminator: profile.discriminator,
      avatar: profile.avatar,
      global_name: profile.global_name || null,
      accessToken,
    };
    activityAuthCache.set(accessToken, {
      user,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    pruneActivityAuthCache(Date.now());
    return user;
  } catch {
    return null;
  }
}

function getUsableNode(client) {
  const nodes = client.lavalink?.nodeManager?.nodes;
  if (!nodes) return null;
  for (const node of nodes.values()) {
    if (node.connected) return node;
  }
  return nodes.values().next().value ?? null;
}

async function refreshAccessToken(refreshToken) {
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function buildTrustedOrigins(webUrl) {
  const candidates = [
    webUrl,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ];

  const origins = new Set();
  for (const candidate of candidates) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) origins.add(normalized);
  }

  return origins;
}

module.exports = {
  DISCORD_API,
  SCOPES,
  getDashboardRequester,
  getRequestUser,
  resolveRequestAuth,
  resolveActivityUser,
  getUsableNode,
  refreshAccessToken,
  normalizeOrigin,
  buildTrustedOrigins,
};
