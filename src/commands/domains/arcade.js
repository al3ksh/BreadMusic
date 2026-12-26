// @ts-check
const { betOption, readBet, suggestBet, shortOfBread, opponentShortOfBread } = require('../../games/bets');
const { SLOTS_MAX_BET } = require('../../games/arcadeOdds');
const { betNote } = require('../../games/arcadeStats');
const { withNotice } = require('../../utils/notice');
const { keepBigWin } = require('../../utils/messageTidy');

function arcadeOutcome(result) {
  return result === 'win' ? 'win' : result === 'draw' ? 'draw' : 'loss';
}

const createArcadeCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    getBalance,
    hasBalance,
    playSlots,
    playRoulette,
    playCoinflip,
    buildSlotsMessage,
    buildRouletteMessage,
    buildCoinflipMessage,
    playRPS,
    magic8Ball,
    rollDice,
    buildRPSMessage,
    build8BallMessage,
    buildDiceMessage,
    buildRPSPrepareMessage,
    buildRPSChoiceComponents,
    buildReplayComponents,
    recordArcadeGame,
  } = context;
  const suggest = (interaction) => suggestBet(interaction, { getBalance });
  return [
  {
    data: new SlashCommandBuilder()
      .setName('slots')
      .setDescription('Spin the slot machine.')
      .addStringOption((option) => betOption(option).setDescription(`Amount to bet, up to ${SLOTS_MAX_BET} (optional)`)),
    autocomplete: (interaction) => suggestBet(interaction, { getBalance }, SLOTS_MAX_BET),
    async execute(interaction) {
      const { bet, error: betError } = readBet(interaction, { getBalance }, SLOTS_MAX_BET);
      if (betError) {
        await interaction.reply({ content: withNotice(betError), flags: MessageFlags.Ephemeral });
        return;
      }
      const result = playSlots(interaction.user.id, bet);

      if (!result.success) {
        await interaction.reply({ content: withNotice(result.error), flags: MessageFlags.Ephemeral });
        return;
      }

      // The game is over here, whatever happens to the message: a reply that fails gives nothing back.
      recordArcadeGame({
        guildId: interaction.guildId,
        userId: interaction.user.id,
        name: interaction.member?.displayName || interaction.user.username,
        game: 'slots',
        outcome: result.isWin ? 'win' : 'loss',
        bet,
        payout: result.winnings,
      });
      await interaction.deferReply();
      keepBigWin(interaction, bet, result.winnings);
      try {
        const message = await buildSlotsMessage(
          interaction.user.username,
          result.result,
          bet,
          result.winnings,
          result.isWin,
          result.newBalance,
        );
        await interaction.editReply({
          ...message,
          components: buildReplayComponents({ game: 'slots', userId: interaction.user.id, bet }),
        });
      } catch (error) {
        console.error('Failed to send slots result:', error.message);
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('roulette')
      .setDescription('Spin the roulette wheel.')
      .addStringOption((option) =>
        option
          .setName('type')
          .setDescription('Type of bet')
          .setRequired(true)
          .addChoices(
            { name: 'Red (2x)', value: 'red' },
            { name: 'Black (2x)', value: 'black' },
            { name: 'Green/0 (35x)', value: 'green' },
            { name: 'Odd (2x)', value: 'odd' },
            { name: 'Even (2x)', value: 'even' },
          ),
      )
      .addStringOption(betOption),
    autocomplete: suggest,
    async execute(interaction) {
      const { bet, error: betError } = readBet(interaction, { getBalance });
      if (betError) {
        await interaction.reply({ content: withNotice(betError), flags: MessageFlags.Ephemeral });
        return;
      }
      const betType = interaction.options.getString('type', true);

      const result = playRoulette(interaction.user.id, bet, betType);

      if (!result.success) {
        await interaction.reply({ content: withNotice(result.error), flags: MessageFlags.Ephemeral });
        return;
      }

      // The game is over here, whatever happens to the message: a reply that fails gives nothing back.
      recordArcadeGame({
        guildId: interaction.guildId,
        userId: interaction.user.id,
        name: interaction.member?.displayName || interaction.user.username,
        game: 'roulette',
        outcome: result.isWin ? 'win' : 'loss',
        bet,
        payout: result.winnings,
        note: betNote('roulette', betType, result),
      });
      await interaction.deferReply();
      keepBigWin(interaction, bet, result.winnings);
      try {
        const message = await buildRouletteMessage(
          interaction.user.username,
          result.spinResult,
          result.color,
          betType,
          bet,
          result.isWin,
          result.winnings,
          result.newBalance,
        );
        await interaction.editReply({
          ...message,
          components: buildReplayComponents({
            game: 'roulette',
            userId: interaction.user.id,
            bet,
            option: betType,
          }),
        });
      } catch (error) {
        console.error('Failed to send roulette result:', error.message);
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('coinflip')
      .setDescription('Flip a coin.')
      .addStringOption((option) =>
        option
          .setName('choice')
          .setDescription('Heads or tails')
          .setRequired(true)
          .addChoices(
            { name: 'Heads', value: 'heads' },
            { name: 'Tails', value: 'tails' },
          ),
      )
      .addStringOption(betOption),
    autocomplete: suggest,
    async execute(interaction) {
      const { bet, error: betError } = readBet(interaction, { getBalance });
      if (betError) {
        await interaction.reply({ content: withNotice(betError), flags: MessageFlags.Ephemeral });
        return;
      }
      const choice = interaction.options.getString('choice', true);

      const result = playCoinflip(interaction.user.id, bet, choice);

      if (!result.success) {
        await interaction.reply({ content: withNotice(result.error), flags: MessageFlags.Ephemeral });
        return;
      }

      // The game is over here, whatever happens to the message: a reply that fails gives nothing back.
      recordArcadeGame({
        guildId: interaction.guildId,
        userId: interaction.user.id,
        name: interaction.member?.displayName || interaction.user.username,
        game: 'coinflip',
        outcome: result.isWin ? 'win' : 'loss',
        bet,
        payout: result.winnings,
        note: betNote('coinflip', choice, result),
      });
      await interaction.deferReply();
      keepBigWin(interaction, bet, result.winnings);
      try {
        const message = await buildCoinflipMessage(
          interaction.user.username,
          result.result,
          choice,
          bet,
          result.isWin,
          result.winnings,
          result.newBalance,
        );
        await interaction.editReply({
          ...message,
          components: buildReplayComponents({
            game: 'coinflip',
            userId: interaction.user.id,
            bet,
            option: choice,
          }),
        });
      } catch (error) {
        console.error('Failed to send coinflip result:', error.message);
      }
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('rps')
      .setDescription('Play rock, paper, scissors (vs bot or challenge a user).')
      .addSubcommand((sub) =>
        sub
          .setName('solo')
          .setDescription('Play against the bot.')
          .addStringOption((option) =>
            option
              .setName('choice')
              .setDescription('Your choice')
              .setRequired(true)
              .addChoices(
                { name: '🪨 Rock', value: 'rock' },
                { name: '📄 Paper', value: 'paper' },
                { name: '✂️ Scissors', value: 'scissors' },
              ),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName('duel')
          .setDescription('Challenge another user (hidden move).')
          .addUserOption((option) =>
            option
              .setName('opponent')
              .setDescription('User to challenge')
              .setRequired(true),
          )
          .addStringOption(betOption),
      ),
    autocomplete: suggest,
    async execute(interaction) {
      let mode = 'solo';
      try {
        mode = interaction.options.getSubcommand();
      } catch {
        // Fallback for stale Discord clients still sending the previous /rps payload format.
        mode = interaction.options.getUser('opponent') ? 'duel' : 'solo';
      }

      if (mode === 'solo') {
        const choice = interaction.options.getString('choice');
        if (!choice) {
          await interaction.reply({
            content: '⚠️ Choose your move in `/rps solo` (rock, paper, or scissors).',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const result = playRPS(choice);
        const message = await buildRPSMessage(
          result.playerChoice,
          result.botChoice,
          result.result,
          interaction.user.username,
        );
        await interaction.reply(message);
        recordArcadeGame({
          guildId: interaction.guildId,
          userId: interaction.user.id,
          game: 'rps',
          outcome: arcadeOutcome(result.result),
          bet: 0,
          payout: 0,
        });
        return;
      }

      const opponent = interaction.options.getUser('opponent');
      if (!interaction.guildId) {
        await interaction.reply({ content: '⚠️ A duel needs two people, so it only works on a server. `/rps solo` is right here.', flags: MessageFlags.Ephemeral });
        return;
      }
      if (!opponent) {
        await interaction.reply({
          content: '⚠️ Pick an opponent in `/rps duel`.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const { bet, error: betError } = readBet(interaction, { getBalance });
      if (betError) {
        await interaction.reply({ content: withNotice(betError), flags: MessageFlags.Ephemeral });
        return;
      }

      if (opponent.id === interaction.user.id) {
        await interaction.reply({ content: "⚠️ You can't challenge yourself!", flags: MessageFlags.Ephemeral });
        return;
      }

      if (opponent.bot) {
        await interaction.reply({ content: "⚠️ You can't challenge a bot! Use `/rps solo` to play against the bot.", flags: MessageFlags.Ephemeral });
        return;
      }

      if (bet > 0) {
        if (!hasBalance(interaction.user.id, bet)) {
          await interaction.reply({
            content: withNotice(shortOfBread(interaction.user.id, { getBalance })),
            flags: MessageFlags.Ephemeral
          });
          return;
        }
        if (!hasBalance(opponent.id, bet)) {
          await interaction.reply({
            content: withNotice(opponentShortOfBread(opponent.username)),
            flags: MessageFlags.Ephemeral
          });
          return;
        }
      }

      const components = buildRPSChoiceComponents(interaction.user.id, opponent.id, bet);
      const message = await buildRPSPrepareMessage(
        interaction.user.username,
        opponent.username,
        bet,
        components,
      );
      await interaction.reply({ ...message, flags: MessageFlags.Ephemeral });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('8ball')
      .setDescription('Ask the magic 8-ball a question.')
      .addStringOption((option) =>
        option.setName('question').setDescription('Your question').setRequired(true),
      ),
    async execute(interaction) {
      const question = interaction.options.getString('question', true);
      const answer = magic8Ball();
      const message = await build8BallMessage(interaction.user.username, question, answer);
      await interaction.reply(message);
      recordArcadeGame({
        guildId: interaction.guildId,
        userId: interaction.user.id,
        game: '8ball',
        outcome: 'draw',
        bet: 0,
        payout: 0,
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('roll')
      .setDescription('Roll dice.')
      .addStringOption((option) =>
        option.setName('dice').setDescription('Dice notation (e.g., 2d20, default: 1d6)'),
      ),
    async execute(interaction) {
      const notation = interaction.options.getString('dice') || '1d6';
      const result = rollDice(notation);

      if (!result) {
        await interaction.reply({ content: '⚠️ Invalid format. Use e.g. `1d6`, `2d20`.', flags: MessageFlags.Ephemeral });
        return;
      }

      await interaction.deferReply();
      const message = await buildDiceMessage(interaction.user.username, result);
      await interaction.editReply(message);
      recordArcadeGame({
        guildId: interaction.guildId,
        userId: interaction.user.id,
        game: 'dice',
        outcome: 'draw',
        bet: 0,
        payout: 0,
      });
    },
  },
  ];
};

module.exports = { createArcadeCommands };
