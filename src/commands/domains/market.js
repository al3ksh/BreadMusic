// @ts-check
const { COMPANIES, SHARE_LIMIT, SELL_FEE, getMarket } = require('../../games/market');
const defaultRenderer = require('../../games/marketRenderer');
const { defaultShop } = require('../../games/shop');
const { withNotice } = require('../../utils/notice');

const IMAGE_NAME = 'bread-market.png';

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
  const choices = COMPANIES.map((company) => ({ name: company.name, value: company.id }));
  const companyOption = (name, description) => (option) => option.setName(name).setDescription(description).addChoices(...choices);

  const refuse = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  function refusal(result) {
    if (result.reason === 'funds') return `That costs **${result.total}** BREAD and you have **${result.balance}**.`;
    if (result.reason === 'none') return 'You hold no shares in that one, so there is nothing to sell.';
    if (result.reason === 'limit') {
      return result.room > 0
        ? `${SHARE_LIMIT} shares of one company is the limit. You have room for **${result.room}** more.`
        : `You already hold ${SHARE_LIMIT} shares of it. That is the limit.`;
    }
    return `Pick a company and a number of shares from 1 to ${SHARE_LIMIT}.`;
  }

  function receipt(side, result) {
    const lines = side === 'buy'
      ? [`Bought **${result.shares}** at ${result.price.toFixed(2)} for **${result.total}** BREAD.`]
      : [
        `Sold **${result.shares}** at ${result.price.toFixed(2)} for **${result.total}** BREAD, ${SELL_FEE * 100}% fee taken.`,
        result.profit > 0 ? `Up **${result.profit}** on what you paid.` : result.profit < 0 ? `Down **${-result.profit}** on what you paid.` : 'Exactly what you paid. Thrilling.',
      ];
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

  async function showBoard(interaction) {
    await interaction.deferReply();
    const board = exchange().view(interaction.user.id);
    const content = `📊 Trade with \`/market buy:\` or \`/market sell:\` plus \`shares:\`. New prices <t:${Math.floor(board.nextAt / 1000)}:R>.`;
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
        .setDescription('Five small companies, one silly stock exchange.')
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
        if (!buying && !selling) {
          if (shares) return refuse(interaction, 'Shares of what? Add `buy:` or `sell:`.');
          return showBoard(interaction);
        }
        if (buying && selling) return refuse(interaction, 'One thing at a time: `buy:` or `sell:`.');
        if (!shares) return refuse(interaction, 'How many? Add `shares:`.');
        const side = buying ? 'buy' : 'sell';
        const result = exchange()[side](interaction.user.id, buying ?? selling, shares);
        if (!result.ok) return refuse(interaction, refusal(result));
        return interaction.reply({ embeds: [receipt(side, result)], allowedMentions: { parse: [] } });
      },
    },
  ];
};

module.exports = { createMarketCommands };
