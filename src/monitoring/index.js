// @ts-check
// Puts the monitoring together for the bot, and lets /health look at the same numbers.
const path = require('node:path');
const { FileStore } = require('../state/fileStore');
const { fetchApplicationOwnerId } = require('../utils/applicationOwner');
const { incidentCard } = require('./cards');
const { formatBytes, freeSpace, startChecks } = require('./checks');
const { createIncidents } = require('./incidents');
const { createPlaybackHealth } = require('./playbackHealth');

/** @type {ReturnType<typeof createMonitor> | null} */
let monitor = null;

/**
 * @param {any} client
 * @param {{ enabled: boolean, dmUserId: string | null, diskMinBytes: number, rssMaxBytes: number }} alerts
 * @param {{ store?: any, geminiStatuses?: () => any[], dataDir?: string, now?: () => number }} [options]
 */
function createMonitor(client, alerts, {
  store = new FileStore('monitoring.json', {}),
  geminiStatuses = () => [],
  dataDir = path.join(process.cwd(), 'data'),
  now = Date.now,
} = {}) {
  let ownerId = alerts.dmUserId;
  /** @type {ReturnType<typeof startChecks> | null} */
  let running = null;

  async function owner() {
    ownerId ??= await fetchApplicationOwnerId(client);
    return ownerId;
  }

  const playback = createPlaybackHealth({ store, now });
  const incidents = createIncidents({
    store,
    now,
    async send(incident, about) {
      const id = await owner();
      if (!id) throw new Error('nobody to send alerts to');
      const user = await client.users.fetch(id);
      const message = await user.send(incidentCard(incident, about));
      return { channelId: message.channelId, messageId: message.id };
    },
    async edit(incident, about) {
      const user = await client.users.fetch(await owner());
      const channel = user.dmChannel ?? await user.createDM();
      await channel.messages.edit(incident.sent?.messageId, incidentCard(incident, about));
    },
  });

  return {
    playback,
    incidents,
    isOwner: async (userId) => userId === await owner().catch(() => null),
    async start() {
      if (running || !alerts.enabled) return;
      running = startChecks({ client, incidents, store, playback, dataDir, geminiStatuses, diskMinBytes: alerts.diskMinBytes, rssMaxBytes: alerts.rssMaxBytes, now });
      await running.checks.lastRun();
    },
    stop() {
      running?.stop();
      running = null;
    },
    /** Called on the way down, so the next run can say what happened. */
    crashed(error) {
      const text = `${error?.name || 'Error'}: ${error?.message || error}`.replace(/\s+/g, ' ').slice(0, 200);
      store.set('run', { ...store.get('run'), crashedAt: now(), error: text });
    },
    async machine() {
      const free = await freeSpace(dataDir).catch(() => NaN);
      return {
        memory: `${formatBytes(process.memoryUsage().rss)} of memory, an alert at ${formatBytes(alerts.rssMaxBytes)}`,
        disk: `${formatBytes(free)} free on the disk`,
      };
    },
    geminiStatuses,
  };
}

module.exports = {
  createMonitor,
  /** @param {ReturnType<typeof createMonitor>} next */
  setMonitor: (next) => { monitor = next; },
  getMonitor: () => monitor,
};
