// @ts-check
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const databaseByPath = new Map();
// Stores with a debounced save still waiting, so closing can write them first.
const storesWithPendingSave = new Set();
const SAVE_DELAY_MS = 1000;
// A store that keeps changing would otherwise push its save back for ever.
const SAVE_MAX_WAIT_MS = 5000;
// For changes that come all the time and matter little one by one.
const LAZY_SAVE_MS = 30_000;

function cloneDefault(value) {
  if (Array.isArray(value)) return [...value];
  if (value && typeof value === 'object') return { ...value };
  return value;
}

function resolveDatabasePath() {
  const configuredPath = process.env.BREAD_DB_PATH;
  if (configuredPath) return path.resolve(configuredPath);

  const dataDirectory = process.env.BREAD_DATA_DIR
    ? path.resolve(process.env.BREAD_DATA_DIR)
    : path.join(process.cwd(), 'data');
  return path.join(dataDirectory, 'bread.sqlite');
}

function getDatabase(databasePath = resolveDatabasePath()) {
  const resolvedPath = path.resolve(databasePath);
  const existing = databaseByPath.get(resolvedPath);
  if (existing) return existing;

  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  const database = new DatabaseSync(resolvedPath);
  database.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS key_value_store (
      namespace TEXT NOT NULL,
      store_key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (namespace, store_key)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_key TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);
  `);
  databaseByPath.set(resolvedPath, database);
  return database;
}

function flushPendingSaves() {
  for (const store of [...storesWithPendingSave]) store.saveImmediate();
}

function closeDatabases() {
  flushPendingSaves();
  for (const database of databaseByPath.values()) {
    try {
      database.close();
    } catch {
      // Already closed.
    }
  }
  databaseByPath.clear();
}

class SqliteStore {
  constructor(fileName, defaultData = {}) {
    this.fileName = fileName;
    this.namespace = fileName.replace(/\.json$/i, '');
    this.defaultData = defaultData;
    this.databasePath = resolveDatabasePath();
    this.database = getDatabase(this.databasePath);
    /** @type {ReturnType<typeof setTimeout> | null} */
    this.saveTimeout = null;
    this.saveBy = 0;
    this.isSaving = false;
    this.pendingSave = false;
    this.data = this._load();
  }

  _load() {
    const row = this.database
      .prepare('SELECT value FROM key_value_store WHERE namespace = ? AND store_key = ?')
      .get(this.namespace, 'root');

    if (row?.value) {
      try {
        return JSON.parse(row.value);
      } catch (error) {
        console.warn(`Failed to decode SQLite store ${this.namespace}:`, error.message);
        this._setRootAside();
      }
    }

    const legacyPath = path.join(path.dirname(this.databasePath), this.fileName);
    if (fs.existsSync(legacyPath)) {
      try {
        const legacyData = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
        this.data = legacyData;
        this._persist();
        const migratedPath = `${legacyPath}.migrated`;
        if (!fs.existsSync(migratedPath)) {
          fs.renameSync(legacyPath, migratedPath);
        }
        console.log(`Migrated ${legacyPath} to ${this.databasePath}.`);
        return legacyData;
      } catch (error) {
        console.warn(`Failed to migrate ${legacyPath}:`, error.message);
      }
    }

    return cloneDefault(this.defaultData);
  }

  /** Data that cannot be read is kept under another key: it may still be repaired by hand. */
  _setRootAside() {
    this.database
      .prepare('UPDATE key_value_store SET store_key = ? WHERE namespace = ? AND store_key = ?')
      .run(`root.corrupt-${Date.now()}`, this.namespace, 'root');
  }

  _persist() {
    this.database
      .prepare(`
        INSERT INTO key_value_store (namespace, store_key, value, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(namespace, store_key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at
      `)
      .run(this.namespace, 'root', JSON.stringify(this.data), Date.now());
  }

  save() {
    const now = Date.now();
    if (!this.saveTimeout) this.saveBy = now + SAVE_MAX_WAIT_MS;
    else this.saveBy = Math.min(this.saveBy, now + SAVE_MAX_WAIT_MS);
    this._saveIn(Math.max(0, Math.min(SAVE_DELAY_MS, this.saveBy - now)));
  }

  /** Written with the next save, or half a minute from now when there is none. */
  saveLazily() {
    if (this.saveTimeout) return;
    this.saveBy = Date.now() + LAZY_SAVE_MS;
    this._saveIn(LAZY_SAVE_MS);
  }

  _saveIn(delay) {
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    storesWithPendingSave.add(this);
    this.saveTimeout = setTimeout(() => {
      this.saveTimeout = null;
      storesWithPendingSave.delete(this);
      this._performSave();
    }, delay);
    this.saveTimeout.unref?.();
  }

  saveImmediate() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    storesWithPendingSave.delete(this);
    this._performSave();
  }

  flush() {
    this.saveImmediate();
    return Promise.resolve();
  }

  _performSave() {
    if (this.isSaving) {
      this.pendingSave = true;
      return;
    }

    this.isSaving = true;
    try {
      this._persist();
    } catch (error) {
      console.error(`Failed to save SQLite store ${this.namespace}:`, error.message);
    } finally {
      this.isSaving = false;
      if (this.pendingSave) {
        this.pendingSave = false;
        this._performSave();
      }
    }
  }

  get(key, fallback = undefined) {
    return key in this.data ? this.data[key] : fallback;
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
    return value;
  }

  /** Like set(), for changes a crash may take back: see saveLazily(). */
  setLazily(key, value) {
    this.data[key] = value;
    this.saveLazily();
    return value;
  }

  delete(key) {
    delete this.data[key];
    this.save();
  }

  entries() {
    return Object.entries(this.data);
  }

  clearAll() {
    this.data = {};
    this.save();
  }
}

/**
 * The same store with a row for every key, so that a change to one of them does not write them all.
 * Change a value through set(), or name its key with touch(), or the change is not saved.
 */
class SqliteRowStore extends SqliteStore {
  _load() {
    this.rows = `${this.namespace}:rows`;
    /** @type {Set<string>} */
    this.changed = new Set();
    const data = {};
    for (const { store_key: key, value } of this.database
      .prepare('SELECT store_key, value FROM key_value_store WHERE namespace = ?')
      .all(this.rows)) {
      if (String(key).startsWith('corrupt-')) continue;
      try {
        data[key] = JSON.parse(String(value));
      } catch (error) {
        console.warn(`Failed to decode ${key} in SQLite store ${this.namespace}:`, error.message);
        this.database
          .prepare('UPDATE key_value_store SET store_key = ? WHERE namespace = ? AND store_key = ?')
          .run(`corrupt-${Date.now()}-${key}`, this.rows, key);
      }
    }

    // Everything used to be in a single row. A row of its own is always newer than what is in there.
    this.data = data;
    const whole = super._load();
    const moved = Object.keys(whole).filter((key) => !(key in data));
    this.data = { ...whole, ...data };
    if (moved.length) {
      this.changed = new Set(moved);
      this._write(true);
    }
    return this.data;
  }

  _write(dropWhole = false) {
    const save = this.database.prepare(`
      INSERT INTO key_value_store (namespace, store_key, value, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(namespace, store_key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `);
    const drop = this.database.prepare('DELETE FROM key_value_store WHERE namespace = ? AND store_key = ?');
    const now = Date.now();
    this.database.exec('BEGIN IMMEDIATE');
    try {
      for (const key of this.changed) {
        if (key in this.data) save.run(this.rows, key, JSON.stringify(this.data[key]), now);
        else drop.run(this.rows, key);
      }
      if (dropWhole) drop.run(this.namespace, 'root');
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
    this.changed.clear();
  }

  _persist() {
    this._write();
  }

  touch(key) {
    this.changed.add(key);
    this.save();
  }

  set(key, value) {
    this.changed.add(key);
    return super.set(key, value);
  }

  setLazily(key, value) {
    this.changed.add(key);
    return super.setLazily(key, value);
  }

  delete(key) {
    this.changed.add(key);
    super.delete(key);
  }

  clearAll() {
    for (const key of Object.keys(this.data)) this.changed.add(key);
    super.clearAll();
  }
}

module.exports = {
  SqliteStore,
  SqliteRowStore,
  getDatabase,
  resolveDatabasePath,
  flushPendingSaves,
  closeDatabases,
};
