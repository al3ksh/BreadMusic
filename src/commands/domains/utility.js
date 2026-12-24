// @ts-check
const { card, row, withPicture } = require('../../cards');
const { HELP_PREFIX, buildHelpMessage, createMentions } = require('../help');

const createUtilityCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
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
      await interaction.reply(card([
        withPicture('### Bread in your browser\nThe queue, sound, your library and the settings of this server, on one page.', botAvatar),
        row(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open the dashboard').setEmoji('🌐').setURL(dashboardUrl)),
      ]));
    },
  },
  ];
};

module.exports = { createUtilityCommands };
