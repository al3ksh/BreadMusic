// @ts-check
const { clearing, row, text } = require('../../cards');
const { sceneCard } = require('../../games/sceneCard');
const { getWork, INGREDIENTS, PASTRIES, INTRUDERS, OPEN_MS, TILL_ROUNDS, PACK, RECIPE, PANTRY, COFFEE } = require('../../games/work');
const { amountOf, capital, streetsFrom, PHONE_RULES, QUEUE_RULES, ROAD, CAKE, TALK, NEED_KINDS } = require('../../games/shifts');
const {
  OLD_ENDS, PHONE_END, QUEUE, QUEUE_END, DELIVERY_END, CAKE_PARTS, CAKE_END, NEEDS, COMPLAINT_END,
} = require('../../games/shiftStories');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'work:';
const NOTHING = { parse: [] };

/** How long the order can be read before the note is gone. */
const readingTime = (count) => (count + 2) * 1000;

const named = (index) => `${INGREDIENTS[index].emoji} ${INGREDIENTS[index].name}`;

const TITLES = {
  order: 'The order', oven: 'The oven', till: 'The till', pack: 'The box', recipe: 'The lost recipe', pantry: 'Something in the pantry',
  phone: 'The phone', queue: 'The queue', delivery: 'The delivery', cake: 'The wedding cake', complaint: 'The complaint',
};
const soon = (ms) => `<t:${Math.ceil(ms / 1000)}:R>`;
const battery = ({ left, max }) => `${'⚡'.repeat(left)}${'▫️'.repeat(max - left)}`;
const mixed = (guess) => guess.map((index) => INGREDIENTS[index].emoji).join(' ');
/** One of several endings, always the same one for the same shift. */
const tell = (list, { mood = 0 }, values = {}) => list[mood % list.length].replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
/** The same words for the middle of a sentence and for the start of one. */
const both = (key, words) => ({ [key]: words, [capital(key)]: capital(words) });
const quoted = (words) => `"${words.replaceAll('"', '\'')}"`;
const aJob = (title) => `${/^[AEIOU]/.test(title) ? 'an' : 'a'} ${title}`;
const inWords = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
const person = ({ who }, seat) => QUEUE[who[seat]];
/** What stands on the left and on the right of the cake, by weight. */
const cakeSides = ({ weights, sides }) => [0, 2].map((side) => sides.reduce((sum, at, step) => sum + (at === side ? weights[step] : 0), 0));

const createWorkCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
  } = context;
  const work = () => context.work || getWork();

  const whisper = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: NOTHING });

  const message = (title, lines, footer = '', rows = []) => sceneCard('work', [
    text(`## ${title}\n${lines.filter(Boolean).join('\n\n')}`),
    footer && text(`-# ${footer}`),
    ...rows,
  ]);

  const rowsOf = (buttons) => Array.from({ length: Math.ceil(buttons.length / 5) }, (_, index) => row(...buttons.slice(index * 5, index * 5 + 5)));
  // Every mark stands right behind the thing it is about, so nobody has to work out what it belongs to.
  const clue = (guess, secret) => guess.map((index, place) => `${INGREDIENTS[index].emoji}${secret[place] === index ? '🟢' : secret.includes(index) ? '🟡' : '⚫'}`).join('  ');

  const SCREENS = {
    order(game, button) {
      const { customer, counter, wanted, right, hidden } = game;
      if (!hidden) {
        return {
          lines: [`${customer}. They would like, in this order:`, wanted.map((index, place) => `${place + 1}. ${named(index)}`).join('\n'), '-# Remember it. The note is about to be thrown away, and then you pick it all from memory, in the same order.'],
          rows: [row(button('ready:0', 'Got it', ButtonStyle.Primary))],
        };
      }
      const buttons = counter.map((index) => {
        const done = wanted.slice(0, right).includes(index);
        return button(`add:${index}`, INGREDIENTS[index].name, done ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji(INGREDIENTS[index].emoji).setDisabled(done);
      });
      return {
        lines: [
          `${customer}. The note is gone. What was it again?`,
          wanted.map((index, place) => (place < right ? INGREDIENTS[index].emoji : '▫️')).join(' '),
          '-# Press them in the order from the note. The first wrong one ends the shift, and you are paid for the ones before it.',
        ],
        rows: [row(...buttons.slice(0, 4)), row(...buttons.slice(4))],
      };
    },
    oven({ waited, smell }, button) {
      return {
        lines: [
          smell,
          waited > 0 && `${waited} ${waited === 1 ? 'minute' : 'minutes'} in.`,
          '-# Take it out in the last minute before it burns. A little too early still sells, burnt does not. Smoke usually means now, but not always.',
        ],
        rows: [row(
          button(`wait:${waited}`, 'One more minute', ButtonStyle.Secondary),
          button(`take:${waited}`, 'Take it out', ButtonStyle.Primary),
        )],
      };
    },
    till({ rounds, round, said, since }, button) {
      const { customer, question, options, ms } = rounds[round];
      return {
        lines: [said, `**${round + 1}/${TILL_ROUNDS}** · ${customer}.`, question, `-# The queue starts to sigh ${soon(since + ms)}. After that a right answer only counts half.`],
        rows: [row(...options.map((option, index) => button(`say${round}:${index}`, option, ButtonStyle.Secondary)))],
      };
    },
    pack({ wanted, tray, picked, missed, leavesAt }, button) {
      const { emoji, many } = PASTRIES[wanted];
      const cells = tray.map((index, cell) => button(`pack:${cell}`, '', picked.includes(cell) ? ButtonStyle.Success : missed.includes(cell) ? ButtonStyle.Danger : ButtonStyle.Secondary)
        .setEmoji(PASTRIES[index].emoji).setDisabled(picked.includes(cell) || missed.includes(cell)));
      return {
        lines: [
          `The van leaves ${soon(leavesAt)}. It wants **all ${PACK.wanted} ${many}** ${emoji} and nothing else.`,
          `${emoji.repeat(picked.length)}${'▫️'.repeat(PACK.wanted - picked.length)}`,
          `-# Press every ${emoji}. After ${PACK.slips + 1} wrong ones the shift is over, and once the van has left the box is worth less.`,
        ],
        rows: rowsOf(cells),
      };
    },
    recipe({ from, secret, guess, guesses }, button) {
      const tried = guesses.map((one, turn) => `${turn + 1}. ${clue(one.guess, secret)}`).join('\n');
      const out = new Set(guesses.flatMap((one) => one.guess).filter((index) => !secret.includes(index)));
      return {
        lines: [
          `Grandma's recipe burned down with the old kitchen. **Find out which ${RECIPE.length} of these ${RECIPE.from} it was, and in which order.**`,
          tried,
          `**Try ${guesses.length + 1} of ${RECIPE.tries}:** ${mixed(guess)}${' ▫️'.repeat(RECIPE.length - guess.length)}`,
          `-# ${guesses.length ? '🟢 belongs right there · 🟡 belongs in it, but in another place · ⚫ not in the recipe' : 'Pick any three to begin with. After every try you see which of them are right. The first three tries pay the same.'}`,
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
          last ? `Not there. The chewing comes from **${last.steps} ${last.steps === 1 ? 'shelf' : 'shelves'} away**.` : 'Somebody is eating the flour, and nobody on the staff eats it raw. **Find the shelf they are on.**',
          `-# Look ${looked.length + 1} of ${PANTRY.tries}. Press a shelf to look there. If it is the wrong one, its number says how many steps away they are, up, down and sideways.`,
        ],
        rows: rowsOf(cells),
      };
    },
    phone({ caller, said, items, heard, leavesAt }, button) {
      const choices = items.map((index, item) => row(...Array.from({ length: PHONE_RULES.most + 1 }, (_, count) => {
        const chosen = heard[item] === count;
        return button(`one${item}:${count}`, String(count), chosen ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji(PASTRIES[index].emoji).setDisabled(chosen);
      })));
      return {
        lines: [
          `☎️ ${caller}.`,
          said.map((line) => `> ${line}`).join('\n'),
          '**How many of each do they want in the end?**',
          `-# Pick a number in every row, 0 counts too, and then send the order. They hang up ${soon(leavesAt)}, and after that it pays less.`,
        ],
        rows: [...choices, row(button('send:0', 'Send the order', ButtonStyle.Primary).setDisabled(heard.includes(null)))],
      };
    },
    queue(game, button) {
      const { line, said, called, tried, note } = game;
      const seats = [...line].sort((one, two) => one - two);
      const history = tried.map((one, turn) => `${turn + 1}. ${one.line.map((seat) => person(game, seat).emoji).join(' ')} · ${one.right} in the right place`).join('\n');
      return {
        lines: [
          'One counter, four customers, four versions of who was first. **Exactly one of them is lying.**',
          said.map(({ by, words }) => `${person(game, by).emoji} **${capital(person(game, by).name)}:** ${quoted(words)}`).join('\n'),
          tried.length > 0 && `${note}\n${history}`,
          `**Try ${tried.length + 1} of ${QUEUE_RULES.worth.length}:** ${called.map((seat) => person(game, seat).emoji).join(' ')}${' ▫️'.repeat(line.length - called.length)}`,
          '-# Work out who came first and press them in that order. Whoever is left goes last.',
        ],
        rows: [
          row(...seats.map((seat) => button(`call:${seat}`, capital(person(game, seat).name), ButtonStyle.Secondary).setEmoji(person(game, seat).emoji).setDisabled(called.includes(seat)))),
          ...(called.length ? [row(button('undo:0', 'Take one back', ButtonStyle.Secondary))] : []),
        ],
      };
    },
    delivery(game, button) {
      const { van, door, goose, rocks, loaves, fuel, to, said } = game;
      const streets = streetsFrom(game, van);
      const look = (cell) => {
        if (cell === van) return ['🚚', ButtonStyle.Secondary];
        if (cell === goose) return ['🪿', ButtonStyle.Danger];
        if (cell === door) return ['🏠', ButtonStyle.Success];
        return [rocks.includes(cell) ? '🪨' : '', streets.includes(cell) ? ButtonStyle.Primary : ButtonStyle.Secondary];
      };
      const cells = Array.from({ length: ROAD.width * ROAD.height }, (_, cell) => {
        const [emoji, style] = look(cell);
        const made = button(`drive:${cell}`, emoji ? '' : '·', style).setDisabled(!streets.includes(cell));
        return emoji ? made.setEmoji(emoji) : made;
      });
      return {
        lines: [
          `Three loaves for ${to}. **Get them to 🏠.** Every time 🪿 catches you, it eats one.`,
          said,
          `${'🍞'.repeat(loaves)}${'▫️'.repeat(ROAD.loaves - loaves)} · petrol for ${fuel} more ${fuel === 1 ? 'street' : 'streets'}`,
          '-# You are 🚚, and the blue squares are where you can go. After every move 🪿 takes one step towards you, sideways if it can, otherwise up or down. It cannot get past 🪨, and neither can you.',
        ],
        rows: rowsOf(cells),
      };
    },
    cake(game, button) {
      const { couple, parts, weights, sides, lean } = game;
      const step = sides.length;
      const heavy = (index) => `${CAKE_PARTS[parts[index]]} **${weights[index]}**`;
      const rest = parts.map((_, index) => index).slice(step + 1);
      const [left, right] = cakeSides(game);
      // The button says what it does to the scales, so nobody has to add up in their head.
      const put = (value, name, now, after) => {
        const falls = Math.abs(after) > CAKE.tilt;
        return button(`put${step}:${value}`, `${name}: ${now} + ${weights[step]}${falls ? ', it falls' : ''}`, falls ? ButtonStyle.Danger : ButtonStyle.Primary);
      };
      return {
        lines: [
          `${couple}. They want everything on the cake.`,
          '**Both sides have to weigh the same once everything is up.** The closer they are, the better it pays.',
          `### Left ${left} ⚖️ ${right} Right\n${lean ? `The ${lean < 0 ? 'left' : 'right'} side is ${Math.abs(lean)} heavier.` : 'Both sides weigh the same.'}`,
          `Now: ${heavy(step)}${rest.length ? `\nThen: ${rest.map(heavy).join(' · ')}` : ''}`,
          `-# The numbers are the weight. If the sides are ever more than ${CAKE.tilt} apart, it falls over. The middle counts for neither side, but only one thing fits there.`,
        ],
        rows: [row(
          put(0, 'Left', left, lean - weights[step]),
          button(`put${step}:1`, sides.includes(1) ? 'Middle is taken' : 'Middle', ButtonStyle.Secondary).setDisabled(sides.includes(1)),
          put(2, 'Right', right, lean + weights[step]),
        )],
      };
    },
    complaint({ about, hints, round, said }, button) {
      return {
        lines: [
          said || `A bag lands on the counter. ${quoted(about)}`,
          `**${round + 1}/${TALK.rounds}** · ${quoted(hints[round])}`,
          '-# It is never about the bread. Read between the lines and press what they want from you. They never want the same thing twice.',
        ],
        rows: [row(...NEED_KINDS.map((need, index) => button(`say${round}:${index}`, NEEDS[need].label, ButtonStyle.Secondary).setEmoji(NEEDS[need].emoji)))],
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
      TITLES[game.kind],
      [rush && '**Rush hour!** The queue goes round the corner, and this shift pays double.', ...lines],
      [rank.title, `a perfect shift pays ${rank.pay * (rush ? 2 : 1)}`, streak > 1 && `${streak} good ones in a row`, `energy ${energy.left}/${energy.max}`].filter(Boolean).join(' · '),
      rows,
    );
  }

  const ENDINGS = {
    order(game) {
      const { good, bad } = OLD_ENDS.order;
      const list = both('list', game.wanted.map(named).join(', '));
      return game.right === game.wanted.length ? tell(good, game, list) : tell(bad, game, { ...list, wrong: named(game.wrong) });
    },
    oven(game) {
      const { burnt, perfect, raw, early } = OLD_ENDS.oven;
      const missed = game.burnsAt - 1 - game.waited;
      if (missed < 0) return tell(burnt, game);
      if (missed === 0) return tell(perfect, game);
      return tell(game.waited ? early : raw, game, { minutes: missed === 1 ? 'another minute' : `${missed} more minutes` });
    },
    till(game) {
      const { perfect, some, none } = OLD_ENDS.till;
      return `${game.said} ${tell(game.points === TILL_ROUNDS ? perfect : game.points ? some : none, game)}`;
    },
    pack(game) {
      const { opinions, late, surprise, perfect } = OLD_ENDS.pack;
      const list = game.picked.length < PACK.wanted ? opinions : game.late ? late : game.slips ? surprise : perfect;
      return tell(list, game, { many: PASTRIES[game.wanted].many, count: PACK.wanted });
    },
    recipe(game) {
      const { failed, quick, solved } = OLD_ENDS.recipe;
      return tell(!game.solved ? failed : game.guesses.length <= 2 ? quick : solved, game, both('list', game.secret.map(named).join(', ')));
    },
    pantry(game) {
      const { gone, quick, found } = OLD_ENDS.pantry;
      const { emoji, name } = INTRUDERS[game.who];
      return `${emoji} ${tell(!game.found ? gone : game.looked.length <= 2 ? quick : found, game, both('who', name))}`;
    },
    phone(game) {
      const { items, counts, heard, late } = game;
      const right = counts.every((count, item) => heard[item] === count);
      const order = inWords(items.flatMap((index, item) => (counts[item] ? [amountOf(counts[item], index)] : [])));
      return tell(!right ? PHONE_END.bad : late ? PHONE_END.late : PHONE_END.good, game, both('order', order));
    },
    queue(game) {
      const order = inWords(game.line.map((seat) => person(game, seat).name));
      return tell(game.solved ? QUEUE_END.good : QUEUE_END.bad, game, { order, ...both('liar', person(game, game.liar).name) });
    },
    delivery(game) {
      const { good, bitten, poor, eaten, cold } = DELIVERY_END;
      if (!game.loaves) return tell(eaten, game);
      if (!game.arrived) return tell(cold, game);
      return tell(game.loaves === ROAD.loaves ? good : game.loaves === ROAD.loaves - 1 ? bitten : poor, game);
    },
    cake(game) {
      const { good, leaning, crooked, fallen } = CAKE_END;
      const off = Math.abs(game.lean);
      const [left, right] = cakeSides(game);
      const why = game.fallen
        ? `${off} apart, and it only stands up to ${CAKE.tilt}`
        : off ? `${off} apart` : 'the same';
      return `${tell(game.fallen ? fallen : !off ? good : off <= 2 ? leaning : crooked, game)}\n-# Left ${left}, right ${right}: ${why}.`;
    },
    complaint(game) {
      const { good, half, bad } = COMPLAINT_END;
      return `${game.said}\n\n${tell(game.points === TALK.rounds ? good : game.points === TALK.rounds - 1 ? half : bad, game)}`;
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
    const { game, expired, share, pay, balance, counted, promoted, rank, left, nextTitle, rush, streak, bonus } = result;
    const { line, rows } = after(userId, result);
    if (expired) return message(TITLES[game.kind], ['You wandered off in the middle of the shift, and somebody else had to finish it.', 'No pay this time.', line], rank.title, rows);
    const career = promoted
      ? `**You are now ${aJob(rank.title)}.** A perfect shift pays ${rank.pay} from here.`
      : counted && nextTitle && `That was a good shift. ${left} more and you are ${aJob(nextTitle)}.`;
    // Every shift says what it was worth, so a small sum does not look like a mistake.
    const extra = [share < 1 ? `${Math.round(share * 100)}% of a perfect shift` : 'a perfect shift', rush && 'double for the rush', bonus > 1 && `${Math.round((bonus - 1) * 100)}% extra for ${streak} good shifts in a row`].filter(Boolean).join(', ');
    return message(TITLES[game.kind], [ENDINGS[game.kind](game), `**+${pay} 🍞** (${extra}) You have ${balance} 🍞.`, career, line], rank.title, rows);
  }

  /** The last card of the day, with nothing left to press. */
  function goodbye({ shifts, good, earned, balance, rank, left, nextTitle, energy }) {
    const mood = good === shifts
      ? 'Not one bad shift. The boss counts the spoons anyway.'
      : good * 2 >= shifts ? 'You hang up the apron. It stands on its own by now.' : 'You leave through the back door, so nobody asks about today.';
    return message('Day over', [
      mood,
      `**${shifts} ${shifts === 1 ? 'shift' : 'shifts'}**, ${good} of them good. **+${earned} 🍞** in total, and you have ${balance} 🍞.`,
      nextTitle && `${left} more good ${left === 1 ? 'shift' : 'shifts'} and you are ${aJob(nextTitle)}.`,
      battery(energy),
    ], rank.title);
  }

  const redraw = (interaction, payload) => interaction.update(payload.flags ? { ...clearing(interaction.message), ...payload } : payload);
  const show = (userId, result) => (result.done ? ending(userId, result) : screen(userId, result.view));

  /** Whose reply shows a shift, by its id: the card moves when `/work` is asked for again. */
  const cards = new Map();

  // After a restart these are lost: "Got it" still hides the order, and a late press closes the shift.
  function watch(interaction, userId, { id, game }) {
    cards.set(id, interaction);
    const later = (ms, step) => setTimeout(() => {
      const result = step();
      if (result.ok) cards.get(id)?.editReply(show(userId, result)).catch(() => {});
    }, ms).unref?.();
    if (game.kind === 'order') later(readingTime(game.wanted.length), () => work().act(userId, id, 'ready', 0));
    later(OPEN_MS, () => work().expire(userId, id));
    setTimeout(() => cards.delete(id), OPEN_MS).unref?.();
  }

  /** The shift somebody is in the middle of, brought down to them. The old card goes, so there is one to press. */
  async function bringBack(interaction, userId, view) {
    await interaction.reply(screen(userId, view));
    const old = cards.get(view.id);
    if (!old) watch(interaction, userId, view);
    else {
      cards.set(view.id, interaction);
      await old.deleteReply().catch(() => {});
    }
  }

  const COFFEE_NO = {
    empty: ({ retryAt }) => `The coffee machine is resting too. It is back ${soon(retryAt)}.`,
    rested: () => 'You are wide awake. Coffee would only make your hands shake.',
    short: () => `A coffee is ${COFFEE.price} 🍞, and you do not have that.`,
  };

  async function refuse(interaction, userId, result) {
    if (result.reason !== 'tired') await interaction.deferUpdate();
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
        if (started.reason === 'open') {
          await bringBack(interaction, userId, started.view);
          return;
        }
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
            // Under a finished shift there is a card to replace, under a refusal only a line.
            const { flags, embeds } = interaction.message || {};
            const onCard = Boolean(flags?.has?.(MessageFlags.IsComponentsV2) || embeds?.length);
            const { line, rows } = after(ownerId, drunk, onCard);
            const said = `The coffee is terrible and it works. ${line}`;
            await redraw(interaction, onCard ? message('Coffee break', [`☕ ${said}`], '', rows) : { content: `☕ ${said}`, components: rows });
          }
          return;
        }
        if (shiftId === 'home') {
          const day = work().clockOut(ownerId, Number(action));
          if (day.ok) await redraw(interaction, goodbye(day));
          else await interaction.deferUpdate();
          return;
        }
        if (shiftId === 'next') {
          const started = work().start(ownerId, Number(action));
          if (!started.ok) {
            await refuse(interaction, ownerId, started);
            return;
          }
          await redraw(interaction, screen(ownerId, started.view));
          watch(interaction, ownerId, started.view);
          return;
        }
        const result = work().act(ownerId, shiftId, action, Number(value));
        if (result.ok) await redraw(interaction, show(ownerId, result));
        else if (result.reason === 'gone') await whisper(interaction, 'That shift is already over.');
        else await interaction.deferUpdate();
      },
    },
  ];
};

module.exports = { createWorkCommands, readingTime };
