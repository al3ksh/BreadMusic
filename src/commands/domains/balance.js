// @ts-check
const { AttachmentBuilder } = require('discord.js');
const { getAlley } = require('../../games/alley');
const { getAuction } = require('../../games/auction');
const defaultBakery = require('../../games/bakery');
const { getCrime, helperOf } = require('../../games/crime');
const { PETS } = require('../../games/heistStories');
const { getPlot } = require('../../games/plot');
const { sceneOf } = require('../../games/plotRenderer');
const { getPranks } = require('../../games/pranks');
const { renderPlayerCard: defaultRender } = require('../../games/playerCardRenderer');
const { defaultShop } = require('../../games/shop');
const { titleOf } = require('../../games/titles');
const { getTown } = require('../../games/town');
const { getWork } = require('../../games/work');
const { bailiffNews } = require('./plot');
const { prankNews } = require('./prank');

const CARD = 'balance.png';

const createBalanceCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    getBalance,
    getListeningEarned,
    getRunEarned,
    LISTENING_DAILY_CAP,
    RUN_DAILY_CAP,
    getSaved,
    BRAND_COLORS,
    renderPlayerCard = defaultRender,
    outfitOf = defaultShop.outfit,
  } = context;
  // Looked up on use, so building the command list never opens a database.
  const crime = () => context.crime || getCrime();
  const alley = () => context.alley || getAlley();
  const auction = () => context.auction || getAuction();
  const plot = () => context.plot || getPlot();
  const pranks = () => context.pranks || getPranks();
  const work = () => context.work || getWork();
  const bakery = () => context.bakery || defaultBakery.bakery();

  /** What somebody has with them from /crime and /alley, and what each thing is good for. */
  function belongings(userId) {
    const things = crime().bag(userId).map(({ id, label, left }) => {
      const helper = PETS[helperOf(id)];
      const stays = left ? ` (${left} more ${left === 1 ? 'story' : 'stories'})` : '';
      return `${helper?.emoji || '▫️'} **${label}**${stays}${helper ? `\n-# In a \`/heist\` it ${helper.does}.` : ''}`;
    });
    return [...things, ...alley().held(userId).map(({ emoji, name, does }) => `${emoji} **${name}**\n-# ${does}`)].join('\n');
  }

  /** What they won at the weekend auctions, the latest first. */
  function trophies(userId) {
    const won = auction().trophies(userId).reverse();
    if (!won.length) return '';
    const more = won.length > 3 ? ` and ${won.length - 3} more` : '';
    return `🔨 Won at auction: ${won.slice(0, 3).map(({ name }) => `**${name}**`).join(', ')}${more}`;
  }

  function draw(user, name, view, prank) {
    const saved = getSaved(user.id);
    const balance = getBalance(user.id);
    const pets = crime().carrying(user.id).map(helperOf);
    const job = work().job(user.id);
    const oven = bakery().view(user.id);
    return renderPlayerCard({
      name,
      balance,
      saved,
      rank: job.shifts ? job.rank : '',
      bakery: oven ? `Oven ${oven.levels.oven}, shelf ${oven.levels.shelf}, radio ${oven.levels.radio}` : '',
      // Somebody in debt gets a title from the card itself.
      title: balance < 0 ? '' : titleOf({
        worth: balance + saved,
        owns: (id) => view.owned.some((item) => item.id === id),
        things: view.owned.length,
        pets,
        shifts: job.shifts,
      }),
      bread: outfitOf(user.id),
      carrying: [...crime().bag(user.id).map(({ label }) => label), ...alley().held(user.id).map(({ name: good }) => good.toLowerCase())],
      pets,
      plot: sceneOf(view),
      prank,
      trophy: auction().trophies(user.id).at(-1)?.id,
    });
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('balance')
        .setDescription('Your card: BREAD, bank, job, bakery, what you carry and your plot.')
        .addUserOption((option) => option.setName('user').setDescription('User to check (optional)')),
      async execute(interaction) {
        await interaction.deferReply();
        const user = interaction.options.getUser('user') || interaction.user;
        const member = interaction.options.getUser('user') ? interaction.options.getMember?.('user') : interaction.member;
        const name = member?.displayName || user.username;
        const view = plot().view(user.id);
        const news = bailiffNews(context.town || getTown(), interaction.guildId, { userId: user.id, name }, view.news);
        const prank = pranks().active(interaction.guildId, user.id);
        const today = `-# Today: ${getListeningEarned(user.id)} of ${LISTENING_DAILY_CAP} 🍞 from listening, ${getRunEarned(user.id)} of ${RUN_DAILY_CAP} from playing`;
        const embed = new EmbedBuilder()
          .setColor(BRAND_COLORS.primary)
          // Discord refuses a description over 4096 characters.
          .setDescription([news, prankNews(prank), belongings(user.id), trophies(user.id), today].filter(Boolean).join('\n\n').slice(0, 4000));
        try {
          const image = await draw(user, name, view, prank);
          embed.setImage(`attachment://${CARD}`);
          await interaction.editReply({ embeds: [embed], files: [new AttachmentBuilder(image, { name: CARD, description: `${name}: ${getBalance(user.id)} BREAD in hand, ${getSaved(user.id)} in the bank` })] });
        } catch (error) {
          console.warn('Player card failed:', error.message);
          const balance = getBalance(user.id);
          embed.setTitle(`Balance · ${name}`).addFields(
            { name: 'In hand', value: `${balance.toLocaleString('en-US')} 🍞${balance < 0 ? '\n-# In debt. Whatever comes in next pays it off.' : ''}` },
            { name: 'In the bank', value: `${getSaved(user.id).toLocaleString('en-US')} 🍞` },
          );
          await interaction.editReply({ embeds: [embed] });
        }
      },
    },
  ];
};

module.exports = { createBalanceCommands };
