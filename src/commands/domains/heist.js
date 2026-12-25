// @ts-check
const { AttachmentBuilder, ComponentType, escapeMarkdown } = require('discord.js');
const { card: textCard, row, text } = require('../../cards');
const { sceneCard } = require('../../games/sceneCard');
const defaultHeist = require('../../games/heist');
const { ROLES, WIRES, PETS, list, tell } = require('../../games/heistStories');
const { renderHeistPaper: defaultRender } = require('../../games/heistPaperRenderer');
const { defaultShop } = require('../../games/shop');
const defaultEconomy = require('../../games/economy');
const { getPlot } = require('../../games/plot');
const { getTown } = require('../../games/town');
const { getConfig } = require('../../state/guildConfig');
const { withNotice } = require('../../utils/notice');

const PREFIX = 'heist:';
const PAPER = 'daily-crumb.png';
const PLACES = ['1st', '2nd', '3rd', '4th'];

const createHeistCommands = (context) => {
  const {
    SlashCommandBuilder,
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
    heist = defaultHeist,
    renderHeistPaper = defaultRender,
    outfitOf = defaultShop.outfit,
    town = getTown(),
    economy = defaultEconomy,
    withMole = (guildId) => getConfig(guildId).heistMole,
    schedule = (run, ms) => setTimeout(run, ms),
    unschedule = clearTimeout,
  } = context;
  const { RULES, JOBS } = defaultHeist;
  const plot = () => context.plot || getPlot();
  const bread = (amount) => `${Math.round(amount).toLocaleString('en-US')} 🍞`;
  const jobOf = (crew) => JOBS[crew.job] || JOBS.quick;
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
    short: (until, stake) => `This one takes ${bread(stake)} in hand.${stake > JOBS.quick.stake ? ` A quick job takes only ${bread(JOBS.quick.stake)}.` : ''}`,
    closed: () => 'That crew has already left.',
    'no-blueprint': () => 'You need a blueprint. Some days `/alley` sells them.',
    in: () => 'That is your job already.',
    full: () => 'The getaway cart is full.',
    'not-host': () => 'Only the person who planned it says when.',
    alone: () => 'You cannot rob a bank alone. Not this one.',
    over: () => 'This one is over. It will be in the paper.',
    outsider: () => 'You are not in this crew. Watch, and say nothing to the police.',
    jailed: () => 'You are in a cell. From here you can only distract the guard.',
    used: () => 'You have done your big thing already. It was very good.',
    'no-driver': () => 'The engine is running already, or it is too late for it. Any more and it is just noise.',
    'no-talker': () => 'It is quiet. There is nobody to talk down yet.',
    'no-locksmith': () => 'There is no lock here. Keep the hairpin for when there is.',
    'no-lookout': () => 'You look around and see the crew. Use this when the guard comes, or when you all run.',
  };

  const WHISPERS = {
    hide: (at) => `You are ${at}. You can still change your mind.`,
    touched: (prize) => `There were ${bread(prize)} inside, and they are yours if you get out. Everybody heard it.`,
    run: (label) => `You run for it: **${label}**.`,
    vote: (name) => `You look at **${escapeMarkdown(name)}** and say nothing. Yet.`,
    guard: (label) => `The guard is going to look here: **${label}**. Only you know this.`,
    police: (label) => `There are police here: **${label}**. There may be more of them somewhere else. Only you know this.`,
    engine: () => 'The engine is running. The police block one way out less.',
    talked: () => 'They believed every word. The alarm went down.',
    picked: () => 'The hairpin worked. Look at the card: more of the lock is known now.',
    distract: () => `You ask the guard about the family. That takes a while. (Alarm -${RULES.calm.distract}%)`,
  };

  const whisper = (interaction, content, components = []) => interaction.reply({ content, components, flags: MessageFlags.Ephemeral, ...quiet });
  const refuse = (interaction, { reason, until, stake }) => (REFUSALS[reason]
    ? whisper(interaction, withNotice(REFUSALS[reason](until, stake)))
    : interaction.deferUpdate());

  const rowsOf = (buttons, width) => Array.from({ length: Math.ceil(buttons.length / width) }, (_, index) => row(...buttons.slice(index * width, (index + 1) * width)));
  const make = (id, label, style = ButtonStyle.Secondary, emoji = '') => {
    const button = new ButtonBuilder().setCustomId(`${PREFIX}${id}`).setStyle(style);
    if (label) button.setLabel(label.slice(0, 80));
    return emoji ? button.setEmoji(emoji) : button;
  };

  // A card can hold 4000 characters in total.
  const words = (title, lines) => text(`## ${title}\n${lines.filter(Boolean).join('\n\n')}`.slice(0, 3800));
  /** Every card after the lobby. It clears the files, so the picture of the lobby is gone once the job starts. */
  const message = (title, lines, more = [], files = []) => ({ ...textCard([words(title, lines), ...more]), files, attachments: /** @type {any[]} */ ([]) });

  // ---- Before it starts -------------------------------------------------------------------

  function lobby(crew) {
    const bringing = crew.members.map((member) => ({ ...member, pets: heist.company(member) }));
    const roster = bringing.map(({ name, role, pets }) => `${role ? ROLES[role].emoji : '▫️'} ${bold(name)}${pets.map((pet) => ` ${PETS[pet].emoji}`).join('')}`).join('\n');
    const { label: size, stake } = jobOf(crew);
    return sceneCard('heist', [
      words(`${size} is being planned`, [
        `The crew leaves ${stamp(crew.closesAt)}, two to eight people, four or five minutes. **Pick a job to join.** It costs **${bread(stake)}**, and you only see them again if you get away. Get caught and a lawyer takes another **${bread(stake * RULES.lawyer)}**, even if that puts you in debt. How much is inside, nobody knows yet.`,
        Object.values(ROLES).map(({ emoji, label, does }) => `${emoji} **${label}** ${does}`).join('\n'),
        `Crew (${crew.members.length}/${RULES.maxCrew})\n${roster}`,
        Object.values(PETS).filter((pet) => bringing.some(({ pets }) => pets.some((id) => PETS[id] === pet)))
          .map(({ emoji, does }) => `-# ${emoji} in the crew ${does}.`).join('\n'),
        '-# A few short parts. Each one says what to do next to 👉, and waits until everybody has chosen. No fast fingers needed.',
      ]),
      row(...Object.entries(ROLES).map(([role, { label, emoji }]) => make(`join:${crew.id}:${role}`, label, ButtonStyle.Primary, emoji))),
      row(
        make(`go:${crew.id}`, 'Start now', ButtonStyle.Success),
        make(`peek:${crew.id}`, 'Check the vault', ButtonStyle.Secondary, '🗺️'),
      ),
    ]);
  }

  // ---- The scenes -------------------------------------------------------------------------

  const NUMBERS = ['none', 'one', 'two', 'three', 'four'];

  /**
   * What a scene is called, what happens (`story`), the one thing to do (`todo`), and what is known so far.
   * `press(action, value)` names a button for this step.
   */
  const SCENES = {
    hide: ({ scene }, press) => ({
      title: 'Hide from the guard',
      story: scene.intro,
      todo: 'Pick a hiding place. The guard looks in **one** of them and takes one person.',
      buttons: scene.spots.map(({ label, emoji }, index) => make(press('hide', index), label, ButtonStyle.Secondary, emoji)),
      width: 2,
    }),
    together: ({ scene }, press) => ({
      title: 'All at the same time',
      story: scene.intro,
      todo: `Everybody presses the button, **together**. After the first press the others have ${RULES.togetherWindow / 1000} seconds, so say when.`,
      buttons: [make(press('go', 0), scene.label, ButtonStyle.Primary, scene.emoji)],
    }),
    code: ({ scene }, press) => ({
      title: 'Open the lock',
      story: 'The lock wants four symbols in the right order. Each of you has seen a piece of it.',
      todo: scene.known.length < RULES.codeLength
        ? 'Press **See my clue** and share it. Then tap the four symbols in order.'
        : 'You have all of it. Tap the four symbols **in this order**.',
      facts: [
        `The code: ${scene.secret.map((key, place) => (scene.known.includes(place) ? key : '❔')).join(' ')}`,
        `You typed: ${Array.from({ length: RULES.codeLength }, (_, place) => scene.typed[place] || '▫️').join(' ')}`,
        ...scene.tries.map(({ typed, right }) => `-# Wrong: ${typed.join(' ')} (${right} in the right place)`),
      ],
      buttons: [
        ...scene.keys.map((key, index) => make(press('key', index), '', ButtonStyle.Secondary, key).setDisabled(scene.typed.includes(key))),
        make(press('clear', 0), 'Clear', ButtonStyle.Danger).setDisabled(!scene.typed.length),
      ],
      width: 4,
    }),
    wires: ({ scene }, press) => {
      const wrong = new Set([...scene.known, ...scene.cut]);
      return {
        title: 'Cut the right wire',
        story: 'Six wires. One opens the door, five ring the bell. Each of you knows some of the wrong ones.',
        todo: wrong.size < WIRES.length - 1 ? 'Press **See my clue** and share it. Then cut a wire that is not crossed out.' : 'Only one is left. **Cut it.**',
        facts: [WIRES.map(({ emoji }, index) => (wrong.has(index) ? '❌' : emoji)).join(' ')],
        buttons: WIRES.map(({ label, emoji }, index) => make(press('cut', index), label, ButtonStyle.Secondary, emoji).setDisabled(wrong.has(index))),
        width: 3,
      };
    },
    tempt: ({ scene }, press) => ({
      title: 'Do not touch anything',
      story: scene.intro,
      todo: 'Walk past it. If even **one** of you touches it, the alarm jumps for everybody.',
      buttons: [make(press('walk', 0), 'Walk past', ButtonStyle.Success, '🚶'), make(press('touch', 0), scene.label, ButtonStyle.Danger, scene.emoji)],
    }),
    greed: ({ scene, game }, press) => ({
      title: `Grab the money, round ${scene.round} of ${RULES.greedRounds}`,
      story: `${game.opened ? 'You are in' : 'You are in, through the wall'}. The bags are heavy and they jingle.`,
      todo: 'Take **one more bag**: more money, more alarm. Or go **to the door**: no more bags, but a head start when you all run.',
      facts: [`A bag is worth about **${bread(heist.bagOf(game))}** to whoever gets it out.`, `-# From ${RULES.policeAt}% alarm the police block one more way out. At 100% you all have to run at once.`],
      buttons: [make(press('bag', 0), 'One more bag', ButtonStyle.Primary, '💰'), make(press('out', 0), 'To the door', ButtonStyle.Secondary, '🚪')],
    }),
    escape: ({ scene, game }, press) => ({
      title: 'Run',
      story: game.police ? 'All of the police came. Nobody has a head start.' : 'You can hear the sirens. Whoever waited by the door has a head start.',
      todo: `Pick a way out. The police wait at **${NUMBERS[scene.blocked.length]} of the ${NUMBERS[scene.routes.length]}**, and whoever runs into them is caught.`,
      buttons: scene.routes.map(({ label, emoji }, index) => make(press('run', index), label, ButtonStyle.Secondary, emoji)),
      width: 2,
    }),
    rescue: ({ game }, press) => {
      const caught = game.members.filter(({ jailed }) => jailed);
      return {
        title: 'Go back for them?',
        story: `You are out. ${list(caught.map(({ name }) => bold(name)))} ${caught.length > 1 ? 'are' : 'is'} not.`,
        todo: `**Go back** costs you ${RULES.rescueCost * 100}% of your loot, and they get their stake back. It works if at least half of you go.`,
        buttons: [make(press('back', 0), 'Go back', ButtonStyle.Success, '🎂'), make(press('leave', 0), 'Drive away', ButtonStyle.Secondary, '🛞')],
      };
    },
    vote: ({ game }, press) => ({
      title: 'Was there a mole?',
      story: 'It is quiet in the car. The bank made one of you an offer tonight. Maybe they said yes.',
      todo: 'Point at somebody, or at nobody. Two votes for the same person count.',
      buttons: [...game.members.map(({ name }, index) => make(press('name', index), name)), make(press('name', -1), 'Nobody', ButtonStyle.Primary)],
      width: 5,
    }),
  };

  const alarmBar = (alarm) => {
    const lit = Math.ceil(alarm / 10);
    return `🚨 ${(alarm >= 75 ? '🟥' : alarm >= 45 ? '🟧' : '🟨').repeat(lit)}${'⬛'.repeat(10 - lit)} ${alarm}%`;
  };

  const crewLine = (game) => game.members.map(({ name, role, jailed, bags, out }) => [
    jailed ? '🔒' : ROLES[role].emoji, bold(name), bags ? `💰${bags}` : '', out && !jailed ? '🚪' : '',
  ].filter(Boolean).join(' ')).join('  ·  ');

  const secretLabel = (scene) => (scene.pieces ? 'See my clue' : 'My role');

  /** Points at whoever has a big move that would help right here. The talker can wait until it gets loud. */
  function hint(game) {
    const worth = { hide: 'lookout', escape: 'lookout', code: 'locksmith', wires: 'locksmith', greed: 'driver' }[game.scene.kind];
    const loud = game.alarm >= RULES.policeAt ? 'talker' : '';
    const able = game.members.filter((member) => [worth, loud].includes(member.role) && heist.canMove(game, member));
    return able.length ? `-# ✨ ${list(able.map(({ name, role }) => `${bold(name)} the ${ROLES[role].label.toLowerCase()}`))} can help now, under **${secretLabel(game.scene)}**.` : '';
  }

  /** The same places on every card: what just happened, the part, what to do, who is missing, the alarm, the crew. */
  function card(crew) {
    const { game } = crew;
    const { scene } = game;
    const press = (action, value) => `do:${crew.id}:${game.step}:${action}:${value}`;
    const { title, story, todo, facts = [], buttons, width = 5 } = SCENES[scene.kind]({ scene, game }, press);
    const running = !['rescue', 'vote'].includes(scene.kind);
    const extras = [
      (running || game.withMole) && make(`eyes:${crew.id}:${game.step}`, secretLabel(scene), scene.pieces ? ButtonStyle.Success : ButtonStyle.Primary, '🤫'),
      running && game.members.some(({ jailed }) => jailed) && make(press('distract', 0), 'Distract the guard', ButtonStyle.Secondary, '🔒'),
    ].filter(Boolean);
    const before = [
      ...(game.step === 1 ? [`*${game.target.intro[crew.closesAt % game.target.intro.length]}*`] : []),
      ...(game.last || []).map((event) => tell(event, bold)),
    ];
    const missing = heist.waitingFor(game);
    const waiting = missing.length ? ` · waiting for ${list(missing.map(({ name }) => bold(name)))}` : '';
    return message(`The heist · ${game.target.name}`, [
      before.length ? `> ${before.join('\n> ')}` : '',
      `### Part ${heist.partOf(game)} of ${game.parts}: ${title}\n${story}`,
      `👉 ${todo}`,
      facts.join('\n'),
      [`⏳ ${stamp(scene.endsAt)}${waiting}`, ...game.said.map((event) => `-# ${tell(event, bold)}`), hint(game)].filter(Boolean).join('\n'),
      `${alarmBar(game.alarm)}\n${crewLine(game)}`,
    ], [...rowsOf(buttons, width), ...(extras.length ? [row(...extras)] : [])]);
  }

  async function ending({ crew, paper, printed = crew.game.members }) {
    const { game } = crew;
    const result = (member) => {
      const gain = member.payout - game.stake;
      const bags = member.bags ? ` with ${member.bags} ${member.bags === 1 ? 'bag' : 'bags'}` : '';
      if (member.rescued) return `🎂 ${bold(member.name)} is out, and even.`;
      if (member.payout) return `${ROLES[member.role].emoji} ${bold(member.name)} **+${bread(gain)}**${bags}`;
      const lawyer = member.waived ? ', and the lawyer was already paid for, in a car park' : member.bill ? `, and owes a lawyer ${bread(member.bill)}` : '';
      return `🔒 ${bold(member.name)} lost ${bread(game.stake)}${lawyer}`;
    };
    const card = (part, files) => message(`The heist · ${game.target.name}`, [
      game.last.map((event) => tell(event, bold)).join('\n'),
      game.members.map(result).join('\n'),
    ], [part], files);
    const headline = `The Daily Crumb: ${paper.headline}`;
    try {
      const image = await renderHeistPaper({ paper, members: printed.map((member) => ({ ...member, bread: outfitOf(member.userId) })) });
      const files = [new AttachmentBuilder(image, { name: PAPER, description: headline })];
      return { payload: card({ type: ComponentType.MediaGallery, items: [{ media: { url: `attachment://${PAPER}` }, description: headline }] }, files), front: { files } };
    } catch (error) {
      console.warn('The Daily Crumb failed to print:', error?.message ?? error);
      const content = `**THE DAILY CRUMB: ${paper.headline}**`;
      return { payload: card(text(content)), front: { content } };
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
    const { guildId, channelId, client } = run.interaction;
    const { game } = result.crew;
    const [leader] = result.printed || game.members;
    town.record(guildId, {
      type: 'heist', userId: leader.userId, name: leader.name, jobLabel: game.target.name, haul: result.haul, crew: game.members.length, ok: result.haul > 0,
    });
    for (const { userId, name, bill } of game.members) {
      const balance = bill ? economy.getBalance(userId) : 0;
      if (balance >= 0 || balance + bill < 0) continue;
      town.record(guildId, { type: 'debt', userId, name, amount: -balance });
      plot().owes(userId);
    }
    // A paid notice gets the advert box of whichever paper comes out first.
    result.paper.advert = town.nextNotice(guildId) || result.paper.advert;
    const { payload, front } = await ending(result);
    await run.showing;
    await put(run, payload, true).catch(() => {});
    await town.mirrorHeist(client, guildId, channelId, front);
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
    const stake = jobOf(heist.getCrew(run.guildId) || {}).stake;
    const result = heist.begin(run.guildId, heistId, { mole: withMole(run.guildId), by });
    if (result.ok) {
      follow(heistId, result);
      return result;
    }
    if (result.reason === 'too-few') {
      live.delete(heistId);
      await put(run, message('Heist called off', [`Nobody else turned up. The ${bread(stake)} went back.`]), false).catch(() => {});
    }
    return result;
  }

  // ---- For your eyes only -----------------------------------------------------------------

  /** Everything about the person who asks: their clue, what their job can do and whether now is the time, the offer. */
  function eyesOnly(heistId, { member, scene, step, pieces, canMove, offer, bounty, withMole: moleNight, canTip }) {
    const lines = [];
    const first = [];
    if (scene.kind === 'code') {
      lines.push(pieces?.length ? `**Your clue:** the ${pieces.map((place) => `**${PLACES[place]}** symbol is ${scene.secret[place]}`).join(', and the ')}.` : 'You have no clue about this one. Ask the others.');
    } else if (scene.kind === 'wires') {
      lines.push(pieces?.length ? `**Your clue:** it is certainly not ${pieces.map((index) => `${WIRES[index].emoji} ${WIRES[index].label}`).join(' and not ')}.` : 'You have no clue about this one. Ask the others.');
    }
    if (pieces?.some((piece) => !scene.known.includes(piece))) first.push(make(`do:${heistId}:${step}:share:0`, 'Share it with the crew', ButtonStyle.Success, '📣'));
    const { emoji, label, does, when } = ROLES[member.role];
    const now = member.jailed ? 'You are in a cell, so not tonight.' : member.used ? 'You have done that already. It was very good.' : canMove ? `**You can do it now**, once tonight. ${when}` : `Not right now. ${when}`;
    lines.push(`${emoji} **You are the ${label.toLowerCase()}.** The ${label.toLowerCase()} ${does}.\n${now}`);
    if (canMove) first.push(make(`power:${heistId}`, 'Do it now', ButtonStyle.Primary, '✨'));
    const buttons = [];
    if (offer) {
      lines.push(`A note in your pocket, on the bank's paper. **${bread(bounty)} for you if at least half of the others get caught.** You keep whatever you steal as well. If the crew works out it was you, you get nothing.`);
      buttons.push(make(`mole:${heistId}:yes`, 'Take the offer', ButtonStyle.Danger), make(`mole:${heistId}:no`, 'Eat the note', ButtonStyle.Secondary));
    } else if (member.mole === 'yes') {
      lines.push('You work for the bank tonight. Look normal.');
      if (canTip) buttons.push(make(`mole:${heistId}:tip`, 'Leave a door open', ButtonStyle.Danger));
    } else if (moleNight) lines.push('Nobody has made you an offer. The mole is reading exactly this kind of message too, so do not look relieved.');
    return { content: lines.join('\n\n'), components: [first, buttons].filter(({ length }) => length).map((some) => row(...some)) };
  }

  const MOLE_SAID = {
    yes: '🤝 Deal. Do as little as you can get away with, or leave a door open for them. Look here again to do that.',
    no: '🧾 It tastes of paper and honesty.',
    tip: `🚪 The door is open. The alarm went up by ${RULES.noise.tip}%, and nobody knows it was you.`,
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
    async peek(interaction, heistId) {
      const result = heist.peek(interaction.guildId, heistId, interaction.user.id);
      if (!result.ok) {
        await refuse(interaction, result);
        return;
      }
      await whisper(interaction, `🗺️ You hold the blueprint up to a lamp. **${result.whisper}**`);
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
      if (action === 'share') {
        // Stays open, because the same message also holds the big move.
        const seen = heist.secret(interaction.guildId, heistId, interaction.user.id);
        await interaction.update(seen.ok ? eyesOnly(heistId, seen) : { content: '✅ Shared.', components: [] });
        await shown;
        return;
      }
      await (result.whisper ? whisper(interaction, `🤫 ${WHISPERS[result.whisper[0]](result.whisper[1])}`) : interaction.deferUpdate());
      await shown;
    },
    /** The big move, from the private message. That message may be older than the scene, so it counts for whatever is on now. */
    async power(interaction, heistId) {
      const crew = heist.getCrew(interaction.guildId);
      const step = crew?.id === heistId ? crew.game?.step : undefined;
      const result = heist.press(interaction.guildId, heistId, interaction.user.id, step, 'move');
      if (!result.ok) {
        await refuse(interaction, result);
        return;
      }
      const shown = follow(heistId, result);
      await interaction.update({ content: `✨ ${WHISPERS[result.whisper[0]](result.whisper[1])}`, components: [], ...quiet });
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
        .addStringOption((option) => option
          .setName('job')
          .setDescription('The bigger the job, the more it costs to join and the more there is to take.')
          .addChoices(...Object.entries(JOBS).map(([value, { label, stake }]) => ({ name: `${label}, ${stake.toLocaleString('en-US')} BREAD to join`, value })))),
      componentPrefix: PREFIX,
      async execute(interaction) {
        if (!interaction.guildId) {
          await interaction.reply({ content: '⚠️ Heists need a server and a crew.', flags: MessageFlags.Ephemeral });
          return;
        }
        const result = heist.open(interaction.guildId, interaction.user.id, nameOf(interaction), interaction.options?.getString('job') ?? undefined);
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
