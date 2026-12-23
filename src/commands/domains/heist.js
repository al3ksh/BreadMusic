// @ts-check
const { AttachmentBuilder, escapeMarkdown } = require('discord.js');
const defaultHeist = require('../../games/heist');
const { ROLES, WIRES, PETS, list, tell } = require('../../games/heistStories');
const { renderHeistPaper: defaultRender } = require('../../games/heistPaperRenderer');
const { defaultShop } = require('../../games/shop');
const { getConfig } = require('../../state/guildConfig');

const PREFIX = 'heist:';
const PAPER = 'daily-crumb.png';
const PLACES = ['1st', '2nd', '3rd', '4th'];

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
    renderHeistPaper = defaultRender,
    outfitOf = defaultShop.outfit,
    withMole = (guildId) => getConfig(guildId).heistMole,
    schedule = (run, ms) => setTimeout(run, ms),
    unschedule = clearTimeout,
  } = context;
  const { RULES } = defaultHeist;
  /**
   * One entry per heist this process is running: the reply it lives in, its timer, and the message it is shown on.
   * @type {Map<string, { interaction: any, guildId: string, timer?: any, messageId?: string, step: number, showing?: Promise<void> | null, dirty: boolean }>}
   */
  const live = new Map();

  const stamp = (until) => `<t:${Math.ceil(until / 1000)}:R>`;
  const quiet = { allowedMentions: { parse: [] } };
  const bold = (name) => `**${escapeMarkdown(name)}**`;
  const nameOf = (interaction) => interaction.member?.displayName || interaction.user.displayName || interaction.user.username;

  const REFUSALS = {
    running: () => 'A crew is already at it on this server.',
    'guild-cooldown': (until) => `The town is still on alert. Next heist ${stamp(until)}.`,
    'player-cooldown': (until) => `You are still lying low. You can join a heist again ${stamp(until)}.`,
    busy: () => 'You are already in a crew somewhere else.',
    short: () => `A heist takes ${RULES.stake} 🍞 in hand.`,
    closed: () => 'That crew has already left.',
    in: () => 'That is your job already.',
    full: () => 'The getaway cart is full.',
    'not-host': () => 'Only the person who planned it says when.',
    alone: () => 'You cannot rob a bank alone. Not this one.',
    over: () => 'This one is over. It will be in the paper.',
    outsider: () => 'You are not in this crew. Watch, and say nothing to the police.',
    jailed: () => 'You are in a cell. From here you can only distract the guard.',
    used: () => 'You have done your big thing already. It was very good.',
    'no-driver': () => 'The engine is already running. Any more and it is just noise.',
    'no-talker': () => 'It is quiet. There is nobody to talk down yet.',
    'no-locksmith': () => 'There is no lock here. Keep the hairpin for when there is.',
    'no-lookout': () => 'You look around and see the crew. Use this when the guard comes, or when you all run.',
  };

  const WHISPERS = {
    hide: (at) => `You are ${at}. You can still change your mind.`,
    touched: (prize) => `There were ${prize} 🍞 inside, and they are yours if you get out. Everybody heard it.`,
    run: (label) => `You run for it: **${label}**.`,
    vote: (name) => `You look at **${escapeMarkdown(name)}** and say nothing. Yet.`,
    guard: (label) => `The guard is going to look here: **${label}**. Only you know this.`,
    police: (label) => `There are police here: **${label}**. There may be more of them somewhere else. Only you know this.`,
    distract: () => `You ask the guard about the family. That takes a while. (Alarm -${RULES.calm.distract}%)`,
  };

  const whisper = (interaction, content, components = []) => interaction.reply({ content, components, flags: MessageFlags.Ephemeral, ...quiet });
  const refuse = (interaction, { reason, until }) => (REFUSALS[reason]
    ? whisper(interaction, REFUSALS[reason](until))
    : interaction.deferUpdate());

  const row = (...buttons) => new ActionRowBuilder().addComponents(...buttons);
  const rowsOf = (buttons, width) => Array.from({ length: Math.ceil(buttons.length / width) }, (_, index) => row(...buttons.slice(index * width, (index + 1) * width)));
  const make = (id, label, style = ButtonStyle.Secondary, emoji = '') => {
    const button = new ButtonBuilder().setCustomId(`${PREFIX}${id}`).setStyle(style);
    if (label) button.setLabel(label.slice(0, 80));
    return emoji ? button.setEmoji(emoji) : button;
  };

  function message(title, lines, components = []) {
    const embed = new EmbedBuilder().setTitle(title).setColor(BRAND_COLORS.primary).setDescription(lines.filter(Boolean).join('\n\n').slice(0, 4096));
    return { embeds: [embed], components, ...quiet };
  }

  // ---- Before it starts -------------------------------------------------------------------

  function lobby(crew) {
    const roster = crew.members.map(({ name, role, pets }) => `${role ? ROLES[role].emoji : '▫️'} ${bold(name)}${pets.map((pet) => ` ${PETS[pet].emoji}`).join('')}`).join('\n');
    return message('A heist is being planned', [
      `The crew leaves ${stamp(crew.closesAt)}, two to eight people, about two minutes. **Pick a job to join.** It costs ${RULES.stake} 🍞, and you only see them again if you get away.`,
      Object.values(ROLES).map(({ emoji, label, does }) => `${emoji} **${label}** ${does}`).join('\n'),
      `Crew (${crew.members.length}/${RULES.maxCrew})\n${roster}`,
      Object.values(PETS).filter((pet) => crew.members.some(({ pets }) => pets.some((id) => PETS[id] === pet)))
        .map(({ emoji, name, does }) => `-# ${emoji} Somebody met ${name} in \`/crime\`. It ${does}.`).join('\n'),
      '-# It goes best on voice, or with fast fingers.',
    ], [
      row(...Object.entries(ROLES).map(([role, { label, emoji }]) => make(`join:${crew.id}:${role}`, label, ButtonStyle.Primary, emoji))),
      row(make(`go:${crew.id}`, 'Go now', ButtonStyle.Success)),
    ]);
  }

  // ---- The scenes -------------------------------------------------------------------------

  const count = (people, what) => `${people.filter(({ choice }) => choice !== null).length} of ${people.length} ${what}`;
  const freeOf = (game) => game.members.filter(({ jailed }) => !jailed);

  /** What a scene says and which buttons it has. `press(action, value)` names a button for this step. */
  const SCENES = {
    hide: ({ scene, game }, press) => ({
      lines: [`**${scene.intro}**\nHide. The guard looks in one place, and takes one person.`, count(freeOf(game), 'hidden')],
      buttons: scene.spots.map(({ label, emoji }, index) => make(press('hide', index), label, ButtonStyle.Secondary, emoji)),
      width: 2,
    }),
    together: ({ scene, game }, press) => ({
      lines: [`**${scene.intro}**\nOnce the first one goes, the rest have ${RULES.togetherWindow / 1000} seconds. Count to three first.`, count(freeOf(game), 'in')],
      buttons: [make(press('go', 0), scene.label, ButtonStyle.Primary, scene.emoji)],
    }),
    code: ({ scene }, press) => ({
      lines: [
        '**The lock wants four symbols in the right order.** Each of you has seen a piece of it. Look at yours, tell the others, and type it in together.',
        scene.known.length ? `Known by now: ${scene.secret.map((key, place) => (scene.known.includes(place) ? key : '❔')).join(' ')}` : '',
        scene.tries.map(({ typed, right }) => `${typed.join(' ')} · ${right} in the right place`).join('\n'),
        `▶️ ${Array.from({ length: RULES.codeLength }, (_, place) => scene.typed[place] || '▫️').join(' ')}`,
      ],
      buttons: [
        ...scene.keys.map((key, index) => make(press('key', index), '', ButtonStyle.Secondary, key).setDisabled(scene.typed.includes(key))),
        make(press('clear', 0), 'Clear', ButtonStyle.Danger).setDisabled(!scene.typed.length),
      ],
      width: 4,
    }),
    wires: ({ scene }, press) => ({
      lines: [
        '**Six wires. One opens the door, five ring the bell.** Each of you knows some that are wrong. Tell the others, then cut the one that is left.',
        scene.known.length ? `Certainly not: ${scene.known.map((index) => WIRES[index].emoji).join(' ')}` : '',
      ],
      buttons: WIRES.map(({ label, emoji }, index) => make(press('cut', index), label, ButtonStyle.Secondary, emoji).setDisabled(scene.cut.includes(index))),
      width: 3,
    }),
    tempt: ({ scene }, press) => ({
      lines: [scene.intro, 'Just wait. That is all. Do nothing and it goes well.'],
      buttons: [make(press('touch', 0), scene.label, ButtonStyle.Danger, scene.emoji)],
    }),
    greed: ({ scene, game }, press) => ({
      lines: [
        `**${game.opened ? 'You are in' : 'You are in, through the wall'}.** Round ${scene.round} of ${RULES.greedRounds}: take ${game.target.bag} and wake up half the street, or wait by the door and get a head start?`,
        count(freeOf(game).filter(({ out }) => !out), 'decided'),
      ],
      buttons: [make(press('bag', 0), 'One more bag', ButtonStyle.Primary, '💰'), make(press('out', 0), 'I\'m out', ButtonStyle.Secondary, '🚪')],
    }),
    escape: ({ scene, game }, press) => ({
      lines: [
        `**Run.** The police wait at **${scene.blocked.length === 1 ? 'one' : scene.blocked.length === 2 ? 'two' : 'three'}** of these. ${game.police ? 'All of the police.' : 'A lookout can see one of them. Whoever was out early has a head start.'}`,
        count(freeOf(game), 'running'),
      ],
      buttons: scene.routes.map(({ label, emoji }, index) => make(press('run', index), label, ButtonStyle.Secondary, emoji)),
      width: 2,
    }),
    rescue: ({ game }, press) => ({
      lines: [
        `**You are out. ${list(game.members.filter(({ jailed }) => jailed).map(({ name }) => bold(name)))} ${game.members.filter(({ jailed }) => jailed).length > 1 ? 'are' : 'is'} not.**\nGoing back costs you ${RULES.rescueCost * 100}% of your loot and gets them their stake back. It takes half of you.`,
        count(freeOf(game), 'decided'),
      ],
      buttons: [make(press('back', 0), 'Go back', ButtonStyle.Success, '🎂'), make(press('leave', 0), 'Drive', ButtonStyle.Secondary, '🛞')],
    }),
    vote: ({ game }, press) => ({
      lines: ['**It is quiet in the car.** The bank made one of you an offer tonight. Maybe they said yes. So, who was it?', count(game.members, 'have pointed at somebody')],
      buttons: [...game.members.map(({ name }, index) => make(press('name', index), name)), make(press('name', -1), 'Nobody', ButtonStyle.Primary)],
      width: 5,
    }),
  };

  const alarmBar = (alarm) => {
    const lit = Math.ceil(alarm / 10);
    return `🚨 ${(alarm >= 75 ? '🟥' : alarm >= 45 ? '🟧' : '🟨').repeat(lit)}${'⬛'.repeat(10 - lit)} ${alarm}%`;
  };

  const crewLine = (game) => game.members.map(({ name, role, jailed, bags, out, used, pets }) => [
    jailed ? '🔒' : ROLES[role].emoji, bold(name), ...pets.map((pet) => PETS[pet].emoji), bags ? `💰${bags}` : '', out && !jailed ? '🚪' : '', used ? '' : '✨',
  ].filter(Boolean).join(' ')).join('  ·  ');

  function card(crew) {
    const { game } = crew;
    const { scene } = game;
    const press = (action, value) => `do:${crew.id}:${game.step}:${action}:${value}`;
    const { lines, buttons, width = 5 } = SCENES[scene.kind]({ scene, game }, press);
    const running = !['rescue', 'vote'].includes(scene.kind);
    const extras = [
      running && game.members.some(({ used, jailed }) => !used && !jailed) && make(press('move', 0), 'My big move', ButtonStyle.Primary, '✨'),
      (scene.pieces || game.withMole) && make(`eyes:${crew.id}:${game.step}`, 'For your eyes only', ButtonStyle.Success, '🤫'),
      running && game.members.some(({ jailed }) => jailed) && make(press('distract', 0), 'Distract the guard', ButtonStyle.Secondary, '🔒'),
    ].filter(Boolean);
    const first = game.step === 1 ? `*${game.target.intro[crew.closesAt % game.target.intro.length]}*` : '';
    return message(`The heist · ${game.target.name}`, [
      first || (game.last || []).map((event) => tell(event, bold)).join('\n'),
      ...lines,
      game.said.map((event) => `-# ${tell(event, bold)}`).join('\n'),
      `${alarmBar(game.alarm)}\n${crewLine(game)}`,
      `-# This ends ${stamp(scene.endsAt)}, or as soon as everybody is done. ✨ is a big move nobody has used yet.`,
    ], [...rowsOf(buttons, width), ...(extras.length ? [row(...extras)] : [])]);
  }

  async function ending({ crew, paper }) {
    const { game } = crew;
    const result = (member) => {
      const gain = member.payout - RULES.stake;
      const bags = member.bags ? ` with ${member.bags} ${member.bags === 1 ? 'bag' : 'bags'}` : '';
      if (member.rescued) return `🎂 ${bold(member.name)} is out, and even.`;
      if (member.payout) return `${ROLES[member.role].emoji} ${bold(member.name)} **+${gain} 🍞**${bags}`;
      return `🔒 ${bold(member.name)} lost ${RULES.stake} 🍞`;
    };
    const made = message(`The heist · ${game.target.name}`, [
      game.last.map((event) => tell(event, bold)).join('\n'),
      game.members.map(result).join('\n'),
    ]);
    try {
      const image = await renderHeistPaper({ paper, members: game.members.map((member) => ({ ...member, bread: outfitOf(member.userId) })) });
      made.embeds[0].setImage(`attachment://${PAPER}`);
      return { ...made, files: [new AttachmentBuilder(image, { name: PAPER, description: `The Daily Crumb: ${paper.headline}` })] };
    } catch (error) {
      console.warn('The Daily Crumb failed to print:', error?.message ?? error);
      return { ...made, content: `**THE DAILY CRUMB: ${paper.headline}**` };
    }
  }

  // ---- Keeping one message up to date -----------------------------------------------------

  /** Talking pushes the card up the chat, so a new scene moves it down when somebody has written since. */
  async function put(run, payload, moving) {
    const { interaction } = run;
    const buried = moving && run.messageId && interaction.channel?.lastMessageId && interaction.channel.lastMessageId !== run.messageId;
    if (buried) {
      const old = run.messageId;
      const sent = await interaction.followUp(payload);
      run.messageId = sent.id;
      await interaction.deleteReply(old).catch(() => {});
      return;
    }
    const sent = await interaction.editReply({ ...payload, ...(run.messageId ? { message: run.messageId } : {}) });
    run.messageId = sent?.id ?? run.messageId;
  }

  /** Redraws from what is true when it gets its turn, so eight quick presses are not eight edits in a queue. */
  function show(heistId) {
    const run = live.get(heistId);
    if (!run) return;
    run.dirty = true;
    run.showing ||= (async () => {
      while (run.dirty) {
        run.dirty = false;
        const crew = heist.getCrew(run.guildId);
        if (crew?.id !== heistId || !crew.game) break;
        const moving = crew.game.step !== run.step;
        run.step = crew.game.step;
        // The game goes on by itself, so a lost or refused edit only loses the picture.
        await put(run, card(crew), moving).catch(() => {});
      }
      run.showing = null;
    })();
  }

  async function finish(heistId, result) {
    const run = live.get(heistId);
    if (!run) return;
    live.delete(heistId);
    unschedule(run.timer);
    run.dirty = false;
    const payload = await ending(result);
    await run.showing;
    await put(run, payload, true).catch(() => {});
  }

  /** After anything that changed the heist: the next alarm clock, and the picture. The money is already settled. */
  function follow(heistId, result) {
    const run = live.get(heistId);
    if (!run) return undefined;
    if (result.done) return finish(heistId, result);
    clock(heistId, result.crew.game);
    show(heistId);
    return undefined;
  }

  function clock(heistId, game) {
    const run = live.get(heistId);
    if (!run) return;
    unschedule(run.timer);
    const { step } = game;
    run.timer = schedule(() => {
      const result = heist.tick(run.guildId, heistId, step);
      if (result.ok) return follow(heistId, result);
      if (result.reason === 'early') clock(heistId, game);
      return undefined;
    }, Math.max(50, heist.wakeAt(game) - Date.now()));
  }

  async function begin(heistId, by) {
    const run = live.get(heistId);
    if (!run) return { ok: false, reason: 'closed' };
    const result = heist.begin(run.guildId, heistId, { mole: withMole(run.guildId), by });
    if (result.ok) {
      follow(heistId, result);
      return result;
    }
    if (result.reason === 'too-few') {
      live.delete(heistId);
      await put(run, message('Heist called off', [`Nobody else turned up. The ${RULES.stake} 🍞 went back.`]), false).catch(() => {});
    }
    return result;
  }

  // ---- For your eyes only -----------------------------------------------------------------

  function eyesOnly(heistId, { member, scene, pieces, offer, withMole: moleNight, canTip }) {
    const lines = [];
    if (scene.kind === 'code') {
      lines.push(pieces?.length ? `You saw this: ${pieces.map((place) => `the **${PLACES[place]}** symbol is ${scene.secret[place]}`).join(', and ')}. Tell the others.` : 'You were looking the other way. Ask the others.');
    } else if (scene.kind === 'wires') {
      lines.push(pieces?.length ? `It is certainly **not** ${pieces.map((index) => `${WIRES[index].emoji} ${WIRES[index].label}`).join(' and not ')}. Tell the others.` : 'You know nothing about wires. Ask the others.');
    }
    const buttons = [];
    if (offer) {
      lines.push(`A note in your pocket, on the bank's paper. **${RULES.moleBounty} 🍞 for you if at least half of the others get caught.** You keep whatever you steal as well. If the crew works out it was you, you get nothing.`);
      buttons.push(make(`mole:${heistId}:yes`, 'Take the offer', ButtonStyle.Danger), make(`mole:${heistId}:no`, 'Eat the note', ButtonStyle.Secondary));
    } else if (member.mole === 'yes') {
      lines.push('You work for the bank tonight. Look normal.');
      if (canTip) buttons.push(make(`mole:${heistId}:tip`, 'Leave a door open', ButtonStyle.Danger));
    } else if (moleNight) lines.push('Nobody has made you an offer. The mole is reading exactly this kind of message too, so do not look relieved.');
    return { content: lines.join('\n\n') || 'Nothing here is secret right now.', components: buttons.length ? [row(...buttons)] : [] };
  }

  const MOLE_SAID = {
    yes: 'Deal. Do as little as you can get away with, or leave a door open for them. Look here again to do that.',
    no: 'It tastes of paper and honesty.',
    tip: `The door is open. The alarm went up by ${RULES.noise.tip}%, and nobody knows it was you.`,
  };

  // ---- What Discord sends -----------------------------------------------------------------

  const ACTIONS = {
    async join(interaction, heistId, role) {
      const result = heist.join(interaction.guildId, heistId, interaction.user.id, nameOf(interaction), role);
      if (!result.ok) {
        await refuse(interaction, result);
        return;
      }
      await interaction.update(lobby(result.crew)).catch(() => {});
    },
    async go(interaction, heistId) {
      const result = await begin(heistId, interaction.user.id);
      await (result.ok ? interaction.deferUpdate() : refuse(interaction, result));
    },
    async do(interaction, heistId, step, action, value) {
      const result = heist.press(interaction.guildId, heistId, interaction.user.id, Number(step), action, Number(value));
      if (!result.ok) {
        await refuse(interaction, result);
        return;
      }
      const shown = follow(heistId, result);
      await (result.whisper ? whisper(interaction, WHISPERS[result.whisper[0]](result.whisper[1])) : interaction.deferUpdate());
      await shown;
    },
    async eyes(interaction, heistId) {
      const result = heist.secret(interaction.guildId, heistId, interaction.user.id);
      if (!result.ok) {
        await refuse(interaction, result);
        return;
      }
      const { content, components } = eyesOnly(heistId, result);
      await whisper(interaction, content, components);
    },
    async mole(interaction, heistId, answer) {
      const result = heist.betray(interaction.guildId, heistId, interaction.user.id, answer);
      if (!result.ok) {
        await interaction.deferUpdate();
        return;
      }
      const shown = answer === 'tip' ? follow(heistId, result) : undefined;
      await interaction.update({ content: MOLE_SAID[answer], components: [] });
      await shown;
    },
  };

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
          await refuse(interaction, result);
          return;
        }
        const { crew } = result;
        try {
          await interaction.reply(lobby(crew));
        } catch (error) {
          heist.cancel(interaction.guildId, crew.id);
          throw error;
        }
        const run = { interaction, guildId: interaction.guildId, step: 0, dirty: false };
        live.set(crew.id, run);
        Object.assign(run, { timer: schedule(() => begin(crew.id), RULES.joinWindow) });
      },
      async handleComponent(interaction) {
        const [action, heistId, ...rest] = interaction.customId.slice(PREFIX.length).split(':');
        await ACTIONS[action]?.(interaction, heistId, ...rest);
      },
    },
  ];
};

module.exports = { createHeistCommands };
