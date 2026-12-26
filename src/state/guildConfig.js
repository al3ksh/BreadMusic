// @ts-check
const { FileStore } = require('./fileStore');
const { CommandError } = require('../utils/commandError');

/**
 * @typedef {object} GuildConfig
 * @property {string | null} preferredSource
 * @property {string | null} djRoleId
 * @property {string | null} modRoleId
 * @property {string | null} playerTextChannelId
 * @property {number} maxVolume
 * @property {number} voteSkipPercent
 * @property {boolean} stayInChannel
 * @property {number} afkTimeout
 * @property {boolean} persistentQueue
 * @property {string | null} twentyFourSevenChannelId
 * @property {number} defaultVolume
 * @property {boolean} autoplay
 * @property {'inherit' | 'admin' | 'mod' | 'dj' | 'members'} activityControl
 * @property {boolean} voiceChannelStatus
 * @property {'admin' | 'mod' | 'members'} dashboardAccess
 * @property {boolean} openWithoutDJ
 * @property {boolean} fairQueue
 * @property {number} maxQueuedPerUser
 * @property {boolean} heistMole
 * @property {boolean} tidyMessages
 * @property {string | null} recapChannelId
 * @property {string | null} townChannelId
 */

/** @type {GuildConfig} */
const DEFAULT_CONFIG = {
  preferredSource: null,
  djRoleId: null,
  modRoleId: null,
  // null = use the command/player context, "disabled" = never send player messages.
  playerTextChannelId: null,
  maxVolume: 100,
  voteSkipPercent: 0.6,
  stayInChannel: false,
  afkTimeout: 2.5 * 60 * 1000,
  persistentQueue: false,
  twentyFourSevenChannelId: null,
  defaultVolume: 100,
  autoplay: false,
  activityControl: 'inherit',
  voiceChannelStatus: true,
  dashboardAccess: 'admin',
  // With no DJ in the bot's voice channel, the people listening there can control playback.
  openWithoutDJ: true,
  // Requested tracks take turns between the people who queued them.
  fairQueue: false,
  // How many tracks one person may have waiting in the queue at once. 0 means no limit; DJs are never limited.
  maxQueuedPerUser: 0,
  // In a /heist of three or more, one person may secretly be working for the bank.
  heistMole: false,
  // Answers and finished games are deleted a few minutes after the last press on them.
  tidyMessages: true,
  // Where the monthly recap card is posted; null keeps it off.
  recapChannelId: null,
  // Where the daily paper about the town's games is posted; null keeps it off.
  townChannelId: null,
};

const DASHBOARD_ACCESS_LEVELS = new Set(['admin', 'mod', 'members']);
const ACTIVITY_CONTROL_MODES = new Set(['inherit', 'admin', 'mod', 'dj', 'members']);

const OLD_DEFAULT_AFK_TIMEOUT = 5 * 60 * 1000;

const configStore = new FileStore('configs.json', {});

function normalizeVolumeConfig(config) {
  const normalized = { ...config };
  normalized.maxVolume = Math.max(10, Math.min(500, Number(normalized.maxVolume) || DEFAULT_CONFIG.maxVolume));
  normalized.defaultVolume = Math.max(0, Math.min(
    100,
    normalized.maxVolume,
    Number.isFinite(normalized.defaultVolume) ? normalized.defaultVolume : DEFAULT_CONFIG.defaultVolume,
  ));
  // Autoplay used to offer several modes; there is one now.
  delete normalized.autoplayMode;
  // Legacy 'dj' dashboard access becomes 'mod'; the DJ role stays music-only.
  if (normalized.dashboardAccess === 'dj') {
    normalized.dashboardAccess = 'mod';
    if (!normalized.modRoleId && normalized.djRoleId) {
      normalized.modRoleId = normalized.djRoleId;
    }
  }
  if (!DASHBOARD_ACCESS_LEVELS.has(normalized.dashboardAccess)) {
    normalized.dashboardAccess = DEFAULT_CONFIG.dashboardAccess;
  }
  if (!ACTIVITY_CONTROL_MODES.has(normalized.activityControl)) {
    normalized.activityControl = DEFAULT_CONFIG.activityControl;
  }
  normalized.maxQueuedPerUser = Math.max(0, Math.min(50, Math.trunc(Number(normalized.maxQueuedPerUser) || 0)));
  return normalized;
}

/**
 * @param {string | null | undefined} guildId
 * @returns {GuildConfig}
 */
function getConfig(guildId) {
  if (!guildId) return { ...DEFAULT_CONFIG };
  const stored = configStore.get(guildId, {});
  const merged = normalizeVolumeConfig({ ...DEFAULT_CONFIG, ...stored });

  let shouldPersist = false;
  if (typeof stored.afkTimeout === 'undefined') {
    shouldPersist = true;
  } else if (stored.afkTimeout === OLD_DEFAULT_AFK_TIMEOUT) {
    merged.afkTimeout = DEFAULT_CONFIG.afkTimeout;
    shouldPersist = true;
  }

  if (shouldPersist) {
    configStore.set(guildId, { ...stored, afkTimeout: merged.afkTimeout });
  }

  return merged;
}

/**
 * @param {string} guildId
 * @param {Partial<GuildConfig>} partial
 * @returns {GuildConfig | undefined}
 */
function setConfig(guildId, partial) {
  if (!guildId) return;
  const updated = normalizeVolumeConfig({ ...getConfig(guildId), ...partial });
  configStore.set(guildId, updated);
  return updated;
}

function deleteConfig(guildId) {
  configStore.delete(guildId);
}

function hasDJPermissions(member, guildConfig) {
  if (!member) return false;
  if (member.permissions.has('Administrator')) return true;
  if (guildConfig.djRoleId && member.roles.cache.has(guildConfig.djRoleId)) {
    return true;
  }

  if (member.permissions.has('ManageGuild') || member.permissions.has('MuteMembers')) {
    return true;
  }

  return false;
}

// A deafened DJ is not listening, so an admin parked in the channel does not hold the room.
function isDJListening(voiceChannel, guildConfig) {
  return Boolean(voiceChannel?.members?.some?.((member) => !member.user?.bot
    && !member.voice?.deaf
    && hasDJPermissions(member, guildConfig)));
}

// The DJ role only holds back the room while a DJ is in it. When nobody with DJ permissions
// listens in the bot's voice channel, everyone listening there may act as one.
function canActAsDJ(member, guildConfig) {
  if (!guildConfig?.djRoleId) return true;
  if (hasDJPermissions(member, guildConfig)) return true;
  if (guildConfig.openWithoutDJ === false) return false;
  const botChannel = member?.guild?.members?.me?.voice?.channel;
  if (!botChannel || member.voice?.channelId !== botChannel.id) return false;
  return !isDJListening(botChannel, guildConfig);
}

function assertDJ(interaction, guildConfig) {
  if (canActAsDJ(interaction.member, guildConfig)) return;
  throw new CommandError(guildConfig.openWithoutDJ === false
    ? 'This command requires the DJ role or Manage Guild permission.'
    : 'A DJ is listening, so this needs the DJ role or Manage Guild permission.');
}

function formatConfig(config) {
  return [
    `preferredSource: ${config.preferredSource ?? 'auto'}`,
    `djRoleId: ${config.djRoleId ?? 'none'}`,
    `modRoleId: ${config.modRoleId ?? 'none'}`,
    `playerTextChannelId: ${config.playerTextChannelId === 'disabled' ? 'disabled' : config.playerTextChannelId ?? 'default'}`,
    `maxVolume: ${config.maxVolume}`,
    `voteSkipPercent: ${(config.voteSkipPercent * 100).toFixed(0)}%`,
    `openWithoutDJ: ${config.openWithoutDJ === false ? 'no' : 'yes'}`,
    `fairQueue: ${config.fairQueue ? 'yes' : 'no'}`,
    `maxQueuedPerUser: ${config.maxQueuedPerUser ? config.maxQueuedPerUser : 'no limit'}`,
    `heistMole: ${config.heistMole ? 'yes' : 'no'}`,
    `tidyMessages: ${config.tidyMessages ? 'yes' : 'no'}`,
    `stayInChannel (24/7): ${config.stayInChannel ? 'yes' : 'no'}`,
    `afkTimeout: ${(config.afkTimeout / 60000).toFixed(1)} min`,
    `persistentQueue: ${config.persistentQueue ? 'yes' : 'no'}`,
    `twentyFourSevenChannelId: ${config.twentyFourSevenChannelId ?? 'none'}`,
    `recapChannelId: ${config.recapChannelId ?? 'off'}`,
    `townChannelId: ${config.townChannelId ?? 'off'}`,
    `defaultVolume: ${config.defaultVolume}`,
    `autoplay: ${config.autoplay ? 'yes' : 'no'}`,
    `activityControl: ${config.activityControl}`,
    `voiceChannelStatus: ${config.voiceChannelStatus ? 'yes' : 'no'}`,
    `dashboardAccess: ${config.dashboardAccess}`,
  ].join('\n');
}

/** @returns {[string, GuildConfig][]} */
function listConfigs() {
  return configStore.entries().map(([guildId, data]) => [guildId, normalizeVolumeConfig({ ...DEFAULT_CONFIG, ...data })]);
}

module.exports = {
  getConfig,
  setConfig,
  deleteConfig,
  hasDJPermissions,
  isDJListening,
  canActAsDJ,
  assertDJ,
  formatConfig,
  listConfigs,
  DEFAULT_CONFIG,
  normalizeVolumeConfig,
  ACTIVITY_CONTROL_MODES,
};
