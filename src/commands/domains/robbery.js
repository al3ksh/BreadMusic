// @ts-check
const { setTimeout: wait } = require('node:timers/promises');
const defaultRobbery = require('../../games/robbery');
const { getTown } = require('../../games/town');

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
    'not-joined': () => 'You are not in the robbing game here. `/rob join` if you want to be.',
    'victim-out': () => 'They have not joined the robbing game here, so they are off limits.',
    cooldown: (until) => `Lie low for a bit. You can try again ${stamp(until)}.`,
    shielded: (until) => `They were robbed recently and are on their guard. Try ${stamp(until)}.`,
    pair: (until) => `Twice a week is enough for one person. Again ${stamp(until)}.`,
    away: () => 'They have not been around lately, so they are left alone.',
    'poor-victim': () => `They have less than ${RULES.victimMin} 🍞 in hand. Not worth the shoes.`,
    'poor-robber': () => `You need ${RULES.robberMin} 🍞 in hand, in case it goes wrong.`,
    already: () => 'You are already in.',
    rejoin: (until) => `You left not long ago. You can join again ${stamp(until)}.`,
    'just-robbed': (until) => `You robbed somebody today, so you stay reachable for now. You can leave ${stamp(until)}.`,
    'has-lock': () => 'You already have a padlock. One is the limit.',
    short: () => `A padlock costs ${RULES.lockPrice} 🍞 in hand.`,
  };
  const refusal = (result) => REFUSALS[result.reason](result.until);

  const embed = (description) => new EmbedBuilder().setColor(BRAND_COLORS.primary).setDescription(description);
  const quiet = { allowedMentions: { parse: [] } };
  const whisper = (interaction, content) =>
    interaction.reply({ content, flags: MessageFlags.Ephemeral, ...quiet });

  const DONE = {
    join: `You are in. Others here who joined can rob you, and you them. Banked BREAD is safe (\`/bank\`), and \`/rob leave\` gets you out.`,
    leave: 'You are out. Nobody here can rob you, and you cannot rob them. Joining again takes 24 hours.',
    lock: 'Padlock on. It stops the next successful attempt, then it is used up.',
  };

  async function attempt(interaction) {
    const { guildId, user } = interaction;
    const target = interaction.options.getUser('target', true);
    if (target.bot) {
      await whisper(interaction, 'Bots keep their BREAD somewhere you cannot reach.');
      return;
    }
    // Joining outlives membership: somebody who left the server is out of reach.
    if (!interaction.options.getMember('target')) {
      await whisper(interaction, 'They are not on this server any more.');
      return;
    }
    const check = robbery.check(guildId, user.id, target.id);
    if (!check.ok) {
      await whisper(interaction, refusal(check));
      return;
    }
    const opening = (odds) => `<@${user.id}> is creeping up on <@${target.id}>. Odds: **${Math.round(odds * 100)}%**.`;
    await interaction.reply({ embeds: [embed(opening(check.odds))], ...quiet });
    // Checked again here: another attempt may have landed while the reply was on its way.
    const result = robbery.rob(guildId, user.id, target.id);
    if (!result.ok) {
      await interaction.deleteReply().catch(() => {});
      await interaction.followUp({ content: refusal(result), flags: MessageFlags.Ephemeral }).catch(() => {});
      return;
    }
    if (result.outcome !== 'lock') {
      const nameOf = (member, { username }) => member?.displayName || username;
      town.record(guildId, {
        type: 'robbery', userId: user.id, name: nameOf(interaction.member, user), victimName: nameOf(interaction.options.getMember('target'), target), amount: result.amount, ok: result.outcome === 'success',
      });
    }
    await sleep(SUSPENSE_MS);
    await interaction.editReply({ embeds: [embed(`${opening(result.odds)}\n\n${result.line}`)], ...quiet }).catch(() => {});
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('rob')
        .setDescription('A game of light theft, only among people who join it.')
        .setDMPermission(false)
        .addSubcommand((sub) => sub.setName('join').setDescription('Join the robbing game on this server.'))
        .addSubcommand((sub) => sub.setName('leave').setDescription('Leave the robbing game on this server.'))
        .addSubcommand((sub) => sub
          .setName('user')
          .setDescription('Try to rob somebody who joined.')
          .addUserOption((option) => option.setName('target').setDescription('Who to rob.').setRequired(true)))
        .addSubcommand((sub) => sub.setName('lock').setDescription(`Buy a padlock for ${RULES.lockPrice} BREAD.`)),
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
        const run = { join: robbery.join, leave: robbery.leave, lock: robbery.buyLock }[action];
        const result = run(interaction.guildId, interaction.user.id);
        const content = result.ok ? DONE[action] : result.reason === 'not-joined' && action === 'leave'
          ? 'You were not in it to begin with.'
          : refusal(result);
        await whisper(interaction, content);
      },
    },
  ];
};

module.exports = { createRobberyCommands };
