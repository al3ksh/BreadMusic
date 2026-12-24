// @ts-check
const { escapeMarkdown } = require('discord.js');
const defaultEconomy = require('../../games/economy');
const defaultRobbery = require('../../games/robbery');
const { getTown, NOTICE_PRICE } = require('../../games/town');
const { NOTICES } = require('../../games/townStories');
const { flushPendingSaves } = require('../../state/sqliteStore');
const { withNotice } = require('../../utils/notice');

const REFUSALS = {
  off: 'This server has no town channel, so there is no paper to print it in. An admin can pick one with `/config set town_channel`.',
  unknown: 'The paper does not run that kind of notice.',
  daily: 'One notice a day per person. The editor has a limit, and it is you.',
  full: 'The box is booked up: three notices are already waiting. Try again after the next paper.',
  bot: 'Bots do not read the paper and will not be written about in it.',
  stranger: 'You can only print things about yourself, or about somebody here who uses Bread and has not asked for peace (`/rob peace`).',
  funds: `A notice costs ${NOTICE_PRICE} BREAD and you do not have it.`,
};

const createNoticeCommands = (context) => {
  const {
    SlashCommandBuilder, MessageFlags, economy = defaultEconomy, robbery = defaultRobbery,
  } = context;
  const town = () => context.town || getTown();
  const whisper = (interaction, content) =>
    interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  return [{
    data: new SlashCommandBuilder()
      .setName('notice')
      .setDescription(`Pay ${NOTICE_PRICE} BREAD to put a notice in the next paper.`)
      .setDMPermission(false)
      .addStringOption((option) => option.setName('template').setDescription('What kind of notice.').setRequired(true)
        .addChoices(...Object.entries(NOTICES).map(([value, { label }]) => ({ name: label, value }))))
      .addUserOption((option) => option.setName('about').setDescription('Yourself, or somebody here who uses Bread. Empty means you.')),
    async execute(interaction) {
      const { guildId, user } = interaction;
      const byName = interaction.member?.displayName || user.username;
      const about = interaction.options.getUser('about');
      let aboutName = byName;
      if (about && about.id !== user.id) {
        if (about.bot) return whisper(interaction, REFUSALS.bot);
        const member = interaction.options.getMember('about');
        // Asking for peace or leaving the server puts somebody out of the paper's reach.
        if (!member || !robbery.isFairGame(about.id, guildId)) return whisper(interaction, REFUSALS.stranger);
        aboutName = member.displayName || about.username;
      }
      if (!town().channelOf(guildId)) return whisper(interaction, REFUSALS.off);
      if (!economy.hasBalance(user.id, NOTICE_PRICE)) return whisper(interaction, REFUSALS.funds);
      // Booked and paid without a pause, so a second press finds the day already used.
      const placed = town().placeNotice(guildId, user.id, { template: interaction.options.getString('template', true), aboutName, byName });
      if (!placed.ok) return whisper(interaction, REFUSALS[placed.reason]);
      economy.removeBalance(user.id, placed.price);
      flushPendingSaves();
      return whisper(interaction, `🧾 Paid ${placed.price} BREAD. It goes in the next paper:\n> ${escapeMarkdown(placed.text, { maskedLink: true })}`);
    },
  }];
};

module.exports = { createNoticeCommands };
