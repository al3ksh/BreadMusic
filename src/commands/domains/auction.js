// @ts-check
const { getAuction, minimumOf, saleMessage, PREFIX } = require('../../games/auction');
const { lotOf } = require('../../games/auctionLots');
const { getTown } = require('../../games/town');
const { parseAmount } = require('../../games/bets');
const { withNotice } = require('../../utils/notice');

const INPUT_ID = 'amount';
const amount = (value) => `${new Intl.NumberFormat('en-US').format(value)} 🍞`;
const stamp = (ms, style) => `<t:${Math.ceil(ms / 1000)}:${style}>`;

const REFUSALS = {
  over: () => 'The hammer is already down on that one. `/auction` shows what is next.',
  yours: () => 'You are the highest bidder. Bidding against yourself is a different kind of problem.',
  amount: () => 'The auctioneer needs a whole number, or `all`.',
  low: ({ least }) => `Somebody was faster, or you were careful. The next bid is ${amount(least)} or more.`,
  funds: ({ least, balance }) => (balance < 0
    ? `You are ${amount(-balance)} in debt. The auctioneer pretends not to see your hand.`
    : `You have ${amount(balance)} in hand, and that does not cover it. The next bid is ${amount(least)}.`),
  stranger: () => 'Only people from this server can bid, and only people.',
};

const createAuctionCommands = (context) => {
  const {
    SlashCommandBuilder, MessageFlags, ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  } = context;
  // Looked up on use, so building the command list never opens a database.
  const auction = () => context.auction || getAuction();
  const town = () => context.town || getTown();
  const whisper = (content, more = {}) => ({ content: withNotice(content), ...more, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  function amountModal(sale) {
    const input = new TextInputBuilder()
      .setCustomId(INPUT_ID)
      .setLabel(`${minimumOf(sale).toLocaleString('en-US')} or more, or "all"`)
      .setStyle(TextInputStyle.Short)
      .setMaxLength(12)
      .setRequired(true);
    return new ModalBuilder()
      .setCustomId(`${PREFIX}modal:${sale.week}`)
      .setTitle('Your bid')
      .addComponents(new ActionRowBuilder().addComponents(input));
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('auction')
        .setDescription('What is under the hammer this weekend, or when the next lot goes up.')
        .setDMPermission(false),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const { guildId } = interaction;
        const sale = auction().current(guildId);
        if (sale && auction().now() < sale.endsAt) {
          const [embed] = saleMessage(sale).embeds;
          const where = sale.messageId
            ? `[Go there and bid](https://discord.com/channels/${guildId}/${sale.channelId}/${sale.messageId})`
            : 'There is no message to bid under. It was removed, or I may not post in the town channel.';
          embed.setDescription([`*${lotOf(sale.lotId)?.line}*`, embed.data.description, where].join('\n\n'));
          await interaction.reply(whisper('', { embeds: [embed] }));
          return;
        }
        if (sale) {
          await interaction.reply(whisper('🔨 The hammer has just come down. The result will be in the town channel in a moment.'));
          return;
        }
        const channelId = town().channelOf(guildId);
        if (!channelId) {
          await interaction.reply(whisper('Auctions are held in the town channel, and this server has none. An admin can pick one with `/config set town_channel`.'));
          return;
        }
        const opensAt = auction().opensAt(guildId);
        await interaction.reply(whisper(opensAt
          ? `⏳ Nothing under the hammer right now. The next lot goes up ${stamp(opensAt, 'R')}, ${stamp(opensAt, 'f')}, in <#${channelId}>.`
          : `⏳ The next lot is being carried in. If it does not show up in <#${channelId}>, I am probably not allowed to post there.`));
      },
      async handleComponent(interaction) {
        const [action, week, shown] = interaction.customId.slice(PREFIX.length).split(':');
        const { guildId, user, member } = interaction;
        if (!guildId || !member || user.bot) {
          await interaction.reply(whisper(REFUSALS.stranger()));
          return;
        }
        if (action === 'own') {
          const sale = auction().current(guildId);
          if (sale?.week !== week) await interaction.reply(whisper(REFUSALS.over()));
          else await interaction.showModal(amountModal(sale));
          return;
        }
        if (!['bid', 'raise', 'modal'].includes(action)) return;
        const sum = action === 'modal' ? parseAmount(interaction.fields.getTextInputValue(INPUT_ID)) : Number(shown);
        const result = auction().bid(guildId, { userId: user.id, name: member.displayName || user.username }, sum, week);
        if (!result.ok) {
          await interaction.reply(whisper(REFUSALS[result.reason](result)));
          return;
        }
        auction().refresh(interaction.client, guildId);
        const late = result.extended ? ` That was close, so the hammer waits until ${stamp(result.sale.endsAt, 'T')}.` : '';
        await interaction.reply(whisper(`🔨 **${amount(result.amount)}** it is, and it is paid. If somebody goes higher, you get all of it back.${late}`));
      },
    },
  ];
};

module.exports = { createAuctionCommands };
