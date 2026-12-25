// @ts-check
const { COMPANIES, NEWCOMER, SHARE_LIMIT, SELL_FEE, getMarket } = require('../../games/market');
const defaultRenderer = require('../../games/marketRenderer');
const { defaultShop } = require('../../games/shop');
const { withNotice } = require('../../utils/notice');

const IMAGE_NAME = 'bread-market.png';

const stamp = (time) => `<t:${Math.floor(time / 1000)}:R>`;
const ENDINGS = {
  moon: 'went to the moon.',
  double: 'was sold for twice its first price.',
  flat: 'gave everybody their money back.',
  bust: 'went bankrupt.',
};

/** @param {{ name: string, ending: string, shares: number, total: number, profit: number }} paid */
function payout({ name, ending, shares, total, profit }) {
  const result = profit > 0 ? `up **${profit}**` : profit < 0 ? `down **${-profit}**` : 'exactly even';
  return total
    ? `**${name}** ${ENDINGS[ending]} Your ${shares} shares paid **${total}** BREAD, ${result} on what you paid.`
    : `**${name}** ${ENDINGS[ending]} Your ${shares} shares are worth nothing now, ${result} on what you paid.`;
}

const createMarketCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    BRAND_COLORS,
    market,
    marketRenderer = defaultRenderer,
    outfitOf = defaultShop.outfit,
  } = context;
  const exchange = () => market ?? getMarket();
  const choices = [...COMPANIES.map((company) => ({ name: company.name, value: company.id })), { name: 'This week\'s newcomer', value: NEWCOMER }];
  const companyOption = (name, description) => (option) => option.setName(name).setDescription(description).addChoices(...choices);

  const refuse = (interaction, content, paid = []) => interaction.reply({ content: [...paid, withNotice(content)].join('\n'), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  function refusal(result) {
    if (result.reason === 'funds') return `That costs **${result.total}** BREAD and you have **${result.balance}**.`;
    if (result.reason === 'closed') return `**${result.name}** is history. The next newcomer opens ${stamp(result.nextAt)}.`;
    if (result.reason === 'none') return 'You hold no shares in that one, so there is nothing to sell.';
    if (result.reason === 'limit') {
      return result.room > 0
        ? `${SHARE_LIMIT} shares of one company is the limit. You have room for **${result.room}** more.`
        : `You already hold ${SHARE_LIMIT} shares of it. That is the limit.`;
    }
    return `Pick a company and a number of shares from 1 to ${SHARE_LIMIT}.`;
  }

  function receipt(side, result, paid) {
    const lines = [...paid, ...(side === 'buy'
      ? [`Bought **${result.shares}** at ${result.price.toFixed(2)} for **${result.total}** BREAD.`]
      : [
        `Sold **${result.shares}** at ${result.price.toFixed(2)} for **${result.total}** BREAD, ${SELL_FEE * 100}% fee taken.`,
        result.profit > 0 ? `Up **${result.profit}** on what you paid.` : result.profit < 0 ? `Down **${-result.profit}** on what you paid.` : 'Exactly what you paid. Thrilling.',
      ])];
    lines.push(`You hold ${result.held} and have ${result.balance} BREAD.`);
    return new EmbedBuilder().setColor(BRAND_COLORS.primary).setTitle(result.company).setDescription(lines.join('\n'));
  }

  function fallbackEmbed(board) {
    const lines = board.companies.map((company) => {
      const change = (company.change * 100).toFixed(1);
      const held = company.shares ? ` · you hold ${company.shares} (${company.profit >= 0 ? '+' : ''}${company.profit})` : '';
      return `**${company.name}** ${company.price.toFixed(2)} (${company.change > 0 ? '+' : ''}${change}%)${held}`;
    });
    return new EmbedBuilder()
      .setColor(BRAND_COLORS.primary)
      .setTitle('The Market')
      .setDescription([...lines, '', ...board.news.map((item) => item.text)].join('\n'));
  }

  function newcomerLine({ name, ending, closesAt, nextAt }) {
    if (!ending) return `**${name}** is new here and finds out what it is worth ${stamp(closesAt)}: ten times the first price, double, the same or nothing.`;
    return `**${name}** ${ENDINGS[ending]} The next newcomer opens ${stamp(nextAt)}.`;
  }

  async function showBoard(interaction, paid) {
    await interaction.deferReply();
    const board = exchange().view(interaction.user.id);
    const content = [
      ...paid,
      `📊 Trade with \`/market buy:\` or \`/market sell:\` plus \`shares:\`. New prices ${stamp(board.nextAt)}.`,
      newcomerLine(board.newcomer),
    ].join('\n');
    try {
      const image = await marketRenderer.renderMarketImage(board, interaction.user.username, outfitOf(interaction.user.id));
      await interaction.editReply({ content, files: [{ attachment: image, name: IMAGE_NAME }], allowedMentions: { parse: [] } });
    } catch (error) {
      console.warn('Market card failed:', error?.message ?? error);
      await interaction.editReply({ content, embeds: [fallbackEmbed(board)], allowedMentions: { parse: [] } });
    }
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('market')
        .setDescription('Five small companies, one newcomer a week, one silly stock exchange.')
        .addStringOption(companyOption('buy', 'Company to buy shares in.'))
        .addStringOption(companyOption('sell', 'Company to sell shares of.'))
        .addIntegerOption((option) => option
          .setName('shares')
          .setDescription(`How many. Selling ${SHARE_LIMIT} sells all you have.`)
          .setMinValue(1)
          .setMaxValue(SHARE_LIMIT)),
      async execute(interaction) {
        const buying = interaction.options.getString('buy');
        const selling = interaction.options.getString('sell');
        const shares = interaction.options.getInteger('shares');
        // Whatever they came for, a newcomer that ended since their last visit pays out first, and says so.
        const paid = exchange().settle(interaction.user.id).map(payout);
        if (!buying && !selling) {
          if (shares) return refuse(interaction, 'Shares of what? Add `buy:` or `sell:`.', paid);
          return showBoard(interaction, paid);
        }
        if (buying && selling) return refuse(interaction, 'One thing at a time: `buy:` or `sell:`.', paid);
        if (!shares) return refuse(interaction, 'How many? Add `shares:`.', paid);
        const side = buying ? 'buy' : 'sell';
        const result = exchange()[side](interaction.user.id, buying ?? selling, shares);
        if (!result.ok) return refuse(interaction, refusal(result), paid);
        return interaction.reply({ embeds: [receipt(side, result, paid)], allowedMentions: { parse: [] } });
      },
    },
  ];
};

module.exports = { createMarketCommands };
