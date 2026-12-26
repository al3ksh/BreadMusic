// @ts-check
const { MessageFlags } = require('discord.js');
const {
  startGame: startBlackjack,
  getGame: getBlackjackGame,
  hit: hitBlackjack,
  stand: standBlackjack,
  doubleDown: doubleBlackjack,
  buildMessage: buildBlackjackMessage,
} = require('./blackjack');
const { hasBalance, addBalance, removeBalance } = require('./economy');
const { shortOfBread, opponentShortOfBread } = require('./bets');
const {
  playSlots,
  playRoulette,
  playCoinflip,
  buildSlotsMessage,
  buildRouletteMessage,
  buildCoinflipMessage,
} = require('./gambling');
const {
  buildReplayComponents,
  consumeReplayToken,
  parseReplayCustomId,
  restoreReplayToken,
} = require('./arcadeControls');
const { betNote, recordArcadeGame } = require('./arcadeStats');
const { withNotice } = require('../utils/notice');
const { keepBigWin } = require('../utils/messageTidy');
const {
  RPS_CHOICES,
  createChallenge,
  setMessageInfo,
  buildRPSChallengeMessage,
  buildRPSChallengeComponents,
  getChallenge,
  cancelChallenge,
  setTargetChoice,
  determineWinner,
  closeChallenge,
  findPendingChallenge,
  buildRPSDuelResultMessage,
} = require('./fun');

// Buttons on game messages. Each handler answers the interaction itself.

// A hand left alone is stood automatically; this shows how it ended on the same message.
function showBlackjackTimeout(interaction, game) {
  game.table = interaction;
  game.onTimeout = async () => {
    const message = await buildBlackjackMessage(interaction.user, game, false);
    await interaction.editReply({ ...message, attachments: [] });
  };
}

/** The hand somebody left open, brought down to them. The old table goes, so there is one to play at. */
async function bringBackBlackjack(interaction, game) {
  const old = game.table;
  await interaction.deferReply();
  showBlackjackTimeout(interaction, game);
  const canDouble = game.player.length === 2 && game.bet > 0 && hasBalance(interaction.user.id, game.bet);
  await interaction.editReply(await buildBlackjackMessage(interaction.user, game, canDouble));
  await old?.deleteReply().catch(() => {});
  const stake = game.bet > 0 ? `, with ${game.bet} 🍞 on it` : '';
  await interaction.followUp({ content: `You were in the middle of this hand${stake}. Finish it, and the next one is yours.`, flags: MessageFlags.Ephemeral }).catch(() => {});
}

async function handleBlackjackButton(interaction) {
  const [, action, userId, replayBetString] = interaction.customId.split(':');
  if (interaction.user.id !== userId) {
    await interaction.reply({ content: '⚠️ Only the player can use these controls.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  if (action === 'replay') {
    if (getBlackjackGame(userId)) {
      await interaction.reply({ content: '⚠️ You already have a hand open. `/blackjack` brings it here.', flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }
    await interaction.deferUpdate();
    const replayBet = Math.max(0, Number(replayBetString) || 0);
    const replayGame = startBlackjack(userId, replayBet, interaction.guildId);
    if (replayGame.error) {
      await interaction.followUp({ content: withNotice(replayGame.error), flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }

    showBlackjackTimeout(interaction, replayGame);
    const canDouble = replayGame.player.length === 2 && !replayGame.finished && replayBet > 0 && hasBalance(userId, replayBet);
    const message = await buildBlackjackMessage(interaction.user, replayGame, canDouble);
    await interaction.editReply({ ...message, attachments: [] }).catch(() => {});
    return;
  }

  const game = getBlackjackGame(userId);
  if (!game) {
    await interaction.reply({ content: '⚠️ This blackjack game has ended.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  await interaction.deferUpdate();

  let updatedGame;
  if (action === 'hit') {
    updatedGame = hitBlackjack(userId);
  } else if (action === 'stand') {
    updatedGame = standBlackjack(userId);
  } else if (action === 'double') {
    const result = doubleBlackjack(userId);
    if (result && result.error) {
      await interaction.followUp({ content: withNotice(result.error), flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }
    updatedGame = result;
  } else {
    return;
  }

  if (updatedGame) showBlackjackTimeout(interaction, updatedGame);
  if (!updatedGame) {
    await interaction.followUp({ content: '⚠️ This blackjack game has ended.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  const canDouble = updatedGame.player && updatedGame.player.length === 2 && !updatedGame.finished && updatedGame.bet > 0 && hasBalance(userId, updatedGame.bet);
  if (updatedGame.finished) keepBigWin(interaction, updatedGame.bet, updatedGame.winnings);
  const message = await buildBlackjackMessage(interaction.user, updatedGame, canDouble);

  await interaction.editReply({ ...message, attachments: [] }).catch(() => {});
}

async function handleArcadeReplayButton(interaction) {
  const replay = parseReplayCustomId(interaction.customId);
  if (!replay) {
    await interaction.reply({ content: '⚠️ This replay button is invalid.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  if (interaction.user.id !== replay.userId) {
    await interaction.reply({ content: '⚠️ Only the player can replay this game.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  if (!consumeReplayToken(replay.token, replay.userId)) {
    await interaction.reply({ content: '⚠️ This replay button was already used or expired.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  let result;
  if (replay.game === 'slots') result = playSlots(replay.userId, replay.bet);
  else if (replay.game === 'roulette') result = playRoulette(replay.userId, replay.bet, replay.option);
  else result = playCoinflip(replay.userId, replay.bet, replay.option);

  if (!result.success) {
    restoreReplayToken(replay.token, replay.userId);
    await interaction.reply({ content: withNotice(result.error), flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  await interaction.deferUpdate();
  let message;
  if (replay.game === 'slots') {
    message = await buildSlotsMessage(
      interaction.user.username,
      result.result,
      replay.bet,
      result.winnings,
      result.isWin,
      result.newBalance,
    );
  } else if (replay.game === 'roulette') {
    message = await buildRouletteMessage(
      interaction.user.username,
      result.spinResult,
      result.color,
      replay.option,
      replay.bet,
      result.isWin,
      result.winnings,
      result.newBalance,
    );
  } else {
    message = await buildCoinflipMessage(
      interaction.user.username,
      result.result,
      replay.option,
      replay.bet,
      result.isWin,
      result.winnings,
      result.newBalance,
    );
  }

  recordArcadeGame({
    guildId: interaction.guildId,
    userId: replay.userId,
    name: interaction.member?.displayName || interaction.user.username,
    game: replay.game,
    outcome: result.isWin ? 'win' : 'loss',
    bet: replay.bet,
    payout: result.winnings,
    note: betNote(replay.game, replay.option, result),
  });
  keepBigWin(interaction, replay.bet, result.winnings);
  await interaction.editReply({
    ...message,
    attachments: [],
    components: buildReplayComponents({
      game: replay.game,
      userId: replay.userId,
      bet: replay.bet,
      option: replay.option,
    }),
  });
}

function recordRpsDuel(challenge, outcome, guildId) {
  for (const userId of [challenge.challengerId, challenge.targetId]) {
    const draw = outcome.result === 'draw';
    const won = outcome.winnerId === userId;
    recordArcadeGame({
      guildId,
      userId,
      game: 'rps-duel',
      outcome: draw ? 'draw' : won ? 'win' : 'loss',
      bet: challenge.bet,
      payout: draw ? challenge.bet : won ? challenge.bet * 2 : 0,
    });
  }
}

async function handleRPSButton(interaction) {
  const parts = interaction.customId.split(':');
  const action = parts[1];

  if (!action) {
    await interaction.reply({ content: '⚠️ Invalid RPS action.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }
  
  if (action === 'choice') {
    if (parts.length < 6) {
      await interaction.update({ content: '⚠️ Invalid duel payload.', embeds: [], components: [] }).catch(() => {});
      return;
    }

    const challengerId = parts[2];
    const targetId = parts[3];
    const bet = Math.max(0, parseInt(parts[4], 10) || 0);
    const choice = parts[5];

    if (interaction.user.id !== challengerId) {
      await interaction.reply({ content: '⚠️ This hidden choice menu is not for you!', flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }

    if (!RPS_CHOICES.includes(choice)) {
      await interaction.update({ content: '⚠️ Invalid move selected.', embeds: [], components: [] }).catch(() => {});
      return;
    }

    if (targetId === challengerId) {
      await interaction.update({ content: "⚠️ You can't challenge yourself!", embeds: [], components: [] }).catch(() => {});
      return;
    }

    const opponent = await interaction.client.users.fetch(targetId).catch(() => null);
    if (!opponent) {
      await interaction.update({ content: '⚠️ Could not find that opponent. Try again.', embeds: [], components: [] }).catch(() => {});
      return;
    }

    if (opponent.bot) {
      await interaction.update({ content: "⚠️ You can't challenge a bot. Use `/rps solo` instead.", embeds: [], components: [] }).catch(() => {});
      return;
    }

    if (bet > 0) {
      if (!hasBalance(challengerId, bet)) {
        await interaction.update({ content: withNotice(shortOfBread(challengerId)), embeds: [], components: [] }).catch(() => {});
        return;
      }
      if (!hasBalance(targetId, bet)) {
        await interaction.update({ content: withNotice(opponentShortOfBread(opponent.username)), embeds: [], components: [] }).catch(() => {});
        return;
      }
    }

    if (!interaction.channel || typeof interaction.channel.send !== 'function') {
      await interaction.update({ content: '⚠️ Could not send challenge in this channel.', embeds: [], components: [] }).catch(() => {});
      return;
    }

    if (findPendingChallenge(challengerId, targetId)) {
      await interaction.update({
        content: `⏳ Your challenge to <@${targetId}> is still waiting for an answer.`,
        embeds: [],
        components: [],
      }).catch(() => {});
      return;
    }

    const challenge = createChallenge(
      challengerId,
      interaction.user.username,
      targetId,
      opponent.username,
      bet,
      choice,
    );

    const components = buildRPSChallengeComponents(challenge);
    const challengeMessage = await buildRPSChallengeMessage(challenge, components);

    try {
      const message = await interaction.channel.send({ content: `<@${targetId}>`, ...challengeMessage });
      setMessageInfo(challenge.id, message.channelId, message.id);
      await interaction.update({
        content: `✅ Challenge sent to <@${targetId}>. Your move is hidden until duel ends.`,
        embeds: [],
        components: [],
      }).catch(() => {});
    } catch {
      cancelChallenge(challenge.id);
      await interaction.update({ content: '⚠️ Failed to send challenge message.', embeds: [], components: [] }).catch(() => {});
    }
    return;
  }

  const challengeId = parts[2];
  const targetId = parseChallengeTarget(challengeId);
  const choice = action === 'play' ? parts.at(-1) : null;

  if (!targetId) {
    await interaction.reply({ content: '⚠️ Invalid RPS interaction payload.', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  if (interaction.user.id !== targetId) {
    await interaction.reply({ content: '⚠️ This challenge is not for you!', flags: MessageFlags.Ephemeral }).catch(() => {});
    return;
  }

  const challenge = getChallenge(challengeId);
  if (challenge && challenge.status !== 'pending' && challenge.status !== 'expired') {
    // A second click on a duel that is already closed; its result message stays as it is.
    await interaction.deferUpdate().catch(() => {});
    return;
  }

  const closeWith = (content) => interaction.update({ content, embeds: [], components: [] }).catch(() => {});

  if (!challenge || challenge.status === 'expired') {
    await closeWith('⚠️ This challenge has expired or was cancelled.');
    return;
  }

  if (action === 'decline') {
    closeChallenge(challengeId, 'declined');
    await closeWith(`❌ **${interaction.user.username}** declined the challenge.`);
    return;
  }

  if (action !== 'play') return;

  if (!RPS_CHOICES.includes(choice)) {
    await closeWith('⚠️ Invalid move selected.');
    return;
  }

  const { bet } = challenge;
  if (bet > 0 && !hasBalance(challenge.challengerId, bet)) {
    closeChallenge(challengeId, 'cancelled');
    await closeWith(`⚠️ The duel is off. ${opponentShortOfBread(challenge.challengerName)}`);
    return;
  }
  if (bet > 0 && !hasBalance(challenge.targetId, bet)) {
    closeChallenge(challengeId, 'cancelled');
    await closeWith(`⚠️ The duel is off. ${opponentShortOfBread(challenge.targetName)}`);
    return;
  }

  // Everything that moves bread happens before the first await, so a double click cannot settle twice.
  setTargetChoice(challengeId, choice);
  const outcome = determineWinner(challenge);
  if (bet > 0 && outcome.result !== 'draw') {
    removeBalance(outcome.loserId, bet);
    addBalance(outcome.winnerId, bet);
  }
  recordRpsDuel(challenge, outcome, interaction.guildId);

  await interaction.deferUpdate().catch(() => {});
  const resultMessage = await buildRPSDuelResultMessage(challenge, outcome);
  await interaction.editReply({ ...resultMessage, components: [] }).catch(() => {});
}

function parseChallengeTarget(challengeId) {
  return String(challengeId || '').match(/^\d+-(\d+)-\d+$/)?.[1] ?? null;
}

module.exports = {
  showBlackjackTimeout,
  bringBackBlackjack,
  handleBlackjackButton,
  handleArcadeReplayButton,
  handleRPSButton,
};
