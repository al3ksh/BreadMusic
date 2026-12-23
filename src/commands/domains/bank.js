// @ts-check
const defaultBank = require('../../games/bank');

const PREFIX = 'bank:';
const INPUT_ID = 'amount';

/** 'all', a whole number, or NaN for anything else. */
function parseAmount(text) {
  const clean = String(text).trim().toLowerCase().replace(/[,_ ]/g, '');
  if (clean === 'all') return 'all';
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
}

const createBankCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    BRAND_COLORS,
    bank = defaultBank,
  } = context;

  function panel(userId, note = '') {
    const { hand, saved } = bank.summary(userId);
    const embed = new EmbedBuilder()
      .setTitle('Your bank')
      .setColor(BRAND_COLORS.primary)
      .setDescription(note || 'What is in the bank is safe from robbers, and from your own crimes. Only what is in hand can be lost or spent.')
      .addFields(
        { name: 'In hand', value: `**${hand}** 🍞`, inline: true },
        { name: 'In the bank', value: `**${saved}** 🍞`, inline: true },
      );
    const button = (action, label, available, style) => new ButtonBuilder()
      .setCustomId(`${PREFIX}${action}:${userId}`)
      .setLabel(label)
      .setStyle(style)
      .setDisabled(available === 0);
    const row = new ActionRowBuilder().addComponents(
      button('depositall', 'Deposit all', hand, ButtonStyle.Primary),
      button('deposit', 'Deposit…', hand, ButtonStyle.Secondary),
      button('withdrawall', 'Withdraw all', saved, ButtonStyle.Primary),
      button('withdraw', 'Withdraw…', saved, ButtonStyle.Secondary),
    );
    return { embeds: [embed], components: [row] };
  }

  function transfer(userId, action, amount) {
    const result = bank[action](userId, amount);
    if (result.ok) {
      const note = action === 'deposit' ? `Put **${result.moved}** 🍞 away.` : `Took **${result.moved}** 🍞 out.`;
      return { ok: true, note };
    }
    const where = action === 'deposit' ? 'in hand' : 'in the bank';
    const note = {
      empty: `There is nothing ${where}.`,
      short: `You do not have that much ${where}.`,
      amount: 'Give a whole number above zero, or "all".',
    }[result.reason];
    return { ok: false, note };
  }

  const whisper = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

  function amountModal(action, userId) {
    const input = new TextInputBuilder()
      .setCustomId(INPUT_ID)
      .setLabel('Amount, or "all"')
      .setStyle(TextInputStyle.Short)
      .setMaxLength(12)
      .setRequired(true);
    return new ModalBuilder()
      .setCustomId(`${PREFIX}${action}modal:${userId}`)
      .setTitle(action === 'deposit' ? 'Deposit BREAD' : 'Withdraw BREAD')
      .addComponents(new ActionRowBuilder().addComponents(input));
  }

  async function respond(interaction, userId, action, amount) {
    const { ok, note } = transfer(userId, action, amount);
    if (ok) await interaction.update(panel(userId, note));
    else await whisper(interaction, note);
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('bank')
        .setDescription('Put BREAD somewhere nobody can rob it.')
        .addStringOption((option) => option.setName('deposit').setDescription('Amount to put away, or "all".'))
        .addStringOption((option) => option.setName('withdraw').setDescription('Amount to take out, or "all".')),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const userId = interaction.user.id;
        const deposit = interaction.options.getString('deposit');
        const withdraw = interaction.options.getString('withdraw');
        if (deposit !== null && withdraw !== null) {
          await whisper(interaction, 'One direction at a time: deposit or withdraw.');
          return;
        }
        let note = '';
        if (deposit !== null || withdraw !== null) {
          const result = transfer(userId, deposit !== null ? 'deposit' : 'withdraw', parseAmount(deposit ?? withdraw));
          if (!result.ok) {
            await whisper(interaction, result.note);
            return;
          }
          note = result.note;
        }
        await interaction.reply({ ...panel(userId, note), flags: MessageFlags.Ephemeral });
      },
      async handleComponent(interaction) {
        const [, action, ownerId] = interaction.customId.split(':');
        if (interaction.user.id !== ownerId) {
          await whisper(interaction, 'That is not your bank. Yours is at `/bank`.');
          return;
        }
        if (action === 'deposit' || action === 'withdraw') {
          await interaction.showModal(amountModal(action, ownerId));
          return;
        }
        if (action === 'depositall') await respond(interaction, ownerId, 'deposit', 'all');
        else if (action === 'withdrawall') await respond(interaction, ownerId, 'withdraw', 'all');
        else if (action === 'depositmodal' || action === 'withdrawmodal') {
          const amount = parseAmount(interaction.fields.getTextInputValue(INPUT_ID));
          await respond(interaction, ownerId, action === 'depositmodal' ? 'deposit' : 'withdraw', amount);
        }
      },
    },
  ];
};

module.exports = { createBankCommands, parseAmount };
