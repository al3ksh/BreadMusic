// @ts-check
const { escapeMarkdown } = require('discord.js');
const { BRAND_COLORS } = require('../../theme');
const { tagOrigin } = require('../../music/trackOrigin');
const { queueRequestedTracks, fitQueueLimit } = require('../../music/queueInsert');
const { getGuildHistory } = require('../../state/analyticsStore');
const { card, row, text } = require('../../cards');
const { formatTitleLink } = require('../../music/trackCards');
const { pageArrows } = require('../../music/queueFormatter');

const COMPONENT_PREFIX = 'history:';
const PAGE_SIZE = 10;

function clip(text, length) {
  const value = String(text ?? '');
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function buildHistoryPanel(context, guildId, requestedPage = 0, { history = getGuildHistory } = {}) {
  const { StringSelectMenuBuilder } = context;
  let result = history(guildId, { page: requestedPage, limit: PAGE_SIZE });
  if (requestedPage > 0 && result.items.length === 0 && result.total > 0) {
    result = history(guildId, { page: result.totalPages - 1, limit: PAGE_SIZE });
  }
  const { items, page, totalPages, total } = result;

  const description = items.map((item, index) => {
    const tag = item.autoplay ? ' · 🤖 autoplay' : '';
    const when = item.playedAt ? ` · <t:${Math.floor(item.playedAt / 1000)}:R>` : '';
    const title = formatTitleLink({ info: item.track }, { max: 70, link: 150 });
    return `\`${page * PAGE_SIZE + index + 1}.\` ${title}\n-# ${escapeMarkdown(clip(item.track.author || 'Unknown artist', 40))}${when}${tag}`;
  }).join('\n');

  const options = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.track.uri && item.playedAt)
    .map(({ item, index }) => ({
      label: clip(`${page * PAGE_SIZE + index + 1}. ${item.track.title}`, 100),
      description: clip(item.track.author || 'Unknown artist', 100),
      value: String(item.playedAt),
    }));
  // The same moment can only hold one play, but guard against duplicate values anyway.
  const unique = options.filter((option, index) => options.findIndex((other) => other.value === option.value) === index);
  const summary = [`${total} ${total === 1 ? 'play' : 'plays'}`];
  if (totalPages > 1) summary.push(`page ${page + 1} of ${totalPages}`);
  return card([
    text('### 🕘 Recently played'),
    text(description || 'Nothing has been played here yet.'),
    total > 0 && text(`-# ${summary.join(' · ')}`),
    unique.length > 0 && row(new StringSelectMenuBuilder()
      .setCustomId(`${COMPONENT_PREFIX}${guildId}:play:${page}`)
      .setPlaceholder('Queue one of these again')
      .addOptions(unique)),
    pageArrows((step) => `${COMPONENT_PREFIX}${guildId}:page:${page + step}`, page, totalPages),
  ], BRAND_COLORS.secondary);
}

// New plays push entries further back, so the picked one is on its page or the next one.
function findHistoryItem(guildId, page, playedAt, history = getGuildHistory) {
  for (const candidate of [page, page + 1]) {
    const { items } = history(guildId, { page: candidate, limit: PAGE_SIZE });
    const match = items.find((item) => String(item.playedAt) === playedAt);
    if (match) return match;
  }
  return null;
}

const createHistoryCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    CommandError,
    ensureVoice,
    addManualSeed,
    buildTrackCard,
    classifyPlaybackError,
    queuePersist,
    history = getGuildHistory,
  } = context;

  async function queueAgain(interaction, guildId, page) {
    const item = findHistoryItem(guildId, page, interaction.values?.[0], history);
    if (!item?.track.uri) throw new CommandError('That play is no longer in the history.');

    await interaction.deferReply();
    const { player, config } = await ensureVoice(interaction, { requireSameChannel: true, createPlayer: true });
    fitQueueLimit(player, [item], { userId: interaction.user.id, member: interaction.member, config });
    let track;
    try {
      const result = await player.search(item.track.uri, interaction.user);
      track = result?.tracks?.[0];
    } catch (error) {
      const failure = classifyPlaybackError(error);
      await interaction.deleteReply().catch(() => {});
      await interaction.followUp({ content: `⚠️ **${failure.title}**\n${failure.description}`, flags: MessageFlags.Ephemeral });
      return;
    }
    if (!track) {
      await interaction.deleteReply().catch(() => {});
      await interaction.followUp({ content: `⚠️ Could not load **${item.track.title}** again.`, flags: MessageFlags.Ephemeral });
      return;
    }

    tagOrigin(track, 'history');
    addManualSeed(player.guildId, track);
    await queueRequestedTracks(player, track);
    if (!player.playing && !player.paused) await player.play();
    await queuePersist(player);
    await interaction.editReply(buildTrackCard(player, track));
  }

  return [
    {
      componentPrefix: COMPONENT_PREFIX,
      data: new SlashCommandBuilder()
        .setName('history')
        .setDescription('Recently played tracks on this server; queue any of them again.'),
      async execute(interaction) {
        if (!interaction.guildId) throw new CommandError('History is only available in a server.');
        const panel = buildHistoryPanel(context, interaction.guildId, 0, { history });
        await interaction.reply({ ...panel, flags: panel.flags | MessageFlags.Ephemeral });
      },
      async handleComponent(interaction) {
        const [guildId, action, rawPage] = interaction.customId.slice(COMPONENT_PREFIX.length).split(':');
        if (guildId !== interaction.guildId) throw new CommandError('This list belongs to another server.');
        const page = Math.max(0, Number.parseInt(rawPage, 10) || 0);
        if (action === 'page') {
          await interaction.update(buildHistoryPanel(context, guildId, page, { history }));
          return;
        }
        if (action === 'play') await queueAgain(interaction, guildId, page);
      },
    },
  ];
};

module.exports = { createHistoryCommands, buildHistoryPanel, findHistoryItem, PAGE_SIZE };
