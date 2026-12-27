// @ts-check
const { ComponentType } = require('discord.js');
const { card, clearing, divider, row, text } = require('../../cards');
const { getAfterlife, LOOKS, SOULS, PAY, GOOD_SHIFT } = require('../../games/afterlife');
const { renderDeskImage } = require('../../games/afterlifeRenderer');
const { sceneCard } = require('../../games/sceneCard');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'afterlife:';
const NOTHING = { parse: [] };
const PICTURE = 'desk.png';

const SIDES = { up: 'Up', down: 'Down', back: 'Back' };
const WENT = { up: 'going up', down: 'going down', back: 'going back home' };
const BELONGED = { up: 'They belong upstairs.', down: 'They belong downstairs.', back: 'They should have been sent back.' };

const soon = (ms) => `<t:${Math.ceil(ms / 1000)}:R>`;
const nameOf = ({ name }) => name.filter(Boolean).join(' ');
const quoted = (words) => `> ${words}`;
const many = (count, one, more) => `${count} ${count === 1 ? one : more}`;

/** The whole list of the day, the strongest line first. */
const linesOf = (rules) => [
  '**Back:** Anybody whose date has not come yet, or is not in the calendar.',
  ...rules.map(({ to, words }) => `**${to ? SIDES[to] : 'Counting'}:** ${words}`),
  '**Everybody else:** More good than bad goes up. The rest goes down.',
];
/** How everybody stamped the one person of the day who has no right answer. */
function pollLines({ all, votes }, mine = '') {
  const lines = Object.entries(SIDES).map(([side, label]) => {
    const share = votes[side] / all;
    const bar = '█'.repeat(Math.round(share * 10)).padEnd(10, '░');
    return `\`${bar} ${String(Math.round(share * 100)).padStart(3)}%\` ${label}${side === mine ? ' **(you)**' : ''}`;
  });
  return [...lines, `-# ${many(all, 'clerk', 'clerks')} so far`].join('\n');
}
const listOf = (rules) => linesOf(rules).map((line, index) => `${index + 1}. ${line}`).join('\n');

const createAfterlifeCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
  } = context;
  const desk = () => context.afterlife || getAfterlife();

  const whisper = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: NOTHING });
  const buttonFor = (userId, { id, at }) => (action, label, style) => new ButtonBuilder().setCustomId(`${PREFIX}${userId}:${id}:${action}:${at}`).setLabel(label).setStyle(style);

  function opening(userId, view) {
    const { rules, letter, today, count, changesAt, yesterday } = view;
    return sceneCard('afterlife', [
      text([
        '## The afterlife desk',
        `${count} people died and two lifts are working. Read the file, check the list, bring down the stamp.`,
      ].join('\n')),
      letter && text(`**A letter on the desk, from last time**\n${quoted(letter.text.replace('{name}', `*${letter.name}*`))}`),
      yesterday && text(`**Yesterday everybody met ${nameOf(yesterday)}**\n${pollLines(yesterday).replace(' so far', ' decided')}`),
      divider(),
      text(`### The list for ${today}\n${listOf(rules)}`),
      text(`-# The first line that fits decides. The list is the same for every clerk. There is one shift a day, and the next list goes up ${soon(changesAt)}.\n-# You get ${LOOKS} closer looks at what people have on them. Keep them for whoever is nervous, or claims something the file cannot show.`),
      row(buttonFor(userId, view)('next', 'Call the first one', ButtonStyle.Primary)),
    ]);
  }

  /** A card with the desk on top. Without the picture it is still the whole game. */
  async function deskCard({ soul, serving }, verdict, parts) {
    const files = [];
    try {
      files.push({ attachment: await renderDeskImage({ soul, serving, verdict }), name: PICTURE });
    } catch (error) {
      console.warn('Afterlife picture failed to render:', error.message);
    }
    const description = `The file of ${nameOf(soul)}, died ${soul.died}${verdict ? `, ${WENT[verdict]}` : ''}`;
    return {
      ...card([files.length && { type: ComponentType.MediaGallery, items: [{ media: { url: `attachment://${PICTURE}` }, description }] }, ...parts]),
      files,
      attachments: /** @type {any[]} */ ([]),
    };
  }

  const deedsOf = (title, sign, deeds) => `**${title}**\n${deeds.map(({ points, text: words }) => `\`${sign}${points}\` ${words}`).join('\n')}`;

  function fileCard(userId, view) {
    const { soul, rules, looks, looked, today, at, count } = view;
    const button = buttonFor(userId, view);
    return deskCard(view, '', [
      text([
        `## ${nameOf(soul)}`,
        `${soul.job}\n${quoted(soul.says)}`,
        `**Died ${soul.died}.** ${soul.story}`,
      ].join('\n')),
      text(soul.shared
        ? '-# The page with the good and the bad is missing. No line on the list covers this one, so there is no wrong stamp either. Every clerk gets this person today.'
        : `${deedsOf('Good', '+', soul.good)}\n${deedsOf('Bad', '-', soul.bad)}${looked ? `\n**In the pockets**\n${soul.pocket}` : ''}`),
      !soul.shared && divider(),
      !soul.shared && text(listOf(rules)),
      text(`-# Today is ${today} · ${at + 1} of ${count} · ${many(looks, 'closer look', 'closer looks')} left`),
      row(
        button('up', 'Up', ButtonStyle.Success),
        button('down', 'Down', ButtonStyle.Danger),
        button('back', 'Send back', ButtonStyle.Primary),
        ...(soul.shared ? [] : [button('look', 'Closer look', ButtonStyle.Secondary).setDisabled(looked || !looks)]),
      ),
      soul.bribe && row(button('take', `Take the envelope, ${soul.bribe} BREAD`, ButtonStyle.Secondary)),
    ]);
  }

  function verdictLines({ soul, stamped, rules, looked }) {
    if (soul.shared) {
      const { all, votes, verdict } = stamped;
      return [
        `## ${nameOf(soul)}, ${WENT[verdict]}`,
        all === 1 && 'You are the first clerk to decide this one today. The others will be measured against you.',
        // A stamp from before the counts were kept in it has none to show.
        votes && pollLines(stamped, verdict),
        '-# Once your shift is over, `/afterlife` shows how the count is going.',
      ].filter(Boolean);
    }
    const { right, verdict, taken, text: words } = stamped;
    const why = `Line ${soul.line + 1}: ${linesOf(rules)[soul.line].replace(/^\*\*.*?\*\* /, '')}`;
    return [
      `## ${nameOf(soul)}, ${WENT[verdict]}`,
      words,
      right ? `✅ **Right.** ${why}` : `❌ **Wrong.** ${BELONGED[soul.answer]} ${why}`,
      !right && !looked && soul.line > 0 && soul.line <= rules.length && `-# In the pockets: ${soul.pocket}`,
      taken > 0 && `The envelope is in your sleeve. **${taken} BREAD**, if nobody asks.`,
    ].filter(Boolean);
  }

  function reportLines({ right, pay, bribes, fine, report, inspection, rested, balance, nextAt }) {
    return [
      `### Shift over: ${right} of ${SOULS} right`,
      report,
      `**+${pay} 🍞**${bribes ? ` and **+${bribes} 🍞** in an envelope` : ''}. You have ${balance} 🍞.`,
      bribes > 0 && `${inspection}${fine ? ` The fine is **${fine} 🍞**.` : ''}`,
      rested && '⚡ You leave in a good mood, which is worth one more shift at `/work`.',
      !rested && right < GOOD_SHIFT && `-# Every right one is worth ${PAY.each} 🍞, and ${GOOD_SHIFT} make a good shift.`,
      nextAt ? `-# New list, new people ${soon(nextAt)}.` : '-# The list has changed in the meantime. `/afterlife` opens the desk again.',
    ].filter(Boolean);
  }

  function verdictCard(userId, result) {
    const { view, done } = result;
    return deskCard(view, view.stamped.verdict, [
      text(verdictLines(view).join('\n')),
      done && divider(),
      done && text(reportLines(result).join('\n')),
      !done && row(buttonFor(userId, view)('next', 'Next, please', ButtonStyle.Primary)),
    ]);
  }

  const show = (userId, result) => {
    if (result.view.stamped) return verdictCard(userId, result);
    return result.view.soul ? fileCard(userId, result.view) : opening(userId, result.view);
  };

  return [
    {
      data: new SlashCommandBuilder()
        .setName('afterlife')
        .setDescription('Up, down or back home: a shift at the desk where the dead check in. One shift a day.'),
      componentPrefix: PREFIX,
      async execute(interaction) {
        const userId = interaction.user.id;
        const started = desk().start(userId);
        if (!started.ok) {
          const { poll, nextAt } = started;
          await whisper(interaction, [
            `🛗 You have done your shift for today. The next one goes up ${soon(nextAt)}, with new people. They do not know it yet.`,
            poll && `\n**${nameOf(poll)}, as everybody stamped them today**\n${pollLines(poll)}`,
          ].filter(Boolean).join('\n'));
          return;
        }
        // Drawing a file can wait for its turn behind other pictures, and Discord waits three seconds for an answer.
        const [message] = await Promise.all([show(userId, started), interaction.deferReply()]);
        await interaction.editReply(message);
      },
      async handleComponent(interaction) {
        const [ownerId, shiftId, action, at] = interaction.customId.slice(PREFIX.length).split(':');
        if (interaction.user.id !== ownerId) {
          await whisper(interaction, 'This desk is taken. `/afterlife` gets you your own.');
          return;
        }
        const result = desk().act(ownerId, shiftId, action, Number(at));
        if (!result.ok) {
          if (result.reason === 'gone') await whisper(interaction, 'That shift is over. The lifts have left.');
          else await interaction.deferUpdate();
          return;
        }
        const [message] = await Promise.all([show(ownerId, result), interaction.deferUpdate()]);
        await interaction.editReply({ ...clearing(interaction.message), ...message });
      },
    },
  ];
};

module.exports = { createAfterlifeCommands };
