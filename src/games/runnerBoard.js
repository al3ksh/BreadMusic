// @ts-check
// The runner's leaderboard: one-time tickets for a run, who plays, and everybody's best score.
const crypto = require('node:crypto');
const { getDatabase } = require('../state/sqliteStore');

const TICKET_TTL_MS = 6 * 60 * 60 * 1000;
// The game fetches one ticket ahead of each run, so nobody needs many open at a time.
const MAX_OPEN_TICKETS = 20;
const BOARD_ROWS = 50;
// Scores against everybody live on a board of their own, next to the ones named after a server's id.
const WORLD = 'world';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS runner_tickets (
    run TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    seed INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS runner_players (
    user_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    avatar TEXT,
    avatar_key TEXT UNIQUE,
    hidden INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS runner_scores (
    board TEXT NOT NULL,
    user_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    bosses INTEGER NOT NULL,
    bread TEXT NOT NULL,
    reached_at INTEGER NOT NULL,
    PRIMARY KEY (board, user_id)
  );

  CREATE INDEX IF NOT EXISTS runner_scores_rank_idx ON runner_scores (board, score DESC, reached_at, user_id);
`;

// First to reach a score stays ahead of later equals; the id only settles the same millisecond.
const RANKED = `
  SELECT s.user_id, s.score, s.bosses, s.bread, p.name, p.avatar_key, p.hidden,
    ROW_NUMBER() OVER (ORDER BY s.score DESC, s.reached_at, s.user_id) AS rank
  FROM runner_scores s JOIN runner_players p ON p.user_id = s.user_id
  WHERE s.board = ? AND s.user_id NOT IN (SELECT value FROM json_each(?))
`;

/** @param {{ database?: import('node:sqlite').DatabaseSync, now?: () => number }} [options] */
function createRunnerBoard({ database, now = Date.now } = {}) {
  let ready = false;

  // Opened on first use, so building the server does not touch the disk.
  function db() {
    if (!ready) {
      database ??= getDatabase();
      database.exec(SCHEMA);
      ready = true;
    }
    return database;
  }

  function transaction(work) {
    db().exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db().exec('COMMIT');
      return result;
    } catch (error) {
      db().exec('ROLLBACK');
      throw error;
    }
  }

  function openTicket(userId) {
    const ticket = { run: crypto.randomBytes(24).toString('base64url'), seed: crypto.randomInt(2 ** 32) };
    transaction(() => {
      db().prepare('DELETE FROM runner_tickets WHERE created_at <= ?').run(now() - TICKET_TTL_MS);
      db().prepare('INSERT INTO runner_tickets (run, user_id, seed, created_at) VALUES (?, ?, ?, ?)').run(ticket.run, userId, ticket.seed, now());
      db().prepare(`
        DELETE FROM runner_tickets WHERE user_id = ? AND run NOT IN (
          SELECT run FROM runner_tickets WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?
        )
      `).run(userId, userId, MAX_OPEN_TICKETS);
    });
    return ticket;
  }

  /** Uses a ticket up in one statement, so two submits at once cannot both have it. */
  function takeTicket(run, userId) {
    const row = db()
      .prepare('DELETE FROM runner_tickets WHERE run = ? AND user_id = ? AND created_at > ? RETURNING seed, created_at')
      .get(run, userId, now() - TICKET_TTL_MS);
    return row ? { run, userId, seed: Number(row.seed), createdAt: Number(row.created_at) } : null;
  }

  /** Hands a ticket back when the bot was too busy to look at the run. */
  function returnTicket({ run, userId, seed, createdAt }) {
    db().prepare('INSERT OR IGNORE INTO runner_tickets (run, user_id, seed, created_at) VALUES (?, ?, ?, ?)').run(run, userId, seed, createdAt);
  }

  // A new picture gets a new key, so browsers never keep showing the old one.
  function rememberPlayer({ id, name, avatar }) {
    db().prepare(`
      INSERT INTO runner_players (user_id, name, avatar, avatar_key) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        name = excluded.name,
        avatar_key = CASE WHEN avatar IS excluded.avatar THEN avatar_key ELSE excluded.avatar_key END,
        avatar = excluded.avatar
    `).run(id, name, avatar, avatar ? crypto.randomBytes(16).toString('base64url') : null);
  }

  function bestOf(board, userId) {
    const row = db().prepare('SELECT score FROM runner_scores WHERE board = ? AND user_id = ?').get(board, userId);
    return row ? Number(row.score) : null;
  }

  /**
   * Whose scores to leave out of a server's board: people who are not in it any more. They keep their
   * score for when they come back. Without a member list everyone counts.
   */
  function absentFrom(board, members, userId) {
    if (!members) return '[]';
    const ids = db().prepare('SELECT user_id FROM runner_scores WHERE board = ?').all(board).map((row) => String(row.user_id));
    return JSON.stringify(ids.filter((id) => id !== userId && !members.has(id)));
  }

  function rankOf(board, userId, absent = '[]') {
    const row = db().prepare(`
      SELECT 1 + COUNT(*) AS rank FROM runner_scores s JOIN runner_scores me ON me.board = s.board AND me.user_id = ?
      WHERE s.board = ? AND s.user_id NOT IN (SELECT value FROM json_each(?)) AND (
        s.score > me.score
        OR (s.score = me.score AND (s.reached_at < me.reached_at OR (s.reached_at = me.reached_at AND s.user_id < me.user_id)))
      )
    `).get(userId, board, absent);
    return Number(row.rank);
  }

  /** Keeps a run where it beats the player's best, and says where that leaves them, in a server among its `members`. */
  function addScore(player, guildId, { score, bosses, bread }, members = null) {
    return transaction(() => {
      rememberPlayer(player);
      const before = bestOf(WORLD, player.id);
      const save = db().prepare(`
        INSERT INTO runner_scores (board, user_id, score, bosses, bread, reached_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(board, user_id) DO UPDATE SET
          score = excluded.score, bosses = excluded.bosses, bread = excluded.bread, reached_at = excluded.reached_at
        WHERE excluded.score > score
      `);
      for (const board of guildId ? [WORLD, guildId] : [WORLD]) save.run(board, player.id, score, bosses, bread, now());
      return {
        best: Math.max(before ?? 0, score),
        newBest: before === null || score > before,
        server: guildId ? rankOf(guildId, player.id, absentFrom(guildId, members, player.id)) : null,
        world: rankOf(WORLD, player.id),
      };
    });
  }

  /** The top of a server's board among its `members`, or of everybody's without a server. No Discord ids leave this function. */
  function readBoard(guildId, userId, members = null) {
    const board = guildId ?? WORLD;
    const absent = absentFrom(board, members, userId);
    const toRow = (row) => {
      // People in the same server see each other play anyway; to the world a hidden player has no name.
      const nameless = board === WORLD && Boolean(row.hidden);
      return {
        rank: Number(row.rank),
        name: nameless ? null : row.name,
        avatar: nameless ? null : row.avatar_key,
        bread: row.bread,
        score: Number(row.score),
        bosses: Number(row.bosses),
        me: row.user_id === userId,
      };
    };
    const rows = db().prepare(`${RANKED} ORDER BY rank LIMIT ?`).all(board, absent, BOARD_ROWS).map(toRow);
    const mine = rows.find((row) => row.me) ?? db().prepare(`SELECT * FROM (${RANKED}) WHERE user_id = ?`).all(board, absent, userId).map(toRow)[0];
    const { total } = db().prepare('SELECT COUNT(*) AS total FROM runner_scores WHERE board = ? AND user_id NOT IN (SELECT value FROM json_each(?))').get(board, absent);
    return { rows, me: mine ?? null, hidden: isHidden(userId), total: Number(total) };
  }

  function isHidden(userId) {
    return Boolean(db().prepare('SELECT hidden FROM runner_players WHERE user_id = ?').get(userId)?.hidden);
  }

  function setHidden(player, hidden) {
    rememberPlayer(player);
    db().prepare('UPDATE runner_players SET hidden = ? WHERE user_id = ?').run(hidden ? 1 : 0, player.id);
  }

  /** Takes a player off every board. */
  function forget(userId) {
    transaction(() => {
      for (const table of ['runner_scores', 'runner_tickets', 'runner_players']) {
        db().prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
      }
    });
  }

  /** Whose picture a key stands for, for the bot's own use only. */
  function findAvatar(key) {
    const row = db().prepare('SELECT user_id, avatar FROM runner_players WHERE avatar_key = ?').get(key);
    return row ? { userId: String(row.user_id), avatar: String(row.avatar) } : null;
  }

  return { openTicket, takeTicket, returnTicket, addScore, readBoard, setHidden, findAvatar, forget };
}

module.exports = { createRunnerBoard, TICKET_TTL_MS, MAX_OPEN_TICKETS, BOARD_ROWS };
