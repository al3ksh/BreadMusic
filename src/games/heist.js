// @ts-check
// A crew against the bank of Bread itself and a few other places. No player loses to another.
// A heist is a row of short scenes. This file knows the rules and the clock; the command shows them.
const { FileStore } = require('../state/fileStore');
const { secureRandom } = require('../utils/secureRandom');
const defaultEconomy = require('./economy');
const {
  ROLES, TARGETS, HIDING, HIDE_INTROS, TOGETHER, TEMPTATIONS, ROUTES, CODE, WIRES, PETS, VAULTS, frontPage,
} = require('./heistStories');
const { getCrime, helperOf } = require('./crime');
const { getAlley, GOODS } = require('./alley');

const HOUR = 60 * 60 * 1000;
const NOBODY_IN_PARTICULAR = 'Somebody else';

/**
 * How big the job is. Everybody puts in `stake`; `pay` multiplies all the money inside, and `loud` is extra alarm from the start.
 * The bigger ones pay less for each BREAD at risk, so they are for the thrill and not a better wage.
 * @type {Record<string, { label: string, stake: number, pay: number, loud: number }>}
 */
const JOBS = {
  quick: { label: 'A quick job', stake: 100, pay: 1, loud: 0 },
  proper: { label: 'A proper job', stake: 500, pay: 3.5, loud: 6 },
  big: { label: 'The big one', stake: 2000, pay: 11, loud: 12 },
};

const RULES = {
  minCrew: 2,
  maxCrew: 8,
  joinWindow: 90_000,
  guildCooldown: 3 * HOUR,
  playerCooldown: 6 * HOUR,
  /** A crew this old lost its timers with the process, so the next one may take its place. */
  lostAfter: 15 * 60_000,
  // How long each scene stays open: enough to read it for the first time and talk about it.
  // All of them end early once everybody has done their part, so a crew that knows the job is not kept waiting.
  seconds: { hide: 45, together: 45, code: 110, wires: 90, tempt: 30, greed: 40, escape: 50, rescue: 40, vote: 60 },
  /** Once only people who let this many scenes in a row run out are missing, they get this long and no more. */
  asleepAfter: 2,
  asleepWindow: 10_000,
  /** From the first press, this is how long the others have to join in. */
  togetherWindow: 10_000,
  greedRounds: 4,
  codeLength: 4,
  spots: 4,
  routes: 4,
  // The alarm, in percent.
  noise: { found: 8, apart: 24, wrongCode: 10, wrongWire: 16, blown: 18, touched: 20, bags: 28, tip: 25, person: 3 },
  calm: { distract: 6, talk: 22, badge: 10 },
  /** Below this much alarm the police block two ways out of four, above it three. */
  policeAt: 55,
  // The loot, in BREAD per person: for getting it open, and for each bag.
  loot: 90,
  bag: 22,
  /** More people carry more, up to this much for a full crew. */
  crowd: 0.1,
  touchedPrize: 20,
  /** Going back for the others costs everybody who does it this share of the loot. */
  rescueCost: 0.25,
  /** What the duck keeps of the loot for one phone call. */
  duckCut: 1 / 3,
  moleCrew: 3,
  moleBounty: 120,
  /** The lawyer of whoever is caught, as a share of the stake. It is owed even by somebody with nothing left. */
  lawyer: 0.5,
};

/**
 * @param {{ store?: any, economy?: any, now?: () => number, random?: () => number, petsOf?: (userId: string) => string[], alley?: any }} [options]
 */
function createHeist({
  store = new FileStore('heist.json', {}),
  economy = defaultEconomy,
  now = Date.now,
  random = secureRandom,
  petsOf = (userId) => getCrime().carrying(userId).map(helperOf),
  alley,
} = {}) {
  // Looked up late: the default heist is built the moment this file is loaded.
  const goods = () => alley || getAlley();
  const crewKey = (guildId) => `crew:${guildId}`;
  const getCrew = (guildId) => store.get(crewKey(guildId)) || null;
  const lastAt = (key) => store.get(key)?.lastAt ?? -Infinity;
  const no = (reason, until) => ({ ok: false, reason, until });
  const below = (count) => Math.min(count - 1, Math.floor(random() * count));
  const pick = (options) => options[below(options.length)];
  function lucky(options) {
    let roll = random() * options.reduce((sum, { weight }) => sum + weight, 0);
    return options.find(({ weight }) => (roll -= weight) < 0) || options[0];
  }
  function shuffle(items) {
    const mixed = [...items];
    for (let i = mixed.length - 1; i > 0; i -= 1) {
      const j = below(i + 1);
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    return mixed;
  }

  // ---- The crew and its money -------------------------------------------------------------

  const inACrew = (userId) => store.entries().some(
    ([key, value]) => key.startsWith('crew:') && value?.members?.some((member) => member.userId === userId),
  );

  const stakeOf = (crew) => (JOBS[crew.job] || JOBS.quick).stake;

  function refuseMember(userId, stake) {
    const readyAt = lastAt(`player:${userId}`) + RULES.playerCooldown;
    if (now() < readyAt) return no('player-cooldown', readyAt);
    if (inACrew(userId)) return no('busy');
    if (!economy.hasBalance(userId, stake)) return { ...no('short'), stake };
    return null;
  }

  const clearPlayerCooldown = (userId) => { store.delete(`player:${userId}`); };
  const clearGuildCooldown = (guildId) => { store.delete(`guild:${guildId}`); };

  function refund(guildId) {
    const crew = getCrew(guildId);
    if (!crew) return 0;
    store.delete(crewKey(guildId));
    for (const member of crew.members || []) {
      economy.addBalance(member.userId, stakeOf(crew));
      // Helpers from the alley that had already set out come home with the stake.
      for (const id of crew.hired?.[member.userId] || []) goods().give(member.userId, id);
    }
    return crew.members?.length || 0;
  }

  const recruit = (userId, name, role) => ({ userId, name, role: ROLES[role] ? role : null, pets: petsOf(userId).filter((pet) => PETS[pet]) });

  function open(guildId, userId, name, job = 'quick') {
    if (!JOBS[job]) return no('ignored');
    const current = getCrew(guildId);
    if (current && now() > current.closesAt + RULES.lostAfter) refund(guildId);
    else if (current) return no('running');
    const readyAt = lastAt(`guild:${guildId}`) + RULES.guildCooldown;
    if (now() < readyAt) return no('guild-cooldown', readyAt);
    const { stake } = JOBS[job];
    const refused = refuseMember(userId, stake);
    if (refused) return refused;
    economy.removeBalance(userId, stake);
    const crew = {
      id: `${now().toString(36)}${Math.floor(random() * 1e6).toString(36)}`,
      job,
      closesAt: now() + RULES.joinWindow,
      members: [recruit(userId, name)],
      // Settled now so that a blueprint can tell before anybody is committed. Never put it on a public card.
      vault: VAULTS.indexOf(lucky(VAULTS)),
    };
    store.set(crewKey(guildId), crew);
    return { ok: true, crew };
  }

  /** Joins with a role, or changes the role of somebody who is in already. */
  function join(guildId, heistId, userId, name, role) {
    const crew = getCrew(guildId);
    if (!crew || crew.id !== heistId || crew.game || now() >= crew.closesAt) return no('closed');
    const member = crew.members.find((one) => one.userId === userId);
    if (member) {
      if (!ROLES[role] || member.role === role) return no('in');
      member.role = role;
    } else {
      if (crew.members.length >= RULES.maxCrew) return no('full');
      const refused = refuseMember(userId, stakeOf(crew));
      if (refused) return refused;
      economy.removeBalance(userId, stakeOf(crew));
      crew.members.push(recruit(userId, name, role));
    }
    store.set(crewKey(guildId), crew);
    return { ok: true, crew, joined: !member };
  }

  function cancel(guildId, heistId) {
    if (getCrew(guildId)?.id !== heistId) return 0;
    return refund(guildId);
  }

  /** The helpers from the alley that would come along: not the ones this person has from `/crime` already. */
  const forHire = (member) => GOODS.filter(({ id, pet }) => pet && !member.pets.includes(pet) && goods().has(member.userId, id));

  /** Everybody who comes with this member of a lobby, the hired included. */
  const company = (member) => [...member.pets, ...forHire(member).map(({ pet }) => pet)];

  /** Hired helpers are used up when the heist really begins, so a lobby that comes to nothing keeps them. */
  function hire(crew) {
    crew.hired = {};
    for (const member of crew.members) {
      const coming = forHire(member).filter(({ id }) => goods().use(member.userId, id));
      if (!coming.length) continue;
      crew.hired[member.userId] = coming.map(({ id }) => id);
      member.pets = [...member.pets, ...coming.map(({ pet }) => pet)];
    }
  }

  /** How full the vault is, for the owner of a blueprint. The same heist answers the same person again for free. */
  function peek(guildId, heistId, userId) {
    const crew = getCrew(guildId);
    if (!crew || crew.id !== heistId || crew.game || now() >= crew.closesAt || !VAULTS[crew.vault]) return no('closed');
    if (!crew.peeked?.includes(userId)) {
      if (!goods().use(userId, 'blueprint')) return no('no-blueprint');
      crew.peeked = [...(crew.peeked || []), userId];
      store.set(crewKey(guildId), crew);
    }
    return { ok: true, whisper: VAULTS[crew.vault].whisper };
  }

  /** Returns the stakes of everybody who was gathering or in the middle of one when the last process ended. */
  function refundOpenHeists() {
    let refunded = 0;
    for (const [key] of store.entries()) {
      if (!key.startsWith('crew:')) continue;
      const guildId = key.slice('crew:'.length);
      // A restart is nobody's choice, so blueprints come back too. A lobby that fizzles keeps them: the answer was given.
      for (const userId of getCrew(guildId)?.peeked || []) goods().give(userId, 'blueprint');
      refunded += refund(guildId);
    }
    return refunded;
  }

  // ---- The scenes -------------------------------------------------------------------------

  const free = (game) => game.members.filter((member) => !member.jailed);
  const inside = (game) => free(game).filter((member) => !member.out);
  const bringing = (members, pet) => members.filter(({ pets }) => pets.includes(pet));
  const nameIt = (members) => members.map(({ name }) => name);
  const note = (game, what, members = [], more = {}) => {
    const event = { what, who: nameIt(members), ...more };
    game.said.push(event);
    game.events.push(event);
  };
  const prizeOf = (game) => Math.round(RULES.touchedPrize * game.pay);
  /** What one bag is worth tonight to whoever gets it out. */
  const bagOf = (game) => RULES.bag * game.pay * game.worth * game.target.rich * crowdOf(game);
  const crowdOf = (game) => 1 + (RULES.crowd * (game.members.length - RULES.minCrew)) / (RULES.maxCrew - RULES.minCrew);
  const raise = (game, amount) => { game.alarm = Math.max(0, Math.min(100, Math.round(game.alarm + amount))); };

  /** Pieces of the secret, dealt round the table so that together the crew knows all of it. */
  function dealPieces(game, count) {
    const people = shuffle(free(game));
    const pieces = Object.fromEntries(people.map(({ userId }) => [userId, []]));
    const items = shuffle(Array.from({ length: count }, (_, index) => index));
    for (let turn = 0; turn < Math.max(count, people.length); turn += 1) pieces[people[turn % people.length].userId].push(items[turn % count]);
    return pieces;
  }

  const SETUPS = {
    hide: () => ({ intro: pick(HIDE_INTROS), spots: shuffle(HIDING).slice(0, RULES.spots), checks: below(RULES.spots) }),
    together: () => ({ ...pick(TOGETHER) }),
    code(game) {
      const keys = shuffle(CODE);
      const secret = shuffle(keys).slice(0, RULES.codeLength);
      return { keys, secret, typed: [], tries: [], known: [], read: [], pieces: dealPieces(game, RULES.codeLength) };
    },
    wires(game) {
      const right = below(WIRES.length);
      const wrong = WIRES.map((_, index) => index).filter((index) => index !== right);
      const pieces = Object.fromEntries(Object.entries(dealPieces(game, wrong.length)).map(([userId, items]) => [userId, items.map((item) => wrong[item])]));
      return { right, cut: [], known: [], read: [], pieces };
    },
    tempt: () => ({ ...pick(TEMPTATIONS) }),
    greed(game) {
      game.round += 1;
      if (game.round === 1) {
        const { worth, texts } = VAULTS[game.vault] || lucky(VAULTS);
        game.worth = worth;
        note(game, 'vault', [], { text: pick(texts) });
      }
      if (game.round === 1) for (const member of bringing(inside(game), 'raccoon')) {
        member.bags += 1;
        note(game, 'raccoonBag', [member]);
      }
      return { round: game.round };
    },
    escape(game) {
      let blocked = (game.alarm < RULES.policeAt ? 2 : 3) - (game.engine ? 1 : 0);
      if (blocked > 1 && bringing(game.members, 'mayor').length) {
        blocked -= 1;
        note(game, 'catCall');
      }
      return { routes: shuffle(ROUTES).slice(0, RULES.routes), blocked: shuffle([0, 1, 2, 3]).slice(0, blocked) };
    },
    rescue: () => ({}),
    vote: () => ({}),
  };

  /** Who the scene waits for. Once they have all chosen it moves on by itself. */
  const WAITS = {
    hide: free, together: free, tempt: free, greed: inside, escape: free, rescue: free, vote: (game) => game.members,
    code: () => null, wires: () => null,
  };

  /** Everybody the scene still wants something from. */
  const waitingFor = (game) => (WAITS[game.scene.kind](game) || []).filter(({ choice }) => choice === null);

  /** Nobody waits the whole scene, every scene, for somebody who has gone to make tea. */
  function hurry(game) {
    const missing = waitingFor(game);
    if (missing.length && missing.every(({ missed }) => missed >= RULES.asleepAfter)) game.scene.endsAt = Math.min(game.scene.endsAt, now() + RULES.asleepWindow);
  }

  function enter(game, kind) {
    game.step += 1;
    for (const member of game.members) {
      member.choice = null;
      member.distracted = false;
    }
    const time = now();
    const length = RULES.seconds[kind] * 1000;
    game.scene = { kind, endsAt: time + length, ...SETUPS[kind](game) };
    // Somebody who never looks at their piece must not lock the others out: halfway it is said out loud.
    if (game.scene.pieces) game.scene.aloudAt = time + length / 2;
  }

  /** On to the next scene of the plan, or straight out when the police are here. */
  function proceed(game) {
    if (game.alarm >= 100 && game.plan.includes('escape')) {
      if (!game.police) note(game, 'police');
      game.police = true;
      game.plan = game.plan.slice(game.plan.indexOf('escape'));
    }
    if (!free(game).length) game.plan = game.plan.filter((kind) => kind === 'vote');
    const kind = game.plan.shift();
    if (kind) enter(game, kind);
    else game.scene = null;
  }

  function jail(game, member, what, more) {
    if (member.pets.includes('goose')) {
      member.pets = member.pets.filter((pet) => pet !== 'goose');
      note(game, 'gooseSaved', [member]);
      return;
    }
    if (member.pets.includes('duck')) {
      member.pets = member.pets.filter((pet) => pet !== 'duck');
      member.owesDuck = true;
      note(game, 'duckBail', [member]);
      return;
    }
    member.jailed = true;
    note(game, what, [member], more);
  }

  /** What the end of a scene does, whether everybody chose or the time ran out. */
  const ENDINGS = {
    hide(game, { spots, checks }) {
      for (const member of free(game)) member.choice ??= below(RULES.spots);
      const there = free(game).filter(({ choice }) => choice === checks);
      const statues = bringing(there, 'robe');
      const seen = shuffle(there.filter((member) => !statues.includes(member)));
      const { at } = spots[checks];
      if (!seen.length && statues.length) note(game, 'statue', statues, { at });
      else if (!seen.length) note(game, 'hidden', [], { at });
      else {
        jail(game, seen[0], 'found', { at });
        raise(game, RULES.noise.found);
      }
    },
    together(game, { win, fail }) {
      const missed = free(game).filter(({ choice }) => choice === null);
      if (!missed.length) note(game, 'together', [], { win });
      else {
        note(game, 'apart', missed, { fail });
        raise(game, (RULES.noise.apart * missed.length) / free(game).length);
      }
    },
    code(game, scene) {
      if (!scene.done) {
        note(game, 'blown');
        raise(game, RULES.noise.blown);
      }
      game.opened = Boolean(scene.done);
    },
    tempt(game, { touched, thing }) {
      if (!touched) note(game, 'resisted', [], { thing });
    },
    greed(game, { round }) {
      const more = inside(game).filter(({ choice }) => choice === 'bag');
      const done = inside(game).filter(({ choice }) => choice !== 'bag');
      for (const member of done) member.out = true;
      for (const member of more) member.bags += 1;
      if (more.length) {
        note(game, 'bags', more);
        // One bag for everybody is as loud in a crew of two as in a crew of eight.
        raise(game, (RULES.noise.bags * more.length) / game.members.length);
      }
      if (done.length) note(game, 'left', done);
      if (more.length && round < RULES.greedRounds) game.plan.unshift('greed');
    },
    escape(game, { routes, blocked }) {
      const chosen = free(game).map(({ choice }) => choice).filter((choice) => choice !== null);
      // Whoever froze runs after the others.
      const crowd = chosen.length ? chosen.reduce((best, one, _, all) => (all.filter((x) => x === one).length > all.filter((x) => x === best).length ? one : best)) : below(RULES.routes);
      const slipped = [];
      for (const member of free(game)) {
        member.choice ??= crowd;
        if (!blocked.includes(member.choice)) continue;
        if (member.out && !game.police && random() < 0.5) slipped.push(member);
        else {
          const template = pick(game.target.caught);
          jail(game, member, 'caught', { template, text: template.replace('{name}', () => member.name) });
        }
      }
      for (const route of new Set(slipped.map(({ choice }) => choice))) note(game, 'slipped', slipped.filter(({ choice }) => choice === route), { at: routes[route].at });
      const away = free(game);
      note(game, away.length ? 'away' : 'nobody', away);
      // With the whole police force outside nobody gets back in, and a head start is worth nothing.
      if (away.length && away.length < game.members.length && !game.police) game.plan.unshift('rescue');
    },
    rescue(game) {
      const people = free(game);
      const stuck = game.members.filter(({ jailed }) => jailed);
      const back = people.filter(({ choice }) => choice === 'back');
      if (back.length * 2 < people.length || !back.length) {
        note(game, 'abandoned', stuck);
        return;
      }
      for (const member of back) member.paidRescue = true;
      for (const member of stuck) Object.assign(member, { jailed: false, rescued: true });
      note(game, 'rescued', stuck);
    },
    vote(game) {
      const votes = game.members.map(({ choice }) => choice).filter((choice) => choice !== null && choice >= 0);
      const count = (index) => votes.filter((vote) => vote === index).length;
      const order = game.members.map((_, index) => index).sort((a, b) => count(b) - count(a));
      const named = count(order[0]) >= 2 && count(order[0]) > count(order[1]) ? game.members[order[0]] : null;
      const mole = game.members.find((member) => member.mole === 'yes');
      if (named && named === mole) {
        mole.named = true;
        for (const member of game.members) member.guessed = member !== mole && member.choice === order[0];
        note(game, 'named', [mole]);
      } else {
        if (named) note(game, 'framed', [named]);
        if (mole) note(game, 'gotaway', [mole]);
        else note(game, 'clean');
      }
    },
  };
  ENDINGS.wires = ENDINGS.code;

  /** Puts somebody's piece of the secret on the card for the whole crew. */
  function share(scene, { userId }) {
    const fresh = (scene.pieces[userId] || []).filter((item) => !scene.known.includes(item));
    if (!fresh.length) return null;
    scene.known.push(...fresh);
    return {};
  }

  /** What a press does in each scene. Returns null when it means nothing, or what to tell the person who pressed. */
  const PRESSES = {
    hide(game, member, action, value) {
      if (action !== 'hide' || !game.scene.spots[value]) return null;
      member.choice = value;
      return { whisper: ['hide', game.scene.spots[value].at] };
    },
    together(game, member, action) {
      if (action !== 'go' || member.choice !== null) return null;
      if (free(game).every(({ choice }) => choice === null)) game.scene.endsAt = Math.min(game.scene.endsAt, now() + RULES.togetherWindow);
      member.choice = 1;
      return {};
    },
    code(game, member, action, value) {
      const { scene } = game;
      if (action === 'share') return share(scene, member);
      if (action === 'clear') {
        if (!scene.typed.length) return null;
        scene.typed = [];
        return {};
      }
      if (action !== 'key' || !scene.keys[value] || scene.typed.includes(scene.keys[value])) return null;
      scene.typed.push(scene.keys[value]);
      if (scene.typed.length < RULES.codeLength) return {};
      const right = scene.typed.filter((key, place) => key === scene.secret[place]).length;
      if (right === RULES.codeLength) {
        scene.done = true;
        note(game, 'opened', [member]);
      } else {
        scene.tries.push({ typed: scene.typed, right });
        scene.typed = [];
        raise(game, RULES.noise.wrongCode);
      }
      return {};
    },
    wires(game, member, action, value) {
      const { scene } = game;
      if (action === 'share') return share(scene, member);
      if (action !== 'cut' || !WIRES[value] || scene.cut.includes(value)) return null;
      scene.cut.push(value);
      if (value === scene.right) {
        scene.done = true;
        note(game, 'opened', [member]);
      } else raise(game, RULES.noise.wrongWire);
      return {};
    },
    tempt(game, member, action) {
      const { scene } = game;
      if (action === 'walk' && member.choice === null) {
        member.choice = 'walk';
        return {};
      }
      if (action !== 'touch' || scene.touched) return null;
      scene.touched = true;
      member.prize = prizeOf(game);
      note(game, 'touched', [member], { did: scene.did, headline: scene.headline });
      raise(game, RULES.noise.touched);
      return { whisper: ['touched', prizeOf(game)] };
    },
    greed(game, member, action) {
      if (!['bag', 'out'].includes(action) || member.out) return null;
      member.choice = action;
      return {};
    },
    escape(game, member, action, value) {
      if (action !== 'run' || !game.scene.routes[value]) return null;
      member.choice = value;
      return { whisper: ['run', game.scene.routes[value].label] };
    },
    rescue(game, member, action) {
      if (!['back', 'leave'].includes(action)) return null;
      member.choice = action;
      return {};
    },
    vote(game, member, action, value) {
      if (action !== 'name' || (value !== -1 && !game.members[value]) || game.members[value] === member) return null;
      member.choice = value;
      return { whisper: ['vote', value === -1 ? 'nobody' : game.members[value].name] };
    },
  };

  /** What the locksmith could still find out about this lock. */
  function hiddenIn(scene) {
    if (!scene.pieces) return [];
    const all = scene.kind === 'code' ? scene.secret.map((_, place) => place) : WIRES.map((_, index) => index).filter((index) => index !== scene.right && !scene.cut.includes(index));
    return all.filter((one) => !scene.known.includes(one));
  }

  /** Whether the one strong move of a role would do anything right now. */
  const READY = {
    driver: (game) => !game.engine && game.plan.includes('escape'),
    talker: (game) => game.alarm >= 1,
    locksmith: (game) => hiddenIn(game.scene).length > 0,
    lookout: (game) => ['hide', 'escape'].includes(game.scene.kind),
  };
  const canMove = (game, member) => !member.used && !member.jailed && READY[member.role](game);

  const MOVES = {
    driver(game, member) {
      game.engine = true;
      note(game, 'engine', [member]);
      return { whisper: ['engine'] };
    },
    talker(game, member) {
      // The second story about the same party is only half as good.
      game.talks += 1;
      raise(game, -RULES.calm.talk / game.talks);
      note(game, 'talked', [member]);
      return { whisper: ['talked'] };
    },
    locksmith(game, member) {
      game.scene.known.push(...shuffle(hiddenIn(game.scene)).slice(0, 2));
      note(game, 'picked', [member]);
      return { whisper: ['picked'] };
    },
    lookout(game) {
      const { scene } = game;
      if (scene.kind === 'hide') return { whisper: ['guard', scene.spots[scene.checks].label] };
      return { whisper: ['police', scene.routes[pick(scene.blocked)].label] };
    },
  };

  // ---- The clock --------------------------------------------------------------------------

  function deal(crew, mole) {
    const job = JOBS[crew.job] ? crew.job : 'quick';
    const { stake, pay, loud } = JOBS[job];
    const target = pick(TARGETS.filter((one) => one.job === job));
    const members = crew.members.map((member) => ({ ...member, bags: 0, prize: 0, jailed: false, out: false, used: false, choice: null, missed: 0, mole: null }));
    for (const member of members) {
      const taken = (role) => members.filter((one) => one.role === role).length;
      member.role ??= shuffle(Object.keys(ROLES)).sort((a, b) => taken(a) - taken(b))[0];
    }
    const withMole = mole && members.length >= RULES.moleCrew;
    if (withMole) pick(members).mole = 'asked';
    const lock = pick(['code', 'wires']);
    const badge = bringing(members, 'lanyard')[0];
    const plan = [pick(['hide', 'together']), ...shuffle([lock, 'tempt']), 'greed', 'escape', ...(withMole ? ['vote'] : [])];
    return {
      target,
      members,
      stake,
      pay,
      // How full the place turned out to be. Nobody knows before they are inside.
      worth: 1,
      vault: crew.vault,
      alarm: Math.max(0, target.loud + loud + RULES.noise.person * (members.length - RULES.minCrew) - (badge ? RULES.calm.badge : 0)),
      step: 0,
      round: 0,
      engine: false,
      talks: 0,
      opened: false,
      withMole,
      plan,
      parts: plan.length,
      said: badge ? [{ what: 'badge', who: [badge.name] }] : [],
      events: [],
    };
  }

  /**
   * `by` is set when somebody pressed Go instead of waiting.
   * @param {string} guildId
   * @param {string} heistId
   * @param {{ mole?: boolean, by?: string }} [options]
   */
  function begin(guildId, heistId, { mole = false, by } = {}) {
    const crew = getCrew(guildId);
    if (!crew || crew.id !== heistId || crew.game) return no('closed');
    if (by && crew.members[0].userId !== by) return no('not-host');
    if (crew.members.length < RULES.minCrew) {
      if (by) return no('alone');
      refund(guildId);
      return no('too-few');
    }
    hire(crew);
    crew.game = deal(crew, mole);
    crew.game.last = crew.game.said;
    crew.game.said = [];
    proceed(crew.game);
    store.set(crewKey(guildId), crew);
    return { ok: true, crew };
  }

  const everybodyChose = (game) => Boolean(game.scene.done || game.scene.touched) || (!game.scene.pieces && !waitingFor(game).length);

  function finishScene(game) {
    const { scene } = game;
    // The lock and the donut tell their part the moment it happens, so it is already said.
    ENDINGS[scene.kind](game, scene);
    const told = game.said;
    game.last = told;
    game.said = [];
    proceed(game);
    // "The police are here" belongs under what brought them.
    game.last = [...told, ...game.said];
    game.said = [];
  }

  /** The crew and the night as the newspaper gets them: a fake ID turns a name into nobody in particular, once. */
  function disguise(game) {
    const hidden = new Set(game.members.filter((member) => goods().use(member.userId, 'fakeid')).map(({ name }) => name));
    const alias = (name) => (hidden.has(name) ? NOBODY_IN_PARTICULAR : name);
    return {
      members: game.members.map((member) => ({ ...member, name: alias(member.name) })),
      events: game.events.map((event) => ({
        ...event,
        who: event.who.map(alias),
        // A line with the name already in it is written again from its template.
        ...(event.template && event.who.some((name) => hidden.has(name)) && { text: event.template.replace('{name}', () => NOBODY_IN_PARTICULAR) }),
      })),
    };
  }

  function settle(guildId, crew) {
    const { game } = crew;
    const { stake, pay } = game;
    const caughtOthers = game.members.filter((member) => member.jailed && member.mole !== 'yes').length;
    let haul = 0;
    for (const member of game.members) {
      const loot = bagOf(game) * ((RULES.loot / RULES.bag) * (game.opened ? 1 : 0.5) + member.bags);
      const isMole = member.mole === 'yes';
      if (member.rescued) member.payout = stake;
      else if (!member.jailed) member.payout = stake + Math.round(loot * (member.paidRescue ? 1 - RULES.rescueCost : 1) * (member.owesDuck ? 1 - RULES.duckCut : 1)) + member.prize;
      else member.payout = 0;
      // The bank pays for a crew that was mostly caught, and only as long as nobody works out who sold it.
      if (isMole && member.named) member.payout = 0;
      else if (isMole && caughtOthers * 2 >= game.members.length - 1) member.payout = Math.max(member.payout, stake + Math.round(RULES.moleBounty * pay));
      if (member.guessed) member.payout += prizeOf(game);
      member.bill = member.jailed && !member.payout ? Math.round(stake * RULES.lawyer) : 0;
      if (member.bill && goods().use(member.userId, 'lawyer')) {
        member.bill = 0;
        member.waived = true;
      }
      haul += Math.max(0, member.payout - stake);
    }
    store.delete(crewKey(guildId));
    store.set(`guild:${guildId}`, { lastAt: now() });
    for (const member of game.members) {
      store.set(`player:${member.userId}`, { lastAt: now() });
      if (member.payout) economy.addBalance(member.userId, member.payout);
      if (member.bill) member.bill = economy.charge(member.userId, member.bill);
    }
    const { members, events } = disguise(game);
    return { haul, printed: members, paper: frontPage({ target: game.target, events, members, haul, usual: haul / pay }, pick) };
  }

  /** Saves what a press or the clock changed, and moves on when the scene is over. */
  function advance(guildId, crew, over) {
    const { game } = crew;
    // Standing still in front of a red button is a fair way to play that one.
    if (over && game.scene.kind !== 'tempt') for (const member of waitingFor(game)) member.missed += 1;
    if (over || everybodyChose(game) || (game.alarm >= 100 && !game.police)) finishScene(game);
    if (!game.scene) return { ok: true, crew, done: true, ...settle(guildId, crew) };
    store.set(crewKey(guildId), crew);
    return { ok: true, crew, done: false };
  }

  const playing = (guildId, heistId) => {
    const crew = getCrew(guildId);
    return crew?.id === heistId && crew.game ? crew : null;
  };

  /** When the scene wants the clock again. */
  const wakeAt = ({ scene }) => (scene.aloudAt && !scene.aloud ? scene.aloudAt : scene.endsAt);

  /** The clock rang for this step of the heist. */
  function tick(guildId, heistId, step) {
    const crew = playing(guildId, heistId);
    if (!crew || crew.game.step !== step) return no('ignored');
    const { scene } = crew.game;
    // Timers may ring a moment early.
    const time = now() + 50;
    if (time < wakeAt(crew.game)) return no('early', wakeAt(crew.game));
    if (time < scene.endsAt) {
      scene.aloud = true;
      for (const [userId, items] of Object.entries(scene.pieces)) if (!scene.read.includes(userId)) scene.known.push(...items.filter((item) => !scene.known.includes(item)));
      return advance(guildId, crew, false);
    }
    return advance(guildId, crew, true);
  }

  /**
   * @param {number} step the step the button was drawn for, so an old button does nothing in the next scene
   * @param {string} action
   * @param {number} [value]
   */
  function press(guildId, heistId, userId, step, action, value = Number.NaN) {
    const crew = playing(guildId, heistId);
    if (!crew) return no('over');
    const { game } = crew;
    const member = game.members.find((one) => one.userId === userId);
    if (!member) return no('outsider');
    if (game.step !== step) return no('ignored');
    let done;
    if (action === 'distract') {
      if (!member.jailed || member.distracted || ['rescue', 'vote'].includes(game.scene.kind)) return no('ignored');
      member.distracted = true;
      raise(game, -RULES.calm.distract);
      if (!game.events.some(({ what }) => what === 'distracted')) note(game, 'distracted', [member]);
      done = { whisper: ['distract'] };
    } else if (action === 'move') {
      if (member.jailed) return no('jailed');
      if (member.used) return no('used');
      if (!canMove(game, member)) return no(`no-${member.role}`);
      done = MOVES[member.role](game, member);
      member.used = true;
    } else {
      if (member.jailed && game.scene.kind !== 'vote') return no('jailed');
      done = PRESSES[game.scene.kind](game, member, action, value);
      if (!done) return no('ignored');
    }
    member.missed = 0;
    hurry(game);
    return { ...advance(guildId, crew, false), whisper: done.whisper };
  }

  /** Which part of the job this is, for the card. Going back for somebody is not a part of its own. */
  const partOf = (game) => game.parts - new Set(game.plan.filter((kind) => kind !== 'rescue')).size;

  /** What only this person may see: their job, their piece of the lock, and the offer if they are the one who got it. */
  function secret(guildId, heistId, userId) {
    const crew = playing(guildId, heistId);
    if (!crew) return no('over');
    const { game } = crew;
    const { scene } = game;
    const member = game.members.find((one) => one.userId === userId);
    if (!member) return no('outsider');
    const pieces = scene.pieces?.[userId] || null;
    if (pieces && !scene.read.includes(userId)) {
      scene.read.push(userId);
      store.set(crewKey(guildId), crew);
    }
    return { ok: true, member, scene, pieces, bounty: Math.round(RULES.moleBounty * game.pay), step: game.step, canMove: canMove(game, member), withMole: game.withMole, offer: member.mole === 'asked' && game.plan.includes('escape'), canTip: member.mole === 'yes' && !member.tipped && game.plan.includes('escape') };
  }

  /** The mole's side of it: taking the offer, turning it down, and the one tip to the bank. */
  function betray(guildId, heistId, userId, action) {
    const crew = playing(guildId, heistId);
    if (!crew) return no('over');
    const { game } = crew;
    const member = game.members.find((one) => one.userId === userId);
    if (!member?.mole) return no('ignored');
    if (action === 'tip') {
      if (member.mole !== 'yes' || member.tipped || !game.plan.includes('escape')) return no('ignored');
      member.tipped = true;
      note(game, 'tipped');
      raise(game, RULES.noise.tip);
      return advance(guildId, crew, false);
    }
    if (member.mole !== 'asked' || !['yes', 'no'].includes(action) || !game.plan.includes('escape')) return no('ignored');
    member.mole = action;
    store.set(crewKey(guildId), crew);
    return { ok: true, crew, done: false };
  }

  return {
    open, join, cancel, begin, press, tick, secret, betray, wakeAt, waitingFor, canMove, partOf, bagOf, getCrew, refundOpenHeists, peek, company, clearPlayerCooldown, clearGuildCooldown,
  };
}

module.exports = { createHeist, RULES, JOBS, ...createHeist() };
