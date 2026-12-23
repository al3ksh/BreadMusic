const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const { createEconomyRouter } = require('../src/routes/economy');

const GUILD = '900000000000000001';
const OWNER = '100000000000000001';
const ADMIN = '100000000000000002';
const MEMBER = '100000000000000003';
const ELSEWHERE = '100000000000000004';
const BOT = '100000000000000005';

async function withRoutes(callback, { getOwnerId = async () => OWNER } = {}) {
  const balances = new Map([[MEMBER, 50], [ELSEWHERE, 900]]);
  const person = (id, username, bot = false) => ({ id, username, globalName: null, bot });
  const users = new Map([person(OWNER, 'boss'), person(ADMIN, 'admin'), person(MEMBER, 'ada'), person(ELSEWHERE, 'grace'), person(BOT, 'robot', true)].map((user) => [user.id, user]));
  const here = new Map([OWNER, ADMIN, MEMBER, BOT].map((id) => [id, { id, displayName: `${users.get(id).username} here`, user: users.get(id) }]));
  const there = new Map([[ELSEWHERE, { id: ELSEWHERE, user: users.get(ELSEWHERE) }]]);
  const admins = new Set([OWNER, ADMIN]);
  const richest = () => [...balances].sort((a, b) => b[1] - a[1]);
  const cleared = [];
  const app = express();
  app.use(express.json());
  app.use(createEconomyRouter({
    client: {
      guilds: { cache: new Map([
        [GUILD, { id: GUILD, name: 'Here', members: { cache: here } }],
        ['2', { id: '2', name: 'There', members: { cache: there } }],
      ]) },
      users: { cache: new Map(), fetch: async (id) => users.get(id) || Promise.reject(new Error('Unknown User')) },
    },
    requireAuth: (req, res, next) => (req.get('x-user') ? next() : res.status(401).json({ error: 'Not authenticated' })),
    requireGuildAccess: (req, _res, next) => {
      req.dashboardCapabilities = { canManageConfig: admins.has(req.get('x-user')) };
      next();
    },
    requireGuildAdmin: (req, res, next) => (admins.has(req.get('x-user')) ? next() : res.status(403).json({ error: 'Manage Guild permission required' })),
    requireTrustedOrigin: (_req, _res, next) => next(),
    requireDashboardActionRateLimit: (_req, _res, next) => next(),
    getGuildMembersSnapshot: async () => here,
    getLeaderboard: () => richest().map(([userId, balance]) => ({ userId, balance })),
    getAccounts: () => richest().map(([userId, balance]) => ({ userId, balance, saved: 0, today: userId === MEMBER ? 40 : 0 })),
    setTotal: (userId, total) => {
      balances.set(userId, Math.max(0, total));
      return balances.get(userId);
    },
    getRequestUser: (req) => ({ id: req.get('x-user') }),
    getOwnerId,
    clearPlayerCooldowns: (userId) => cleared.push(userId),
    clearGuildCooldown: (guildId) => cleared.push(`server ${guildId}`),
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
    await callback({ call, balances, admins, cleared });
  } finally {
    server.close();
  }
}

const GIFT = { userId: MEMBER, mode: 'add', amount: 1_000_000 };

test('running a server is not enough to hand out BREAD', async () => {
  await withRoutes(async ({ call, balances }) => {
    for (const user of [ADMIN, MEMBER]) {
      assert.equal((await call(user, 'adjust', GIFT)).status, 403);
      assert.equal((await call(user, 'players')).status, 403);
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

test('the owner finds players from every server', async () => {
  await withRoutes(async ({ call, balances }) => {
    const names = async (query = '') => (await call(OWNER, `players${query}`)).body.players.map((player) => player.username);
    assert.deepEqual(await names(), ['grace', 'ada']);
    assert.deepEqual(await names('?sort=today'), ['ada', 'grace']);
    assert.deepEqual(await names('?search=GRA'), ['grace']);
    assert.deepEqual(await names('?search=ada%20here'), ['ada'], 'by the name they use on this server');
    assert.deepEqual(await names('?search=admin'), ['admin'], 'members without BREAD can be given some');
    assert.deepEqual(await names('?search=robot'), []);
    assert.deepEqual(await names(`?search=${ELSEWHERE}`), ['grace']);
    assert.deepEqual(await names('?search=100000000000000099'), []);
    const [grace] = (await call(OWNER, 'players?search=grace')).body.players;
    assert.deepEqual([grace.balance, grace.servers], [900, ['There']]);
    assert.equal((await call(OWNER, 'adjust', { userId: ELSEWHERE, mode: 'remove', amount: 5000 })).body.balance, 0);
    assert.equal(balances.get(ELSEWHERE), 0);
  });
});

test('an adjustment has to make sense', async () => {
  await withRoutes(async ({ call, balances }) => {
    for (const bad of [{ mode: 'double' }, { amount: -5 }, { amount: 1.5 }, { amount: 1e12 }, { userId: '__proto__' }, { userId: BOT }]) {
      assert.equal((await call(OWNER, 'adjust', { ...GIFT, ...bad })).status, 400, JSON.stringify(bad));
    }
    assert.equal((await call(OWNER, 'adjust', { ...GIFT, userId: '100000000000000099' })).status, 404);
    balances.set('100000000000000099', 70);
    assert.equal((await call(OWNER, 'adjust', { userId: '100000000000000099', mode: 'set', amount: 0 })).body.balance, 0, 'an account left behind can be emptied');
    assert.equal((await call(OWNER, 'players')).body.players.length, 2);
  });
});

test('only the owner resets waits, for one player here or for everybody everywhere', async () => {
  await withRoutes(async ({ call, cleared }) => {
    assert.equal((await call(ADMIN, 'cooldowns', { everyone: true })).status, 403);
    assert.equal((await call(OWNER, 'cooldowns', { userId: 'ada' })).status, 400);
    assert.deepEqual(cleared, []);
    assert.equal((await call(OWNER, 'cooldowns', { userId: MEMBER })).status, 200);
    assert.deepEqual(cleared.splice(0), [MEMBER, `server ${GUILD}`]);
    assert.equal((await call(OWNER, 'cooldowns', { everyone: true })).body.players, 2);
    assert.deepEqual(cleared, [ELSEWHERE, MEMBER, `server ${GUILD}`, 'server 2']);
  });
});
