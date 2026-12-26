// @ts-check
const { AttachmentBuilder } = require('discord.js');
const { currentMonthKey, getGuildInsights, getMonthInsights, getOriginInsights, getUserInsights } = require('../state/analyticsStore');
const { getArcadeStats, getGuildArcadeStats } = require('../games/arcadeStats');
const { ambientOf, attachArtwork } = require('./artwork');
const { renderSvg } = require('./card');
const { VIEWS, buildView, monthLabel } = require('./views');

const COMPONENT_PREFIX = 'stats:';
const RANGES = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  all: 'All time',
};
// These views have a period of their own, so the range buttons would do nothing there.
const FIXED_RANGE_LABELS = { arcade: 'All time', month: 'This month', games: 'Last bets' };
const VIEW_KEYS = Object.keys(VIEWS);

function normalizeView(view) {
  return VIEW_KEYS.includes(view) ? view : 'overview';
}

function normalizeRange(range) {
  return Object.hasOwn(RANGES, range) ? range : 'all';
}

// customIds carry everything needed to redraw: who may click, whose stats, which view and range.
function buildCustomId(action, { ownerId, targetId, view, range }) {
  const parts = [action, ownerId, targetId || '-'];
  if (action === 'range') parts.push(view);
  parts.push(range);
  return `${COMPONENT_PREFIX}${parts.join(':')}`;
}

function parseCustomId(customId) {
  const parts = String(customId).slice(COMPONENT_PREFIX.length).split(':');
  const [action, ownerId, target] = parts;
  if (action === 'view' && parts.length === 4) {
    return { action, ownerId, targetId: target === '-' ? null : target, view: null, range: normalizeRange(parts[3]) };
  }
  if (action === 'range' && parts.length === 5) {
    return { action, ownerId, targetId: target === '-' ? null : target, view: normalizeView(parts[3]), range: normalizeRange(parts[4]) };
  }
  return null;
}

function buildComponents(context, state) {
  const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = context;
  const select = new StringSelectMenuBuilder()
    .setCustomId(buildCustomId('view', state))
    .setPlaceholder('Switch view')
    .addOptions(VIEW_KEYS.map((key) => ({
      label: VIEWS[key].label,
      description: VIEWS[key].description,
      emoji: VIEWS[key].emoji,
      value: key,
      default: key === state.view,
    })));
  const rangeButtons = Object.entries(RANGES).map(([range, label]) => new ButtonBuilder()
    .setCustomId(buildCustomId('range', { ...state, range }))
    .setLabel(label)
    .setStyle(range === state.range ? ButtonStyle.Primary : ButtonStyle.Secondary)
    .setDisabled(Object.hasOwn(FIXED_RANGE_LABELS, state.view) || range === state.range));
  return [
    new ActionRowBuilder().addComponents(select),
    new ActionRowBuilder().addComponents(rangeButtons),
  ];
}

function displayName(user, member) {
  return member?.displayName || user?.globalName || user?.username || 'Unknown member';
}

async function resolveName(guild, userId, fallback) {
  const member = guild?.members?.cache?.get(userId)
    || await guild?.members?.fetch?.(userId).catch(() => null);
  return member?.displayName || member?.user?.globalName || member?.user?.username || fallback || 'Unknown player';
}

function playsModel(insights, isMember) {
  const { details } = insights;
  return {
    plays: isMember ? insights.totalRequests : insights.summary.totalPlays,
    listenedMs: details.listenedMs,
    uniqueTracks: insights.summary?.uniqueTracks ?? 0,
    uniqueUsers: insights.summary?.uniqueUsers ?? 0,
    activeDays: details.activeDays,
    streak: details.longestStreakDays,
    avgPerDay: details.averagePerActiveDay || 0,
    autoplayPlays: details.autoplayPlays,
    retainedPlays: details.retainedEventCount,
    historyScoped: Boolean(details.historyScoped),
    retentionDays: insights.detailedHistoryDays,
    trend: insights.trend14d || [],
    hourCounts: details.hourCounts || Array(24).fill(0),
    weekdayCounts: details.weekdayCounts || Array(7).fill(0),
    mostActiveHour: details.mostActiveHour,
    timeZone: details.timeZone || 'UTC',
  };
}

const defaultData = {
  getGuildInsights,
  getUserInsights,
  getOriginInsights,
  getMonthInsights,
  getArcadeStats,
  getGuildArcadeStats,
  attachArtwork,
};

// Gathers the numbers one view needs; kept separate from drawing so it can be tested.
/**
 * @param {{ guild?: any, guildId: string, target?: any, view: string, range: string, getBalance?: Function, month?: string, data?: any }} options
 * @returns {Promise<any>}
 */
async function loadModel({ guild, guildId, target, view, range, getBalance, month, data = defaultData }) {
  const isMember = Boolean(target);
  const base = {
    isMember,
    subject: isMember ? displayName(target.user, target.member) : (guild?.name || 'This server'),
    rangeLabel: RANGES[range],
  };

  if (view === 'arcade') {
    if (isMember) {
      const balance = typeof getBalance === 'function' ? getBalance(target.user.id) : null;
      return { ...base, stats: data.getArcadeStats(target.user.id, guildId), balance: Number.isFinite(balance) ? balance : null };
    }
    const stats = data.getGuildArcadeStats(guildId, 5);
    const players = await Promise.all(stats.players.map(async (player) => ({
      ...player,
      name: await resolveName(guild, player.userId),
    })));
    return { ...base, stats, players, playerCount: stats.playerCount };
  }

  if (view === 'games') {
    const { recent = [] } = isMember ? data.getArcadeStats(target.user.id, guildId) : data.getGuildArcadeStats(guildId, 1);
    // On a member's own card the name is already at the top.
    const named = isMember ? recent : await Promise.all(recent.map(async (one) => ({ ...one, name: await resolveName(guild, one.userId) })));
    return { ...base, recent: named, now: Date.now() };
  }

  if (view === 'month') {
    const monthKey = month || currentMonthKey();
    const insights = data.getMonthInsights(guildId, monthKey, { userId: target?.user.id, limit: 5 });
    const requesters = isMember ? [] : await Promise.all(insights.topUsers.slice(0, 3).map(async (entry) => ({
      name: await resolveName(guild, entry.userId, entry.displayName),
      count: entry.count,
    })));
    const tracks = await data.attachArtwork(insights.topTracks.slice(0, 4));
    return {
      ...base,
      ...playsModel({ ...insights, totalRequests: insights.summary.totalPlays }, isMember),
      monthLabel: monthLabel(monthKey),
      busiestDay: insights.busiestDay,
      busiestDayPlays: insights.busiestDayPlays,
      tracks,
      ambient: await ambientOf(tracks[0]?.art),
      artists: insights.details.topArtists.slice(0, 5),
      requesters,
    };
  }

  if (view === 'sources') {
    const insights = data.getOriginInsights(guildId, { range, userId: target?.user.id });
    const rangeLabel = range === 'all' ? `Last ${insights.detailedHistoryDays} days` : base.rangeLabel;
    return { ...base, rangeLabel, insights };
  }

  const insights = isMember
    ? data.getUserInsights(guildId, target.user.id, { range, limit: 5 })
    : data.getGuildInsights(guildId, { range, limit: 5 });
  const model = { ...base, ...playsModel(insights, isMember) };

  if (view === 'top') {
    const tracks = await data.attachArtwork(insights.topTracks.slice(0, 5));
    const requesters = isMember ? [] : await Promise.all(insights.topUsers.slice(0, 5).map(async (entry) => ({
      name: await resolveName(guild, entry.userId, entry.displayName),
      count: entry.count,
    })));
    const footer = isMember && range === 'all'
      ? `Rankings use the last ${insights.detailedHistoryDays} days of detailed history.`
      : model.historyScoped ? 'Tracks, artists and requesters are all-time.' : `${model.plays} plays in this period.`;
    return { ...model, tracks, ambient: await ambientOf(tracks[0]?.art), artists: insights.details.topArtists.slice(0, 5), requesters, footer };
  }
  // The other two show no list, but the song on repeat still gives the card its colours.
  const tracks = await data.attachArtwork(insights.topTracks.slice(0, 1));
  return { ...model, tracks, ambient: await ambientOf(tracks[0]?.art) };
}

// Builds the whole reply: image when sharp works, otherwise the same numbers as an embed.
/**
 * @param {any} context
 * @param {any} state
 * @param {{ guild?: any, target?: any, getBalance?: Function, data?: any }} [options]
 */
async function buildStatsReply(context, state, { guild, target, getBalance, data } = {}) {
  const { EmbedBuilder, BRAND_COLORS } = context;
  const model = await loadModel({ guild, guildId: state.guildId, target, view: state.view, range: state.range, getBalance, data });
  const { svg, text } = buildView(state.view, model);
  const components = buildComponents(context, state);
  try {
    const image = await renderSvg(svg);
    return {
      content: '',
      embeds: [],
      files: [new AttachmentBuilder(image, { name: `bread-stats-${state.view}.png` })],
      attachments: [],
      components,
    };
  } catch (error) {
    console.warn('[Stats] Image render failed, sending text instead:', error.message);
    const embed = new EmbedBuilder()
      .setTitle(`${VIEWS[state.view].emoji} ${VIEWS[state.view].label} - ${model.subject}`)
      .setDescription(`📅 ${FIXED_RANGE_LABELS[state.view] ?? model.rangeLabel}\n\n${text}`.slice(0, 4000))
      .setColor(BRAND_COLORS.primary);
    return { content: '', embeds: [embed], files: [], attachments: [], components };
  }
}

module.exports = {
  COMPONENT_PREFIX,
  RANGES,
  VIEW_KEYS,
  buildComponents,
  buildCustomId,
  buildStatsReply,
  loadModel,
  normalizeRange,
  normalizeView,
  parseCustomId,
};
