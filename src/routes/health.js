// @ts-check
const express = require('express');
const { countNodes, isDiscordConnected } = require('../monitoring/connections');

function createHealthRouter(client) {
  const router = express.Router();

  router.get('/api/healthz', (_req, res) => {
    const { total: totalNodes, connected: connectedNodes } = countNodes(client);
    const discordReady = isDiscordConnected(client);
    const lavalinkReady = connectedNodes > 0;
    const ok = discordReady && lavalinkReady;

    res.status(ok ? 200 : 503).json({
      ok,
      api: { ok: true },
      discord: {
        ok: discordReady,
        wsStatusCode: client.ws?.status ?? null,
      },
      lavalink: {
        ok: lavalinkReady,
        connectedNodes,
        totalNodes,
      },
      timestamp: Date.now(),
    });
  });

  return router;
}

module.exports = { createHealthRouter };
