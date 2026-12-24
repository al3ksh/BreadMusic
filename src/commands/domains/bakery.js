// @ts-check
const { AttachmentBuilder } = require('discord.js');
const defaultBakery = require('../../games/bakery');
const { defaultShop } = require('../../games/shop');
const { renderBakeryImage: defaultRender } = require('../../games/bakeryRenderer');
const { withNotice } = require('../../utils/notice');

const COMPONENT_PREFIX = 'bakery:';
const IMAGE_NAME = 'bakery.png';
const KINDS = ['oven', 'shelf', 'radio'];
const NAMES = { oven: 'Oven', shelf: 'Shelf', radio: 'Radio' };
const QUIET = { parse: [] };

const stamp = (ms) => `<t:${Math.ceil(ms / 1000)}:R>`;

const createBakeryCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags,
    BRAND_COLORS,
    bakery = defaultBakery.bakery(),
    renderBakeryImage = defaultRender,
    outfitOf = defaultShop.outfit,
  } = context;
  const { OPEN_PRICE } = defaultBakery;

  const button = (id, label, style, disabled = false) => new ButtonBuilder()
    .setCustomId(`${COMPONENT_PREFIX}${id}`)
    .setLabel(label)
    .setStyle(style)
    .setDisabled(disabled);

  function buttons(userId, view) {
    const upgrades = KINDS.map((kind) => {
      const next = view.next[kind];
      return next
        ? button(`up:${userId}:${kind}:${next.level}`, `${NAMES[kind]} ${next.level}: ${next.price} BREAD`, ButtonStyle.Secondary, !next.affordable)
        : button(`up:${userId}:${kind}:max`, `${NAMES[kind]} maxed`, ButtonStyle.Secondary, true);
    });
    return [new ActionRowBuilder().addComponents(button(`collect:${userId}`, 'Collect', ButtonStyle.Success), ...upgrades)];
  }

  function fallbackEmbed(user, view) {
    const upgrades = KINDS.map((kind) => (view.next[kind]
      ? `${NAMES[kind]} ${view.levels[kind]}, next for ${view.next[kind].price} BREAD`
      : `${NAMES[kind]} ${view.levels[kind]}, maxed`));
    return new EmbedBuilder()
      .setTitle(`Bakery · ${user.username}`)
      .setColor(BRAND_COLORS.primary)
      .setDescription([
        `**${view.ready}** of ${view.capacity} BREAD on the shelf`,
        `${view.rate} an hour, +${Math.round(view.bonus * 100)}% while listening`,
        ...upgrades,
      ].join('\n'));
  }

  /** The whole card message. `owner` gets the buttons; a visitor only looks. */
  async function card(user, view, { owner, note = '' }) {
    const status = view.full ? '🧺 The shelf is full.' : `🧺 Shelf full ${stamp(view.fullAt)}.`;
    const message = {
      content: [note, status].filter(Boolean).join('\n'),
      embeds: [],
      files: [],
      attachments: [],
      components: owner ? buttons(user.id, view) : [],
      allowedMentions: QUIET,
    };
    try {
      const image = await renderBakeryImage({ view, username: user.username, bread: outfitOf(user.id) });
      message.files = [new AttachmentBuilder(image, { name: IMAGE_NAME })];
    } catch (error) {
      console.warn('Bakery card failed to render:', error.message);
      message.embeds = [fallbackEmbed(user, view)];
    }
    return message;
  }

  function offer(user) {
    const pitch = `Flour, an oven and a shelf for **${OPEN_PRICE} BREAD**. It bakes while you are away and waits politely when the shelf is full.`;
    const poor = context.getBalance(user.id) < OPEN_PRICE;
    return {
      embeds: [new EmbedBuilder()
        .setTitle('Open a bakery')
        .setColor(BRAND_COLORS.primary)
        .setDescription(poor ? `${pitch}\n\nYou are a few crumbs short. Listening with Bread and \`/hourly\` help.` : pitch)],
      components: [new ActionRowBuilder().addComponents(
        button(`open:${user.id}`, `Open for ${OPEN_PRICE} BREAD`, ButtonStyle.Success, poor),
      )],
      allowedMentions: QUIET,
    };
  }

  const whisper = (content) => ({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: QUIET });

  /** Applies a press and says what to show for it: a note on the card, or a private refusal. */
  function act(action, userId, kind, level) {
    if (action === 'open') {
      const result = bakery.open(userId);
      if (result.ok) return { note: '🎉 The doors are open.' };
      return result.reason === 'funds'
        ? { refusal: `Opening costs ${OPEN_PRICE} BREAD and you do not have it yet.` }
        : { note: '' };
    }
    if (action === 'collect') {
      const result = bakery.collect(userId);
      if (result.ok) return { note: `🍞 Collected **${result.amount}** BREAD.` };
      const view = bakery.view(userId);
      return { refusal: view ? `Nothing whole on the shelf yet. The first one is ready ${stamp(view.nextBreadAt)}.` : 'You have no bakery yet.' };
    }
    const result = bakery.upgrade(userId, kind, Number(level));
    if (result.ok) return { note: `✨ ${NAMES[kind]} is now level ${result.level}.` };
    if (result.reason === 'funds') return { refusal: `That costs ${result.price} BREAD and you do not have that in hand.` };
    // An old message: show what is true now.
    return result.reason === 'stale' ? { note: '' } : { refusal: 'That cannot be upgraded.' };
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('bakery')
        .setDescription('Your bakery: BREAD that bakes while you are away.')
        .addUserOption((option) => option.setName('user').setDescription('Look at somebody else\'s bakery')),
      componentPrefix: COMPONENT_PREFIX,
      async execute(interaction) {
        const user = interaction.options.getUser('user') ?? interaction.user;
        const own = user.id === interaction.user.id;
        const view = bakery.view(user.id);
        if (!view) {
          await interaction.reply(own ? offer(user) : whisper(`${user.username} has no bakery yet.`));
          return;
        }
        await interaction.deferReply();
        await interaction.editReply(await card(user, view, { owner: own }));
      },
      async handleComponent(interaction) {
        const [action, ownerId, kind, level] = interaction.customId.slice(COMPONENT_PREFIX.length).split(':');
        if (!['open', 'collect', 'up'].includes(action)) return;
        if (ownerId !== interaction.user.id) {
          await interaction.reply(whisper('That is not your oven. `/bakery` shows yours.'));
          return;
        }
        // Money moves here, before the first await.
        const { note = '', refusal } = act(action, ownerId, kind, level);
        if (refusal) {
          await interaction.reply(whisper(refusal));
          return;
        }
        await interaction.deferUpdate();
        const view = bakery.view(ownerId);
        if (view) await interaction.editReply(await card(interaction.user, view, { owner: true, note }));
      },
    },
  ];
};

module.exports = { createBakeryCommands, COMPONENT_PREFIX };
