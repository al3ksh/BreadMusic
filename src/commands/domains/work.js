// @ts-check
const { getWork, INGREDIENTS, PASTRIES, INTRUDERS, OPEN_MS, TILL_ROUNDS, PACK, RECIPE, PANTRY, COFFEE } = require('../../games/work');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'work:';
const NOTHING = { parse: [] };

/** How long the order can be read before the note is gone. */
const readingTime = (count) => (count + 2) * 1000;

const named = (index) => `${INGREDIENTS[index].emoji} ${INGREDIENTS[index].name}`;

const TITLES = { order: 'The order', oven: 'The oven', till: 'The till', pack: 'The box', recipe: 'The lost recipe', pantry: 'Something in the pantry' };
const soon = (ms) => `<t:${Math.ceil(ms / 1000)}:R>`;
const battery = ({ left, max }) => `${'⚡'.repeat(left)}${'▫️'.repeat(max - left)}`;
const mixed = (guess) => guess.map((index) => INGREDIENTS[index].emoji).join(' ');
const Someone = (index) => `${INTRUDERS[index].name[0].toUpperCase()}${INTRUDERS[index].name.slice(1)}`;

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

  const whisper = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: NOTHING });

  function message(kind, lines, footer, rows) {
    const embed = new EmbedBuilder()
      .setColor(BRAND_COLORS.primary)
      .setTitle(TITLES[kind])
      .setDescription(lines.filter(Boolean).join('\n\n'))
      .setFooter({ text: footer });
    return { embeds: [embed], components: rows, allowedMentions: NOTHING };
  }

  const row = (...buttons) => new ActionRowBuilder().addComponents(...buttons);

  const rowsOf = (buttons) => Array.from({ length: Math.ceil(buttons.length / 5) }, (_, index) => row(...buttons.slice(index * 5, index * 5 + 5)));
  // Every mark stands right behind the thing it is about, so nobody has to work out what it belongs to.
  const clue = (guess, secret) => guess.map((index, place) => `${INGREDIENTS[index].emoji}${secret[place] === index ? '🟢' : secret.includes(index) ? '🟡' : '⚫'}`).join('  ');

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
    pack({ wanted, tray, picked, missed, leavesAt }, button) {
      const { emoji, many } = PASTRIES[wanted];
      const cells = tray.map((index, cell) => button(`pack:${cell}`, '', picked.includes(cell) ? ButtonStyle.Success : missed.includes(cell) ? ButtonStyle.Danger : ButtonStyle.Secondary)
        .setEmoji(PASTRIES[index].emoji).setDisabled(picked.includes(cell) || missed.includes(cell)));
      return {
        lines: [`The van leaves ${soon(leavesAt)}. It wants **all ${PACK.wanted} ${many}** ${emoji} and nothing else.`, `${emoji.repeat(picked.length)}${'▫️'.repeat(PACK.wanted - picked.length)}`],
        rows: rowsOf(cells),
      };
    },
    recipe({ from, secret, guess, guesses }, button) {
      const tried = guesses.map((one, turn) => `${turn + 1}. ${clue(one.guess, secret)}`).join('\n');
      const out = new Set(guesses.flatMap((one) => one.guess).filter((index) => !secret.includes(index)));
      return {
        lines: [
          `Grandma's recipe burned down with the old kitchen. It was **${RECIPE.length} of these ${RECIPE.from}**, in the right order.`,
          tried,
          `**Try ${guesses.length + 1} of ${RECIPE.tries}:** ${mixed(guess)}${' ▫️'.repeat(RECIPE.length - guess.length)}`,
          `-# ${guesses.length ? '🟢 belongs right there · 🟡 belongs in it, but in another place · ⚫ not in the recipe' : 'Pick any three and taste. After that you see which of them are right.'}`,
        ],
        rows: [
          row(...from.map((index) => button(`mix:${index}`, INGREDIENTS[index].name, ButtonStyle.Secondary).setEmoji(INGREDIENTS[index].emoji).setDisabled(guess.includes(index) || out.has(index)))),
          ...(guess.length ? [row(button('undo:0', 'Take one back', ButtonStyle.Secondary))] : []),
        ],
      };
    },
    pantry({ looked }, button) {
      const cells = Array.from({ length: PANTRY.width * PANTRY.height }, (_, cell) => {
        const look = looked.find((one) => one.cell === cell);
        return button(`look:${cell}`, look ? String(look.steps) : '·', look ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(Boolean(look));
      });
      const last = looked.at(-1);
      return {
        lines: [
          last ? `Not there. The chewing comes from **${last.steps} ${last.steps === 1 ? 'shelf' : 'shelves'} away**.` : 'Somebody is eating the flour, and nobody on the staff eats it raw. Where are they?',
          `-# Look ${looked.length + 1} of ${PANTRY.tries}. The number says how many steps away they are, up, down and sideways.`,
        ],
        rows: rowsOf(cells),
      };
    },
  };

  function screen(userId, { id, game, rank, rush, streak, energy }) {
    const button = (action, label, style) => {
      const made = new ButtonBuilder().setCustomId(`${PREFIX}${userId}:${id}:${action}`).setStyle(style);
      return label ? made.setLabel(label) : made;
    };
    const { lines, rows } = SCREENS[game.kind](game, button);
    return message(
      game.kind,
      [rush && '**Rush hour!** The queue goes round the corner, and this shift pays double.', ...lines],
      [rank.title, `a perfect shift pays ${rank.pay * (rush ? 2 : 1)}`, streak > 1 && `${streak} good ones in a row`, `energy ${energy.left}/${energy.max}`].filter(Boolean).join(' · '),
      rows,
    );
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
    pack({ wanted, picked, late, slips }) {
      const { many } = PASTRIES[wanted];
      if (picked.length < PACK.wanted) return `That is not a box of ${many}. That is a box of opinions. The driver takes it and says nothing.`;
      if (late) return `All ${PACK.wanted} ${many}, and no van. You run after it for two streets with the box over your head.`;
      return slips ? `The van gets its ${many}, and a surprise. Somebody will write in about it.` : `${PACK.wanted} ${many}, not a crumb out of place. The driver nods. Drivers never nod.`;
    },
    recipe({ secret, solved, guesses }) {
      if (!solved) return `It was ${secret.map(named).join(', ')}. What you made instead has started to hum.`;
      return `${secret.map(named).join(', ')}. ${guesses.length <= 2 ? 'You got it as if somebody had whispered it to you. The kitchen is a little cold.' : 'One bite, and the whole kitchen goes quiet. That is the one.'}`;
    },
    pantry({ who, found, looked }) {
      const { emoji } = INTRUDERS[who];
      if (!found) return `${emoji} ${Someone(who)} walks past you with a bag of flour, holds the door for you, and leaves.`;
      return `${emoji} ${Someone(who)}! ${looked.length <= 2 ? 'You walked straight up to them. They are impressed, and also full.' : 'Caught with a mouth full of flour. They ask whether you are hiring.'}`;
    },
  };

  /** Underneath a finished shift: how tired you are, and the way on. */
  function after(userId, { energy, shifts }, home = true) {
    const buttons = [];
    if (energy.left) buttons.push(new ButtonBuilder().setCustomId(`${PREFIX}${userId}:next:${shifts}`).setLabel('Next shift').setStyle(ButtonStyle.Primary));
    if (energy.coffee) buttons.push(new ButtonBuilder().setCustomId(`${PREFIX}${userId}:coffee:${shifts}`).setLabel(`Coffee, ${COFFEE.price} BREAD`).setEmoji('☕').setStyle(ButtonStyle.Secondary));
    if (home) buttons.push(new ButtonBuilder().setCustomId(`${PREFIX}${userId}:home:${shifts}`).setLabel('Clock out').setStyle(ButtonStyle.Secondary));
    const line = energy.left
      ? `${battery(energy)}`
      : `${battery(energy)} You are dead on your feet. One more shift ${soon(energy.nextAt)}${energy.coffee ? ', or after a coffee' : ''}.`;
    return { line, rows: buttons.length ? [row(...buttons)] : [] };
  }

  function ending(userId, result) {
    const { game, expired, pay, balance, counted, promoted, rank, left, nextTitle, rush, streak, bonus } = result;
    const { line, rows } = after(userId, result);
    if (expired) return message(game.kind, ['You wandered off in the middle of the shift, and somebody else had to finish it.', 'No pay this time.', line], rank.title, rows);
    const career = promoted
      ? `**You are now a ${rank.title}.** A perfect shift pays ${rank.pay} from here.`
      : counted && nextTitle && `That was a good shift. ${left} more and you are a ${nextTitle}.`;
    const extra = [rush && 'double for the rush', bonus > 1 && `${Math.round((bonus - 1) * 100)}% extra for ${streak} good shifts in a row`].filter(Boolean).join(', ');
    return message(game.kind, [ENDINGS[game.kind](game), `**+${pay} 🍞**${extra ? ` (${extra})` : ''} You have ${balance} 🍞.`, career, line], rank.title, rows);
  }

  /** The last card of the day, with nothing left to press. */
  function goodbye({ shifts, good, earned, balance, rank, left, nextTitle, energy }) {
    const mood = good === shifts
      ? 'Not one bad shift. The boss counts the spoons anyway.'
      : good * 2 >= shifts ? 'You hang up the apron. It stands on its own by now.' : 'You leave through the back door, so nobody asks about today.';
    const embed = new EmbedBuilder()
      .setColor(BRAND_COLORS.primary)
      .setTitle('Day over')
      .setDescription([
        mood,
        `**${shifts} ${shifts === 1 ? 'shift' : 'shifts'}**, ${good} of them good. **+${earned} 🍞** in total, and you have ${balance} 🍞.`,
        nextTitle && `${left} more good ${left === 1 ? 'shift' : 'shifts'} and you are a ${nextTitle}.`,
        battery(energy),
      ].filter(Boolean).join('\n\n'))
      .setFooter({ text: rank.title });
    return { embeds: [embed], components: [], allowedMentions: NOTHING };
  }

  const show = (userId, result) => (result.done ? ending(userId, result) : screen(userId, result.view));

  // After a restart these are lost: "Got it" still hides the order, and a late press closes the shift.
  function watch(interaction, userId, { id, game }) {
    const later = (ms, step) => setTimeout(() => {
      const result = step();
      if (result.ok) interaction.editReply(show(userId, result)).catch(() => {});
    }, ms).unref?.();
    if (game.kind === 'order') later(readingTime(game.wanted.length), () => work().act(userId, id, 'ready', 0));
    later(OPEN_MS, () => work().expire(userId, id));
  }

  const COFFEE_NO = {
    empty: ({ retryAt }) => `The coffee machine is resting too. It is back ${soon(retryAt)}.`,
    rested: () => 'You are wide awake. Coffee would only make your hands shake.',
    short: () => `A coffee is ${COFFEE.price} 🍞, and you do not have that.`,
  };

  async function refuse(interaction, userId, result) {
    if (result.reason === 'open') await whisper(interaction, `You are in the middle of a shift already. It ends ${soon(result.until)} if you leave it.`);
    else if (result.reason !== 'tired') await interaction.deferUpdate();
    else {
      const { line, rows } = after(userId, { energy: result.energy, shifts: result.shifts }, false);
      // The refusal keeps the coffee button, so it can be answered right there.
      await interaction.reply({ content: withNotice(line), components: rows, flags: MessageFlags.Ephemeral, allowedMentions: NOTHING });
    }
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('work')
        .setDescription('Work shifts at the bakery until you are tired. Good ones get you promoted.'),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const userId = interaction.user.id;
        const started = work().start(userId);
        if (!started.ok) {
          await refuse(interaction, userId, started);
          return;
        }
        await interaction.reply(screen(userId, started.view));
        watch(interaction, userId, started.view);
      },
      async handleComponent(interaction) {
        const [ownerId, shiftId, action, value] = interaction.customId.slice(PREFIX.length).split(':');
        if (interaction.user.id !== ownerId) {
          await whisper(interaction, 'This is somebody else\'s shift. `/work` gets you your own.');
          return;
        }
        if (shiftId === 'coffee') {
          const drunk = work().coffee(ownerId);
          if (!drunk.ok) await whisper(interaction, COFFEE_NO[drunk.reason](drunk));
          else {
            const { line, rows } = after(ownerId, drunk, Boolean(interaction.message?.embeds?.length));
            const said = `☕ The coffee is terrible and it works. ${line}`;
            // Under a finished shift there is a card to rewrite, under a refusal only the line.
            const [embed] = interaction.message?.embeds || [];
            await interaction.update(embed ? { embeds: [EmbedBuilder.from(embed).setDescription(said)], components: rows } : { content: said, components: rows });
          }
          return;
        }
        if (shiftId === 'home') {
          const day = work().clockOut(ownerId, Number(action));
          if (day.ok) await interaction.update(goodbye(day));
          else await interaction.deferUpdate();
          return;
        }
        if (shiftId === 'next') {
          const started = work().start(ownerId, Number(action));
          if (!started.ok) {
            await refuse(interaction, ownerId, started);
            return;
          }
          await interaction.update({ content: '', ...screen(ownerId, started.view) });
          watch(interaction, ownerId, started.view);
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
