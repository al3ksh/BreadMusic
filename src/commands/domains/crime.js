// @ts-check
const { getCrime, OPEN_MS } = require('../../games/crime');

const PREFIX = 'crime:';
/** Where a story reads like it was posted. */
const COLORS = { green: '#789922', forum: '#ff5a1f' };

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

  const told = ({ story, said }) => [story.text, ...said.flatMap(({ label, text }) => [`**→ ${label}**`, text])];

  /** The message with a scene that waits for a choice. */
  function open(userId, dealt) {
    const buttons = dealt.choices.map(({ index, label }) => new ButtonBuilder()
      .setCustomId(`${PREFIX}${userId}:${dealt.dealId}:${index}`)
      .setLabel(label)
      .setStyle(ButtonStyle.Secondary));
    const body = [...told(dealt), `-# Decide <t:${Math.floor(dealt.expiresAt / 1000)}:R>`].join('\n\n');
    return {
      embeds: [embed(dealt.story, body, dealt.carried)],
      components: [new ActionRowBuilder().addComponents(...buttons)],
      allowedMentions: { parse: [] },
    };
  }

  /** A reply stays editable for 15 minutes, so every scene closes itself with the interaction that opened it. */
  function closeLater(interaction, userId, dealId) {
    setTimeout(() => {
      const late = crime().expire(userId, dealId);
      if (late.ok) interaction.editReply(ending(late)).catch(() => {});
    }, OPEN_MS).unref?.();
  }

  function embed(story, body, carried) {
    const built = new EmbedBuilder().setColor(COLORS[story.kind] || BRAND_COLORS.primary).setTitle(story.title).setDescription(body);
    if (story.by) built.setAuthor({ name: story.by });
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
    const lines = result.expired ? [result.text, '-# No money changed hands.'] : [`**→ ${result.label}**`, result.text, money(result)];
    const body = [...told(result), ...lines].join('\n\n');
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
        await interaction.reply(open(userId, dealt));
        // After a restart the next press closes the story instead.
        closeLater(interaction, userId, dealt.dealId);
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
        if (!result.next) {
          await interaction.update(ending(result));
          return;
        }
        await interaction.update(open(ownerId, result));
        closeLater(interaction, ownerId, result.dealId);
      },
    },
  ];
};

module.exports = { createCrimeCommands };
