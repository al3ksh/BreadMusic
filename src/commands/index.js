// @ts-check
const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const { ensureVoice, ensurePlayer, CommandError } = require('../music/utils');
const { buildTrackCard } = require('../music/trackCards');
const { buildNowPlayingMessage } = require('../music/nowPlayingMessage');
const { buildMusicOverCard } = require('../music/musicOver');
const { formatSourceLabel } = require('../music/sourceNames');
const { savePlayerState } = require('../state/queueStore');
const {
  getConfig,
  setConfig,
  deleteConfig,
  assertDJ,
  hasDJPermissions,
  formatConfig,
} = require('../state/guildConfig');
const {
  buildQueueCard,
} = require('../music/queueFormatter');
const { formatDuration, parseTimecode } = require('../utils/time');
const { cleanTrackTitle } = require('../utils/trackTitles');
const { isTrackSeekable, isUnseekableTrackError, seekTrack } = require('../music/trackCapabilities');
const { getSelection, deleteSelection } = require('../state/searchCache');
const {
  startGame: startBlackjack,
  buildEmbed: buildBlackjackEmbed,
  buildMessage: buildBlackjackMessage,
  buildComponents: buildBlackjackComponents,
  getGame: getBlackjackGame,
} = require('../games/blackjack');
const { bringBackBlackjack, showBlackjackTimeout } = require('../games/buttons');
const {
  getBalance,
  claimHourly,
  getListeningEarned,
  getRunEarned,
  LISTENING_DAILY_CAP,
  RUN_DAILY_CAP,
  hasBalance,
  HOURLY_COOLDOWN,
} = require('../games/economy');
const { getSaved, getLeaderboard } = require('../games/bank');
const {
  playSlots,
  playRoulette,
  playCoinflip,
  buildSlotsEmbed,
  buildRouletteEmbed,
  buildCoinflipEmbed,
  buildSlotsMessage,
  buildRouletteMessage,
  buildCoinflipMessage,
} = require('../games/gambling');
const {
  playRPS,
  magic8Ball,
  rollDice,
  buildRPSEmbed,
  build8BallEmbed,
  buildDiceEmbed,
  buildRPSMessage,
  build8BallMessage,
  buildDiceMessage,
  buildRPSPrepareMessage,
  buildRPSChoiceComponents,
} = require('../games/fun');
const { applyPreferredSource } = require('../music/searchUtils');
const { buildReplayComponents } = require('../games/arcadeControls');
const { getArcadeStats, recordArcadeGame } = require('../games/arcadeStats');
const { handleSkipRequest, describeSkip } = require('../music/skipManager');
const { markPlayerStopping } = require('../music/playerLifecycle');
const { deleteInteractionReply } = require('../utils/interactions');
const { isAutoplayEnabled, toggleAutoplay, addManualSeed, clearAutoplayState } = require('../music/autoplay');
const { classifyPlaybackError, describeSearchFailure } = require('../music/playbackErrors');
const { clearVoiceTrackStatus, setVoiceTrackStatus } = require('../music/voiceStatus');
const { findLyrics, trackToLyricsQuery, LyricsProviderError } = require('../music/lyrics');
const { BRAND_COLORS } = require('../theme');
const { buildDashboardUrl } = require('../dashboard/url');
const { getGuildInsights, getUserInsights } = require('../state/analyticsStore');
const { withGuildMutex } = require('../music/guildMutex');

function formatStatsDuration(milliseconds) {
  const totalMinutes = Math.max(0, Math.round((milliseconds || 0) / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${totalMinutes}m`;
}

function formatCompactRankedCounts(items, emptyMessage) {
  if (!items?.length) return emptyMessage;
  return items.map((item) => {
    const name = String(item.name || 'Unknown');
    const label = name.length > 30 ? `${name.slice(0, 27)}...` : name;
    return `**${label}** ${item.count}x`;
  }).join(' \u00b7 ').slice(0, 1024);
}

function formatRankedSources(items, emptyMessage) {
  if (!items?.length) return emptyMessage;
  return items.map((item) => (
    `**${item.rank}.** ${formatSourceLabel(item.name)} · ${item.count} ${item.count === 1 ? 'play' : 'plays'}`
  )).join('\n').slice(0, 1024);
}

function formatRankedRequesters(items, emptyMessage) {
  if (!items?.length) return emptyMessage;
  return items.map((item) => (
    `**${item.rank}.** ${item.displayName} · ${item.count} ${item.count === 1 ? 'request' : 'requests'}`
  )).join('\n').slice(0, 1024);
}

function formatRankedTracks(items, emptyMessage) {
  if (!items?.length) return emptyMessage;
  return items.map((item) => {
    const rawTitle = cleanTrackTitle(String(item.title || 'Unknown'));
    const title = rawTitle.length > 48 ? `${rawTitle.slice(0, 45)}...` : rawTitle;
    return `**${item.rank}.** ${title} · ${item.count}x`;
  }).join('\n').slice(0, 1024);
}

async function queuePersist(player) {
  await savePlayerState(player).catch(() => {});
}

const { createUtilityCommands } = require('./domains/utility');
const { createMusicCommands } = require('./domains/music');
const { createRadioCommands } = require('./domains/radio');
const { createStatsCommands } = require('./domains/stats');
const { createMusicControlCommands } = require('./domains/musicControls');
const { createLibraryCommands } = require('./domains/library');
const { createConfigCommands } = require('./domains/config');
const { createSystemCommands } = require('./domains/system');
const { createHealthCommands } = require('./domains/health');
const { createPrivacyCommands } = require('./domains/privacy');
const { createBlackjackCommands } = require('./domains/games');
const { createTodayCommands } = require('./domains/today');
const { createBalanceCommands } = require('./domains/balance');
const { createPlotCommands } = require('./domains/plot');
const { createEconomyCommands } = require('./domains/economy');
const { createArcadeCommands } = require('./domains/arcade');
const { createShopCommands } = require('./domains/shop');
const { createBakeryCommands } = require('./domains/bakery');
const { createBankCommands } = require('./domains/bank');
const { createWorkCommands } = require('./domains/work');
const { createAfterlifeCommands } = require('./domains/afterlife');
const { createRentCommands } = require('./domains/rent');
const { createCrimeCommands } = require('./domains/crime');
const { createRobberyCommands } = require('./domains/robbery');
const { createHeistCommands } = require('./domains/heist');
const { createAlleyCommands } = require('./domains/alley');
const { createNoticeCommands } = require('./domains/notice');
const { createAuctionCommands } = require('./domains/auction');
const { createPrankCommands } = require('./domains/prank');
const { createMarketCommands } = require('./domains/market');
const { createLotteryCommands } = require('./domains/lottery');

const { createSoundCommands } = require('./domains/sound');
const { createHistoryCommands } = require('./domains/history');

const commandContext = {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ensureVoice,
  ensurePlayer,
  CommandError,
  buildTrackCard,
  buildNowPlayingMessage,
  buildMusicOverCard,
  savePlayerState,
  getConfig,
  setConfig,
  deleteConfig,
  assertDJ,
  hasDJPermissions,
  formatConfig,
  buildQueueCard,
  formatDuration,
  parseTimecode,
  isTrackSeekable,
  isUnseekableTrackError,
  seekTrack,
  getSelection,
  deleteSelection,
  startBlackjack,
  showBlackjackTimeout,
  bringBackBlackjack,
  buildBlackjackEmbed,
  buildBlackjackMessage,
  buildBlackjackComponents,
  getBlackjackGame,
  getBalance,
  claimHourly,
  getListeningEarned,
  getRunEarned,
  LISTENING_DAILY_CAP,
  RUN_DAILY_CAP,
  getSaved,
  getLeaderboard,
  hasBalance,
  HOURLY_COOLDOWN,
  playSlots,
  playRoulette,
  playCoinflip,
  buildSlotsEmbed,
  buildRouletteEmbed,
  buildCoinflipEmbed,
  buildSlotsMessage,
  buildRouletteMessage,
  buildCoinflipMessage,
  playRPS,
  magic8Ball,
  rollDice,
  buildRPSEmbed,
  build8BallEmbed,
  buildDiceEmbed,
  buildRPSMessage,
  build8BallMessage,
  buildDiceMessage,
  buildRPSPrepareMessage,
  buildRPSChoiceComponents,
  buildReplayComponents,
  getArcadeStats,
  recordArcadeGame,
  applyPreferredSource,
  handleSkipRequest,
  describeSkip,
  markPlayerStopping,
  deleteInteractionReply,
  isAutoplayEnabled,
  toggleAutoplay,
  addManualSeed,
  clearAutoplayState,
  classifyPlaybackError,
  describeSearchFailure,
  clearVoiceTrackStatus,
  setVoiceTrackStatus,
  findLyrics,
  trackToLyricsQuery,
  LyricsProviderError,
  BRAND_COLORS,
  buildDashboardUrl,
  getGuildInsights,
  getUserInsights,
  withGuildMutex,
  formatStatsDuration,
  formatCompactRankedCounts,
  formatSourceLabel,
  formatRankedSources,
  formatRankedRequesters,
  formatRankedTracks,
  queuePersist,
};

const commands = [
  ...createUtilityCommands(commandContext),
  ...createMusicCommands(commandContext),
  ...createRadioCommands(commandContext),
  ...createStatsCommands(commandContext),
  ...createMusicControlCommands(commandContext),
  ...createSoundCommands(commandContext),
  ...createHistoryCommands(commandContext),
  ...createLibraryCommands(commandContext),
  ...createConfigCommands(commandContext),
  ...createSystemCommands(commandContext),
  ...createHealthCommands(commandContext),
  ...createPrivacyCommands(commandContext),
  ...createBlackjackCommands(commandContext),
  ...createEconomyCommands(commandContext),
  ...createTodayCommands(commandContext),
  ...createBalanceCommands(commandContext),
  ...createPlotCommands(commandContext),
  ...createShopCommands(commandContext),
  ...createBakeryCommands(commandContext),
  ...createBankCommands(commandContext),
  ...createWorkCommands(commandContext),
  ...createAfterlifeCommands(commandContext),
  ...createRentCommands(commandContext),
  ...createCrimeCommands(commandContext),
  ...createRobberyCommands(commandContext),
  ...createHeistCommands(commandContext),
  ...createAlleyCommands(commandContext),
  ...createNoticeCommands(commandContext),
  ...createPrankCommands(commandContext),
  ...createAuctionCommands(commandContext),
  ...createMarketCommands(commandContext),
  ...createLotteryCommands(commandContext),
  ...createArcadeCommands(commandContext),
];

// What also works in a private chat with Bread. Everything else needs a server: a voice channel, its settings or
// the people on it, and Discord only offers it there.
const DM_COMMANDS = new Set([
  'help', 'ping', 'health', 'privacy', 'playlist',
  'today', 'balance', 'hourly', 'work', 'afterlife', 'rent', 'crime', 'bakery', 'bank', 'plot', 'shop', 'alley', 'market', 'lottery',
  'blackjack', 'slots', 'roulette', 'coinflip', 'rps', '8ball', 'roll',
]);
for (const { data } of commands) data.setDMPermission(DM_COMMANDS.has(data.name));

module.exports = {
  DM_COMMANDS,
  commands,
};
