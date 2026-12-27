// @ts-check
// /today: everything that pays, in one private list: what can be collected now and when the rest is back.
const { getAfterlife, payFor, SOULS } = require('../../games/afterlife');
const { getAlley } = require('../../games/alley');
const defaultBakery = require('../../games/bakery');
const { getCrime } = require('../../games/crime');
const { hourlyReadyAt: defaultHourly, HOURLY_MIN, HOURLY_MAX } = require('../../games/economy');
const { getLottery } = require('../../games/lottery');
const { getMarket } = require('../../games/market');
const { getRent } = require('../../games/rent');
const { getWork } = require('../../games/work');
const { divider, text } = require('../../cards');
const { sceneCard } = require('../../games/sceneCard');
const { createMentions } = require('../help');

const at = (time) => `<t:${Math.round(time / 1000)}:R>`;

const createTodayCommands = (context) => {
  const {
    SlashCommandBuilder, MessageFlags, getListeningEarned, getRunEarned, LISTENING_DAILY_CAP, RUN_DAILY_CAP,
    hourlyReadyAt = defaultHourly, now = Date.now,
  } = context;
  // Looked up on use, so building the command list never opens a database.
  const game = (name, shared) => context[name] || shared();
  const mentions = context.mentions || createMentions();

  /** Every source of BREAD as [command, what it says], split into what is ready and what is not. */
  function lists(userId) {
    const ready = [];
    const later = [];

    const { over, closesAt } = game('market', getMarket).waiting(userId);
    if (over.length) ready.push(['/market', `${over.map(({ name }) => `**${name}**`).join(' and ')} closed while you held shares. Open it to settle up`]);
    const { news, tickets, drawAt, prize } = game('lottery', getLottery).view(userId);
    if (news.length) ready.push(['/lottery', news.some((item) => item.prize) ? '**you won the draw**' : 'your draw has a result']);

    const hourlyAt = hourlyReadyAt(userId);
    if (hourlyAt <= now()) ready.push(['/hourly', `${HOURLY_MIN} to ${HOURLY_MAX} BREAD for one click`]);
    else later.push(['/hourly', at(hourlyAt)]);

    const oven = game('bakery', defaultBakery.bakery).view(userId);
    if (oven?.ready) ready.push(['/bakery', `**${oven.ready}** BREAD to collect${oven.full ? ', and the shelf is **full**' : ''}`]);
    else if (oven) later.push(['/bakery', `the next BREAD is out ${at(oven.nextBreadAt)}`]);

    const desk = game('afterlife', getAfterlife).status(userId);
    if (desk.done) later.push(['/afterlife', at(desk.nextAt)]);
    else ready.push(['/afterlife', desk.open ? 'your shift is still open' : `today's shift, up to ${payFor(SOULS)} BREAD`]);

    const energy = game('work', getWork).energy(userId);
    if (energy.left) ready.push(['/work', `energy ${energy.left}/${energy.max}`]);
    else later.push(['/work', `one more shift ${at(energy.nextAt)}${energy.coffee ? ', or now with a coffee' : ''}`]);

    const flat = game('rent', getRent).status(userId);
    if (flat.open) ready.push(['/rent', 'your game is still open']);
    else if (flat.left) ready.push(['/rent', `up to ${flat.left} BREAD before <t:${Math.round(flat.nextAt / 1000)}:t>`]);
    else later.push(['/rent', at(flat.nextAt)]);

    const crimeAt = game('crime', getCrime).readyAt(userId);
    if (crimeAt <= now()) ready.push(['/crime', 'a new story, and it can cost you']);
    else later.push(['/crime', at(crimeAt)]);

    if (closesAt) later.push(['/market', `your newcomer is decided ${at(closesAt)}`]);
    if (!news.length) later.push(['/lottery', `${prize} BREAD drawn ${at(drawAt)}, ${tickets ? `you hold ${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}` : 'and you have no ticket'}`]);
    return { ready, later };
  }

  return [
    {
      data: new SlashCommandBuilder().setName('today').setDescription('What you can collect right now, and when the rest is back.'),
      async execute(interaction) {
        // Only the first use asks Discord for the ids of the commands, and that can take a moment.
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const mention = await mentions(interaction.client);
        const { id } = interaction.user;
        const { ready, later } = lists(id);
        const lines = (list) => list.map(([name, says]) => `${mention(name)} · ${says}`).join('\n');
        const goods = game('alley', getAlley).today().map(({ emoji, name }) => `${emoji} ${name}`).join(', ');
        await interaction.editReply(sceneCard('today', [
          text(`### Ready now\n${ready.length ? lines(ready) : 'Nothing. You have cleaned the place out.'}`),
          divider(),
          text(`### Later\n${lines(later)}`),
          divider(),
          text([
            `-# Paid today: listening ${getListeningEarned(id)}/${LISTENING_DAILY_CAP} · the runner ${getRunEarned(id)}/${RUN_DAILY_CAP}`,
            `-# In ${mention('/alley')} today: ${goods}`,
          ].join('\n')),
        ]));
      },
    },
  ];
};

module.exports = { createTodayCommands };
