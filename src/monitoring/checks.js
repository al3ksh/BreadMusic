// @ts-check
// The checks that run by themselves: they look, and leave the talking to incidents.js.
const fs = require('node:fs');
const path = require('node:path');
const { countNodes, isDiscordConnected } = require('./connections');

const SERVICE_MS = 30 * 1000;
const MINUTE = 60 * 1000;
const DISK_MS = 10 * MINUTE;
/** How often Bread writes down that it is alive, to know later when it stopped. */
const ALIVE_MS = 5 * MINUTE;
const CRASH_LOOP_MS = 60 * MINUTE;
/** Failed calls in a row, not minutes: with nobody listening one timeout would look like an outage. */
const GEMINI_FAILURES = 3;

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '?';
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(gb >= 10 ? 0 : 1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

async function freeSpace(dataDir, statfs = fs.promises.statfs) {
  const stats = await statfs(dataDir);
  return Number(stats.bavail) * Number(stats.bsize);
}

/**
 * Autoplay and DMs call the same Gemini, so an answer to either one means it works.
 * @param {any[]} statuses
 */
function geminiTrouble(statuses) {
  const used = statuses.filter((status) => status?.enabled);
  const worst = used.reduce((most, status) => ((status.consecutiveFailures ?? 0) > (most?.consecutiveFailures ?? 0) ? status : most), null);
  if (!worst) return null;
  const answered = Math.max(0, ...used.map((status) => status.lastSuccessAt ?? 0));
  if (answered > (worst.lastFailureAt ?? 0)) return null;
  return { failures: worst.consecutiveFailures, reason: worst.lastError || '' };
}

/** @param {Record<string, any>} options */
function startChecks({
  client,
  incidents,
  store,
  playback,
  dataDir = path.join(process.cwd(), 'data'),
  diskMinBytes,
  rssMaxBytes,
  geminiStatuses = () => [],
  memory = () => process.memoryUsage().rss,
  statfs,
  now = Date.now,
}) {
  async function services() {
    if (isDiscordConnected(client)) await incidents.ok('discord');
    else await incidents.fail('discord');

    if (countNodes(client).connected > 0) await incidents.ok('lavalink');
    else await incidents.fail('lavalink', '', { threshold: 2 });

    const songs = playback.status();
    if (songs.failing) {
      await incidents.fail('playback', `${songs.failures} of the last ${songs.songs} songs failed.${songs.reason ? ` Last one: ${songs.reason}` : ''}`, { threshold: 1 });
    } else {
      await incidents.ok('playback');
    }

    const gemini = geminiTrouble(geminiStatuses());
    if (gemini && gemini.failures >= GEMINI_FAILURES) {
      await incidents.fail('gemini', gemini.reason, { threshold: 1 });
    } else if (!gemini) {
      await incidents.ok('gemini');
    }
    await incidents.retry();
  }

  async function memoryUse() {
    const used = memory();
    if (used > rssMaxBytes) await incidents.fail('memory', `${formatBytes(used)} in use, the limit is ${formatBytes(rssMaxBytes)}.`);
    else await incidents.ok('memory');
  }

  async function disk() {
    const free = await freeSpace(dataDir, statfs);
    if (free < diskMinBytes) await incidents.fail('disk', `${formatBytes(free)} left, the limit is ${formatBytes(diskMinBytes)}.`, { threshold: 2 });
    else await incidents.ok('disk');
  }

  const alive = () => store.set('run', { ...store.get('run'), aliveAt: now() });

  /** A run that never said goodbye crashed, lost power or was killed. */
  async function lastRun() {
    const previous = store.get('run');
    store.set('run', { startedAt: now(), aliveAt: now(), stopped: false, error: null });
    if (!previous || previous.stopped) return;
    await incidents.note('restart', {
      startedAt: previous.crashedAt ?? previous.aliveAt,
      detail: previous.error || 'No error was left behind: it was killed, ran out of memory or lost power.',
      joinMs: CRASH_LOOP_MS,
    });
  }

  const safely = (check) => () => Promise.resolve().then(check)
    .catch((error) => console.warn('[Alerts] A check failed:', error?.message ?? error));
  const timers = [
    setInterval(safely(services), SERVICE_MS),
    setInterval(safely(memoryUse), MINUTE),
    setInterval(safely(disk), DISK_MS),
    setInterval(safely(alive), ALIVE_MS),
  ];
  timers.forEach((timer) => timer.unref?.());

  return {
    checks: { services, memoryUse, disk, alive, lastRun: safely(lastRun) },
    stop() {
      timers.forEach((timer) => clearInterval(timer));
      const run = store.get('run');
      // A crash also shuts down in order, and it is still a crash.
      if (run && !run.crashedAt) store.set('run', { ...run, stopped: true });
    },
  };
}

module.exports = { formatBytes, freeSpace, geminiTrouble, startChecks };
