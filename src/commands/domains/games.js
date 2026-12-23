// @ts-check
const { betOption, readBet, suggestBet } = require('../../games/bets');

const createBlackjackCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    startBlackjack,
    showBlackjackTimeout,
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
      const { bet, error: betError } = readBet(interaction, { getBalance });
      if (betError) {
        await interaction.reply({ content: betError, flags: MessageFlags.Ephemeral });
        return;
      }

      if (bet > 0 && !hasBalance(interaction.user.id, bet)) {
        await interaction.reply({ content: `You don't have enough 🍞! Your balance: ${getBalance(interaction.user.id)} 🍞`, flags: MessageFlags.Ephemeral });
        return;
      }

      if (getBlackjackGame(interaction.user.id)) {
        await interaction.reply({ content: 'You already have an active game! Finish it first.', flags: MessageFlags.Ephemeral });
        return;
      }

      // Acknowledged before the bet is taken, so a dead interaction cannot cost anyone bread.
      await interaction.deferReply();
      const game = startBlackjack(interaction.user.id, bet, interaction.guildId);
      if (game.error) {
        await interaction.editReply({ content: game.error });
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
