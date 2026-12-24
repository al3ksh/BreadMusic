// @ts-check
const { getCrime, OPEN_MS } = require('../../games/crime');
const { getPlot } = require('../../games/plot');
const { getTown } = require('../../games/town');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'crime:';
/** Where a story reads like it was posted. */
const COLORS = { green: '#789922', forum: '#ff5a1f' };

// How it went, by the money: the first line whose `from` is reached.
const RESULTS = [
  { from: 375, emoji: '💰', name: 'Big score', color: '#f5c542' },
  { from: 125, emoji: '👜', name: 'Decent haul', color: '#5fae6a' },
  { from: 1, emoji: '🪙', name: 'Pocket change', color: '#8fb8c9' },
  { from: 0, emoji: '🤷', name: 'Nothing', color: '#8b84a0' },
  { from: -Infinity, emoji: '🚨', name: 'Busted', color: '#d9483f' },
];
const ALIBI = { emoji: '🧾', name: 'Alibi', color: '#8b84a0' };
const MIRACLE = { emoji: '🌟', name: 'Miracle', color: '#c3a0ff' };
/** @param {{ wonder?: boolean, alibi?: boolean, intended: number }} result */
const howItWent = ({ wonder, alibi, intended }) => {
  if (alibi) return ALIBI;
  return wonder ? MIRACLE : RESULTS.find(({ from }) => intended >= from);
};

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
  const town = () => context.town || getTown();

  /** Tells the paper, which decides for itself what is worth printing. */
  function report(interaction, { amount, balance, wonder, text }) {
    const about = { userId: interaction.user.id, name: interaction.member?.displayName || interaction.user.username };
    town().record(interaction.guildId, { type: 'crime', ...about, amount, miracle: wonder, line: text });
    if (balance < 0 && balance - amount >= 0) {
      town().record(interaction.guildId, { type: 'debt', ...about, amount: -balance });
      (context.plot || getPlot()).owes(about.userId);
    }
  }

  const whisper = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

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

  function money(result) {
    const { amount, intended, balance } = result;
    const { emoji, name } = howItWent(result);
    const sum = amount ? `: ${amount > 0 ? '+' : '−'}${Math.abs(amount)} 🍞` : '';
    const have = balance < 0 ? `You are ${-balance} 🍞 in debt, and whatever you earn next goes there first.` : `You have ${balance} 🍞.`;
    const short = amount !== intended ? 'Nobody will lend you more than that. ' : '';
    const why = result.alibi ? `Your alibi holds. The ${-intended} 🍞 stays with you, and the alibi is used up. ` : short;
    const rest = `${why}${have}`;
    return `### ${emoji} ${name}${sum}\n${rest}`;
  }

  function ending(result) {
    const lines = result.expired ? [result.text, '-# No money changed hands.'] : [`**→ ${result.label}**`, result.text, money(result)];
    const body = [...told(result), ...lines].join('\n\n');
    const built = embed(result.story, body, result.carried);
    if (!result.expired) built.setColor(howItWent(result).color);
    return { embeds: [built], components: [], allowedMentions: { parse: [] } };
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
          await whisper(interaction, `⏰ You are lying low. Try again <t:${Math.ceil(dealt.retryAt / 1000)}:R>.`);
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
          report(interaction, result);
          await interaction.update(ending(result));
          return;
        }
        await interaction.update(open(ownerId, result));
        closeLater(interaction, ownerId, result.dealId);
      },
    },
  ];
};

module.exports = { createCrimeCommands, howItWent };
