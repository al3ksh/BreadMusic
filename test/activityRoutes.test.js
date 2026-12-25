const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const { createActivityRouter } = require('../src/routes/activity');
const { createGiftedBreads } = require('../src/games/giftedBreads');
const { createShop } = require('../src/games/shop');
const { isAllowedActivityArtworkHost } = require('../src/api/playerSnapshot');
const { createFixedWindowRateLimiter } = require('../src/utils/rateLimit');

const ENV_KEYS = ['ACTIVITY_ENABLED', 'ACTIVITY_DEBUG_FAILURE', 'DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'BETA_TESTER_IDS'];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
function resetEnv() {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.DISCORD_CLIENT_ID = 'activity-client';
  process.env.DISCORD_CLIENT_SECRET = 'activity-secret';
}
test.beforeEach(resetEnv);
test.after(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

async function listen(app) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

// Answers the Activity code exchange like Discord would.
async function fakeDiscord() {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  const exchanges = [];
  app.post('/oauth2/token', (req, res) => {
    exchanges.push(req.body);
    if (req.body.code !== 'good-code') return res.status(400).json({ error: 'invalid_grant' });
    res.json({ access_token: 'activity-access', expires_in: 3600, refresh_token: 'never-sent-to-the-client' });
  });
  return { ...(await listen(app)), exchanges };
}

/** Just enough of an economy for the shop. */
function purse(balances) {
  const getBalance = (id) => balances[id] ?? 0;
  return {
    getBalance,
    hasBalance: (id, amount) => getBalance(id) >= amount,
    removeBalance: (id, amount) => { balances[id] = getBalance(id) - amount; },
  };
}

async function withActivityApp({ discordApi = 'http://127.0.0.1:9', artworkMax = 10, tokenMax = 10, artworkMaxBytes = 1024, getOwnerId, resolveAuth, shop = createShop({ store: new Map(), economy: purse({}) }) } = {}, callback) {
  const app = express();
  app.use(express.json());
  app.use(createActivityRouter({
    discordApi,
    artworkMaxBytes,
    artworkRateLimit: createFixedWindowRateLimiter({ windowMs: 60_000, max: artworkMax }),
    tokenRateLimit: createFixedWindowRateLimiter({ windowMs: 60_000, max: tokenMax }),
    isAllowedArtworkHost: isAllowedActivityArtworkHost,
    giftedBreads: createGiftedBreads(getOwnerId),
    shop,
    requireAuth: async (req, res, next) => {
      const auth = await resolveAuth(req);
      if (auth.error) return res.status(401).json(auth);
      Object.assign(req, auth);
      next();
    },
    requireTrustedOrigin: (req, res, next) => (req.get('x-foreign') ? res.status(403).end() : next()),
    resolveAuth,
  }));
  const { server, url } = await listen(app);
  const request = (pathname, init) => fetch(`${url}${pathname}`, init);
  const exchange = (body) => request('/api/activity/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  try {
    await callback({ request, exchange });
  } finally {
    server.close();
  }
}

// The artwork proxy only fetches https hosts, so upstream calls are answered in-process.
async function withUpstream(handler, callback) {
  const realFetch = globalThis.fetch;
  const upstreamCalls = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1')) return realFetch(input, init);
    upstreamCalls.push({ url, init });
    return handler(url, init);
  };
  try {
    await callback(upstreamCalls);
  } finally {
    globalThis.fetch = realFetch;
  }
}

const artworkPath = (url) => `/api/activity/artwork?url=${encodeURIComponent(url)}`;

test('the activity config reports whether it is on and only known debug failures', async () => {
  await withActivityApp({}, async ({ request }) => {
    assert.deepEqual(await (await request('/api/activity/config')).json(), { enabled: true, clientId: 'activity-client', debugFailure: null });

    process.env.ACTIVITY_ENABLED = 'false';
    process.env.ACTIVITY_DEBUG_FAILURE = ' voice ';
    assert.deepEqual(await (await request('/api/activity/config')).json(), { enabled: false, clientId: 'activity-client', debugFailure: 'voice' });

    process.env.ACTIVITY_DEBUG_FAILURE = '<script>';
    assert.equal((await (await request('/api/activity/config')).json()).debugFailure, null);
  });
});

test('breads are handed to the application owner and to listed beta testers only', async () => {
  let asked = 0;
  const as = (id) => ({ headers: { 'x-user': id } });
  const resolveAuth = async (req) => (req.get('x-user') ? { activityUser: { id: req.get('x-user') } } : { error: 'Not authenticated' });
  await withActivityApp({ resolveAuth, getOwnerId: async () => { asked += 1; return 'owner'; } }, async ({ request }) => {
    const breads = async (id) => (await (await request('/api/activity/breads', as(id))).json()).breads;
    assert.equal((await request('/api/activity/breads')).status, 401);
    assert.deepEqual(await breads('owner'), ['golden', 'beta']);
    assert.deepEqual(await breads('tester'), []);
    process.env.BETA_TESTER_IDS = ' tester, another ,';
    assert.deepEqual(await breads('tester'), ['beta']);
    assert.deepEqual(await breads('someone'), []);
    assert.equal(asked, 1);
  });
  // With Discord not answering there is no list at all, so nobody loses a bread over it.
  let down = true;
  await withActivityApp({ resolveAuth, getOwnerId: async () => { if (down) throw new Error('down'); return 'owner'; } }, async ({ request }) => {
    assert.equal((await request('/api/activity/breads', as('owner'))).status, 503);
    down = false;
    assert.equal((await request('/api/activity/breads', as('owner'))).status, 200);
  });
});

test('a bread is bought once, at the price that was shown, and stays', async () => {
  const resolveAuth = async (req) => (req.get('x-user') ? { activityUser: { id: req.get('x-user') } } : { error: 'Not authenticated' });
  const shop = createShop({ store: new Map(), economy: purse({ ada: 6000 }), now: () => Date.UTC(2026, 11, 22, 12) });
  await withActivityApp({ resolveAuth, shop }, async ({ request }) => {
    const buy = async (body, headers = { 'x-user': 'ada' }) => {
      const response = await request('/api/activity/breads/buy', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json().catch(() => null) };
    };
    const price = shop.priceToday('donut');
    const shelf = await (await request('/api/activity/breads', { headers: { 'x-user': 'ada' } })).json();
    assert.deepEqual(shelf.breads, []);
    assert.equal(shelf.shop.balance, 6000);
    assert.equal(shelf.shop.prices.donut, price);

    assert.equal((await buy({ bread: 'donut', price }, {})).status, 401);
    assert.equal((await buy({ bread: 'donut', price }, { 'x-user': 'ada', 'x-foreign': '1' })).status, 403);
    assert.equal((await buy({ bread: 'donut' })).status, 400);
    assert.equal((await buy({ bread: 'golden', price: 1 })).status, 404);
    assert.deepEqual((await buy({ bread: 'donut', price: price - 1 })).body.error, 'price');
    assert.equal((await buy({ bread: 'king', price: 40_000 })).status, 402);

    const bought = await buy({ bread: 'donut', price });
    assert.equal(bought.status, 200);
    assert.equal(bought.body.shop.balance, 6000 - price);
    // A second press pays nothing.
    assert.equal((await buy({ bread: 'donut', price })).body.shop.balance, 6000 - price);
    assert.deepEqual((await (await request('/api/activity/breads', { headers: { 'x-user': 'ada' } })).json()).breads, ['donut']);
  });
});

test('the code exchange returns only the access token and its lifetime', async () => {
  const discord = await fakeDiscord();
  try {
    await withActivityApp({ discordApi: discord.url }, async ({ exchange }) => {
      const response = await exchange({ code: '  good-code  ' });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { access_token: 'activity-access', expires_in: 3600 });
      assert.deepEqual(discord.exchanges[0], {
        client_id: 'activity-client',
        client_secret: 'activity-secret',
        grant_type: 'authorization_code',
        code: 'good-code',
      });

      const refused = await exchange({ code: 'bad-code' });
      assert.equal(refused.status, 401);
    });
  } finally {
    discord.server.close();
  }
});

test('the code exchange rejects missing or oversized codes before calling Discord', async () => {
  const discord = await fakeDiscord();
  try {
    await withActivityApp({ discordApi: discord.url }, async ({ exchange, request }) => {
      for (const body of [{}, { code: '   ' }, { code: 42 }, { code: 'x'.repeat(513) }]) {
        assert.equal((await exchange(body)).status, 400, JSON.stringify(body).slice(0, 40));
      }
      assert.equal((await request('/api/activity/token', { method: 'POST' })).status, 400, 'no body at all');
      assert.deepEqual(discord.exchanges, []);
    });
  } finally {
    discord.server.close();
  }
});

test('the code exchange is off when the Activity is disabled and rate limited per client', async () => {
  await withActivityApp({ tokenMax: 2 }, async ({ exchange }) => {
    process.env.ACTIVITY_ENABLED = 'false';
    assert.equal((await exchange({ code: 'good-code' })).status, 404);
    process.env.ACTIVITY_ENABLED = 'true';

    assert.equal((await exchange({})).status, 400);
    assert.equal((await exchange({})).status, 400);
    const limited = await exchange({});
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
  });
});

test('an unreachable Discord gives a 502 instead of hanging the Activity', async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    await withActivityApp({ discordApi: 'http://127.0.0.1:9' }, async ({ exchange }) => {
      assert.equal((await exchange({ code: 'good-code' })).status, 502);
    });
  } finally {
    console.error = originalError;
  }
});

test('the artwork proxy only fetches https images from known hosts', async () => {
  await withUpstream(() => new Response('img'), async (upstreamCalls) => {
    await withActivityApp({}, async ({ request }) => {
      assert.equal((await request(artworkPath('not a url'))).status, 400);
      assert.equal((await request('/api/activity/artwork')).status, 400);
      for (const url of [
        'http://i.ytimg.com/vi/x/hq.jpg',
        'https://evil.example/x.jpg',
        'https://i.ytimg.com.evil.example/x.jpg',
        'https://127.0.0.1/x.jpg',
      ]) {
        assert.equal((await request(artworkPath(url))).status, 403, url);
      }
    });
    assert.deepEqual(upstreamCalls, []);
  });
});

test('the artwork proxy serves raster images with a long cache and refuses redirects', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  await withUpstream(() => new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }), async (upstreamCalls) => {
    await withActivityApp({}, async ({ request }) => {
      const response = await request(artworkPath('https://i.ytimg.com/vi/abc/hqdefault.jpg'));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'image/jpeg');
      assert.match(response.headers.get('cache-control'), /max-age=86400/);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), jpeg);
    });
    assert.equal(upstreamCalls[0].init.redirect, 'error');
  });
});

test('the artwork proxy refuses svg, failed and oversized upstream answers', async () => {
  const answers = {
    'https://i.ytimg.com/svg.jpg': () => new Response('<svg onload="alert(1)"/>', { headers: { 'content-type': 'image/svg+xml' } }),
    'https://i.ytimg.com/html.jpg': () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    'https://i.ytimg.com/missing.jpg': () => new Response('nope', { status: 404, headers: { 'content-type': 'image/png' } }),
    'https://i.ytimg.com/declared.jpg': () => new Response('x', { headers: { 'content-type': 'image/png', 'content-length': '5000' } }),
    'https://i.ytimg.com/actual.jpg': () => new Response(Buffer.alloc(2048), { headers: { 'content-type': 'image/png' } }),
    'https://i.ytimg.com/down.jpg': () => { throw new Error('socket hang up'); },
  };
  const expected = { svg: 404, html: 404, missing: 404, declared: 413, actual: 413, down: 502 };
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await withUpstream((url) => answers[url](), async () => {
      await withActivityApp({ artworkMaxBytes: 1024 }, async ({ request }) => {
        for (const [name, status] of Object.entries(expected)) {
          const response = await request(artworkPath(`https://i.ytimg.com/${name}.jpg`));
          assert.equal(response.status, status, name);
          assert.match(response.headers.get('content-type'), /application\/json/, `${name} never echoes the upstream body`);
        }
      });
    });
  } finally {
    console.warn = originalWarn;
  }
});

test('the artwork proxy is rate limited per client', async () => {
  await withUpstream(() => new Response('', { status: 404 }), async () => {
    await withActivityApp({ artworkMax: 2 }, async ({ request }) => {
      const cover = artworkPath('https://i.ytimg.com/vi/a/mqdefault.jpg');
      assert.equal((await request(cover)).status, 404);
      assert.equal((await request(cover)).status, 404);
      const limited = await request(cover);
      assert.equal(limited.status, 429);
      assert.ok(Number(limited.headers.get('retry-after')) > 0);
    });
  });
});

test('rows get a small cover that keeps its shape and is downloaded once', async () => {
  const sharp = require('sharp');
  const original = await sharp({ create: { width: 640, height: 360, channels: 3, background: '#27b079' } }).jpeg().toBuffer();
  await withUpstream(() => new Response(original, { headers: { 'content-type': 'image/jpeg' } }), async (upstreamCalls) => {
    await withActivityApp({ artworkMax: 1, artworkMaxBytes: 1_000_000 }, async ({ request }) => {
      const row = `${artworkPath('https://i.ytimg.com/vi/row/mqdefault.jpg')}&size=small`;
      for (let look = 0; look < 3; look += 1) {
        const response = await request(row);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'image/webp');
        const { width, height } = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
        assert.deepEqual([width, height], [299, 168]);
      }
      assert.equal(upstreamCalls.length, 1);
    });
  });
});
