// @ts-check
const { AttachmentBuilder } = require('discord.js');
const { defaultShop, itemOf, SHOP_ITEMS } = require('../../games/shop');
const renderer = require('../../games/shopRenderer');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'shop:';
const NOBODY = '0';
const amount = (value) => new Intl.NumberFormat('en-US').format(value);
const relative = (at) => `<t:${Math.ceil(at / 1000)}:R>`;

const REFUSALS = {
  unknown: () => 'That one is not on the shelves.',
  self: () => 'A gift to yourself is just shopping. Leave gift empty.',
  owned: ({ isGift }) => (isGift ? 'They already have that one.' : 'Yours already. One is enough.'),
  funds: ({ price, balance }) => `That is ${amount(price)} BREAD and you have ${amount(balance)}. /hourly and some listening will close the gap.`,
  price: ({ price }) => `The price changed at midnight. It is ${amount(price)} BREAD now.`,
  given: ({ retryAt }) => `Three gifts a week is the limit. You can give again ${relative(retryAt)}.`,
  received: ({ retryAt }) => `They have had three gifts this week. Try again ${relative(retryAt)}.`,
};

const createShopCommands = (context) => {
  const {
    SlashCommandBuilder, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle,
    StringSelectMenuBuilder, BRAND_COLORS, shop = defaultShop,
  } = context;

  const refusalText = (refusal, isGift) => REFUSALS[refusal.reason]({ ...refusal, isGift });

  /** The card as a picture, or as words if it cannot be drawn. */
  async function card(render, title, text) {
    try {
      const file = new AttachmentBuilder(await render(), { name: 'shop.png' });
      return { files: [file], embeds: [] };
    } catch (error) {
      console.warn('[Shop] Card failed:', error.message);
      return { files: [], embeds: [new EmbedBuilder().setColor(BRAND_COLORS.primary).setTitle(title).setDescription(text)] };
    }
  }

  const giftPrice = (id) => itemOf(id).price;

  function menuRow(userId, target) {
    const isGift = target !== NOBODY;
    const holder = isGift ? target : userId;
    const onSale = shop.today().map((item) => item.id);
    const options = SHOP_ITEMS.map((item) => {
      const price = isGift ? giftPrice(item.id) : shop.priceToday(item.id);
      let note = !isGift && onSale.includes(item.id) ? `${item.rarity}, 15% off today` : item.rarity;
      if (shop.owns(holder, item.id)) note = isGift ? 'they have it' : 'yours already';
      return { label: `${item.name} · ${amount(price)} BREAD`, value: item.id, description: note };
    });
    return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId(`${PREFIX}pick:${userId}:${target}`)
      .setPlaceholder(isGift ? 'Pick a bread to give' : 'The whole range')
      .addOptions(options));
  }

  async function shelfView(userId, target) {
    const isGift = target !== NOBODY;
    const items = shop.today().map((bread) => ({
      bread,
      price: isGift ? bread.price : shop.priceToday(bread.id),
      owned: shop.owns(isGift ? target : userId, bread.id),
    }));
    const listed = items.map((item) => `${item.bread.name}: ${amount(item.price)} BREAD`).join('\n');
    // A gift is never discounted, so the shelf shows full prices and says why.
    const title = isGift ? 'A gift, at full price' : "Today's shelf";
    return {
      ...await card(() => renderer.renderShelf({ items, title, gift: isGift }), title, listed),
      content: `🍞 You have ${amount(shop.balance(userId))} BREAD. The shelf changes ${relative(shop.endsAt())}.`,
      components: [menuRow(userId, target)],
    };
  }

  async function breadView(userId, target, id, { targetName = '', notice = '' } = {}) {
    const bread = itemOf(id);
    const isGift = target !== NOBODY;
    const price = isGift ? bread.price : shop.priceToday(id);
    const balance = shop.balance(userId);
    const owned = shop.owns(isGift ? target : userId, id);
    const refusal = isGift ? shop.giftRefusal(userId, target, id) : null;
    const blocked = owned || balance < price || Boolean(refusal);
    const lines = [`You have ${amount(balance)} BREAD`];
    if (owned) lines.push(isGift ? 'They already have this one' : 'Already yours');
    else if (balance < price) lines.push(`${amount(price - balance)} short`);
    else lines.push(`${amount(balance - price)} left after`);
    if (!owned && !isGift && price < bread.price) lines.push(`15% off today, usually ${amount(bread.price)}`);
    const title = isGift ? `For ${targetName}` : bread.name;
    const confirm = new ButtonBuilder()
      .setCustomId(`${PREFIX}buy:${userId}:${target}:${id}:${price}`)
      .setLabel(`${isGift ? 'Give' : 'Buy'} for ${amount(price)}`)
      .setStyle(ButtonStyle.Success)
      .setDisabled(blocked);
    const back = new ButtonBuilder().setCustomId(`${PREFIX}back:${userId}:${target}`).setLabel('Back to the shelf').setStyle(ButtonStyle.Secondary);
    const why = refusal ? refusalText(refusal, true) : '';
    return {
      ...await card(() => renderer.renderBread({ bread, title, price, lines }), bread.name, [`${amount(price)} BREAD`, ...lines].join('\n')),
      content: withNotice(notice || why),
      components: [menuRow(userId, target), new ActionRowBuilder().addComponents(confirm, back)],
    };
  }

  const show = (interaction, view) => interaction.editReply({ ...view, attachments: [], allowedMentions: { parse: [] } });
  const refuse = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

  async function findMember(interaction, userId) {
    if (!interaction.guild) return null;
    return interaction.guild.members.fetch(userId).catch(() => null);
  }

  async function confirmPurchase(interaction, id, expected) {
    const userId = interaction.user.id;
    const result = shop.buy(userId, id, { expected });
    if (!result.ok) return show(interaction, await breadView(userId, NOBODY, id, { notice: refusalText(result, false) }));
    const lines = [`${amount(result.price)} BREAD paid`, `${amount(result.balance)} left`, 'Pick it in the runner'];
    const title = 'Yours now';
    return show(interaction, {
      ...await card(() => renderer.renderBread({ bread: result.bread, title, lines }), title, `${result.bread.name}. ${lines.join('. ')}.`),
      content: '',
      components: [menuRow(userId, NOBODY)],
    });
  }

  async function confirmGift(interaction, member, id, expected) {
    const userId = interaction.user.id;
    const names = { targetName: member.displayName };
    if (giftPrice(id) > expected) {
      const notice = refusalText({ reason: 'price', price: giftPrice(id) }, true);
      return show(interaction, await breadView(userId, member.id, id, { ...names, notice }));
    }
    const result = shop.gift(userId, member.id, id);
    if (!result.ok) return show(interaction, await breadView(userId, member.id, id, { ...names, notice: refusalText(result, true) }));

    await show(interaction, { content: `🤝 Sent. You have ${amount(result.balance)} BREAD left.`, files: [], embeds: [], components: [] });
    const title = `A gift for ${member.displayName}`;
    const lines = [`From ${interaction.member?.displayName || interaction.user.username}`, 'Waiting in the runner'];
    // The gift is already made; an announcement that fails must not read as a failed purchase.
    return interaction.followUp({
      ...await card(() => renderer.renderBread({ bread: result.bread, title, lines }), title, `${result.bread.name}. ${lines.join('. ')}.`),
      content: `🤝 <@${userId}> gave <@${member.id}> a bread: ${result.bread.name}.`,
      allowedMentions: { parse: [] },
    }).catch((error) => console.warn('[Shop] Gift announcement failed:', error.message));
  }

  return [{
    data: new SlashCommandBuilder()
      .setName('shop')
      .setDescription('Spend BREAD on new breads for the runner')
      .addUserOption((option) => option.setName('gift').setDescription('Buy a bread for somebody here'))
      .addStringOption((option) => option.setName('bread').setDescription('Go straight to one bread')
        .addChoices(...SHOP_ITEMS.map((item) => ({ name: item.name, value: item.id })))),
    componentPrefix: PREFIX,
    async execute(interaction) {
      const userId = interaction.user.id;
      const recipient = interaction.options.getUser('gift');
      let targetName = '';
      if (recipient) {
        if (recipient.id === userId) return refuse(interaction, REFUSALS.self());
        if (recipient.bot) return refuse(interaction, 'Bots do not eat. Pick a person.');
        const member = await findMember(interaction, recipient.id);
        if (!member) return refuse(interaction, 'Gifts only go to people on this server.');
        targetName = member.displayName;
      }
      const target = recipient ? recipient.id : NOBODY;
      const id = interaction.options.getString('bread');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const view = id && itemOf(id) ? await breadView(userId, target, id, { targetName }) : await shelfView(userId, target);
      return show(interaction, view);
    },
    async handleComponent(interaction) {
      const [, action, ownerId, target, buttonBread, price] = interaction.customId.split(':');
      if (interaction.user.id !== ownerId) return refuse(interaction, "That is somebody else's shopping. /shop opens yours.");
      const id = action === 'pick' ? interaction.values[0] : buttonBread;
      if (action !== 'back' && !itemOf(id)) return refuse(interaction, REFUSALS.unknown());
      await interaction.deferUpdate();

      let member = null;
      if (target !== NOBODY) {
        member = await findMember(interaction, target);
        if (!member) return show(interaction, { content: '⚠️ They are not on this server any more.', files: [], embeds: [], components: [] });
      }
      if (action === 'back') return show(interaction, await shelfView(ownerId, target));
      if (action === 'pick') return show(interaction, await breadView(ownerId, target, id, { targetName: member?.displayName }));
      return member ? confirmGift(interaction, member, id, Number(price)) : confirmPurchase(interaction, id, Number(price));
    },
  }];
};

module.exports = { createShopCommands };
