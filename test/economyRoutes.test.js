const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const { createEconomyRouter } = require('../src/routes/economy');

const GUILD = '900000000000000001';
const OWNER = '100000000000000001';
const ADMIN = '100000000000000002';
const MEMBER = '100000000000000003';

async function withRoutes(callback, { getOwnerId = async () => OWNER } = {}) {
  const balances = new Map([[MEMBER, 50]]);
  const people = new Map([OWNER, ADMIN, MEMBER].map((id) => [id, { id, displayName: id, user: { username: id, bot: false } }]));
  const admins = new Set([OWNER, ADMIN]);
  const add = (id, amount) => {
    balances.set(id, Math.max(0, (balances.get(id) || 0) + amount));
    return balances.get(id);
  };
  const app = express();
  app.use(express.json());
  app.use(createEconomyRouter({
    client: { guilds: { cache: new Map([[GUILD, { id: GUILD, members: { cache: people } }]]) } },
    requireAuth: (req, res, next) => (req.get('x-user') ? next() : res.status(401).json({ error: 'Not authenticated' })),
    requireGuildAccess: (req, _res, next) => {
      req.dashboardCapabilities = { canManageConfig: admins.has(req.get('x-user')) };
      next();
    },
    requireGuildAdmin: (req, res, next) => (admins.has(req.get('x-user')) ? next() : res.status(403).json({ error: 'Manage Guild permission required' })),
    requireTrustedOrigin: (_req, _res, next) => next(),
    requireDashboardActionRateLimit: (_req, _res, next) => next(),
    getGuildMembersSnapshot: async () => people,
    getBalance: (id) => balances.get(id) || 0,
    addBalance: add,
    removeBalance: (id, amount) => add(id, -amount),
    getLeaderboard: () => [...balances].map(([userId, balance]) => ({ userId, balance })),
    getRequestUser: (req) => ({ id: req.get('x-user') }),
    getOwnerId,
  }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const call = async (user, route, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/guilds/${GUILD}/economy/${route}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-user': user, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    await callback({ call, balances, admins });
  } finally {
    server.close();
  }
}

const GIFT = { userId: MEMBER, mode: 'add', amount: 1_000_000 };

test('running a server is not enough to hand out BREAD', async () => {
  await withRoutes(async ({ call, balances }) => {
    for (const user of [ADMIN, MEMBER]) {
      assert.equal((await call(user, 'adjust', GIFT)).status, 403);
      assert.equal((await call(user, 'members')).status, 403);
      const board = await call(user, 'leaderboard');
      assert.equal(board.body.canAdjust, false);
      assert.equal(board.body.entries.length, 1);
    }
    assert.equal(balances.get(MEMBER), 50);
  });
});

test('the bot owner can, on a server they run', async () => {
  await withRoutes(async ({ call, balances, admins }) => {
    assert.equal((await call(OWNER, 'leaderboard')).body.canAdjust, true);
    assert.equal((await call(OWNER, 'members')).body.members.length, 3);
    assert.equal((await call(OWNER, 'adjust', GIFT)).body.balance, 1_000_050);
    assert.equal((await call(OWNER, 'adjust', { ...GIFT, mode: 'set', amount: 7 })).body.balance, 7);
    admins.delete(OWNER);
    assert.equal((await call(OWNER, 'adjust', GIFT)).status, 403);
    assert.equal((await call(OWNER, 'leaderboard')).body.canAdjust, false);
    assert.equal(balances.get(MEMBER), 7);
  });
});

test('nobody can while Discord cannot say who the owner is', async (t) => {
  t.mock.method(console, 'error', () => {});
  const down = async () => { throw new Error('Discord is down'); };
  await withRoutes(async ({ call, balances }) => {
    assert.equal((await call(OWNER, 'adjust', GIFT)).status, 503);
    assert.equal((await call(OWNER, 'leaderboard')).body.canAdjust, false);
    assert.equal(balances.get(MEMBER), 50);
  }, { getOwnerId: down });
  await withRoutes(async ({ call }) => {
    assert.equal((await call('', 'adjust', GIFT)).status, 401);
    assert.equal((await call(ADMIN, 'adjust', GIFT)).status, 403);
  }, { getOwnerId: async () => null });
});
