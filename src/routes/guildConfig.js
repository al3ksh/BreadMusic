// @ts-check
const express = require('express');
const { setPlayerVolume } = require('../music/volume');

function createGuildConfigRouter({
  client,
  discordApi,
  requireAuth,
  requirePlayerAccess,
  requireGuildAdmin,
  requireTrustedOrigin,
  requireDashboardActionRateLimit,
  refreshAccessToken,
  getRequestUser,
  isGuildAllowed,
  resolveDashboardCapabilities,
  getConfig,
  setConfig,
  deleteConfig,
  isUsableTextChannel,
  resolvePlayerTextChannelId,
  clearVoiceTrackStatus,
  setVoiceTrackStatus,
  savePlayerState,
  broadcastPlayerUpdate,
  playerTextChannelDisabled,
  rebuildProfileFromHistory,
  scheduleAutoplayPrefetch,
  setAutoplay,
  getDeezerStatus,
}) {
  const router = express.Router();

  router.get('/api/guilds', requireAuth, async (req, res) => {
    try {
      let accessToken = req.session.user.accessToken;

      const refreshSessionToken = async () => {
        const refreshed = await refreshAccessToken(req.session.user.refreshToken);
        if (!refreshed) return null;

        req.session.user = {
          ...req.session.user,
          accessToken: refreshed.access_token,
          refreshToken: refreshed.refresh_token || req.session.user.refreshToken,
          tokenExpires: Date.now() + refreshed.expires_in * 1000,
        };
        await new Promise((resolve, reject) => {
          req.session.save((error) => (error ? reject(error) : resolve()));
        });
        return refreshed.access_token;
      };

      if (Date.now() > (req.session.user.tokenExpires || 0)) {
        accessToken = await refreshSessionToken() || accessToken;
      }

      const MANAGE_GUILD = BigInt(0x20);
      const botGuildIds = new Set(client.guilds.cache.keys());

      async function mapGuilds(discordGuilds) {
        const mapped = await Promise.all(discordGuilds.map(async (g) => {
          const guild = client.guilds.cache.get(g.id);
          const guildAllowed = isGuildAllowed(client.guildAccess, g.id);
          if (!guildAllowed) return null;

          const oauthAdmin = (BigInt(g.permissions) & MANAGE_GUILD) === MANAGE_GUILD;
          let capabilities = {
            accessLevel: oauthAdmin ? 'admin' : 'member',
            dashboardAccess: 'admin',
            canAccess: oauthAdmin,
          };

          if (guild) {
            let member = guild.members.cache.get(getRequestUser(req).id);
            if (!member) member = await guild.members.fetch(getRequestUser(req).id).catch(() => null);
            if (member) capabilities = resolveDashboardCapabilities(member, getConfig(g.id));
          }

          return {
            id: g.id,
            name: g.name,
            icon: g.icon,
            permissions: g.permissions,
            member_count: g.approximate_member_count || 0,
            bot_present: botGuildIds.has(g.id),
            access_level: capabilities.accessLevel,
            dashboard_access: capabilities.dashboardAccess,
            can_access: capabilities.canAccess,
            can_invite: oauthAdmin,
          };
        }));

        return mapped
          .filter(Boolean)
          .filter((g) => (g.bot_present ? g.can_access : g.can_invite))
          .sort((a, b) => b.bot_present - a.bot_present);
      }

      const fetchGuilds = (token) => fetch(`${discordApi}/users/@me/guilds?with_counts=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      let guildsRes = await fetchGuilds(accessToken);

      if (guildsRes.status === 401) {
        const refreshedAccessToken = await refreshSessionToken();
        if (!refreshedAccessToken) {
          console.warn('Guilds fetch rejected the access token and session refresh failed');
          await new Promise((resolve) => req.session.destroy(() => resolve()));
          res.clearCookie('bread.sid');
          return res.status(401).json({ error: 'Discord session expired', reauth: true });
        }
        accessToken = refreshedAccessToken;
        guildsRes = await fetchGuilds(accessToken);
      }

      if (!guildsRes.ok) {
        if (guildsRes.status === 429) {
          /** @type {any} */
          const body = await guildsRes.json().catch(() => ({}));
          const retryMs = Math.ceil((body.retry_after || 1) * 1000) + 500;
          await new Promise((resolve) => setTimeout(resolve, retryMs));
          const retryRes = await fetchGuilds(accessToken);
          if (retryRes.ok) {
            return res.json(await mapGuilds(await retryRes.json()));
          }
        }
        const errBody = await guildsRes.json().catch(() => ({}));
        console.error('Guilds fetch failed:', guildsRes.status, errBody);
        return res.status(502).json({ error: `Failed to fetch guilds: ${guildsRes.status}` });
      }

      const guilds = await mapGuilds(await guildsRes.json());
      res.json(guilds);
    } catch (err) {
      console.error('Guilds fetch error:', err);
      res.status(500).json({ error: 'Failed to fetch guilds' });
    }
  });

  router.get('/api/guilds/:guildId/access', requireAuth, requirePlayerAccess, (req, res) => {
    res.json(req.dashboardCapabilities);
  });

  router.get('/api/guilds/:guildId/config', requireAuth, requireGuildAdmin, (req, res) => {
    const config = getConfig(req.params.guildId);
    const guild = client.guilds.cache.get(req.params.guildId);

    let djRoleName = null;
    let modRoleName = null;
    let twentyFourSevenChannelName = null;
    let playerTextChannelName = null;
    const recapChannelName = guild?.channels.cache.get(config.recapChannelId)?.name ?? null;
    const townChannelName = guild?.channels.cache.get(config.townChannelId)?.name ?? null;

    if (config.djRoleId && guild) {
      const role = guild.roles.cache.get(config.djRoleId);
      djRoleName = role ? role.name : null;
    }

    if (config.modRoleId && guild) {
      const role = guild.roles.cache.get(config.modRoleId);
      modRoleName = role ? role.name : null;
    }

    if (config.twentyFourSevenChannelId && guild) {
      const channel = guild.channels.cache.get(config.twentyFourSevenChannelId);
      twentyFourSevenChannelName = channel ? channel.name : null;
    }

    if (config.playerTextChannelId && config.playerTextChannelId !== playerTextChannelDisabled && guild) {
      const channel = guild.channels.cache.get(config.playerTextChannelId);
      playerTextChannelName = channel ? channel.name : null;
    }

    res.json({
      preferredSource: config.preferredSource,
      djRoleId: config.djRoleId,
      djRoleName,
      modRoleId: config.modRoleId,
      modRoleName,
      maxVolume: config.maxVolume,
      voteSkipPercent: config.voteSkipPercent,
      stayInChannel: config.stayInChannel,
      afkTimeout: config.afkTimeout,
      persistentQueue: config.persistentQueue,
      twentyFourSevenChannelId: config.twentyFourSevenChannelId,
      twentyFourSevenChannelName,
      playerTextChannelId: config.playerTextChannelId,
      playerTextChannelName,
      recapChannelId: config.recapChannelId,
      recapChannelName,
      townChannelId: config.townChannelId,
      townChannelName,
      defaultVolume: config.defaultVolume,
      autoplay: config.autoplay,
      deezer: getDeezerStatus(),
      activityControl: config.activityControl,
      voiceChannelStatus: config.voiceChannelStatus,
      openWithoutDJ: config.openWithoutDJ,
      fairQueue: config.fairQueue,
      maxQueuedPerUser: config.maxQueuedPerUser,
      heistMole: config.heistMole,
      tidyMessages: config.tidyMessages,
      dashboardAccess: config.dashboardAccess,
    });
  });

  router.put('/api/guilds/:guildId/config', requireAuth, requireGuildAdmin, requireTrustedOrigin, requireDashboardActionRateLimit, async (req, res) => {
    const updates = {};
    const body = req.body;
    const guildId = req.params.guildId;
    const guild = client.guilds.cache.get(guildId);
    const previousConfig = getConfig(guildId);

    if (typeof body.djRoleId === 'string') updates.djRoleId = body.djRoleId || null;
    if (typeof body.modRoleId === 'string') updates.modRoleId = body.modRoleId || null;
    if (Object.prototype.hasOwnProperty.call(body, 'playerTextChannelId')) {
      const channelId = body.playerTextChannelId || null;
      if (channelId && channelId !== playerTextChannelDisabled) {
        const channel = guild?.channels?.cache?.get(channelId);
        if (!isUsableTextChannel(channel)) {
          return res.status(400).json({ error: 'Invalid player text channel' });
        }
      }
      updates.playerTextChannelId = channelId;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'recapChannelId')) {
      const channelId = body.recapChannelId || null;
      // The page sends every setting back, so a channel deleted since then must not block saving.
      if (channelId && channelId !== previousConfig.recapChannelId && !isUsableTextChannel(guild?.channels?.cache?.get(channelId))) {
        return res.status(400).json({ error: 'Bread cannot post in the recap channel' });
      }
      updates.recapChannelId = channelId;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'townChannelId')) {
      const channelId = body.townChannelId || null;
      if (channelId && channelId !== previousConfig.townChannelId && !isUsableTextChannel(guild?.channels?.cache?.get(channelId))) {
        return res.status(400).json({ error: 'Bread cannot post in the town channel' });
      }
      updates.townChannelId = channelId;
    }
    if (typeof body.maxVolume === 'number') updates.maxVolume = Math.max(10, Math.min(500, body.maxVolume));
    if (typeof body.voteSkipPercent === 'number') updates.voteSkipPercent = Math.min(Math.max(body.voteSkipPercent, 0.1), 1);
    if (typeof body.stayInChannel === 'boolean') updates.stayInChannel = body.stayInChannel;
    if (typeof body.twentyFourSevenChannelId === 'string') updates.twentyFourSevenChannelId = body.twentyFourSevenChannelId || null;
    if (typeof body.afkTimeout === 'number') updates.afkTimeout = Math.max(60000, body.afkTimeout);
    if (typeof body.persistentQueue === 'boolean') updates.persistentQueue = body.persistentQueue;
    if (typeof body.preferredSource === 'string') updates.preferredSource = body.preferredSource || null;
    // Autoplay goes through setAutoplay below so turning it off also drops its prepared pick.
    const autoplayChanged = typeof body.autoplay === 'boolean' && body.autoplay !== Boolean(previousConfig.autoplay);
    if (typeof body.activityControl === 'string' && ['inherit', 'admin', 'mod', 'dj', 'members'].includes(body.activityControl)) {
      updates.activityControl = body.activityControl;
    }
    if (typeof body.dashboardAccess === 'string') {
      updates.dashboardAccess = body.dashboardAccess === 'dj' ? 'mod' : body.dashboardAccess;
    }
    if (typeof body.voiceChannelStatus === 'boolean') updates.voiceChannelStatus = body.voiceChannelStatus;
    if (typeof body.openWithoutDJ === 'boolean') updates.openWithoutDJ = body.openWithoutDJ;
    if (typeof body.fairQueue === 'boolean') updates.fairQueue = body.fairQueue;
    if (typeof body.heistMole === 'boolean') updates.heistMole = body.heistMole;
    if (typeof body.tidyMessages === 'boolean') updates.tidyMessages = body.tidyMessages;
    if (Number.isFinite(body.maxQueuedPerUser)) updates.maxQueuedPerUser = body.maxQueuedPerUser;
    if (typeof body.defaultVolume === 'number') updates.defaultVolume = Math.max(0, Math.min(100, body.defaultVolume));

    let updated = setConfig(guildId, updates);

    if (autoplayChanged) {
      setAutoplay(guildId, body.autoplay);
      updated = getConfig(guildId);
      const player = client.lavalink?.players?.get(guildId);
      if (player) {
        if (updated.autoplay && player.queue.current) scheduleAutoplayPrefetch(player, player.queue.current, client);
        await client.musicUI?.refresh(player).catch(() => {});
      }
      broadcastPlayerUpdate(guildId);
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'maxVolume')) {
      const player = client.lavalink?.players?.get(guildId);
      if (player && Number.isFinite(player.volume) && player.volume > updated.maxVolume) {
        await setPlayerVolume(player, updated.maxVolume);
        await savePlayerState(player).catch(() => {});
        await client.musicUI?.refresh(player).catch(() => {});
        broadcastPlayerUpdate(guildId);
      }
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'playerTextChannelId')) {
      const player = client.lavalink?.players?.get(guildId);
      const preferredTextChannelId = resolvePlayerTextChannelId(guild, updated.playerTextChannelId, player?.textChannelId ?? null);
      if (player && player.textChannelId !== preferredTextChannelId) {
        player.textChannelId = preferredTextChannelId;
      }

      if (updates.playerTextChannelId !== previousConfig.playerTextChannelId) {
        await client.musicUI?.clear(guildId).catch(() => {});
        if (player && preferredTextChannelId && player.queue.current) {
          await client.musicUI?.refresh(player).catch(() => {});
        }
      }
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'voiceChannelStatus')) {
      const player = client.lavalink?.players?.get(guildId);
      if (!updated.voiceChannelStatus && player) {
        await clearVoiceTrackStatus(client, player);
      } else if (updated.voiceChannelStatus && player?.queue.current) {
        await setVoiceTrackStatus(client, player, player.queue.current);
      }
    }

    res.json({ success: true, config: updated });
  });

  router.post('/api/guilds/:guildId/config/reset', requireAuth, requireGuildAdmin, requireTrustedOrigin, requireDashboardActionRateLimit, async (req, res) => {
    const guildId = req.params.guildId;
    deleteConfig(guildId);
    const fresh = getConfig(guildId);
    const player = client.lavalink?.players?.get(guildId);
    if (player && Number.isFinite(player.volume) && player.volume > fresh.maxVolume) {
      await setPlayerVolume(player, fresh.maxVolume);
      await savePlayerState(player).catch(() => {});
      await client.musicUI?.refresh(player).catch(() => {});
      broadcastPlayerUpdate(guildId);
    }
    if (fresh.voiceChannelStatus && player?.queue.current) {
      await setVoiceTrackStatus(client, player, player.queue.current);
    }
    res.json({ success: true, config: fresh });
  });

  router.post('/api/guilds/:guildId/autoplay/rebuild', requireAuth, requireGuildAdmin, requireTrustedOrigin, requireDashboardActionRateLimit, async (req, res) => {
    const guildId = req.params.guildId;
    const result = rebuildProfileFromHistory(guildId);
    // The rebuild drops the prepared pick; prepare a fresh one from the new seeds.
    const player = client.lavalink?.players?.get(guildId);
    if (player?.queue?.current) scheduleAutoplayPrefetch(player, player.queue.current, client);
    broadcastPlayerUpdate(guildId);
    res.json({ success: true, seeds: result.seeds });
  });

  return router;
}

module.exports = { createGuildConfigRouter };
