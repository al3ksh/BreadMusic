// @ts-check
const { getWork, INGREDIENTS, OPEN_MS, TILL_ROUNDS } = require('../../games/work');

const PREFIX = 'work:';
const NOTHING = { parse: [] };

/** How long the order can be read before the note is gone. */
const readingTime = (count) => (count + 2) * 1000;

const named = (index) => `${INGREDIENTS[index].emoji} ${INGREDIENTS[index].name}`;

const TITLES = { order: 'The order', oven: 'The oven', till: 'The till' };

const createWorkCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    BRAND_COLORS,
  } = context;
  const work = () => context.work || getWork();

  const whisper = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: NOTHING });

  function message(kind, lines, footer, rows) {
    const embed = new EmbedBuilder()
      .setColor(BRAND_COLORS.primary)
      .setTitle(TITLES[kind])
      .setDescription(lines.filter(Boolean).join('\n\n'))
      .setFooter({ text: footer });
    return { embeds: [embed], components: rows, allowedMentions: NOTHING };
  }

  const row = (...buttons) => new ActionRowBuilder().addComponents(...buttons);

  const SCREENS = {
    order(game, button) {
      const { customer, counter, wanted, right, hidden } = game;
      if (!hidden) {
        return {
          lines: [`${customer}. They would like, in this order:`, wanted.map((index, place) => `${place + 1}. ${named(index)}`).join('\n'), '-# Remember it. The note is about to be thrown away.'],
          rows: [row(button('ready:0', 'Got it', ButtonStyle.Primary))],
        };
      }
      const buttons = counter.map((index) => {
        const done = wanted.slice(0, right).includes(index);
        return button(`add:${index}`, INGREDIENTS[index].name, done ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji(INGREDIENTS[index].emoji).setDisabled(done);
      });
      return {
        lines: [`${customer}. The note is gone. What was it again?`, wanted.map((index, place) => (place < right ? INGREDIENTS[index].emoji : '▫️')).join(' ')],
        rows: [row(...buttons.slice(0, 4)), row(...buttons.slice(4))],
      };
    },
    oven({ waited, smell }, button) {
      return {
        lines: [smell, `-# ${waited ? `${waited} ${waited === 1 ? 'minute' : 'minutes'} in. ` : ''}The longer it bakes, the better it sells, until it burns.`],
        rows: [row(
          button(`wait:${waited}`, 'One more minute', ButtonStyle.Secondary),
          button(`take:${waited}`, 'Take it out', ButtonStyle.Primary),
        )],
      };
    },
    till({ rounds, round, said }, button) {
      const { customer, question, options } = rounds[round];
      return {
        lines: [said, `**${round + 1}/${TILL_ROUNDS}** · ${customer}.`, question, '-# Quick ones count in full.'],
        rows: [row(...options.map((option, index) => button(`say${round}:${index}`, option, ButtonStyle.Secondary)))],
      };
    },
  };

  function screen(userId, { id, game, rank }) {
    const button = (action, label, style) => new ButtonBuilder().setCustomId(`${PREFIX}${userId}:${id}:${action}`).setLabel(label).setStyle(style);
    const { lines, rows } = SCREENS[game.kind](game, button);
    return message(game.kind, lines, `${rank.title} · a perfect shift pays ${rank.pay}`, rows);
  }

  const ENDINGS = {
    order({ wanted, right, wrong }) {
      const list = wanted.map(named).join(', ');
      if (right === wanted.length) return `Every bit of it, in the right order: ${list}. They leave without a word, which is the highest praise there is.`;
      return `${named(wrong)}? It was ${list}. They eat it anyway, looking at you.`;
    },
    oven({ waited, burnsAt }) {
      const missed = burnsAt - 1 - waited;
      if (missed < 0) return 'It is black. You sell it as charcoal, by the bag.';
      if (missed === 0) return 'Perfect. One more minute and it would have been charcoal.';
      if (waited === 0) return 'You take the dough out again. It is still dough. Somebody buys it as a pillow.';
      return `Good bread. It could have had ${missed === 1 ? 'another minute' : `${missed} more minutes`}, but only the oven knew.`;
    },
    till({ points, said }) {
      if (points === TILL_ROUNDS) return `${said} The till adds up to the crumb. Nobody can remember that ever happening.`;
      return `${said} ${points ? 'The till is a little off. It usually is.' : 'The till is off by a number you would rather not say.'}`;
    },
  };

  function ending(result) {
    const { game, expired, pay, balance, counted, promoted, rank, left, nextTitle, nextAt } = result;
    const next = `-# Next shift <t:${Math.ceil(nextAt / 1000)}:R>`;
    if (expired) return message(game.kind, ['You wandered off in the middle of the shift, and somebody else had to finish it.', `No pay this time.\n${next}`], rank.title, []);
    const career = promoted
      ? `**You are now a ${rank.title}.** A perfect shift pays ${rank.pay} from here.`
      : counted && nextTitle && `That was a good shift. ${left} more and you are a ${nextTitle}.`;
    return message(game.kind, [ENDINGS[game.kind](game), `**+${pay} 🍞** You have ${balance} 🍞.`, career, next], rank.title, []);
  }

  const show = (userId, result) => (result.done ? ending(result) : screen(userId, result.view));

  return [
    {
      data: new SlashCommandBuilder()
        .setName('work')
        .setDescription('A short shift at the bakery. Good ones get you promoted.'),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const userId = interaction.user.id;
        const started = work().start(userId);
        if (!started.ok) {
          await whisper(interaction, `Your next shift starts <t:${Math.ceil(started.retryAt / 1000)}:R>.`);
          return;
        }
        const { id, game } = started.view;
        await interaction.reply(screen(userId, started.view));
        // After a restart these are lost: "Got it" still hides the order, and a late press closes the shift.
        const later = (ms, step) => setTimeout(() => {
          const result = step();
          if (result.ok) interaction.editReply(show(userId, result)).catch(() => {});
        }, ms).unref?.();
        if (game.kind === 'order') later(readingTime(game.wanted.length), () => work().act(userId, id, 'ready', 0));
        later(OPEN_MS, () => work().expire(userId, id));
      },
      async handleComponent(interaction) {
        const [ownerId, shiftId, action, value] = interaction.customId.slice(PREFIX.length).split(':');
        if (interaction.user.id !== ownerId) {
          await whisper(interaction, 'This is somebody else\'s shift. `/work` gets you your own.');
          return;
        }
        const result = work().act(ownerId, shiftId, action, Number(value));
        if (result.ok) await interaction.update(show(ownerId, result));
        else if (result.reason === 'gone') await whisper(interaction, 'That shift is already over.');
        else await interaction.deferUpdate();
      },
    },
  ];
};

module.exports = { createWorkCommands, readingTime };
