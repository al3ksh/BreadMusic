const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-runner-'));
process.env.BREAD_DATA_DIR = tempDir;
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'runner-replay-test-secret';

const { createApiServer } = require('../src/server');
const { createReplayer, ReplayBusyError } = require('../src/games/runnerReplay');
const { RUN_POINTS_PER_BREAD } = require('../src/games/economy');
const { closeDatabases, getDatabase } = require('../src/state/sqliteStore');
const { buildBundle, isCurrent } = require('../scripts/build-runner-replay');

test.after(() => {
  closeDatabases();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function workerFile(name, code) {
  const file = path.join(tempDir, `${name}.cjs`);
  fs.writeFileSync(file, `const { parentPort, workerData } = require('node:worker_threads');\n${code}`);
  return file;
}

// The rules as the game runs them, straight from the TypeScript.
const RUNNER = path.join(__dirname, '../web/components/activity/runner');
const loaded = new Map();
function load(name) {
  if (loaded.has(name)) return loaded.get(name);
  const source = fs.readFileSync(path.join(RUNNER, `${name}.ts`), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  loaded.set(name, exports);
  new Function('exports', 'require', outputText)(exports, (request) => load(request.replace('./', '')));
  return exports;
}

/** Jumps for everything until `careful` seconds in, then puts the controller down. */
function playRun(seed, careful) {
  const engine = load('engine');
  const { isLong } = load('sprites');
  const world = engine.createWorld(seed);
  const seen = new Set();
  const presses = [];
  let releaseAt = Infinity;
  for (let frame = 0; !world.over; frame += 1) {
    assert.ok(frame < 200_000, 'the run ends');
    for (const event of world.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      if (event.type === 'overhead' || event.lift !== undefined) continue;
      const at = engine.timeAtBeat(event.pressBeat);
      if (at > careful) continue;
      presses.push({ at, end: isLong(event.kind) ? engine.timeAtBeat(event.centerBeat + (event.width / 2 + 9) / engine.PX_PER_BEAT) : at + 0.08 });
    }
    while (presses.length && presses[0].at <= world.songTime) {
      engine.press(world);
      releaseAt = presses.shift().end;
    }
    if (world.songTime >= releaseAt) {
      engine.release(world);
      releaseAt = Infinity;
    }
    // Frames are never quite even on a real screen.
    engine.step(world, frame % 7 === 0 ? 1 / 45 : 1 / 60);
  }
  return { world, record: load('replay').recordOf(world) };
}

test('the packed rules are the current ones', () => {
  assert.ok(isCurrent(), "The runner's rules changed. Run `npm run build:runner`.");
});

test('packing ignores comments and line endings but not a change in the rules', () => {
  const pack = (name, engine) => {
    const directory = fs.mkdtempSync(path.join(tempDir, `${name}-`));
    fs.writeFileSync(path.join(directory, 'replay.ts'), "import { points, type Bread } from './engine';\nexport const replay = (bread: Bread) => points(bread);\n");
    fs.writeFileSync(path.join(directory, 'engine.ts'), engine);
    return buildBundle(directory);
  };
  const engine = "// Rules.\nexport type Bread = string;\nexport function points(bread: Bread) {\n  return `${bread}\n1`;\n}\n";
  const bundle = pack('plain', engine);
  assert.equal(pack('windows', engine.replaceAll('\n', '\r\n')), bundle);
  assert.equal(pack('comment', engine.replace('Rules.', 'The rules, reworded.')), bundle);
  assert.notEqual(pack('changed', engine.replace('1`', '2`')), bundle);
  assert.ok(!bundle.includes('\r'));

  const module = { exports: {} };
  new Function('module', 'exports', bundle)(module, module.exports);
  assert.equal(module.exports.replay('rye'), 'rye\n1');
  assert.throws(() => pack('outside', "import fs from 'node:fs';\nexport const points = () => fs;\n"), /may only use files next to them/);
});

test('a replay that never ends is stopped, and the next one runs as usual', async () => {
  const replay = createReplayer({
    timeoutMs: 1_000,
    workerFile: workerFile('stubborn', 'if (workerData.seed === 13) for (;;); parentPort.postMessage({ ok: true, score: workerData.record.ticks });'),
  });
  const startedAt = Date.now();
  const stuck = assert.rejects(replay(13, {}), /timed out/);
  const behind = replay(1, { ticks: 42 });
  // The bot itself is never held up while a worker spins.
  let beats = 0;
  const pulse = setInterval(() => { beats += 1; }, 20);
  await stuck;
  clearInterval(pulse);
  assert.ok(Date.now() - startedAt < 5_000);
  assert.ok(beats > 5);
  assert.deepEqual(await behind, { ok: true, score: 42 });
});

test('a worker that breaks fails its own run only', async () => {
  const replay = createReplayer({
    workerFile: workerFile('fragile', "if (workerData.seed === 1) throw new Error('burnt'); if (workerData.seed === 2) process.exit(3); parentPort.postMessage({ ok: true });"),
  });
  await assert.rejects(replay(1, {}), /burnt/);
  await assert.rejects(replay(2, {}), /exited with code 3/);
  assert.deepEqual(await replay(3, {}), { ok: true });
});

test('runs wait for their turn, but not for ever and not in any number', async () => {
  const replay = createReplayer({ timeoutMs: 1_500, queueTimeoutMs: 300, maxWaiting: 2, workerFile: workerFile('slow', 'for (;;);') });
  const running = assert.rejects(replay(1, {}), /timed out/);
  const waiting = [assert.rejects(replay(2, {}), ReplayBusyError), assert.rejects(replay(3, {}), ReplayBusyError)];
  await assert.rejects(replay(4, {}), /Too many runs waiting/);
  await Promise.all(waiting);
  await running;
});

test('the bot counts the same points as the game, and no others', async () => {
  const replay = createReplayer();
  for (const careful of [0, 30, 150]) {
    const { world, record } = playRun(careful + 7, careful);
    const result = await replay(careful + 7, record);
    assert.equal(result.ok, true, `${careful} s: ${JSON.stringify(result)}`);
    assert.equal(result.score, world.score);
    assert.equal(result.bosses, world.bossesBeaten);
    if (careful) {
      const other = await replay(careful + 8, record);
      assert.ok(!other.ok || other.score !== world.score, 'another seed is another run');
      assert.equal((await replay(careful + 7, { ...record, ticks: record.ticks - 240 })).ok, false);
    }
  }
  for (const record of [{ from: 7, inputs: [], ticks: 100 }, { from: null, inputs: [], ticks: 10 }, { from: null, inputs: [1e6], ticks: 100 }]) {
    assert.equal((await replay(1, record)).ok, false, JSON.stringify(record));
  }
});

test('a real run goes through the whole server: signed in, counted, ranked and paid', async () => {
  const GUILD = '900000000000000001';
  const user = { id: '100000000000000001', username: 'ada', global_name: 'Ada', avatar: null };
  const member = { id: user.id };
  const guild = { id: GUILD, memberCount: 1, members: { cache: new Map([[user.id, member]]), fetch: async () => { throw new Error('Unknown Member'); } } };
  const client = {
    on() { return this; },
    isReady: () => true,
    ws: { status: 0, ping: 12 },
    guilds: { cache: new Map([[GUILD, guild]]) },
    lavalink: { nodeManager: { nodes: new Map() }, players: new Map() },
  };
  const realFetch = globalThis.fetch;
  const clientId = process.env.DISCORD_CLIENT_ID;
  process.env.DISCORD_CLIENT_ID = 'bread-app';
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1')) return realFetch(input, init);
    assert.equal(String(input), 'https://discord.com/api/v10/oauth2/@me');
    return init.headers.Authorization === 'Bearer ada-token' ? Response.json({ application: { id: 'bread-app' }, user }) : new Response('{}', { status: 401 });
  };
  const server = createApiServer(client).listen(0);
  try {
    const call = async (method, route, body, token = 'ada-token') => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/activity/game${route}`, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: typeof body === 'object' ? JSON.stringify(body) : body,
      });
      return { status: response.status, body: await response.json() };
    };
    assert.equal((await call('POST', '/run', {}, null)).status, 401);
    assert.equal((await call('POST', '/run', {}, 'stolen')).status, 401);
    assert.equal((await call('POST', '/score', '{')).status, 400);
    assert.equal((await call('POST', '/score', { padding: 'x'.repeat(200_000) })).status, 413);

    const { run, seed } = (await call('POST', '/run', {})).body;
    const { world, record } = playRun(seed, 40);
    getDatabase().prepare('UPDATE runner_tickets SET created_at = created_at - ?').run(10 * 60_000);
    const { status, body } = await call('POST', '/score', { run, guildId: GUILD, ...record, score: world.score, bread: 'toast' });
    assert.equal(status, 200, JSON.stringify(body));
    const earned = Math.floor(world.score / RUN_POINTS_PER_BREAD);
    assert.ok(earned > 0);
    assert.deepEqual(body, { score: world.score, bosses: 0, best: world.score, newBest: true, server: 1, world: 1, earned, balance: earned });

    const board = (await call('GET', `/board?scope=server&guildId=${GUILD}`)).body;
    assert.equal(board.me.name, 'Ada');
    // Someone who has left: known from the cache once it is complete, looked up until then.
    getDatabase().prepare("INSERT INTO runner_players (user_id, name) VALUES ('gone', 'Gone')").run();
    getDatabase().prepare("INSERT INTO runner_scores VALUES (?, 'gone', 99999999, 0, 'toast', 1)").run(GUILD);
    const names = async () => (await call('GET', `/board?scope=server&guildId=${GUILD}`)).body.rows.map((row) => row.name);
    assert.deepEqual(await names(), ['Ada']);
    guild.memberCount = 2;
    assert.deepEqual(await names(), ['Gone', 'Ada'], 'a lookup that fails shows everyone');
    guild.members.fetch = async () => guild.members.cache;
    assert.deepEqual(await names(), ['Ada']);
    assert.equal((await call('GET', '/board?scope=server&guildId=900000000000000002')).status, 403);
    assert.deepEqual((await call('PUT', '/profile', { hidden: true })).body, { hidden: true });
    assert.equal((await call('GET', '/board?scope=world')).body.me.name, null);
  } finally {
    globalThis.fetch = realFetch;
    if (clientId === undefined) delete process.env.DISCORD_CLIENT_ID;
    else process.env.DISCORD_CLIENT_ID = clientId;
    await new Promise((resolve) => server.close(resolve));
  }
});
