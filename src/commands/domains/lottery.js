// @ts-check
const { clearing, divider, row, text } = require('../../cards');
const { sceneCard } = require('../../games/sceneCard');
const { TICKET_PRICE, WEEKLY_LIMIT, HOUSE_PER_PLAYER, HOUSE_LIMIT, HOUSE_TICKETS, getLottery } = require('../../games/lottery');
const { withNotice } = require('../../utils/notice');

const COMPONENT_PREFIX = 'lottery:';

const stamp = (time, style) => `<t:${Math.floor(time / 1000)}:${style}>`;
const escapeName = (name) => String(name).replace(/[\\*_~`|>[\]()#<@:]/g, '\\$&');

/**
 * The only way a winner's name reaches a message: it has to be somebody in the server that is asking.
 * @param {any} guild
 * @param {string} winnerId
 * @param {string} viewerId
 */
async function winnerLabel(guild, winnerId, viewerId) {
  if (winnerId === viewerId) return 'You';
  if (!guild) return 'Somebody else';
  const member = guild.members.cache.get(winnerId) ?? await guild.members.fetch(winnerId).catch(() => null);
  return member ? `**${escapeName(member.displayName)}**` : 'Somebody on another server';
}

function oddsText(state) {
  if (!state.tickets) return `One ticket now would be 1 in ${state.totalTickets + 1}.`;
  const share = Math.round((state.tickets / state.totalTickets) * 1000) / 10;
  return `${state.tickets} in ${state.totalTickets} (${share}%)`;
}

const createLotteryCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
    lottery,
  } = context;
  const draws = () => lottery ?? getLottery();

  async function resultLine(interaction, result) {
    const when = stamp(result.drawAt, 'd');
    if (result.house) return `${when} The house won. ${result.pot} BREAD stayed in the pot.`;
    if (!result.winnerId) return `${when} Not enough players. ${result.pot} BREAD rolled over.`;
    const name = await winnerLabel(interaction.guild, result.winnerId, interaction.user.id);
    return `${when} ${name} won ${result.prize} BREAD.`;
  }

  function buyRow(userId, state) {
    const room = WEEKLY_LIMIT - state.bought;
    const button = (count, label, style) => new ButtonBuilder()
      .setCustomId(`${COMPONENT_PREFIX}${userId}:${state.drawAt}:${state.bought}:${count}`)
      .setLabel(label)
      .setStyle(style);
    if (room <= 0) return row(button(0, `All ${WEEKLY_LIMIT} bought this week`, ButtonStyle.Secondary).setDisabled(true));
    const buttons = [button(1, `Buy 1 ticket (${TICKET_PRICE} BREAD)`, ButtonStyle.Primary)];
    if (room > 1) buttons.push(button(room, `Buy ${room} (${room * TICKET_PRICE} BREAD)`, ButtonStyle.Secondary));
    return row(...buttons);
  }

  async function panel(interaction) {
    const userId = interaction.user.id;
    const state = draws().view(userId);
    const results = await Promise.all(state.results.map((result) => resultLine(interaction, result)));
    const news = state.news.map((item) => (item.prize
      ? `**You won ${item.prize} BREAD** in the draw of ${stamp(item.drawAt, 'd')}. It is in your balance.`
      : `No luck in the draw of ${stamp(item.drawAt, 'd')}: ${item.house ? 'the house drew its own ticket, so the pot stays and grows' : 'somebody else has your money now'}.`));
    const payload = sceneCard('lottery', [
      news.length > 0 && text(news.join('\n')),
      text([
        `## ${state.prize} BREAD for one winner`,
        `Drawn ${stamp(state.drawAt, 'F')}, ${stamp(state.drawAt, 'R')}.`,
      ].join('\n')),
      divider(),
      text([
        `**Pot** · ${state.pot} BREAD, 90% goes to the winner and the rest is crumbs`,
        `**In the drum** · ${state.totalTickets} tickets: ${state.totalTickets - HOUSE_TICKETS} from ${state.players} ${state.players === 1 ? 'player' : 'players'} and ${HOUSE_TICKETS} of the house`,
        `**Your tickets** · ${state.tickets}, ${state.bought} of ${WEEKLY_LIMIT} bought this week`,
        `**Your odds** · ${oddsText(state)}`,
      ].join('\n')),
      divider(),
      text(`**Last draws**\n${results.join('\n') || 'None yet. Somebody has to go first.'}`),
      text(`-# There is always a draw, even with one player. If the house wins, the pot stays for next week. It adds ${HOUSE_PER_PLAYER} for each player, up to ${HOUSE_LIMIT}.`),
      buyRow(userId, state),
    ]);
    return { payload: { ...clearing(interaction.message), ...payload }, newsShown: news.length > 0 };
  }

  async function show(interaction) {
    draws().remember(interaction.user.id, { guildId: interaction.guildId, name: interaction.member?.displayName || interaction.user.username });
    const { payload, newsShown } = await panel(interaction);
    await interaction.editReply(payload);
    if (newsShown) draws().markNewsSeen(interaction.user.id);
  }

  function refusal(result) {
    if (result.reason === 'funds') return `That costs **${result.cost}** BREAD and you have **${result.balance}**.`;
    return `${WEEKLY_LIMIT} tickets a week is the limit. New ones ${stamp(result.drawAt, 'R')}.`;
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('lottery')
        .setDescription('The weekly draw: pot, your tickets and the last winners.'),
      async execute(interaction) {
        await interaction.deferReply();
        await show(interaction);
      },
      componentPrefix: COMPONENT_PREFIX,
      async handleComponent(interaction) {
        const [ownerId, drawAt, bought, count] = interaction.customId.slice(COMPONENT_PREFIX.length).split(':');
        if (ownerId !== interaction.user.id) {
          await interaction.reply({ content: '⚠️ Those are somebody else\'s tickets. `/lottery` gets you your own.', flags: MessageFlags.Ephemeral });
          return;
        }
        const result = draws().buy(ownerId, Number(count), { drawAt: Number(drawAt), bought: Number(bought) });
        // A button from before stays harmless: it only brings the message up to date.
        if (!result.ok && result.reason !== 'stale') {
          await interaction.reply({ content: withNotice(refusal(result)), flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.deferUpdate();
        await show(interaction);
      },
    },
  ];
};

module.exports = { createLotteryCommands, winnerLabel };
