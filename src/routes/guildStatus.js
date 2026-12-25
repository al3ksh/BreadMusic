// @ts-check
const express = require('express');

const INSIGHTS_FRESH_MS = 30_000;
const MAX_COUNTED = 100;

function createGuildStatusRouter({
  client,
  requireAuth,
  requireGuildAccess,
  getConfig,
  getGuildInsights,
  isUsableTextChannel,
}) {
  const router = express.Router();
  /** Adding up a month of listening takes a while, and every open dashboard asks for the same sums. */
  const counted = new Map();

  router.get('/api/guilds/:guildId/health', requireAuth, requireGuildAccess, (req, res) => {
    const guildId = req.params.guildId;
    const guild = client.guilds.cache.get(guildId);
    const player = client.lavalink?.players?.get(guildId) ?? null;
    const config = getConfig(guildId);

    const configuredChannelId = config.playerTextChannelId || null;
    const configuredChannel = configuredChannelId && guild ? guild.channels.cache.get(configuredChannelId) : null;
    const configuredChannelSendable = configuredChannel ? isUsableTextChannel(configuredChannel) : false;

    let totalNodes = 0;
    let connectedNodes = 0;
    const nodes = client.lavalink?.nodeManager?.nodes;
    if (nodes) {
      for (const node of nodes.values()) {
        totalNodes += 1;
        if (node.connected) connectedNodes += 1;
      }
    }

    res.json({
      api: {
        ok: true,
        timestamp: Date.now(),
      },
      discord: {
        ok: client.isReady(),
        wsStatusCode: client.ws?.status ?? null,
        ping: Number.isFinite(client.ws?.ping) ? Math.round(client.ws.ping) : null,
      },
      lavalink: {
        ok: connectedNodes > 0,
        connectedNodes,
        totalNodes,
      },
      player: {
        exists: Boolean(player),
        connected: Boolean(player?.voiceChannelId),
      },
      playerMessageChannel: {
        configured: Boolean(configuredChannelId),
        channelId: configuredChannelId,
        channelName: configuredChannel?.name ?? null,
        sendable: configuredChannelId ? configuredChannelSendable : null,
      },
    });
  });

  router.get('/api/guilds/:guildId/insights', requireAuth, requireGuildAccess, (req, res) => {
    const guildId = req.params.guildId;
    const requested = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(requested) ? Math.max(1, Math.min(25, requested)) : 5;
    const requestedRange = typeof req.query.range === 'string' ? req.query.range : 'all';
    const range = ['24h', '7d', 'all'].includes(requestedRange) ? requestedRange : 'all';

    const key = `${guildId}:${limit}:${range}`;
    const now = Date.now();
    let entry = counted.get(key);
    if (!entry || now - entry.at >= INSIGHTS_FRESH_MS) {
      entry = { at: now, insights: getGuildInsights(guildId, { limit, range }) };
      counted.delete(key);
      counted.set(key, entry);
      if (counted.size > MAX_COUNTED) counted.delete(counted.keys().next().value);
    }
    res.json(entry.insights);
  });

  return router;
}

module.exports = { createGuildStatusRouter };
