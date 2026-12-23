// @ts-check
const { escapeMarkdown } = require('discord.js');
const defaultHeist = require('../../games/heist');

const PREFIX = 'heist:';
const STEP_MS = 4000;

const createHeistCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    BRAND_COLORS,
    heist = defaultHeist,
    schedule = (run, ms) => setTimeout(run, ms),
    unschedule = clearTimeout,
  } = context;
  const { RULES } = defaultHeist;
  /** @type {Map<string, { timer: any, run: () => Promise<void> }>} */
  const pending = new Map();

  const stamp = (until) => `<t:${Math.ceil(until / 1000)}:R>`;
  const REFUSALS = {
    running: () => 'A crew is already at it on this server. Join theirs.',
    'guild-cooldown': (until) => `The town is still on alert. Next heist ${stamp(until)}.`,
    'player-cooldown': (until) => `You are still lying low. You can join a heist again ${stamp(until)}.`,
    busy: () => 'You are already in a crew somewhere else.',
    short: () => `A heist takes ${RULES.stake} 🍞 in hand.`,
    closed: () => 'That crew has already left.',
    in: () => 'You are already in the crew.',
    full: () => 'The getaway cart is full.',
  };

  const quiet = { allowedMentions: { parse: [] } };
  const embed = (title, description) =>
    new EmbedBuilder().setTitle(title).setColor(BRAND_COLORS.primary).setDescription(description);
  const whisper = (interaction, result) => interaction.reply({
    content: REFUSALS[result.reason](result.until),
    flags: MessageFlags.Ephemeral,
    ...quiet,
  });
  const nameOf = (interaction) => escapeMarkdown(
    interaction.member?.displayName || interaction.user.displayName || interaction.user.username,
  );

  function lobby(crew) {
    const roster = crew.members.map((member) => `**${member.name}**`).join(', ');
    const button = new ButtonBuilder()
      .setCustomId(`${PREFIX}join:${crew.id}`)
      .setLabel(`Join (${RULES.stake} 🍞)`)
      .setStyle(ButtonStyle.Primary);
    return {
      embeds: [embed('A heist is being planned', [
        `The crew leaves ${stamp(crew.closesAt)}. It takes ${RULES.minCrew} to ${RULES.maxCrew} people, and a bigger crew does better.`,
        `Get caught and your ${RULES.stake} BREAD is gone.`,
        '',
        `Crew (${crew.members.length}/${RULES.maxCrew}): ${roster}`,
      ].join('\n'))],
      components: [new ActionRowBuilder().addComponents(button)],
      ...quiet,
    };
  }

  // The money is settled by resolve(), so a lost or refused edit only loses the story.
  async function play(interaction, heistId) {
    const result = heist.resolve(interaction.guildId, heistId);
    const edit = (title, text) => interaction
      .editReply({ embeds: [embed(title, text)], components: [], ...quiet })
      .catch(() => {});
    if (!result.ok) {
      if (result.reason === 'too-few') await edit('Heist called off', `Nobody else turned up. The ${RULES.stake} BREAD went back.`);
      return;
    }
    for (let step = 1; step <= result.steps.length; step += 1) {
      await edit('The heist', result.steps.slice(0, step).join('\n\n'));
      if (step < result.steps.length) await new Promise((done) => schedule(() => done(undefined), STEP_MS));
    }
  }

  function start(interaction, crew) {
    const run = async () => {
      pending.delete(crew.id);
      await play(interaction, crew.id).catch((error) => console.warn('Heist failed:', error?.message ?? error));
    };
    pending.set(crew.id, { timer: schedule(run, RULES.joinWindow), run });
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('heist')
        .setDescription('Gather a crew and rob a bank that is not a person.')
        .setDMPermission(false),
      componentPrefix: PREFIX,
      async execute(interaction) {
        if (!interaction.guildId) {
          await interaction.reply({ content: 'Heists need a server and a crew.', flags: MessageFlags.Ephemeral });
          return;
        }
        const result = heist.open(interaction.guildId, interaction.user.id, nameOf(interaction));
        if (!result.ok) {
          await whisper(interaction, result);
          return;
        }
        try {
          await interaction.reply(lobby(result.crew));
        } catch (error) {
          heist.cancel(interaction.guildId, result.crew.id);
          throw error;
        }
        start(interaction, result.crew);
      },
      async handleComponent(interaction) {
        const [, action, heistId] = interaction.customId.split(':');
        if (action !== 'join') return;
        const result = heist.join(interaction.guildId, heistId, interaction.user.id, nameOf(interaction));
        if (!result.ok) {
          await whisper(interaction, result);
          return;
        }
        await interaction.update(lobby(result.crew)).catch(() => {});
        const waiting = pending.get(heistId);
        if (waiting && result.crew.members.length >= RULES.maxCrew) {
          unschedule(waiting.timer);
          await waiting.run();
        }
      },
    },
  ];
};

module.exports = { createHeistCommands };
