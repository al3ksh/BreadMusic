const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('FileStore migrates legacy JSON into SQLite and persists updates', () => {
  const originalCwd = process.cwd();
  const originalDbPath = process.env.BREAD_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-sqlite-'));
  const dataDir = path.join(tempDir, 'data');
  const databasePath = path.join(dataDir, 'bread.sqlite');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(
    path.join(dataDir, 'configs.json'),
    JSON.stringify({ 'guild-1': { autoplay: true } }),
    'utf8',
  );

  process.chdir(tempDir);
  process.env.BREAD_DB_PATH = databasePath;

  try {
    const { FileStore } = require('../src/state/fileStore');
    const { closeDatabases } = require('../src/state/sqliteStore');
    const store = new FileStore('configs.json', {});

    assert.deepEqual(store.get('guild-1'), { autoplay: true });
    assert.equal(fs.existsSync(`${path.join(dataDir, 'configs.json')}.migrated`), true);

    store.set('guild-2', { autoplay: false });
    store.saveImmediate();
    closeDatabases();

    const { DatabaseSync } = require('node:sqlite');
    const database = new DatabaseSync(databasePath);
    const row = database
      .prepare('SELECT value FROM key_value_store WHERE namespace = ? AND store_key = ?')
      .get('configs', 'root');
    database.close();

    assert.deepEqual(JSON.parse(row.value), {
      'guild-1': { autoplay: true },
      'guild-2': { autoplay: false },
    });
  } finally {
    process.chdir(originalCwd);
    if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
    else process.env.BREAD_DB_PATH = originalDbPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('unreadable data is set aside, and a store that never rests is still written', (t) => {
  const originalDbPath = process.env.BREAD_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-corrupt-'));
  process.env.BREAD_DB_PATH = path.join(tempDir, 'bread.sqlite');
  const { SqliteStore, getDatabase, closeDatabases } = require('../src/state/sqliteStore');
  try {
    const database = getDatabase();
    const rows = () => database.prepare("SELECT store_key, value FROM key_value_store WHERE namespace = 'fragile'").all();
    database.prepare("INSERT INTO key_value_store VALUES ('fragile', 'root', '{\"a\": 1', 0)").run();
    t.mock.method(console, 'warn', () => {});
    const store = new SqliteStore('fragile.json', {});
    assert.equal(store.get('a'), undefined);
    const [aside] = rows();
    assert.match(aside.store_key, /^root\.corrupt-\d+$/);
    assert.equal(aside.value, '{"a": 1');

    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    for (let step = 0; step < 12; step += 1) {
      store.set('step', step);
      t.mock.timers.tick(500);
    }
    assert.ok(rows().some((row) => row.store_key === 'root'), 'written while the changes kept coming');
  } finally {
    t.mock.timers.reset();
    closeDatabases();
    if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
    else process.env.BREAD_DB_PATH = originalDbPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('persistent queue exposes every local upload path for cleanup protection', () => {
  const originalCwd = process.cwd();
  const originalDbPath = process.env.BREAD_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-queue-uploads-'));
  const databasePath = path.join(tempDir, 'data', 'bread.sqlite');
  const queueStorePath = require.resolve('../src/state/queueStore');
  let closeDatabases = () => {};

  process.chdir(tempDir);
  process.env.BREAD_DB_PATH = databasePath;

  try {
    const { FileStore } = require('../src/state/fileStore');
    ({ closeDatabases } = require('../src/state/sqliteStore'));

    const currentPath = path.join(tempDir, 'data', 'uploads', 'guild-1', 'current.mp3');
    const queuedPath = path.join(tempDir, 'data', 'uploads', 'guild-1', 'queued.flac');
    const previousPath = path.join(tempDir, 'data', 'uploads', 'guild-1', 'previous.ogg');
    const store = new FileStore('queues.json', {});
    store.set('guild-1', {
      current: { localUpload: { filePath: currentPath } },
      tracks: [
        { localUpload: { filePath: queuedPath } },
        { info: { uri: 'https://example.com/remote' } },
      ],
      previous: [
        { localUpload: { filePath: previousPath } },
        { localUpload: { filePath: queuedPath } },
      ],
    });
    store.saveImmediate();

    delete require.cache[queueStorePath];
    const { getStoredLocalUploadPaths } = require('../src/state/queueStore');

    assert.deepEqual(
      [...getStoredLocalUploadPaths()].sort(),
      [currentPath, previousPath, queuedPath].sort(),
    );
  } finally {
    closeDatabases();
    delete require.cache[queueStorePath];
    process.chdir(originalCwd);
    if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
    else process.env.BREAD_DB_PATH = originalDbPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('a store with a row per key moves in from one row, writes only what changed and keeps unreadable rows', () => {
  const originalDbPath = process.env.BREAD_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-rows-'));
  process.env.BREAD_DB_PATH = path.join(tempDir, 'bread.sqlite');
  const { SqliteStore, SqliteRowStore, getDatabase, closeDatabases } = require('../src/state/sqliteStore');
  try {
    const whole = new SqliteStore('plays.json', {});
    whole.set('a', { n: 1 });
    whole.set('b', { n: 2 });
    whole.saveImmediate();

    const store = new SqliteRowStore('plays.json', {});
    const rows = () => Object.fromEntries(getDatabase()
      .prepare("SELECT store_key, value FROM key_value_store WHERE namespace = 'plays:rows'").all()
      .map((row) => [row.store_key, row.value]));
    assert.deepEqual(rows(), { a: '{"n":1}', b: '{"n":2}' });
    assert.equal(getDatabase().prepare("SELECT count(*) AS n FROM key_value_store WHERE namespace = 'plays'").get().n, 0);

    store.get('a').n = 10;
    store.touch('a');
    store.get('b').n = 20;
    store.saveImmediate();
    assert.deepEqual(rows(), { a: '{"n":10}', b: '{"n":2}' });

    store.delete('b');
    store.saveImmediate();
    assert.deepEqual(rows(), { a: '{"n":10}' });

    getDatabase().prepare("INSERT INTO key_value_store VALUES ('plays:rows', 'c', '{broken', 0)").run();
    const again = new SqliteRowStore('plays.json', {});
    assert.deepEqual(again.entries(), [['a', { n: 10 }]]);
    assert.ok(Object.keys(rows()).some((key) => /^corrupt-\d+-c$/.test(key)));
  } finally {
    closeDatabases();
    if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
    else process.env.BREAD_DB_PATH = originalDbPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('a lazy change waits half a minute, unless something else is saved first', (t) => {
  const originalDbPath = process.env.BREAD_DB_PATH;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-lazy-'));
  process.env.BREAD_DB_PATH = path.join(tempDir, 'bread.sqlite');
  const { SqliteStore, getDatabase, closeDatabases } = require('../src/state/sqliteStore');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const store = new SqliteStore('lazy.json', {});
    const saved = () => JSON.parse(getDatabase().prepare("SELECT value FROM key_value_store WHERE namespace = 'lazy'").get()?.value ?? '{}');
    store.setLazily('a', 1);
    t.mock.timers.tick(29_000);
    assert.deepEqual(saved(), {});
    t.mock.timers.tick(1_000);
    assert.deepEqual(saved(), { a: 1 });
    store.setLazily('a', 2);
    store.set('b', 1);
    t.mock.timers.tick(1_000);
    assert.deepEqual(saved(), { a: 2, b: 1 });
  } finally {
    t.mock.timers.reset();
    closeDatabases();
    if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
    else process.env.BREAD_DB_PATH = originalDbPath;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
