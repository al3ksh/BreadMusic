// @ts-check
const { escapeMarkdown } = require('discord.js');
const { card, text, withPicture } = require('../../cards');
const { HOURLY_COOLDOWN } = require('../../games/economy');

const PLACES = ['👑', '🥈', '🥉'];
const bread = (amount) => `${amount.toLocaleString('en-US')} 🍞`;

const createEconomyCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    claimHourly,
    getLeaderboard,
  } = context;

  return [
  {
    data: new SlashCommandBuilder()
      .setName('hourly')
      .setDescription('Claim your hourly reward.'),
    async execute(interaction) {
      const result = claimHourly(interaction.user.id);

      if (!result.success) {
        const readyAt = Math.ceil((Date.now() + result.remaining) / 1000);
        await interaction.reply({ content: `⏰ The next one is ready <t:${readyAt}:R>.`, flags: MessageFlags.Ephemeral });
        return;
      }

      const { reward, newBalance } = result;
      const readyAt = Math.ceil((Date.now() + HOURLY_COOLDOWN) / 1000);
      await interaction.reply(card([text([
        `### 💰 +${bread(reward)}`,
        newBalance < 0 ? `You still owe **${bread(-newBalance)}**` : `You have **${bread(newBalance)}**`,
        `-# ⏰ The next one is ready <t:${readyAt}:R>`,
      ].join('\n'))]));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('leaderboard')
      .setDescription('See top earners on this server.'),
    async execute(interaction) {
      await interaction.deferReply();

      try {
        let memberIds;
        try {
          const guildMembers = await interaction.guild.members.fetch();
          memberIds = new Set(guildMembers.keys());
        } catch {
          memberIds = new Set(interaction.guild.members.cache.keys());
        }

        const ranking = getLeaderboard(1000).filter((entry) => memberIds.has(entry.userId));
        if (ranking.length === 0) {
          await interaction.editReply('🤷 Nobody on this server has any BREAD yet.');
          return;
        }

        const lines = await Promise.all(ranking.slice(0, 10).map(async (entry, index) => {
          const user = await interaction.client.users.fetch(entry.userId).catch(() => null);
          return `${PLACES[index] ?? `\`${index + 1}\``} **${user ? escapeMarkdown(user.username) : 'Somebody'}** · ${bread(entry.balance)}`;
        }));
        const own = ranking.findIndex((entry) => entry.userId === interaction.user.id);
        const ownLine = own === -1
          ? 'You are not on it yet. Listen with Bread or take your `/hourly` to start.'
          : `You are number ${own + 1}${own >= 10 ? ` with ${bread(ranking[own].balance)}` : ''}.`;
        const total = ranking.reduce((sum, entry) => sum + entry.balance, 0);

        await interaction.editReply(card([
          withPicture(`### 🏆 BREAD leaderboard\n${lines.join('\n')}`, interaction.guild.iconURL({ size: 128 })),
          text(`-# ${ownLine} The whole server has ${bread(total)}`),
        ]));
      } catch (error) {
        console.error('Leaderboard error:', error);
        // A public deferred reply cannot turn private, so it is removed and followed up.
        await interaction.deleteReply().catch(() => {});
        await interaction.followUp({ content: '⚠️ Could not load the leaderboard. Try again in a minute.', flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    },
  },
  ];
};

module.exports = { createEconomyCommands };
