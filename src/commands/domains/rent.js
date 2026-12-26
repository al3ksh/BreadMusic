// @ts-check
const { ButtonStyle, ComponentType } = require('discord.js');
const { card, clearing, divider, row, text } = require('../../cards');
const { playerEmoji } = require('../../emojis');
const { getRent, PAY } = require('../../games/rent');
const { HANDS, HELPERS } = require('../../games/rentHelpers');
const { SCENES, sceneCard } = require('../../games/sceneCard');
const { keepMessage } = require('../../utils/messageTidy');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'rent:';
const NOTHING = { parse: [] };
const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const BAR = 10;

const soon = (ms) => `<t:${Math.ceil(ms / 1000)}:R>`;
const many = (count, one, more) => `${count} ${count === 1 ? one : more}`;
const amount = (value) => value.toLocaleString('en-US');
const bar = (part) => { const full = Math.min(BAR, Math.floor(part * BAR)); return `${'▰'.repeat(full)}${'▱'.repeat(BAR - full)}`; };

/** Where Discord keeps the picture that is already in this message, if it is this one. */
function shownPicture(message, name) {
  const parts = (message?.components ?? []).flatMap((part) => (part.toJSON?.() ?? part).components ?? []);
  const url = parts.find(({ type }) => type === ComponentType.MediaGallery)?.items?.[0]?.media?.url;
  return typeof url === 'string' && url.startsWith('https://') && url.split('?')[0].endsWith(`/${name}.png`) ? url : null;
}

const createRentCommands = (context) => {
  const { SlashCommandBuilder, MessageFlags, ButtonBuilder } = context;
  const rent = () => context.rent || getRent();

  const whisper = (interaction, content) => interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: NOTHING });
  const buttonFor = (userId, { id, turn }) => (action, label, style) => {
    const button = new ButtonBuilder().setCustomId(`${PREFIX}${userId}:${id}:${turn}:${action}`).setStyle(style);
    return label ? button.setLabel(label) : button;
  };

  /** Everybody who lives here, and what they did to the throw on the table. */
  const lodgerLines = (lodgers, did = {}) => lodgers.map(({ id }) => {
    const { name, text: words } = HELPERS[id];
    if (!(id in did)) return `-# ${name}: ${words}`;
    return `✨ **${name}**${did[id] ? ` ${did[id]}` : ''}\n-# ${words}`;
  }).join('\n');

  /** One side of a die. Before our own pictures are there, the button says the number. */
  function dieButton(button, open, index) {
    const number = open.dice[index];
    const kept = open.kept.includes(index);
    const picture = playerEmoji(`die${number}`, null);
    const made = button(`die${index}`, picture ? '' : String(number), kept ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(!open.rerolls);
    return picture ? made.setEmoji(picture) : made;
  }

  function throwParts(userId, view) {
    const { month, months, rent: due, tin, throws, rerolls, dice, kept, lodgers, before, score } = view;
    const button = buttonFor(userId, view);
    const after = tin + score.total;
    const covered = after >= due;
    return [
      text([
        `## Month ${month + 1} of ${months}`,
        `Rent **${amount(due)}** · you have **${amount(tin)}** · ${throws === 1 ? 'last throw' : `${throws} throws left`}`,
        `${bar(tin / due)}${before ? ` last throw: ${before.hand}, ${amount(before.total)}` : ''}`,
      ].join('\n')),
      divider(),
      text([
        `# ${dice.map((die) => FACES[die]).join(' ')}`,
        `### ${score.hand}: ${score.points} × ${score.multiplier} = ${amount(score.total)}`,
        covered ? '✅ That covers the rent.' : throws === 1 ? `❌ ${amount(due - after)} short, and this is the last throw.${rerolls ? ' Reroll something.' : ''}` : `-# Take it and you still need ${amount(due - after)} from ${throws === 2 ? 'the last throw' : `${throws - 1} more throws`}.`,
      ].join('\n')),
      lodgers.length > 0 && text(lodgerLines(lodgers, score.did)),
      month === 0 && text([
        '**How it works**',
        '1. Press the dice you want to keep. They turn green.',
        '2. Reroll the rest. You can do that twice in every throw. Dice that match or run in a row multiply your points.',
        '3. Take the points. All throws of a month add up, and together they have to reach the rent.',
      ].join('\n')),
      text([
        `-# ${HANDS.map(({ name, worth }) => (name === score.hand ? `**${name} ×${worth}**` : `${name} ×${worth}`)).join(' · ')}`,
      ].join('\n')),
      row(...dice.map((_, index) => dieButton(button, view, index))),
      row(
        button('roll', !rerolls ? 'No rerolls left' : kept.length === dice.length ? 'All dice are kept' : `${kept.length ? 'Reroll the rest' : 'Reroll all'} (${rerolls})`, ButtonStyle.Primary).setDisabled(!rerolls || kept.length === dice.length),
        // Taking too little on the last throw ends the game, so it waits until there is nothing left to try.
        covered ? button('score', 'Pay the rent', ButtonStyle.Success)
          : throws > 1 ? button('score', `Take ${amount(score.total)} points`, ButtonStyle.Secondary)
            : button('score', rerolls ? `${amount(due - after)} short` : 'Face the landlord', rerolls ? ButtonStyle.Secondary : ButtonStyle.Danger).setDisabled(rerolls > 0),
      ),
    ];
  }

  function offerParts(userId, view) {
    const { month, months, rent: due, tin, before, offered, lodgers, raise } = view;
    const button = buttonFor(userId, view);
    return [
      text([
        `## Month ${month} is paid`,
        `${before.hand}, ${amount(before.total)}. That made **${amount(tin)}** in the tin, and the landlord keeps the change.`,
        `Month ${month + 1} of ${months} costs **${amount(due)}**. ${raise}`,
      ].join('\n')),
      divider(),
      text('### Who moves in?'),
      ...offered.map((id, index) => ({
        type: ComponentType.Section,
        components: [text(`**${HELPERS[id].name}**\n${HELPERS[id].text}`)],
        accessory: button(`take${index}`, 'Move in', ButtonStyle.Primary).toJSON(),
      })),
      lodgers.length > 0 && divider(),
      lodgers.length > 0 && text(`**Already here**\n${lodgerLines(lodgers)}`),
    ];
  }

  function payLines({ months, pay, before, left, balance, nextAt }) {
    if (pay) return [`**+${pay} 🍞**${before ? `, on top of the ${before} from earlier` : ''}. You have ${amount(balance)} 🍞.`, left ? `-# Your best game pays, up to ${PAY[PAY.length - 1]}. Get further before the new round ${soon(nextAt)} and you get the difference.` : `-# That is everything this round pays. A new one starts ${soon(nextAt)}. You can still play.`];
    if (!months && !before) return ['Nobody pays you for that.', `-# Every month you cover is worth more, up to ${PAY[PAY.length - 1]} 🍞 for all six.`];
    return [`No 🍞 this time. A better game has already paid you **${before}**.`, `-# A new round starts ${soon(nextAt)}.`];
  }

  function endParts(userId, result) {
    const { view, survived, months, line, best, record } = result;
    const { tin, rent: due, before, lodgers } = view;
    return [
      text([
        survived ? '## Six months, all paid' : months ? `## Out after ${many(months, 'month', 'months')}` : '## Out in the first month',
        survived ? `${before.hand}, ${amount(before.total)}.` : `${before.hand}, ${amount(before.total)}. The tin has **${amount(tin)}** and the rent was **${amount(due)}**, so you were ${amount(due - tin)} short.`,
        line,
      ].join('\n')),
      divider(),
      text(payLines(result).join('\n')),
      text(`-# ${best ? 'That is your best game so far.' : `Your best is ${many(record, 'month', 'months')}.`}${lodgers.length ? ` You lived with ${lodgers.map(({ id }) => HELPERS[id].name).join(', ')}.` : ''}`),
      row(buttonFor(userId, { id: 'new', turn: 0 })('again', 'Play again', ButtonStyle.Primary)),
    ];
  }

  /**
   * The pictures are ready-made files. One goes up when the month changes; until then the message keeps the one it has.
   * @param {any} [message] the message this card replaces
   */
  function show(userId, result, message) {
    const { view, done, survived } = result;
    const scene = /** @type {keyof typeof SCENES} */ (done ? (survived ? 'rentpaid' : 'rentout') : `rent${view.month + 1}`);
    const parts = done ? endParts(userId, result) : view.phase === 'offer' ? offerParts(userId, view) : throwParts(userId, view);
    const url = shownPicture(message, scene);
    if (!url) return sceneCard(scene, parts);
    return card([{ type: ComponentType.MediaGallery, items: [{ media: { url }, description: SCENES[scene] }] }, ...parts]);
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('rent')
        .setDescription('Five dice, six months and a landlord. Whoever moves in with you bends the rules.'),
      componentPrefix: PREFIX,
      async execute(interaction) {
        await interaction.reply(show(interaction.user.id, rent().start(interaction.user.id)));
      },
      async handleComponent(interaction) {
        const [ownerId, gameId, turn, action] = interaction.customId.slice(PREFIX.length).split(':');
        if (interaction.user.id !== ownerId) {
          await whisper(interaction, 'Somebody else lives here. `/rent` gets you a flat of your own.');
          return;
        }
        const result = action === 'again' ? rent().start(ownerId) : rent().act(ownerId, gameId, Number(turn), action);
        if (!result.ok) {
          if (result.reason === 'gone') await whisper(interaction, 'That lease is over. `/rent` signs a new one.');
          else await interaction.deferUpdate();
          return;
        }
        if (result.survived) keepMessage(interaction);
        const next = show(ownerId, result, interaction.message);
        try {
          await interaction.update({ ...clearing(interaction.message), ...next });
        } catch (error) {
          // The game has moved on already, so a picture Discord no longer has must not leave the old buttons behind.
          if ('files' in next || error?.code !== 50035) throw error;
          await interaction.update(show(ownerId, result));
        }
      },
    },
  ];
};

module.exports = { createRentCommands };
