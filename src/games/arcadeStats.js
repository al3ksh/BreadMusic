// @ts-check
const { FileStore } = require('../state/fileStore');
const { getTown } = require('./town');

/** A win this big makes the local paper. */
const NEWSWORTHY_WIN = 1000;

/** How many of the last games are kept per member and server. Only games with a bet: nobody looks for an old /8ball. */
const RECENT_GAMES = 10;

const arcadeStore = new FileStore('arcade-stats.json', {});

function emptyStats() {
  return {
    games: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    totalWagered: 0,
    totalPayout: 0,
    biggestPayout: 0,
    byGame: {},
    /** @type {any[]} */
    recent: [],
    updatedAt: null,
  };
}

function normalizeStats(value) {
  const stats = { ...emptyStats(), ...(value || {}) };
  stats.byGame = { ...(value?.byGame || {}) };
  stats.recent = [...(value?.recent || [])];
  return stats;
}

function applyEvent(stats, event) {
  stats.games += 1;
  if (event.outcome === 'win') stats.wins += 1;
  else if (event.outcome === 'draw') stats.draws += 1;
  else stats.losses += 1;
  stats.totalWagered += Math.max(0, Number(event.bet) || 0);
  stats.totalPayout += Math.max(0, Number(event.payout) || 0);
  stats.biggestPayout = Math.max(stats.biggestPayout, Math.max(0, Number(event.payout) || 0));
  const game = String(event.game || 'unknown');
  const gameStats = { games: 0, wins: 0, ...(stats.byGame[game] || {}) };
  gameStats.games += 1;
  if (event.outcome === 'win') gameStats.wins += 1;
  stats.byGame[game] = gameStats;
  stats.updatedAt = Date.now();
  return stats;
}

/** What was bet on and what came up, for the list of recent games. */
function betNote(game, choice, result) {
  if (game === 'roulette') return `on ${choice}, it was ${result.spinResult} ${result.color}`;
  return game === 'coinflip' ? `on ${choice}, it was ${result.result}` : '';
}

function recordArcadeGame(event) {
  if (!event?.userId || !event?.game) return;
  const globalKey = `global:${event.userId}`;
  arcadeStore.set(globalKey, applyEvent(normalizeStats(arcadeStore.get(globalKey, null)), event));

  if (event.guildId) {
    const guildKey = `guild:${event.guildId}:${event.userId}`;
    const stats = applyEvent(normalizeStats(arcadeStore.get(guildKey, null)), event);
    if (event.bet > 0) {
      const { game, outcome, bet, payout = 0, note = '' } = event;
      stats.recent = [{ game, outcome, bet, payout, note, at: Date.now() }, ...stats.recent].slice(0, RECENT_GAMES);
    }
    arcadeStore.set(guildKey, stats);
    const won = (event.payout || 0) - (event.bet || 0);
    if (event.name && won >= NEWSWORTHY_WIN) {
      getTown().record(event.guildId, { type: 'jackpot', userId: event.userId, name: event.name, game: event.game, amount: won });
    }
  }
}

function getArcadeStats(userId, guildId = null) {
  const key = guildId ? `guild:${guildId}:${userId}` : `global:${userId}`;
  return normalizeStats(arcadeStore.get(key, null));
}

// Sums every member's record on one server and ranks the players.
function getGuildArcadeStats(guildId, limit = 5) {
  const prefix = `guild:${guildId}:`;
  const totals = emptyStats();
  const players = [];
  for (const [key, value] of arcadeStore.entries()) {
    if (!key.startsWith(prefix)) continue;
    const stats = normalizeStats(value);
    players.push({ userId: key.slice(prefix.length), ...stats });
    for (const field of ['games', 'wins', 'losses', 'draws', 'totalWagered', 'totalPayout']) totals[field] += stats[field];
    totals.biggestPayout = Math.max(totals.biggestPayout, stats.biggestPayout);
    totals.recent.push(...stats.recent.map((one) => ({ ...one, userId: key.slice(prefix.length) })));
    for (const [game, gameStats] of Object.entries(stats.byGame)) {
      const merged = totals.byGame[game] || { games: 0, wins: 0 };
      totals.byGame[game] = { games: merged.games + (gameStats.games || 0), wins: merged.wins + (gameStats.wins || 0) };
    }
  }
  players.sort((a, b) => (b.totalPayout - b.totalWagered) - (a.totalPayout - a.totalWagered) || b.games - a.games);
  totals.recent = totals.recent.sort((a, b) => b.at - a.at).slice(0, RECENT_GAMES);
  return { ...totals, players: players.slice(0, limit), playerCount: players.length };
}

module.exports = {
  RECENT_GAMES,
  betNote,
  getGuildArcadeStats,
  getArcadeStats,
  recordArcadeGame,
};
