// @ts-check
const { AttachmentBuilder, EmbedBuilder } = require('discord.js');
const { currentMonthKey, getMonthInsights, monthClock, previousMonthKey } = require('../state/analyticsStore');
const { FileStore } = require('../state/fileStore');
const { BRAND_COLORS } = require('../theme');
const { renderSvg } = require('./card');
const { loadModel } = require('./panel');
const { buildView } = require('./views');

// Posts last month's recap card to the channel a server picked in its settings.
const CHECK_INTERVAL_MS = 20 * 60 * 1000;
// Detailed history is kept for 35 days, so after the 4th the start of a month is already gone.
const LAST_SEND_DAY = 4;
// Lunch time in STATS_TIME_ZONE rather than a ping at midnight.
const SEND_HOUR = 12;

const sentStore = new FileStore('recaps.json', {});

function canPost(channel) {
  if (!channel?.isTextBased?.()) return false;
  return typeof channel.isSendable === 'function' ? channel.isSendable() : true;
}

function isRecapDue(now) {
  const { day, hour } = monthClock(now);
  return day <= LAST_SEND_DAY && (day > 1 || hour >= SEND_HOUR);
}

async function buildRecapMessage(guild, month) {
  const model = await loadModel({ guild, guildId: guild.id, target: null, view: 'month', range: 'all', month });
  const { svg, text } = buildView('month', model);
  const content = `**${model.monthLabel}** in music on this server`;
  try {
    const image = await renderSvg(svg);
    return { content, files: [new AttachmentBuilder(image, { name: `bread-recap-${month}.png` })] };
  } catch (error) {
    console.warn('[Recap] Image render failed, sending text instead:', error.message);
    return { content, embeds: [new EmbedBuilder().setColor(BRAND_COLORS.primary).setDescription(text.slice(0, 4000))] };
  }
}

/**
 * @param {{ client: any, listConfigs: () => [string, any][], isAllowed?: (guildId: string) => boolean, now?: () => number }} options
 */
function createRecapScheduler({ client, listConfigs, isAllowed = () => true, now = Date.now }) {
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;
  let running = false;

  async function check() {
    const at = now();
    if (running || !isRecapDue(at)) return 0;
    running = true;
    let sent = 0;
    try {
      const month = previousMonthKey(currentMonthKey(at));
      for (const [guildId, config] of listConfigs()) {
        if (!config.recapChannelId || !isAllowed(guildId) || sentStore.get(guildId, null) === month) continue;
        const guild = client.guilds.cache.get(guildId);
        const channel = guild?.channels.cache.get(config.recapChannelId);
        // A missing permission may be fixed before the 4th, so it is not marked as sent.
        if (!canPost(channel)) continue;
        if (getMonthInsights(guildId, month).summary.totalPlays === 0) continue;
        try {
          await channel.send(await buildRecapMessage(guild, month));
          sentStore.set(guildId, month);
          sent += 1;
        } catch (error) {
          console.error(`[Recap] Could not post in ${guildId}:`, error.message);
        }
      }
    } finally {
      running = false;
    }
    return sent;
  }

  function run() {
    if (timer) return;
    const safeCheck = () => void check().catch((error) => console.error('[Recap] Check failed:', error.message));
    timer = setInterval(safeCheck, CHECK_INTERVAL_MS);
    timer.unref?.();
    safeCheck();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { check, run, stop };
}

module.exports = { buildRecapMessage, createRecapScheduler, isRecapDue };
