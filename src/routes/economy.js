// @ts-check
const express = require('express');

const PLAYERS_SHOWN = 50;
const MAX_AMOUNT = 1_000_000_000;

function createEconomyRouter({
  client,
  requireAuth,
  requireGuildAccess,
  requireGuildAdmin,
  requireTrustedOrigin,
  requireDashboardActionRateLimit,
  getGuildMembersSnapshot,
  getLeaderboard,
  getAccounts,
  setTotal,
  getRequestUser,
  getOwnerId,
  clearPlayerCooldowns,
  clearGuildCooldown,
}) {
  const router = express.Router();

  // BREAD is one currency across every server, so running a server does not make anybody its bank.
  let ownerId = null;
  async function isBotOwner(req) {
    // Asked of Discord once.
    ownerId ??= await getOwnerId();
    const userId = getRequestUser(req)?.id;
    return Boolean(userId) && userId === ownerId;
  }

  async function requireBotOwner(req, res, next) {
    try {
      if (await isBotOwner(req)) return next();
      return res.status(403).json({ error: 'Only the bot owner can change balances' });
    } catch (err) {
      console.error('Could not look up the bot owner:', err);
      return res.status(503).json({ error: 'Discord is not answering, try again in a moment' });
    }
  }

  router.get('/api/guilds/:guildId/economy/leaderboard', requireAuth, requireGuildAccess, async (req, res) => {
    try {
      const guild = client.guilds.cache.get(req.params.guildId);
      if (!guild) return res.status(404).json({ error: 'Guild not found' });

      const requested = parseInt(req.query.limit, 10);
      const limit = Number.isFinite(requested) ? Math.max(1, Math.min(100, requested)) : 20;
      const members = await getGuildMembersSnapshot(guild);
      const memberIds = new Set(members.keys());

      const entries = getLeaderboard(5000)
        .filter((entry) => memberIds.has(entry.userId))
        .slice(0, limit)
        .map((entry, index) => {
          const member = members.get(entry.userId) || guild.members.cache.get(entry.userId);
          return {
            rank: index + 1,
            userId: entry.userId,
            username: member?.user?.username || 'Unknown',
            displayName: member?.displayName || member?.user?.username || 'Unknown',
            avatar: member?.displayAvatarURL?.({ size: 64 }) || null,
            balance: entry.balance || 0,
          };
        });

      const canAdjust = Boolean(req.dashboardCapabilities?.canManageConfig) && await isBotOwner(req).catch(() => false);
      res.json({ entries, canAdjust });
    } catch (err) {
      console.error('Economy leaderboard error:', err);
      res.status(500).json({ error: 'Failed to load leaderboard' });
    }
  });

  async function findUser(userId) {
    return client.users.cache.get(userId) || client.users.fetch(userId).catch(() => null);
  }

  // Everybody with BREAD on any server. A search also finds members of this server who have none
  // yet, and anybody at all by their Discord ID.
  router.get('/api/guilds/:guildId/economy/players', requireAuth, requireGuildAdmin, requireBotOwner, async (req, res) => {
    try {
      const guild = client.guilds.cache.get(req.params.guildId);
      if (!guild) return res.status(404).json({ error: 'Guild not found' });

      const search = String(req.query.search || '').trim().toLowerCase().slice(0, 100);
      const accounts = getAccounts();
      const known = new Set(accounts.map((entry) => entry.userId));
      const withoutBread = (userId) => ({ userId, balance: 0, saved: 0, today: 0 });
      let members = new Map();
      if (search) {
        members = await getGuildMembersSnapshot(guild);
        for (const id of members.keys()) if (!known.has(id)) accounts.push(withoutBread(id));
        if (/^\d{17,20}$/.test(search) && !known.has(search) && !members.has(search)) accounts.push(withoutBread(search));
      }
      if (req.query.sort === 'today') accounts.sort((a, b) => b.today - a.today);

      const players = [];
      let total = 0;
      for (let at = 0; at < accounts.length && (search || players.length < PLAYERS_SHOWN); at += 25) {
        const batch = accounts.slice(at, at + 25);
        const users = await Promise.all(batch.map((entry) => findUser(entry.userId)));
        batch.forEach((entry, index) => {
          const user = users[index];
          if (user?.bot) return;
          // Somebody Discord does not know: only worth showing when they own something.
          if (!user && entry.balance === 0) return;
          const names = [members.get(entry.userId)?.displayName, user?.globalName, user?.username, entry.userId].filter(Boolean);
          if (search && !names.some((name) => name.toLowerCase().includes(search))) return;
          total += 1;
          if (players.length >= PLAYERS_SHOWN) return;
          players.push({
            ...entry,
            username: user?.username || entry.userId,
            displayName: user?.globalName || user?.username || 'Unknown',
            avatar: user?.displayAvatarURL?.({ size: 64 }) || null,
            servers: [...client.guilds.cache.values()].filter((server) => server.members.cache.has(entry.userId)).map((server) => server.name),
          });
        });
      }
      res.json({ players, total: search ? total : accounts.length });
    } catch (err) {
      console.error('Economy players error:', err);
      res.status(500).json({ error: 'Failed to load players' });
    }
  });

  router.post('/api/guilds/:guildId/economy/adjust', requireAuth, requireGuildAdmin, requireBotOwner, requireTrustedOrigin, requireDashboardActionRateLimit, async (req, res) => {
    try {
      const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : '';
      const amount = Number(req.body?.amount);

      if (!/^\d{17,20}$/.test(userId)) return res.status(400).json({ error: 'userId is required' });
      if (!['add', 'remove', 'set'].includes(mode)) {
        return res.status(400).json({ error: 'mode must be add, remove or set' });
      }
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_AMOUNT) {
        return res.status(400).json({ error: `amount must be a whole number up to ${MAX_AMOUNT}` });
      }

      const user = await findUser(userId);
      const current = getAccounts().find((entry) => entry.userId === userId)?.balance;
      // An account can outlive the Discord user, and it still has to be possible to empty it.
      if (!user && current === undefined) return res.status(404).json({ error: 'User not found' });
      if (user?.bot) return res.status(400).json({ error: 'Cannot modify bot balances' });

      const owned = current || 0;
      const balance = setTotal(userId, mode === 'add' ? owned + amount : mode === 'remove' ? owned - amount : amount);
      res.json({ success: true, userId, mode, amount, balance });
    } catch (err) {
      console.error('Economy adjust error:', err);
      res.status(500).json({ error: 'Failed to adjust balance' });
    }
  });

  // Lets one player, or everybody, take their next turn at everything right away.
  router.post('/api/guilds/:guildId/economy/cooldowns', requireAuth, requireGuildAdmin, requireBotOwner, requireTrustedOrigin, requireDashboardActionRateLimit, (req, res) => {
    try {
      const everyone = req.body?.everyone === true;
      const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
      if (!everyone && !/^\d{17,20}$/.test(userId)) return res.status(400).json({ error: 'userId is required' });
      const players = everyone ? getAccounts().map((entry) => entry.userId) : [userId];
      players.forEach(clearPlayerCooldowns);
      // A heist also makes its whole server wait, and that would keep the player from the next one.
      for (const guildId of everyone ? client.guilds.cache.keys() : [req.params.guildId]) clearGuildCooldown(guildId);
      return res.json({ success: true, players: players.length });
    } catch (err) {
      console.error('Economy cooldowns error:', err);
      return res.status(500).json({ error: 'Failed to reset waits' });
    }
  });

  return router;
}

module.exports = { createEconomyRouter };
