// @ts-check
const { HELP_PREFIX, buildHelpMessage, createMentions } = require('../help');

const createUtilityCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    BRAND_COLORS,
    buildDashboardUrl,
  } = context;
  const mentions = createMentions();
  const helpPage = async (interaction, page) => buildHelpMessage(page, {
    dashboardUrl: buildDashboardUrl(interaction.guildId, 'player'),
    mention: await mentions(interaction.client),
  });

  return [
  {
    data: new SlashCommandBuilder().setName('help').setDescription('Command list and quick tips.'),
    componentPrefix: HELP_PREFIX,
    async execute(interaction) {
      const message = await helpPage(interaction, 0);
      await interaction.reply({ ...message, flags: message.flags | MessageFlags.Ephemeral });
    },
    async handleComponent(interaction) {
      await interaction.update(await helpPage(interaction, Number(interaction.values?.[0])));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('dashboard')
      .setDescription('Open dashboard for this server.')
      .setDMPermission(false),
    async execute(interaction) {
      const dashboardUrl = buildDashboardUrl(interaction.guildId, 'settings');
      const botAvatar = interaction.client.user?.displayAvatarURL({ size: 128 }) ?? null;
      const embed = new EmbedBuilder()
        .setTitle('Bread Dashboard')
        .setColor(BRAND_COLORS.primary)
        .setDescription('Manage playback, queue, lyrics, history, uploads, economy, and server settings from the web dashboard.')
        .setFooter({ text: 'Dashboard link for this server.' });

      if (botAvatar) {
        embed.setThumbnail(botAvatar);
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel('Open Web Dashboard')
          .setURL(dashboardUrl),
      );

      await interaction.reply({ embeds: [embed], components: [row] });
    },
  },
  ];
};

module.exports = { createUtilityCommands };
