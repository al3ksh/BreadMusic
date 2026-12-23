// @ts-check
const { getCrime, OPEN_MS } = require('../../games/crime');

const PREFIX = 'crime:';

const createCrimeCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    BRAND_COLORS,
  } = context;
  const crime = () => context.crime || getCrime();

  const whisper = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  function embed(story, body, carried) {
    const built = new EmbedBuilder().setColor(BRAND_COLORS.primary).setTitle(story.title).setDescription(body);
    if (carried.length) built.setFooter({ text: `You carry: ${carried.join(', ')}` });
    return built;
  }

  function money({ amount, intended, balance }) {
    if (intended < 0 && amount === 0) return 'Your pockets were empty, so nobody gets anything.';
    if (!amount) return `Nothing won, nothing lost. You have ${balance} 🍞.`;
    const everything = amount !== intended ? ', which was everything you had' : '';
    return `**${amount > 0 ? '+' : '−'}${Math.abs(amount)} 🍞**${everything}. You have ${balance} 🍞.`;
  }

  function ending(result) {
    const lines = result.expired ? [result.text, '-# No bread changed hands.'] : [`> ${result.label}`, result.text, money(result)];
    const body = [result.story.text, ...lines].join('\n\n');
    return { embeds: [embed(result.story, body, result.carried)], components: [], allowedMentions: { parse: [] } };
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('crime')
        .setDescription('A very small crime. It may not go well.'),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const userId = interaction.user.id;
        const dealt = crime().deal(userId);
        if (!dealt.ok) {
          await whisper(interaction, `You are lying low. Try again <t:${Math.ceil(dealt.retryAt / 1000)}:R>.`);
          return;
        }
        const buttons = dealt.choices.map(({ index, label }) => new ButtonBuilder()
          .setCustomId(`${PREFIX}${userId}:${dealt.dealId}:${index}`)
          .setLabel(label)
          .setStyle(ButtonStyle.Secondary));
        const body = `${dealt.story.text}\n\n-# Decide <t:${Math.floor(dealt.expiresAt / 1000)}:R>`;
        await interaction.reply({
          embeds: [embed(dealt.story, body, dealt.carried)],
          components: [new ActionRowBuilder().addComponents(...buttons)],
          allowedMentions: { parse: [] },
        });
        // The reply stays editable for 15 minutes. After a restart the next press closes the story instead.
        setTimeout(() => {
          const late = crime().expire(userId, dealt.dealId);
          if (late.ok) interaction.editReply(ending(late)).catch(() => {});
        }, OPEN_MS).unref?.();
      },
      async handleComponent(interaction) {
        const [ownerId, dealId, index] = interaction.customId.slice(PREFIX.length).split(':');
        if (interaction.user.id !== ownerId) {
          await whisper(interaction, 'This is somebody else\'s crime. `/crime` gets you your own.');
          return;
        }
        const result = crime().choose(ownerId, dealId, Number(index));
        if (!result.ok) {
          await whisper(interaction, 'That one is already over.');
          return;
        }
        await interaction.update(ending(result));
      },
    },
  ];
};

module.exports = { createCrimeCommands };
