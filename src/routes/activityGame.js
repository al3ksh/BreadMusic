// @ts-check
// The runner's leaderboard. The client only ever sends what was pressed: the score comes from playing the
// run again here, the player from their sign-in and the server from the bot's own member list.
const express = require('express');
const { sendRemoteImage } = require('../api/remoteImage');
const { getRequestUser } = require('../api/requestAuth');
const { GIFTED_BREADS } = require('../games/giftedBreads');
const { ReplayBusyError } = require('../games/runnerReplay');
const { itemOf } = require('../games/shop');
const { createFixedWindowRateLimiter } = require('../utils/rateLimit');

const GAME_PATH = '/api/activity/game';
const TICKS_PER_SECOND = 240;
const MAX_TICKS = 60 * 60 * TICKS_PER_SECOND;
const MAX_INPUTS = 40_000;
// The inputs of a run add up to at most two per tick, so 40000 of them cannot take more than about 140 kB.
const BODY_LIMIT = '150kb';
const CLOCK_TOLERANCE_MS = 2_000;
const DEFAULT_BREAD = 'toast';
const AVATAR_MAX_BYTES = 512 * 1024;
const AVATAR_HASH = /^(a_)?[0-9a-f]{32}$/i;
const LIMITS = { run: 30, score: 20, board: 60, profile: 20, avatar: 600 };

const isCount = (value, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(value) && value >= 0 && value <= max;

/**
 * Parses the game's requests with a limit of their own and answers bad ones itself.
 * Mount it ahead of the app's roomier JSON parser.
 */
function createGameBodyParser() {
  const parse = express.json({ limit: BODY_LIMIT });
  return (req, res, next) => parse(req, res, (error) => {
    if (!error) return next();
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'That run is too long' });
    return res.status(400).json({ error: 'Invalid request' });
  });
}

function readSubmission(body) {
  const { run, guildId = null, from = null, inputs, ticks, score, bread } = body ?? {};
  const valid = typeof run === 'string' && /^[\w-]{1,64}$/.test(run)
    && (guildId === null || (typeof guildId === 'string' && guildId.length <= 32))
    && (from === null || (Number.isFinite(from) && from >= 0))
    && Array.isArray(inputs) && inputs.length <= MAX_INPUTS && inputs.every((input) => isCount(input, 2 * MAX_TICKS + 1))
    && isCount(ticks, MAX_TICKS) && ticks > 0
    && isCount(score)
    && typeof bread === 'string' && /^[a-z][\w-]{0,23}$/i.test(bread);
  return valid ? { run, guildId, record: { from, inputs, ticks }, score, bread } : null;
}

function createActivityGameRouter({
  board,
  replay,
  requireAuth,
  requireTrustedOrigin,
  isGuildMember,
  getGuildMembers,
  giftedBreads,
  ownsBread,
  rewardRun,
  getBalance,
  now = Date.now,
  limits = LIMITS,
}) {
  const router = express.Router();
  // One run at a time each, so nobody fills the queue on their own.
  const replaying = new Set();

  const limit = (scope, keyOf) => {
    const limiter = createFixedWindowRateLimiter({ windowMs: 60_000, max: limits[scope] });
    return (req, res, next) => {
      const result = limiter.check(keyOf(req));
      if (result.allowed) return next();
      res.setHeader('Retry-After', Math.ceil(result.retryAfterMs / 1000));
      return res.status(429).json({ error: 'Too many requests. Slow down a little.' });
    };
  };
  const limitUser = (scope) => limit(scope, (req) => getRequestUser(req)?.id);

  function playerOf(req) {
    const user = getRequestUser(req);
    return {
      id: String(user.id),
      name: String(user.global_name || user.username || 'Someone'),
      avatar: AVATAR_HASH.test(user.avatar || '') ? user.avatar : null,
    };
  }

  /** The bread a run is shown with: a handed-out or bought one only for those who really have it. */
  async function breadFor(userId, claimed) {
    if (itemOf(claimed)) return ownsBread(userId, claimed) ? claimed : DEFAULT_BREAD;
    if (!GIFTED_BREADS.includes(claimed)) return claimed;
    const gifts = await giftedBreads(userId).catch(() => []);
    return gifts.includes(claimed) ? claimed : DEFAULT_BREAD;
  }

  router.use(GAME_PATH, (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.post(`${GAME_PATH}/run`, requireAuth, requireTrustedOrigin, limitUser('run'), (req, res) => {
    res.json(board.openTicket(playerOf(req).id));
  });

  router.post(`${GAME_PATH}/score`, requireAuth, requireTrustedOrigin, limitUser('score'), async (req, res) => {
    const submission = readSubmission(req.body);
    if (!submission) return res.status(400).json({ error: 'Invalid run' });
    const player = playerOf(req);
    if (replaying.has(player.id)) return res.status(429).json({ error: 'Your last run is still being counted' });

    replaying.add(player.id);
    try {
      const ticket = board.takeTicket(submission.run, player.id);
      if (!ticket) return res.status(410).json({ error: 'This run is not open any more' });
      const played = (submission.record.ticks / TICKS_PER_SECOND) * 1000;
      if (now() - ticket.createdAt + CLOCK_TOLERANCE_MS < played) {
        return res.status(409).json({ error: 'That run was over too quickly' });
      }

      let result;
      try {
        result = await replay(ticket.seed, submission.record);
      } catch (error) {
        // Only a run nobody looked at may come back. One that ran out of time would just do so again.
        if (error instanceof ReplayBusyError) {
          board.returnTicket(ticket);
          res.setHeader('Retry-After', 5);
        } else {
          console.warn('Runner replay failed:', error.message);
        }
        return res.status(503).json({ error: 'Could not count this run' });
      }
      if (!result.ok || result.score !== submission.score) {
        // Honest runs end up here only when the game and the bot disagree on the rules, which is worth knowing.
        console.warn(`Runner score refused: ${result.ok ? `played ${result.score}, claimed ${submission.score}` : result.reason}`);
        return res.status(409).json({ error: 'That run does not add up' });
      }

      const guildId = submission.guildId && await isGuildMember(submission.guildId, player.id) ? submission.guildId : null;
      const { score, bosses } = result;
      const bread = await breadFor(player.id, submission.bread);
      const members = guildId ? await getGuildMembers(guildId) : null;
      const standing = board.addScore(player, guildId, { score, bosses, bread }, members);
      const earned = rewardRun(player.id, score);
      return res.json({ score, bosses, ...standing, earned, balance: getBalance(player.id) });
    } finally {
      replaying.delete(player.id);
    }
  });

  router.get(`${GAME_PATH}/board`, requireAuth, limitUser('board'), async (req, res) => {
    const { scope, guildId } = req.query;
    if (scope !== 'server' && scope !== 'world') return res.status(400).json({ error: 'scope must be server or world' });
    const { id } = playerOf(req);
    if (scope === 'server' && !(typeof guildId === 'string' && await isGuildMember(guildId, id))) {
      return res.status(403).json({ error: 'You are not in this server' });
    }
    const { rows, me, ...rest } = scope === 'server'
      ? board.readBoard(guildId, id, await getGuildMembers(guildId))
      : board.readBoard(null, id);
    // Discord's own picture links carry the user's id, so pictures go out under a key that means nothing.
    const withPicture = (row) => row && { ...row, avatar: row.avatar && `${GAME_PATH}/avatar/${row.avatar}` };
    return res.json({ rows: rows.map(withPicture), me: withPicture(me), ...rest });
  });

  router.put(`${GAME_PATH}/profile`, requireAuth, requireTrustedOrigin, limitUser('profile'), (req, res) => {
    const hidden = req.body?.hidden;
    if (typeof hidden !== 'boolean') return res.status(400).json({ error: 'hidden must be true or false' });
    board.setHidden(playerOf(req), hidden);
    return res.json({ hidden });
  });

  // Asked for by an <img>, which cannot sign in: knowing the key is enough, as with Discord's own links.
  router.get(`${GAME_PATH}/avatar/:key`, limit('avatar', (req) => req.ip || req.socket.remoteAddress), async (req, res) => {
    const found = board.findAvatar(req.params.key);
    if (!found) return res.status(404).json({ error: 'Picture unavailable' });
    return sendRemoteImage(res, `https://cdn.discordapp.com/avatars/${found.userId}/${found.avatar}.png?size=64`, { maxBytes: AVATAR_MAX_BYTES, label: 'picture' });
  });

  return router;
}

module.exports = { createActivityGameRouter, createGameBodyParser, GAME_PATH, LIMITS };
