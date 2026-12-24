// @ts-check
const { AttachmentBuilder } = require('discord.js');
const { getPlot, itemOf, ITEMS } = require('../../games/plot');
const { getCrime, helperOf } = require('../../games/crime');
const { defaultShop } = require('../../games/shop');
const { getTown } = require('../../games/town');
const { renderPlotImage: defaultRender } = require('../../games/plotRenderer');
const { withNotice } = require('../../utils/notice');

const COMPONENT_PREFIX = 'plot:';
const IMAGE_NAME = 'plot.png';
/** From this price on, a press on the menu asks once more and shows how it would look. */
const ASK_FROM = 5000;
const PLACES = {
  sky: 'in the sky', hill: 'on the hill', fence: 'along the back', back: 'at the back', house: 'where the house goes',
  path: 'on the path', water: 'where the water goes', pride: 'pride of place', lawn: 'on the lawn',
};
const QUIET = { parse: [] };

const amount = (value) => new Intl.NumberFormat('en-US').format(value);
const stamp = (ms) => `<t:${Math.ceil(ms / 1000)}:R>`;

const REFUSALS = {
  unknown: () => 'Nobody sells that any more.',
  owned: ({ item }) => `You have that already: ${item.name}. One is plenty.`,
  price: ({ item, price }) => `The price went up while you were thinking. ${item.name} is ${amount(price)} BREAD now.`,
  funds: ({ item, price, balance }) => `${item.name} is ${amount(price)} BREAD and you have ${amount(balance)}.`,
  missing: ({ item }) => `You do not own that yet: ${item.name}.`,
  seized: () => 'The bailiff has put his note there. Pay the debt and the spot is yours again.',
};

const NEWS = {
  seized: ({ item }) => `🚨 The bailiff has been. He took the cheapest thing in sight: **${item.name}**.`,
  returned: ({ item }) => `✅ The debt is paid. **${item.name}** is back where it stood, slightly dusty.`,
};

/** What the bailiff did, in words, and a line about it for the paper. */
function bailiffNews(town, guildId, about, news) {
  if (!news) return '';
  if (news.kind === 'seized') town.record(guildId, { type: 'bailiff', ...about, item: news.item.name.toLowerCase() });
  return NEWS[news.kind](news);
}

const createPlotCommands = (context) => {
  const {
    SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags,
    BRAND_COLORS,
    renderPlotImage = defaultRender,
    outfitOf = defaultShop.outfit,
  } = context;
  // Looked up on use, so building the command list never opens a database.
  const plots = () => context.plot || getPlot();
  const petsOf = (userId) => (context.crime || getCrime()).carrying(userId).map(helperOf);

  const town = () => context.town || getTown();

  const whisper = (content) => ({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: QUIET });

  const menu = (id, placeholder, options) => new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId(`${COMPONENT_PREFIX}${id}`).setPlaceholder(placeholder).addOptions(options),
  );

  function menus(userId, view) {
    const forSale = ITEMS.filter((item) => !view.owned.includes(item));
    const stored = view.owned.filter((item) => view.placed[item.slot] !== item.id && item.slot !== view.seized?.slot);
    const rows = [];
    if (forSale.length) {
      rows.push(menu(`buy:${userId}`, 'Buy something', forSale.map((item) => ({
        label: `${item.name} · ${amount(item.price)} BREAD`,
        // The price travels with the choice, so a message from last week cannot charge this week's.
        value: `${item.id}:${item.price}`,
        description: item.line,
      }))));
    }
    if (stored.length) {
      rows.push(menu(`put:${userId}`, 'Put out something you own', stored.map((item) => {
        const there = itemOf(view.placed[item.slot]);
        return { label: item.name, value: item.id, description: there ? `Instead of: ${there.name}` : `Goes ${PLACES[item.slot]}` };
      })));
    }
    return rows;
  }

  function status(view, own) {
    if (view.seized) return `🚨 The bailiff has ${own ? 'your' : 'their'} **${view.seized.name}** until the debt is paid.`;
    if (view.bailiffAt) return `⏰ In debt. The bailiff comes ${stamp(view.bailiffAt)}.`;
    if (!view.owned.length) return own ? '🌾 This is your land. Nobody else wanted it.' : '🌾 Nothing here yet, apart from the weather.';
    return '';
  }

  function fallbackEmbed(user, view) {
    const out = Object.values(view.placed).map((id) => itemOf(id)?.name).filter(Boolean);
    return new EmbedBuilder()
      .setTitle(`Plot · ${user.username}`)
      .setColor(BRAND_COLORS.primary)
      .setDescription(`${out.join('\n') || 'Grass.'}\n\nPaid ${amount(view.spent)} BREAD. Worth 0.`);
  }

  /** The whole message. The owner gets the menus; a visitor only looks. */
  async function card(guildId, user, view, { own, note = '', components = own ? menus(user.id, view) : [] }) {
    const news = bailiffNews(town(), guildId, { userId: user.id, name: user.displayName || user.username }, view.news);
    const message = {
      content: [note, news || (note ? '' : status(view, own))].filter(Boolean).join('\n'),
      embeds: [],
      files: [],
      attachments: [],
      components,
      allowedMentions: QUIET,
    };
    try {
      const image = await renderPlotImage({ view, username: user.username, bread: outfitOf(user.id), pets: petsOf(user.id) });
      message.files = [new AttachmentBuilder(image, { name: IMAGE_NAME })];
    } catch (error) {
      console.warn('Plot card failed to render:', error.message);
      message.embeds = [fallbackEmbed(user, view)];
    }
    return message;
  }

  /** The plot with the new thing already on it, and one more chance to be sensible. */
  function offer(guildId, user, view, item) {
    const there = itemOf(view.placed[item.slot]);
    const note = [
      `👉 **${item.name}**, ${amount(item.price)} BREAD. ${item.line}`,
      `This is how it would look.${there ? ` ${there.name} goes into storage, still yours.` : ''}`,
    ].join('\n');
    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`${COMPONENT_PREFIX}yes:${user.id}:${item.id}:${item.price}`).setLabel(`Buy for ${amount(item.price)} BREAD`).setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`${COMPONENT_PREFIX}no:${user.id}`).setLabel('Not today').setStyle(ButtonStyle.Secondary),
    );
    // Drawn as if it were owned, or an empty plot would keep its sign and its rain.
    const imagined = { ...view, owned: [...view.owned, item], spent: view.spent + item.price, placed: { ...view.placed, [item.slot]: item.id } };
    return card(guildId, user, imagined, { own: true, note, components: [buttons] });
  }

  const bought = ({ item, price, replaced }) => `🎉 **${item.name}** is yours for ${amount(price)} BREAD.${replaced ? ` ${replaced.name} went into storage.` : ''}`;

  /**
   * Applies a press, all of it before the first await.
   * @returns {{ note?: string, refusal?: string, news?: any, ask?: any }}
   */
  function act(action, userId, value) {
    const [id, shown] = String(value ?? '').split(':');
    const plot = plots();
    if (action === 'no') return {};
    if (action === 'put') {
      const result = plot.place(userId, id);
      if (!result.ok) return { refusal: REFUSALS[result.reason](result), news: result.news };
      return { note: `✨ **${result.item.name}** is out.${result.replaced ? ` ${result.replaced.name} went into storage.` : ''}`, news: result.news };
    }
    const item = itemOf(id);
    if (action === 'buy' && item && item.price >= ASK_FROM) {
      const view = plot.view(userId);
      const refused = view.owned.includes(item) ? 'owned' : view.balance < item.price ? 'funds' : '';
      if (refused) return { refusal: REFUSALS[refused]({ item, price: item.price, balance: view.balance }), news: view.news };
      return { ask: item, news: view.news };
    }
    const result = plot.buy(userId, id, { expected: Number(shown) });
    return result.ok ? { note: bought(result), news: result.news } : { refusal: REFUSALS[result.reason](result), news: result.news };
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('plot')
        .setDescription('Your land behind the town, and the expensive things you put on it.')
        .addUserOption((option) => option.setName('user').setDescription('Look over somebody else\'s fence')),
      componentPrefix: COMPONENT_PREFIX,
      async execute(interaction) {
        const user = interaction.options.getUser('user') ?? interaction.user;
        if (user.bot) {
          await interaction.reply(whisper('Bots cannot own land. They have asked.'));
          return;
        }
        await interaction.deferReply();
        await interaction.editReply(await card(interaction.guildId, user, plots().view(user.id), { own: user.id === interaction.user.id }));
      },
      async handleComponent(interaction) {
        const [action, ownerId, ...rest] = interaction.customId.slice(COMPONENT_PREFIX.length).split(':');
        if (!['buy', 'put', 'yes', 'no'].includes(action)) return;
        if (ownerId !== interaction.user.id) {
          await interaction.reply(whisper('That is not your land. `/plot` shows yours.'));
          return;
        }
        const { note = '', refusal, news, ask } = act(action, ownerId, action === 'yes' ? rest.join(':') : interaction.values?.[0]);
        await interaction.deferUpdate();
        // The visit already happened while acting, so its news would be gone by the time of this look.
        const view = plots().view(ownerId);
        view.news ||= news;
        await interaction.editReply(await (ask ? offer(interaction.guildId, interaction.user, view, ask) : card(interaction.guildId, interaction.user, view, { own: true, note })));
        if (refusal) await interaction.followUp(whisper(refusal));
      },
    },
  ];
};

module.exports = { createPlotCommands, bailiffNews, COMPONENT_PREFIX, ASK_FROM };
