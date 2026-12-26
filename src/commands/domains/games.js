// @ts-check
const { betOption, readBet, suggestBet, shortOfBread } = require('../../games/bets');
const { withNotice } = require('../../utils/notice');

const createBlackjackCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    startBlackjack,
    showBlackjackTimeout,
    bringBackBlackjack,
    buildBlackjackMessage,
    getBlackjackGame,
    getBalance,
    hasBalance,
  } = context;
  return [
  {
    data: new SlashCommandBuilder()
      .setName('blackjack')
      .setDescription('Play blackjack versus the dealer.')
      .addStringOption(betOption),
    autocomplete: (interaction) => suggestBet(interaction, { getBalance }),
    async execute(interaction) {
      // Asked first: the bread on the table is no longer in the pocket, and the bet would be refused for it.
      const left = getBlackjackGame(interaction.user.id);
      if (left) {
        await bringBackBlackjack(interaction, left);
        return;
      }

      const { bet, error: betError } = readBet(interaction, { getBalance });
      if (betError) {
        await interaction.reply({ content: withNotice(betError), flags: MessageFlags.Ephemeral });
        return;
      }

      if (bet > 0 && !hasBalance(interaction.user.id, bet)) {
        await interaction.reply({ content: withNotice(shortOfBread(interaction.user.id, { getBalance })), flags: MessageFlags.Ephemeral });
        return;
      }

      // Acknowledged before the bet is taken, so a dead interaction cannot cost anyone bread.
      await interaction.deferReply();
      const game = startBlackjack(interaction.user.id, bet, interaction.guildId);
      if (game.error) {
        await interaction.editReply({ content: withNotice(game.error) });
        return;
      }
      showBlackjackTimeout(interaction, game);

      const canDouble = game.player.length === 2 && !game.finished && bet > 0 && hasBalance(interaction.user.id, bet);
      const message = await buildBlackjackMessage(interaction.user, game, canDouble);
      await interaction.editReply(message);
    },
  },
  ];
};

module.exports = { createBlackjackCommands };
