// @ts-check
// A crew against the bank of Bread itself and a few other places. No player loses to another.
const { FileStore } = require('../state/fileStore');
const defaultEconomy = require('./economy');

const HOUR = 60 * 60 * 1000;

const RULES = {
  stake: 100,
  minCrew: 2,
  maxCrew: 8,
  joinWindow: 60_000,
  guildCooldown: 3 * HOUR,
  playerCooldown: 6 * HOUR,
  // Average BREAD gained per player, for a crew of two and of eight.
  gainSmall: 55,
  gainFull: 95,
  // Each extra person lowers everybody's chance of being caught.
  crewCover: 0.02,
};

const TARGETS = [
  {
    name: 'The Bread Bank vault',
    risk: 0.35,
    intro: ['The vault is older than the bot and smells of rye.', 'Blueprints on the table. Somebody drew a croissant on them.'],
    middle: ['The lasers turn out to be breadsticks. Sharp ones.', 'The guard is doing a crossword. Seven letters, a type of flour.'],
    ending: ['The vault door swings open with a polite ding.', 'The last dial clicks and the loaves are right there.'],
    caught: ['{name} leaned on the alarm to rest.', '{name} asked the guard for help with the dial.', '{name} stopped to count the money inside the vault.'],
  },
  {
    name: 'Crumbly & Sons, the rival bakery',
    risk: 0.28,
    intro: ['Crumbly & Sons close at six. The Sons are another matter.', 'The target: a rival bakery and its suspiciously full till.'],
    middle: ['The night baker is humming. The crew hums along to blend in.', 'A tray of fresh buns blocks the hallway and tests everybody.'],
    ending: ['The till opens. Crumbly never changed the code from 1234.', 'Out through the delivery hatch with the takings.'],
    caught: ['{name} stayed behind to eat a cinnamon bun.', '{name} was handed an apron and is now on the night shift.', '{name} left a review on the way through.'],
  },
  {
    name: 'The old flour mill',
    risk: 0.2,
    intro: ['An old mill, one sleepy miller, a strongbox under the stairs.', 'Easy job, they said. The mill creaks in agreement.'],
    middle: ['Flour everywhere. Everyone is now a ghost.', 'The miller turns over in bed and mumbles about wholemeal.'],
    ending: ['The strongbox is exactly where the rumour said.', 'The crew floats out in a white cloud, strongbox in tow.'],
    caught: ['{name} sneezed like a cannon.', '{name} got a sleeve caught in the millstone and had to wait for the miller.', '{name} left perfect floury footprints all the way home.'],
  },
  {
    name: 'The night butter train',
    risk: 0.42,
    intro: ['The butter train passes at midnight and slows down on the hill.', 'Forty crates of butter and one payroll car. The crew wants the car.'],
    middle: ['Running along a train roof is harder than the films said.', 'The conductor checks tickets. Nobody has one.'],
    ending: ['The payroll car is uncoupled and rolls quietly into the dark.', 'The crew jumps into a haystack with the bags.'],
    caught: ['{name} slipped on a warm crate and slid to the conductor.', '{name} got off at the next station by mistake.', '{name} bought a ticket with a very recognisable face.'],
  },
  {
    name: 'The Sourdough Museum',
    risk: 0.5,
    intro: ['The museum holds a starter from 1849 and a donation box from last week.', 'Velvet ropes, motion sensors and a jar older than your grandparents.'],
    middle: ['The curator is giving a midnight tour to nobody. It is going long.', 'Every sensor blinks. The starter bubbles, disapprovingly.'],
    ending: ['The golden loaf leaves its plinth and a bag of flour takes its place.', 'Donation box and golden loaf, both out of the skylight.'],
    caught: ['{name} read every plaque.', '{name} fed the ancient starter and was still explaining why at sunrise.', '{name} posed as a statue next to the wrong exhibit.'],
  },
  {
    name: 'The mayor\'s pantry',
    risk: 0.45,
    intro: ['The mayor hoards jam money behind the jam. Everybody knows.', 'A garden party upstairs, a locked pantry downstairs.'],
    middle: ['The crew passes as caterers until someone asks for a canapé.', 'The mayor\'s dog wants to be part of the plan.'],
    ending: ['Behind the third jar of apricot, the money.', 'The crew leaves by the hedge, clinking softly.'],
    caught: ['{name} was asked to give a toast and could not say no.', '{name} opened the wrong jar and stuck to the shelf.', '{name} was followed home by the dog, and the dog by the police.'],
  },
];

const QUIET_MIDDLE = 'So far, everyone is still here.';

/** What a survivor gains on average, chosen so that the crew as a whole averages the listed gain. */
function oddsFor(target, size) {
  const caughtChance = target.risk - RULES.crewCover * (size - RULES.minCrew);
  const crewShare = (size - RULES.minCrew) / (RULES.maxCrew - RULES.minCrew);
  const gain = RULES.gainSmall + (RULES.gainFull - RULES.gainSmall) * crewShare;
  const share = (gain + RULES.stake * caughtChance) / (1 - caughtChance);
  return { caughtChance, gain, share };
}

/**
 * @param {{ store?: any, economy?: any, now?: () => number, random?: () => number }} [options]
 */
function createHeist({
  store = new FileStore('heist.json', {}),
  economy = defaultEconomy,
  now = Date.now,
  random = Math.random,
} = {}) {
  const crewKey = (guildId) => `crew:${guildId}`;
  const getCrew = (guildId) => store.get(crewKey(guildId)) || null;
  const lastAt = (key) => store.get(key)?.lastAt ?? -Infinity;
  const no = (reason, until) => ({ ok: false, reason, until });
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

  const inACrew = (userId) => store.entries().some(
    ([key, value]) => key.startsWith('crew:') && value?.members?.some((member) => member.userId === userId),
  );

  function refuseMember(userId) {
    const readyAt = lastAt(`player:${userId}`) + RULES.playerCooldown;
    if (now() < readyAt) return no('player-cooldown', readyAt);
    if (inACrew(userId)) return no('busy');
    if (!economy.hasBalance(userId, RULES.stake)) return no('short');
    return null;
  }

  const clearPlayerCooldown = (userId) => { store.delete(`player:${userId}`); };
  const clearGuildCooldown = (guildId) => { store.delete(`guild:${guildId}`); };

  function refund(guildId) {
    const crew = getCrew(guildId);
    if (!crew) return 0;
    store.delete(crewKey(guildId));
    for (const member of crew.members || []) economy.addBalance(member.userId, RULES.stake);
    return crew.members?.length || 0;
  }

  function open(guildId, userId, name) {
    const current = getCrew(guildId);
    // A crew that outlived its window lost its timer; give the money back and start over.
    if (current && now() > current.closesAt + RULES.joinWindow) refund(guildId);
    else if (current) return no('running');
    const readyAt = lastAt(`guild:${guildId}`) + RULES.guildCooldown;
    if (now() < readyAt) return no('guild-cooldown', readyAt);
    const refused = refuseMember(userId);
    if (refused) return refused;
    economy.removeBalance(userId, RULES.stake);
    const crew = {
      id: `${now().toString(36)}${Math.floor(random() * 1e6).toString(36)}`,
      closesAt: now() + RULES.joinWindow,
      members: [{ userId, name }],
    };
    store.set(crewKey(guildId), crew);
    return { ok: true, crew };
  }

  function join(guildId, heistId, userId, name) {
    const crew = getCrew(guildId);
    if (!crew || crew.id !== heistId || now() >= crew.closesAt) return no('closed');
    if (crew.members.some((member) => member.userId === userId)) return no('in');
    if (crew.members.length >= RULES.maxCrew) return no('full');
    const refused = refuseMember(userId);
    if (refused) return refused;
    economy.removeBalance(userId, RULES.stake);
    const next = { ...crew, members: [...crew.members, { userId, name }] };
    store.set(crewKey(guildId), next);
    return { ok: true, crew: next };
  }

  function cancel(guildId, heistId) {
    if (getCrew(guildId)?.id !== heistId) return 0;
    return refund(guildId);
  }

  const names = (list) => list.map((member) => `**${member.name}**`).join(', ');

  function tell(target, results, share) {
    const caughtAt = (step) => results
      .filter((member) => member.step === step)
      .map((member) => pick(target.caught).replace('{name}', () => `**${member.name}**`));
    const caught = results.filter((member) => member.step);
    const free = results.filter((member) => !member.step);
    const middle = caughtAt(2);
    const ending = free.length
      ? [pick(target.ending), ...caughtAt(3), `Got away: ${names(free)}. **${share}** BREAD each, stake back.`]
      : [...caughtAt(3), 'Nobody made it out. The loot stays where it was.'];
    if (caught.length) ending.push(`Caught: ${names(caught)}. ${RULES.stake} BREAD each, gone.`);
    return [
      [`Target: **${target.name}**`, pick(target.intro), `Crew: ${names(results)}`].join('\n'),
      [pick(target.middle), ...(middle.length ? middle : [QUIET_MIDDLE])].join('\n'),
      ending.join('\n'),
    ];
  }

  /** Closes the crew and settles every stake before a word of the story is told. */
  function resolve(guildId, heistId) {
    const crew = getCrew(guildId);
    if (!crew || crew.id !== heistId) return no('closed');
    if (crew.members.length < RULES.minCrew) {
      refund(guildId);
      return no('too-few');
    }
    const target = pick(TARGETS);
    const odds = oddsFor(target, crew.members.length);
    const share = Math.round(odds.share * (0.8 + random() * 0.4));
    const results = crew.members.map((member) => {
      const step = random() < odds.caughtChance ? (random() < 0.5 ? 2 : 3) : 0;
      return { ...member, step, payout: step ? 0 : RULES.stake + share };
    });

    store.delete(crewKey(guildId));
    store.set(`guild:${guildId}`, { lastAt: now() });
    for (const member of results) {
      store.set(`player:${member.userId}`, { lastAt: now() });
      if (member.payout) economy.addBalance(member.userId, member.payout);
    }
    return { ok: true, target: target.name, results, share, steps: tell(target, results, share) };
  }

  /** Returns the stakes of crews that were still gathering when the last process ended. */
  function refundOpenHeists() {
    let refunded = 0;
    for (const [key] of store.entries()) {
      if (key.startsWith('crew:')) refunded += refund(key.slice('crew:'.length));
    }
    return refunded;
  }

  return { open, join, cancel, resolve, getCrew, refundOpenHeists, clearPlayerCooldown, clearGuildCooldown };
}

module.exports = { createHeist, oddsFor, RULES, TARGETS, ...createHeist() };
