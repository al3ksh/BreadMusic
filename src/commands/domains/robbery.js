// @ts-check
const { setTimeout: wait } = require('node:timers/promises');
const defaultRobbery = require('../../games/robbery');
const { getTown } = require('../../games/town');
const { withNotice } = require('../../utils/notice');

const SUSPENSE_MS = 2500;

const createRobberyCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    BRAND_COLORS,
    robbery = defaultRobbery,
    sleep = wait,
    town = getTown(),
  } = context;
  const { RULES } = defaultRobbery;

  const stamp = (until) => `<t:${Math.ceil(until / 1000)}:R>`;
  const REFUSALS = {
    self: () => 'Robbing yourself is just moving money between pockets.',
    'in-peace': () => 'You asked for peace here, and it works both ways. `/rob peace` brings you back.',
    'victim-out': () => 'They asked for peace here, so they are off limits.',
    cooldown: (until) => `⏰ Lie low for a bit. You can try again ${stamp(until)}.`,
    shielded: (until) => `They were robbed recently and are on their guard. Try ${stamp(until)}.`,
    pair: (until) => `Twice a week is enough for one person. Again ${stamp(until)}.`,
    away: () => 'They have not been around lately, so they are left alone.',
    'poor-victim': () => `They have less than ${RULES.victimMin} 🍞 in hand. Not worth the shoes.`,
    broke: () => 'You are as deep in debt as anybody can be, so you have nothing left to lose. Earn a little first.',
    return: (until) => `You asked for peace not long ago. You can come back ${stamp(until)}.`,
    'just-robbed': (until) => `You robbed somebody today, so no hiding yet. You can have peace ${stamp(until)}.`,
    'has-lock': () => 'You already have a padlock. One is the limit.',
    short: () => `A padlock costs ${RULES.lockPrice} 🍞 in hand.`,
  };
  const refusal = (result) => REFUSALS[result.reason](result.until);

  const embed = (description) => new EmbedBuilder().setColor(BRAND_COLORS.primary).setDescription(description);
  const quiet = { allowedMentions: { parse: [] } };
  const whisper = (interaction, content) =>
    interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, ...quiet });

  const LOCKED = '🔒 Padlock on. It stops the next successful attempt, then it is used up.';
  const PEACE = '🤝 Peace. Nobody here can rob you, prank you or put you in the paper, and you cannot rob or prank them. `/rob peace` again brings you back, after 24 hours at the earliest.';
  const BACK = '⚔️ You are back. Others here can rob you, and you them. Banked BREAD is safe (`/bank`).';

  async function attempt(interaction) {
    const { guildId, user } = interaction;
    const target = interaction.options.getUser('target', true);
    if (target.bot) {
      await whisper(interaction, 'Bots keep their BREAD somewhere you cannot reach.');
      return;
    }
    // Somebody who left the server is out of reach.
    if (!interaction.options.getMember('target')) {
      await whisper(interaction, 'They are not on this server any more.');
      return;
    }
    const check = robbery.check(guildId, user.id, target.id);
    if (!check.ok) {
      await whisper(interaction, refusal(check));
      return;
    }
    const opening = ({ odds, win, risk }) => {
      const chance = Math.round(odds * 100);
      return `👜 <@${user.id}> is creeping up on <@${target.id}>.\n`
        + `**${chance}%** to get away with up to ${win} 🍞 · **${100 - chance}%** to get caught and pay up to ${risk} 🍞`;
    };
    await interaction.reply({ embeds: [embed(opening(check))], ...quiet });
    // Checked again here: another attempt may have landed while the reply was on its way.
    const result = robbery.rob(guildId, user.id, target.id);
    if (!result.ok) {
      await interaction.deleteReply().catch(() => {});
      await interaction.followUp({ content: withNotice(refusal(result)), flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }
    if (result.outcome !== 'lock') {
      const nameOf = (member, { username }) => member?.displayName || username;
      town.record(guildId, {
        type: 'robbery', userId: user.id, name: nameOf(interaction.member, user), victimName: nameOf(interaction.options.getMember('target'), target), amount: result.amount, ok: result.outcome === 'success',
      });
    }
    await sleep(SUSPENSE_MS);
    await interaction.editReply({ embeds: [embed(`${opening(result)}\n\n${result.line}`)], ...quiet }).catch(() => {});
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('rob')
        .setDescription('Light theft. Get away with their BREAD, or get caught and pay them.')
        .setDMPermission(false)
        .addSubcommand((sub) => sub
          .setName('user')
          .setDescription('Try to rob somebody. If they catch you, you pay them.')
          .addUserOption((option) => option.setName('target').setDescription('Who to rob.').setRequired(true)))
        .addSubcommand((sub) => sub.setName('lock').setDescription(`Buy a padlock for ${RULES.lockPrice} BREAD.`))
        .addSubcommand((sub) => sub.setName('peace').setDescription('No robberies, pranks or notices about you here. Use it again to come back.')),
      async execute(interaction) {
        if (!interaction.guildId) {
          await whisper(interaction, 'Robbing only works in a server.');
          return;
        }
        const action = interaction.options.getSubcommand();
        if (action === 'user') {
          await attempt(interaction);
          return;
        }
        const result = (action === 'lock' ? robbery.buyLock : robbery.togglePeace)(interaction.guildId, interaction.user.id);
        const done = action === 'lock' ? LOCKED : result.peace ? PEACE : BACK;
        await whisper(interaction, result.ok ? done : refusal(result));
      },
    },
  ];
};

module.exports = { createRobberyCommands };
