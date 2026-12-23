const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');

const { createActivityGameRouter, createGameBodyParser, GAME_PATH, LIMITS } = require('../src/routes/activityGame');
const { createRunnerBoard, TICKET_TTL_MS, MAX_OPEN_TICKETS, BOARD_ROWS } = require('../src/games/runnerBoard');
const { ReplayBusyError } = require('../src/games/runnerReplay');

const HOME = '900000000000000001';
const AWAY = '900000000000000002';
const HASH = 'a'.repeat(32);
const USERS = {
  ada: { id: '100000000000000001', username: 'ada', global_name: 'Ada', avatar: HASH },
  bob: { id: '100000000000000002', username: 'bob', global_name: null, avatar: null },
  cyd: { id: '100000000000000003', username: 'cyd', global_name: 'Cyd', avatar: `a_${HASH}` },
};
const MEMBERS = { [HOME]: ['ada', 'bob', 'cyd'], [AWAY]: ['cyd'] };
const SECONDS = 10;

/** The routes with a clock to turn, and a replay that believes whatever score the last input says. */
async function withGame(callback, { limits = Object.fromEntries(Object.keys(LIMITS).map((key) => [key, 1000])), replay } = {}) {
  const database = new DatabaseSync(':memory:');
  const game = { time: 1_000_000_000_000, replays: [], paid: {}, members: (guildId) => MEMBERS[guildId], gifts: {}, database };
  const now = () => game.time;
  const app = express();
  app.use(GAME_PATH, createGameBodyParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(createActivityGameRouter({
    board: createRunnerBoard({ database, now }),
    now,
    limits,
    replay: async (seed, record) => {
      game.replays.push({ seed, record });
      if (replay) return replay(seed, record);
      const score = record.inputs.at(-1) ?? 0;
      return { ok: true, score, bosses: Math.floor(score / 100), combo: 1, seconds: record.ticks / 240 };
    },
    requireAuth: async (req, res, next) => {
      const user = USERS[req.get('x-user')];
      if (!user) return res.status(401).json({ error: 'Not authenticated' });
      req.activityUser = user;
      next();
    },
    requireTrustedOrigin: (_req, _res, next) => next(),
    getGuildMembers: async (guildId) => {
      const names = game.members(guildId);
      return names ? new Set(names.map((name) => USERS[name].id)) : null;
    },
    giftedBreads: async (userId) => {
      if (!game.gifts) throw new Error('Discord is down');
      return game.gifts[userId] ?? [];
    },
    ownsBread: (userId, bread) => Boolean(game.bought?.[userId]?.includes(bread)),
    // One BREAD a point, 300 at most.
    rewardRun: (userId, score) => {
      const before = game.paid[userId] ?? 0;
      game.paid[userId] = Math.min(300, before + score);
      return game.paid[userId] - before;
    },
    getBalance: (userId) => 1000 + (game.paid[userId] ?? 0),
    isGuildMember: async (guildId, userId) => (MEMBERS[guildId] || []).some((name) => USERS[name].id === userId),
  }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));

  game.raw = (method, route, user, body, headers = {}) => fetch(`http://127.0.0.1:${server.address().port}${GAME_PATH}${route}`, {
    method,
    headers: { ...(user ? { 'x-user': user } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body,
  });
  game.call = async (method, route, user, body) => {
    const response = await game.raw(method, route, user, body === undefined ? undefined : JSON.stringify(body));
    const text = await response.text();
    assert.equal(response.headers.get('cache-control'), 'no-store');
    for (const { id } of Object.values(USERS)) assert.ok(!text.includes(id), `a Discord id in the answer to ${method} ${route}`);
    assert.ok(!text.includes(HASH));
    return { status: response.status, body: JSON.parse(text) };
  };
  game.ticket = async (user) => (await game.call('POST', '/run', user, {})).body;
  game.record = (run, score, more = {}) => ({ run, guildId: null, from: null, inputs: [3, score], ticks: SECONDS * 240, score, bread: 'toast', ...more });
  /** A whole run: a ticket, the time it takes, and the score at the end. */
  game.play = async (user, score, more) => {
    const { run } = await game.ticket(user);
    game.time += SECONDS * 1000;
    return game.call('POST', '/score', user, game.record(run, score, more));
  };
  game.board = async (user, scope = 'world', guildId = '') => (await game.call('GET', `/board?scope=${scope}&guildId=${guildId}`, user)).body;

  try {
    await callback(game);
  } finally {
    server.close();
    database.close();
  }
}

async function quietly(callback) {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    await callback(warnings);
  } finally {
    console.warn = originalWarn;
  }
}

test('a run is played again from its ticket\'s seed and lands on both boards', async () => {
  await withGame(async (game) => {
    const { run, seed } = await game.ticket('ada');
    assert.match(run, /^[\w-]{32}$/);
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32);
    game.time += SECONDS * 1000;
    const { status, body } = await game.call('POST', '/score', 'ada', game.record(run, 250, { guildId: HOME, from: 288, bread: 'bagel' }));
    assert.equal(status, 200);
    assert.deepEqual(body, { score: 250, bosses: 2, best: 250, newBest: true, server: 1, world: 1, earned: 250, balance: 1250 });
    assert.deepEqual(game.replays, [{ seed, record: { from: 288, inputs: [3, 250], ticks: SECONDS * 240 } }]);

    for (const board of [await game.board('ada'), await game.board('ada', 'server', HOME)]) {
      const row = { rank: 1, name: 'Ada', avatar: board.rows[0].avatar, bread: 'bagel', score: 250, bosses: 2, me: true };
      assert.deepEqual(board, { rows: [row], me: row, hidden: false, total: 1 });
      assert.match(row.avatar, /^\/api\/activity\/game\/avatar\/[\w-]{22}$/);
    }
    assert.equal((await game.board('bob')).me, null);
  });
});

test('every route wants a signed-in player', async () => {
  await withGame(async (game) => {
    for (const [method, route, body] of [['POST', '/run', {}], ['POST', '/score', {}], ['GET', '/board?scope=world'], ['PUT', '/profile', { hidden: true }]]) {
      assert.equal((await game.call(method, route, null, body)).status, 401, route);
    }
  });
});

test('a lower score never replaces a better one, in the world or in a server', async () => {
  await withGame(async (game) => {
    await game.play('ada', 500, { guildId: HOME, bread: 'rye' });
    const { body } = await game.play('ada', 300, { guildId: HOME, bread: 'toast' });
    assert.deepEqual(body, { score: 300, bosses: 3, best: 500, newBest: false, server: 1, world: 1, earned: 0, balance: 1300 });
    assert.equal((await game.play('ada', 500)).body.newBest, false, 'the same score again is not a new best');
    const [row] = (await game.board('ada')).rows;
    assert.deepEqual([row.score, row.bread], [500, 'rye']);

    // Each server keeps the best run played there.
    await game.play('cyd', 700, { guildId: HOME });
    assert.equal((await game.play('cyd', 400, { guildId: AWAY })).body.best, 700);
    assert.equal((await game.board('cyd', 'server', AWAY)).me.score, 400);
    assert.equal((await game.board('cyd', 'server', HOME)).me.score, 700);
  });
});

test('equal scores rank by who got there first, and the answer agrees with the board', async () => {
  await withGame(async (game) => {
    await game.play('cyd', 300, { guildId: HOME });
    await game.play('bob', 300, { guildId: HOME });
    const third = await game.play('ada', 100, { guildId: HOME });
    assert.deepEqual([third.body.server, third.body.world], [3, 3]);
    const drawn = await game.play('ada', 300, { guildId: HOME });
    assert.deepEqual([drawn.body.server, drawn.body.world], [3, 3]);
    assert.deepEqual((await game.board('ada', 'server', HOME)).rows.map(({ rank, name }) => [rank, name]), [[1, 'Cyd'], [2, 'bob'], [3, 'Ada']]);
    assert.equal((await game.play('ada', 301, { guildId: HOME })).body.world, 1);
  });
});

test('the board stops at its top rows but still tells a player further down where they are', async () => {
  await withGame(async (game) => {
    await game.play('ada', 5);
    const board = createRunnerBoard({ database: game.database, now: () => game.time });
    for (let index = 0; index < BOARD_ROWS + 10; index += 1) {
      board.addScore({ id: `other-${index}`, name: `Other ${index}`, avatar: null }, null, { score: 1000 + (index % 7), bosses: 0, bread: 'toast' });
    }
    const { rows, me, total } = await game.board('ada');
    assert.equal(rows.length, BOARD_ROWS);
    assert.deepEqual(rows.map((row) => row.rank), Array.from({ length: BOARD_ROWS }, (_, index) => index + 1));
    assert.ok(rows.every((row) => !row.me));
    assert.deepEqual([me.rank, me.score, me.me, total], [BOARD_ROWS + 11, 5, true, BOARD_ROWS + 11]);
  });
});

test('people who left a server drop off its board and out of its ranks', async () => {
  await withGame(async (game) => {
    await game.play('cyd', 300, { guildId: HOME });
    await game.play('bob', 200, { guildId: HOME });
    const names = async () => {
      const { rows, me, total } = await game.board('ada', 'server', HOME);
      return { rows: rows.map(({ rank, name }) => `${rank} ${name}`), me: me?.rank ?? null, total };
    };
    game.members = () => ['ada', 'bob'];
    const { body } = await game.play('ada', 100, { guildId: HOME });
    assert.deepEqual([body.server, body.world], [2, 3], 'the world still counts everybody');
    assert.deepEqual(await names(), { rows: ['1 bob', '2 Ada'], me: 2, total: 2 });
    assert.equal((await game.board('ada')).total, 3);

    // No list to go by: everyone is shown, and the rank after a run still agrees.
    game.members = () => null;
    assert.equal((await game.play('ada', 100, { guildId: HOME })).body.server, 3);
    assert.deepEqual(await names(), { rows: ['1 Cyd', '2 bob', '3 Ada'], me: 3, total: 3 });

    // Their score was only out of sight. And whoever asks is there, even if the list is a moment behind.
    game.members = () => ['cyd'];
    assert.deepEqual(await names(), { rows: ['1 Cyd', '2 Ada'], me: 2, total: 2 });
  });
});

test('a handed-out bread is only shown for a player who has it', async () => {
  await withGame(async (game) => {
    game.gifts = { [USERS.ada.id]: ['golden', 'beta'], [USERS.bob.id]: ['beta'] };
    await game.play('ada', 300, { bread: 'golden' });
    await game.play('bob', 200, { bread: 'golden' });
    await game.play('cyd', 100, { bread: 'beta' });
    const breads = async () => (await game.board('ada')).rows.map((row) => row.bread);
    assert.deepEqual(await breads(), ['golden', 'toast', 'toast']);
    await game.play('bob', 210, { bread: 'beta' });
    await game.play('cyd', 110, { bread: 'croissant' });
    assert.deepEqual(await breads(), ['golden', 'beta', 'croissant']);
    // With nobody to ask, the run still counts.
    game.gifts = null;
    assert.equal((await game.play('cyd', 400, { bread: 'golden' })).status, 200);
    assert.deepEqual(await breads(), ['toast', 'golden', 'beta']);
  });
});

test('a bread from the shop is only shown for a player who bought it', async () => {
  await withGame(async (game) => {
    game.bought = { [USERS.ada.id]: ['donut'] };
    await game.play('ada', 300, { bread: 'donut' });
    await game.play('bob', 200, { bread: 'donut' });
    assert.deepEqual((await game.board('ada')).rows.map((row) => row.bread), ['donut', 'toast']);
  });
});

test('a score that differs from the replay is refused and kept nowhere', async () => {
  await quietly(async (warnings) => {
    await withGame(async (game) => {
      const { run } = await game.ticket('ada');
      game.time += SECONDS * 1000;
      const claim = game.record(run, 100, { score: 999_999 });
      assert.equal((await game.call('POST', '/score', 'ada', claim)).status, 409);
      assert.equal((await game.call('POST', '/score', 'ada', { ...claim, score: 100 })).status, 410, 'one ticket is one try');
      assert.equal((await game.board('ada')).total, 0);
    });
    await withGame(async (game) => {
      assert.equal((await game.play('ada', 100)).status, 409);
      assert.equal((await game.board('ada')).total, 0);
    }, { replay: () => ({ ok: false, reason: 'unfinished' }) });
    assert.equal(warnings.length, 2);
  });
});

test('a run pays once, a refused one never', async () => {
  await quietly(async () => {
    await withGame(async (game) => {
      const { run } = await game.ticket('ada');
      const submit = (more) => game.call('POST', '/score', 'ada', game.record(run, 40, more));
      game.time += SECONDS * 1000;
      const { body } = await submit();
      assert.deepEqual([body.earned, body.balance], [40, 1040]);
      assert.equal((await submit()).status, 410);
      assert.equal((await game.play('ada', 60, { score: 61 })).status, 409);
      assert.equal((await game.play('ada', 60, { ticks: 60 * 240 })).status, 409);
      assert.equal((await game.play('ada', 60, { ticks: 0 })).status, 400);
      assert.deepEqual(game.paid, { [USERS.ada.id]: 40 });
      // Paid for playing, not for a new best.
      assert.deepEqual((({ newBest, earned }) => [newBest, earned])((await game.play('ada', 30)).body), [false, 30]);
      const capped = await game.play('ada', 500);
      assert.deepEqual([capped.body.earned, capped.body.balance], [230, 1300]);
      assert.deepEqual((({ earned, balance }) => [earned, balance])((await game.play('ada', 500)).body), [0, 1300]);
    });
  });
});

test('a ticket works once, for its own player, for six hours', async () => {
  await withGame(async (game) => {
    const submit = async (user, run) => (await game.call('POST', '/score', user, game.record(run, 10))).status;
    const { run } = await game.ticket('ada');
    game.time += SECONDS * 1000;
    assert.equal(await submit('bob', run), 410, 'someone else\'s ticket');
    assert.equal(await submit('ada', 'never-handed-out'), 410);
    assert.equal(await submit('ada', run), 200, 'and the attempt above did not use it up');
    assert.equal(await submit('ada', run), 410);

    const late = await game.ticket('ada');
    game.time += TICKET_TTL_MS;
    assert.equal(await submit('ada', late.run), 410);
    await game.ticket('bob');
    assert.equal(game.database.prepare('SELECT COUNT(*) AS count FROM runner_tickets').get().count, 1, 'expired tickets are cleared away');

    for (let index = 0; index < MAX_OPEN_TICKETS + 5; index += 1) await game.ticket('ada');
    assert.equal(game.database.prepare('SELECT COUNT(*) AS count FROM runner_tickets WHERE user_id = ?').get(USERS.ada.id).count, MAX_OPEN_TICKETS);
  });
});

test('two submits at once cannot share a ticket, nor can one player have two runs counted at a time', async () => {
  let open;
  const gate = new Promise((resolve) => { open = resolve; });
  const replay = async (_seed, record) => { await gate; return { ok: true, score: record.inputs.at(-1), bosses: 0 }; };
  await withGame(async (game) => {
    const [first, second] = [await game.ticket('ada'), await game.ticket('ada')];
    game.time += SECONDS * 1000;
    const answers = Promise.all([first.run, first.run, second.run].map((run) => game.call('POST', '/score', 'ada', game.record(run, 10))));
    setTimeout(open, 100);
    assert.deepEqual((await answers).map(({ status }) => status).sort(), [200, 429, 429]);
    assert.equal(game.replays.length, 1);
  }, { replay });
});

test('a run cannot be over sooner than it takes to play', async () => {
  await withGame(async (game) => {
    const { run } = await game.ticket('ada');
    game.time += SECONDS * 1000 - 3_000;
    assert.equal((await game.call('POST', '/score', 'ada', game.record(run, 10))).status, 409);
    assert.equal(game.replays.length, 0);
    const near = await game.ticket('ada');
    game.time += SECONDS * 1000 - 1_000;
    assert.equal((await game.call('POST', '/score', 'ada', game.record(near.run, 10))).status, 200, 'a second either way is fine');
  });
});

test('a server is only believed when the player is in it', async () => {
  await withGame(async (game) => {
    for (const guildId of [AWAY, 'world', '1; DROP TABLE runner_scores']) {
      const { status, body } = await game.play('ada', 50, { guildId });
      assert.deepEqual([status, body.server, body.world], [200, null, 1], guildId);
    }
    assert.equal((await game.board('cyd', 'server', AWAY)).total, 0);
    for (const query of [`scope=server&guildId=${AWAY}`, 'scope=server', 'scope=server&guildId=world', `scope=server&guildId=${HOME}&guildId=${AWAY}`]) {
      assert.equal((await game.call('GET', `/board?${query}`, 'ada')).status, 403, query);
    }
    for (const query of ['', '?scope=everyone', '?scope=world&scope=server']) {
      assert.equal((await game.call('GET', `/board${query}`, 'ada')).status, 400, query);
    }
  });
});

test('a hidden player keeps the rank but not the name in the world, and both at home', async () => {
  await withGame(async (game) => {
    assert.deepEqual((await game.call('PUT', '/profile', 'ada', { hidden: true })).body, { hidden: true }, 'before a first run too');
    assert.equal((await game.board('ada')).hidden, true);
    await game.play('ada', 200, { guildId: HOME });
    await game.play('bob', 100, { guildId: HOME });

    const world = await game.board('bob');
    assert.deepEqual([world.rows[0].rank, world.rows[0].name, world.rows[0].avatar, world.rows[0].score], [1, null, null, 200]);
    assert.equal(world.hidden, false);
    const [atHome] = (await game.board('bob', 'server', HOME)).rows;
    assert.equal(atHome.name, 'Ada');
    assert.ok(atHome.avatar);

    assert.deepEqual((await game.call('PUT', '/profile', 'ada', { hidden: false })).body, { hidden: false });
    assert.equal((await game.board('bob')).rows[0].name, 'Ada');
    for (const body of [{}, { hidden: 'yes' }, { hidden: 1 }, []]) assert.equal((await game.call('PUT', '/profile', 'ada', body)).status, 400);
  });
});

test('names and pictures come from the sign-in, and a new picture gets a new address', async () => {
  const original = { ...USERS.ada };
  try {
    await withGame(async (game) => {
      await game.play('ada', 10, { name: 'Not Ada', avatar: 'https://example.invalid/x.png', userId: USERS.bob.id });
      const before = (await game.board('ada')).me;
      assert.equal(before.name, 'Ada');
      await game.play('ada', 5);
      assert.equal((await game.board('ada')).me.avatar, before.avatar);

      Object.assign(USERS.ada, { global_name: 'Ada L.', avatar: 'b'.repeat(32) });
      await game.play('ada', 5);
      const after = (await game.board('ada')).me;
      assert.equal(after.name, 'Ada L.');
      assert.notEqual(after.avatar, before.avatar);

      const realFetch = globalThis.fetch;
      const asked = [];
      globalThis.fetch = async (input, init) => {
        if (String(input).startsWith('http://127.0.0.1')) return realFetch(input, init);
        asked.push(String(input));
        return new Response(Buffer.from([1, 2, 3]), { headers: { 'content-type': 'image/png' } });
      };
      try {
        const picture = await game.raw('GET', after.avatar.slice(GAME_PATH.length));
        assert.equal(picture.status, 200);
        assert.equal(picture.headers.get('content-type'), 'image/png');
        assert.match(picture.headers.get('cache-control'), /max-age=86400/);
        assert.deepEqual(asked, [`https://cdn.discordapp.com/avatars/${USERS.ada.id}/${'b'.repeat(32)}.png?size=64`]);
        assert.equal((await game.call('GET', before.avatar.slice(GAME_PATH.length))).status, 404);
        assert.equal((await game.call('GET', `/avatar/${USERS.ada.id}`)).status, 404);
      } finally {
        globalThis.fetch = realFetch;
      }

      Object.assign(USERS.ada, { avatar: '../../../users/@me' });
      await game.play('ada', 5);
      assert.equal((await game.board('ada')).me.avatar, null);
    });
  } finally {
    Object.assign(USERS.ada, original);
  }
});

test('a body that is no run is turned down and leaves the ticket alone', async () => {
  await withGame(async (game) => {
    const { run } = await game.ticket('ada');
    game.time += SECONDS * 1000;
    const good = game.record(run, 10);
    const bad = [
      { run: undefined }, { run: 42 }, { run: '' }, { run: 'x'.repeat(65) }, { run: ['a'] },
      { guildId: 5 }, { guildId: {} }, { guildId: '1'.repeat(33) },
      { from: '4' }, { from: -1 }, { from: {} },
      { inputs: undefined }, { inputs: '1,2' }, { inputs: { length: 1 } }, { inputs: [1.5] }, { inputs: [-1] }, { inputs: ['1'] }, { inputs: [null] }, { inputs: [1e9] },
      { inputs: new Array(40_001).fill(1) },
      { ticks: undefined }, { ticks: 0 }, { ticks: -5 }, { ticks: 1.5 }, { ticks: '9' }, { ticks: 60 * 60 * 240 + 1 },
      { score: undefined }, { score: -1 }, { score: 0.5 }, { score: '10' }, { score: null },
      { bread: undefined }, { bread: '' }, { bread: '<img src=x>' }, { bread: 'a'.repeat(25) }, { bread: 7 },
    ];
    for (const change of bad) {
      assert.equal((await game.call('POST', '/score', 'ada', { ...good, ...change })).status, 400, JSON.stringify(change).slice(0, 60));
    }
    for (const body of ['', '{', 'null', '5', '"run"', '[]', '[1,2]', '{"run":NaN}']) {
      assert.equal((await game.raw('POST', '/score', 'ada', body)).status, 400, body);
    }
    assert.equal((await game.raw('POST', '/score', 'ada', undefined)).status, 400, 'no body at all');
    assert.equal((await game.raw('POST', '/score', 'ada', JSON.stringify(good), { 'content-type': 'text/plain' })).status, 400);
    assert.equal((await game.raw('POST', '/score', 'ada', JSON.stringify({ ...good, padding: 'x'.repeat(200_000) }))).status, 413);
    assert.equal(game.replays.length, 0);
    assert.equal((await game.call('POST', '/score', 'ada', good)).status, 200);
  });
});

test('the longest run a player can send still fits', async () => {
  await withGame(async (game) => {
    const { run } = await game.ticket('ada');
    game.time += 60 * 60 * 1000;
    // An hour of ticks shared out so that as many inputs as possible take three digits.
    const inputs = Array.from({ length: 40_000 }, (_, index) => (index < 15_000 ? 100 : 10));
    assert.ok(inputs.reduce((sum, input) => sum + input, 0) > 2 * 60 * 60 * 240);
    const { status } = await game.call('POST', '/score', 'ada', { ...game.record(run, 10), inputs, ticks: 60 * 60 * 240, guildId: HOME });
    assert.equal(status, 200);
  });
});

test('a busy bot hands the ticket back, a run too heavy to replay does not come again', async () => {
  let failure = new ReplayBusyError('busy');
  const replay = async (_seed, record) => {
    if (failure) throw failure;
    return { ok: true, score: record.inputs.at(-1), bosses: 0 };
  };
  await quietly(async () => {
    await withGame(async (game) => {
      const { run } = await game.ticket('ada');
      game.time += SECONDS * 1000;
      const submit = () => game.raw('POST', '/score', 'ada', JSON.stringify(game.record(run, 10)));
      const busy = await submit();
      assert.equal(busy.status, 503);
      assert.ok(Number(busy.headers.get('retry-after')) > 0);
      failure = null;
      assert.equal((await submit()).status, 200);

      failure = new Error('Replay timed out');
      assert.equal((await game.play('ada', 10)).status, 503);
      const heavy = await game.ticket('ada');
      game.time += SECONDS * 1000;
      const again = () => game.call('POST', '/score', 'ada', game.record(heavy.run, 10));
      assert.equal((await again()).status, 503);
      assert.equal((await again()).status, 410);
    }, { replay });
  });
});

test('each player has rate limits of their own', async () => {
  await withGame(async (game) => {
    const calls = { run: ['POST', '/run', {}], score: ['POST', '/score', {}], board: ['GET', '/board?scope=world'], profile: ['PUT', '/profile', { hidden: false }] };
    for (const [scope, [method, route, body]] of Object.entries(calls)) {
      for (let index = 0; index < 2; index += 1) assert.notEqual((await game.call(method, route, 'ada', body)).status, 429, scope);
      const limited = await game.raw(method, route, 'ada', body && JSON.stringify(body));
      assert.equal(limited.status, 429, scope);
      assert.ok(Number(limited.headers.get('retry-after')) > 0);
      assert.notEqual((await game.call(method, route, 'bob', body)).status, 429, scope);
    }
  }, { limits: { run: 2, score: 2, board: 2, profile: 2, avatar: 2 } });
});
