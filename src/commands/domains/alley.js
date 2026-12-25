// @ts-check
const { clearing, divider, row, text } = require('../../cards');
const { secureRandom } = require('../../utils/secureRandom');
const { sceneCard } = require('../../games/sceneCard');
const { getAlley } = require('../../games/alley');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'alley:';

const ATMOSPHERE = [
  'A man in three coats opens one of them. Then he thinks better of it and opens another.',
  'No receipts. No refunds. No eye contact.',
  'The stall is a door laid across two bins. The door is probably from somewhere.',
  'Somebody asks if you are police. You say no. They seem disappointed.',
  'Everything here fell off a cart. It was a very careless cart.',
  'The seller says these are legal in at least one place, and will not name it.',
  'A sign reads "Cash only". Under it, in another hand, "Obviously".',
  'You were never here. Neither was he. The goose was definitely here.',
  'The lamp flickers. The seller blames the government, then the lamp.',
  'Prices are final. So was the last man who argued.',
];

const REFUSALS = {
  unknown: () => 'He has never heard of that.',
  gone: () => 'That one left at midnight. So did the man who sold it.',
  owned: () => 'You have one already. One is the limit, even here.',
  price: ({ price }) => `The price went up. It is ${price} 🍞 now.`,
  debt: ({ balance }) => `You are ${-balance} 🍞 in debt. The alley does not do credit, and it knows your face.`,
  funds: ({ price, balance }) => `That is ${price} 🍞 and you have ${balance}. He puts it back in the coat.`,
};

const createAlleyCommands = (context) => {
  const {
    SlashCommandBuilder, MessageFlags, ButtonBuilder, ButtonStyle,
    economy = require('../../games/economy'), random = secureRandom,
  } = context;
  const alley = () => context.alley || getAlley();

  /** The stall as this person sees it right now. */
  function view(userId, notice = '') {
    const goods = alley().today();
    const balance = economy.getBalance(userId);
    const held = alley().held(userId);
    const line = ATMOSPHERE[Math.floor(random() * ATMOSPHERE.length)];
    const forSale = goods.map(({ emoji, name, price, does }) => `${emoji} **${name}** · ${price} 🍞\n${does}`);
    const pockets = held.map(({ emoji, name }) => `${emoji} ${name}`).join(', ') || 'Nothing you would admit to.';
    const buttons = goods.map((good) => new ButtonBuilder()
      .setCustomId(`${PREFIX}buy:${userId}:${good.id}:${good.price}`)
      .setLabel(`${good.name} · ${good.price}`)
      .setEmoji(good.emoji)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(alley().has(userId, good.id) || balance < good.price));
    return sceneCard('alley', [
      text([`## The alley\n*${line}*`, notice].filter(Boolean).join('\n\n')),
      divider(),
      text(forSale.join('\n\n')),
      row(...buttons),
      divider(),
      text(`**In your pockets:** ${pockets}\nYou have ${balance} 🍞. New goods <t:${Math.ceil(alley().endsAt() / 1000)}:R>.`),
    ]);
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('alley')
        .setDescription('A black market. Three things a day, no questions.'),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const stall = view(interaction.user.id);
        await interaction.reply({ ...stall, flags: stall.flags | MessageFlags.Ephemeral });
      },
      async handleComponent(interaction) {
        const [, , ownerId, id, price] = interaction.customId.split(':');
        if (interaction.user.id !== ownerId) {
          await interaction.reply({ content: '⚠️ That is somebody else\'s deal. `/alley` gets you your own.', flags: MessageFlags.Ephemeral });
          return;
        }
        const result = alley().buy(ownerId, id, { expected: Number(price) });
        const notice = result.ok ? `🤝 **Sold.** ${result.good.name} is yours until you need it.` : withNotice(REFUSALS[result.reason](result));
        await interaction.update({ ...clearing(interaction.message), ...view(ownerId, notice) });
      },
    },
  ];
};

module.exports = { createAlleyCommands, ATMOSPHERE };
