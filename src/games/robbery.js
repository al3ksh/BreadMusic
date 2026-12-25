// @ts-check
// Robbing each other's BREAD. Everybody who uses Bread is fair game until they ask for peace with `/rob peace`,
// and a robber who gets caught pays as much as they were reaching for, into debt if need be.
const { FileStore } = require('../state/fileStore');
const { secureRandom } = require('../utils/secureRandom');
const defaultEconomy = require('./economy');
const defaultBank = require('./bank');
const { getAlley } = require('./alley');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const RULES = {
  victimMin: 200,
  oddsMin: 0.3,
  oddsMax: 0.65,
  takeMin: 0.1,
  takeMax: 0.25,
  takeCap: 500,
  fineMin: 100,
  cooldown: 2 * HOUR,
  victimShield: 6 * HOUR,
  seenFor: 3 * DAY,
  knownFor: 30 * DAY,
  seenEvery: HOUR,
  pairLimit: 2,
  pairWindow: 7 * DAY,
  peaceWait: DAY,
  returnWait: DAY,
  lockPrice: 300,
};

const LINES = {
  success: [
    '{robber} borrowed {amount} BREAD from {victim}. Borrowed is a strong word.',
    '{victim} looked away to change the song. {robber} left with {amount} BREAD.',
    '{robber} wore a paper bag as a disguise and it worked. {amount} BREAD gone from {victim}.',
    '{robber} said "look, a duck" and {victim} looked. {amount} BREAD lighter.',
    '{victim} kept {amount} BREAD in a very obvious tin. {robber} is good with tins.',
    '{robber} came in through the bakery window and left with {amount} of {victim}\'s BREAD.',
    'A quiet afternoon, until {robber} walked off with {amount} BREAD that used to be {victim}\'s.',
    '{robber} asked {victim} to hold this and took {amount} BREAD while both hands were busy.',
    '{victim} counted their BREAD twice. {robber} waited politely, then took {amount}.',
    '{robber} tiptoed past a sleeping toaster and lifted {amount} BREAD from {victim}.',
    '{victim} trusted a fake inspection badge. {robber} inspected {amount} BREAD all the way home.',
    '{robber} swapped {amount} of {victim}\'s BREAD for a drawing of bread. It is not a good drawing.',
    'Somewhere a floorboard creaked. {victim} blamed the cat. {robber} took {amount} BREAD.',
    '{robber} hid in a flour sack for an hour. Worth it: {amount} BREAD from {victim}.',
    '{victim} fell asleep during the outro. {robber} helped themselves to {amount} BREAD.',
    '{robber} had a plan, a second plan and {amount} of {victim}\'s BREAD. Only needed the first.',
    '{robber} sold {victim} a map to the crust treasure for {amount} BREAD. There is no map.',
    '{victim} left the back door open for the breeze. {robber} and {amount} BREAD went out with it.',
    '{robber} whistled innocently with {amount} BREAD of {victim}\'s under one hat.',
    '{robber} took {amount} BREAD and left {victim} a thank you note, which is somehow worse.',
    '{victim} will find a few crumbs where {amount} BREAD used to be. {robber} says nothing.',
  ],
  fail: [
    '{robber} tripped over {victim}\'s doormat and paid {amount} BREAD to make it stop being awkward.',
    '{victim} was standing right there. {robber} paid {amount} BREAD and called it a visit.',
    '{robber} sneezed inside the flour cupboard. That cost {amount} BREAD, payable to {victim}.',
    'The goose got {robber}. {victim} got {amount} BREAD. The goose got respect.',
    '{robber} forgot which house it was and knocked. {victim} charged {amount} BREAD for the trouble.',
    '{robber} got stuck in the window. {victim} took {amount} BREAD and then helped.',
    '{victim} recognised the hat. {robber} handed over {amount} BREAD and burned the hat.',
    '{robber} stopped to admire the furniture. {victim} came home and collected {amount} BREAD.',
    '{robber} stole a very convincing wax loaf and paid {victim} {amount} BREAD for it.',
    'Squeaky shoes. {robber} owes {victim} {amount} BREAD and should buy slippers.',
    '{robber} left a calling card with their real name. {victim} invoiced {amount} BREAD.',
    '{victim}\'s grandmother was on guard. {robber} paid {amount} BREAD and ate some soup.',
    '{robber} climbed the wrong drainpipe twice, then paid {victim} {amount} BREAD to call a ladder.',
    '{robber} whispered "stealth" out loud. {victim} heard. {amount} BREAD changed hands.',
    '{robber} opened the bread box and a music box played. {victim} fined them {amount} BREAD.',
    'The cat sat on {robber} until {victim} got home. Release fee: {amount} BREAD.',
    '{robber} brought a sack with a hole in it. {victim} ends up {amount} BREAD richer.',
    '{robber} tried to look like a coat rack. {victim} hung up a coat, then charged {amount} BREAD.',
    '{robber} set off the toaster alarm and settled with {victim} for {amount} BREAD.',
    '{robber} apologised halfway through the burglary. {victim} accepted {amount} BREAD.',
    '{victim} offered {robber} tea, and the bill for it was {amount} BREAD.',
  ],
  lock: [
    '{victim} had a padlock. {robber} has sore fingers. The padlock is now scrap.',
    '{robber} met {victim}\'s padlock, lost politely and broke it on the way out.',
    'Click. {victim}\'s padlock held, then gave up its life. Nothing taken.',
    '{robber} spent the whole visit on one padlock. {victim} keeps everything, minus a lock.',
    'The padlock did its one job for {victim} and retired. {robber} goes home empty handed.',
    '{robber} expected a latch and found a padlock. It broke, but not soon enough.',
    'A small brass hero saved {victim}\'s BREAD from {robber}. It did not survive.',
  ],
};

/**
 * @param {{ store?: any, economy?: any, bank?: any, now?: () => number, random?: () => number, alley?: any }} [options]
 */
function createRobbery({
  store = new FileStore('robbery.json', {}),
  economy = defaultEconomy,
  bank = defaultBank,
  now = Date.now,
  random = secureRandom,
  alley,
} = {}) {
  const read = (userId) => store.get(userId) || {};
  const change = (userId, patch) => store.set(userId, { ...read(userId), ...patch });
  const membership = (userId, guildId) => read(userId).guilds?.[guildId];
  const takesPart = (userId, guildId) => membership(userId, guildId)?.joined !== false;
  const setMembership = (userId, guildId, value) =>
    change(userId, { guilds: { ...read(userId).guilds, [guildId]: value } });

  /** The bot calls this when somebody uses a command, plays or listens. Once an hour is precise enough. */
  function seen(userId) {
    if (now() - (read(userId).seenAt ?? -Infinity) >= RULES.seenEvery) change(userId, { seenAt: now() });
  }
  const seenWithin = (userId, time) => now() - (read(userId).seenAt ?? -Infinity) < time;
  const wasSeen = (userId) => seenWithin(userId, RULES.seenFor);

  /** Whether jokes about somebody are fine here: they use Bread and did not ask for peace. */
  const isFairGame = (userId, guildId) => takesPart(userId, guildId) && seenWithin(userId, RULES.knownFor);

  /** Out of the game on this server, or back into it. A robber cannot hide the same day. */
  function togglePeace(guildId, userId) {
    if (takesPart(userId, guildId)) {
      const until = (read(userId).robbedSomebodyAt ?? -Infinity) + RULES.peaceWait;
      if (now() < until) return { ok: false, reason: 'just-robbed', until };
      setMembership(userId, guildId, { joined: false, leftAt: now() });
      return { ok: true, peace: true };
    }
    const until = (membership(userId, guildId)?.leftAt ?? -Infinity) + RULES.returnWait;
    if (now() < until) return { ok: false, reason: 'return', until };
    setMembership(userId, guildId, { joined: true });
    return { ok: true, peace: false };
  }

  // Somebody in debt is as poor as it gets.
  const wealth = (userId) => Math.max(0, economy.getBalance(userId) + bank.getSaved(userId));
  /** How much deeper somebody can still fall. */
  const credit = (userId) => economy.getBalance(userId) + economy.DEBT_LIMIT;

  /** 30% to 65%: the richer the robber is next to the victim, the worse. */
  function oddsFor(robberId, victimId) {
    const robber = wealth(robberId);
    const victim = wealth(victimId);
    const share = robber + victim > 0 ? victim / (robber + victim) : 0;
    return Math.round((RULES.oddsMin + (RULES.oddsMax - RULES.oddsMin) * share) * 100) / 100;
  }

  /** What a hand reaches in the victim's pocket: 10% of it at `roll` 0, 25% at 1. */
  const reach = (victimId, roll) => Math.min(RULES.takeCap,
    Math.floor(economy.getBalance(victimId) * (RULES.takeMin + roll * (RULES.takeMax - RULES.takeMin))));

  const recentHits = (robberId, victimId) =>
    (read(robberId).hits?.[victimId] || []).filter((at) => now() - at < RULES.pairWindow);

  /** Whether the attempt may happen now, without changing anything. */
  function check(guildId, robberId, victimId) {
    const no = (reason, until) => ({ ok: false, reason, until });
    if (robberId === victimId) return no('self');
    if (!takesPart(robberId, guildId)) return no('in-peace');
    if (!takesPart(victimId, guildId)) return no('victim-out');
    const readyAt = (read(robberId).triedAt ?? -Infinity) + RULES.cooldown;
    if (now() < readyAt) return no('cooldown', readyAt);
    const safeUntil = (read(victimId).robbedAt ?? -Infinity) + RULES.victimShield;
    if (now() < safeUntil) return no('shielded', safeUntil);
    const hits = recentHits(robberId, victimId);
    if (hits.length >= RULES.pairLimit) return no('pair', hits[0] + RULES.pairWindow);
    if (!wasSeen(victimId)) return no('away');
    if (economy.getBalance(victimId) < RULES.victimMin) return no('poor-victim');
    // As deep in debt as it goes, getting caught would cost nothing.
    if (credit(robberId) < RULES.fineMin) return no('broke');
    const win = reach(victimId, 1);
    const risk = Math.min(credit(robberId), Math.max(RULES.fineMin, win));
    return { ok: true, odds: oddsFor(robberId, victimId), win, risk };
  }

  const pick = (kind, values) => {
    const list = LINES[kind];
    const line = list[Math.min(list.length - 1, Math.floor(random() * list.length))];
    return line.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
  };

  function succeed(robberId, victimId) {
    const locked = Boolean(read(victimId).padlock);
    let cut = false;
    if (locked) {
      change(victimId, { padlock: false });
      cut = (alley || getAlley()).use(robberId, 'cutters');
      if (!cut) return { outcome: 'lock', amount: 0 };
    }
    const amount = reach(victimId, random());
    economy.removeBalance(victimId, amount);
    economy.addBalance(robberId, amount);
    change(victimId, { robbedAt: now() });
    change(robberId, { robbedSomebodyAt: now() });
    return { outcome: 'success', amount, cut };
  }

  /**
   * Caught: the robber pays what they were reaching for, and what they do not have becomes a debt. The victim
   * only gets BREAD that was really there, or a penniless second account could be robbing its owner rich.
   */
  function fail(robberId, victimId) {
    const inHand = Math.max(0, economy.getBalance(robberId));
    const amount = economy.charge(robberId, Math.max(RULES.fineMin, reach(victimId, random())));
    const received = Math.min(amount, inHand);
    if (received) economy.addBalance(victimId, received);
    return { outcome: 'fail', amount, received };
  }

  function rob(guildId, robberId, victimId) {
    const allowed = check(guildId, robberId, victimId);
    if (!allowed.ok) return allowed;
    seen(robberId);
    // Every attempt counts towards the pair limit: a failed one moves money too.
    const hits = read(robberId).hits || {};
    change(robberId, { triedAt: now(), hits: { ...hits, [victimId]: [...recentHits(robberId, victimId), now()] } });
    const result = random() < allowed.odds ? succeed(robberId, victimId) : fail(robberId, victimId);
    const values = { robber: `<@${robberId}>`, victim: `<@${victimId}>`, amount: result.amount };
    const line = pick(result.outcome, values);
    const cutting = result.cut ? `${values.victim} had a padlock. ${values.robber} had bolt cutters. ` : '';
    const debt = result.outcome === 'fail' ? Math.max(0, 0 - economy.getBalance(robberId)) : 0;
    const paid = debt ? (result.received ? ` Only ${result.received} of it was there to hand over.` : ' None of it was there to hand over.') : '';
    const owing = debt ? `${paid} That leaves ${values.robber} ${debt} BREAD in debt.` : '';
    return { ...allowed, ...result, debt, line: `${cutting}${line}${owing}` };
  }

  /** The robber's own waits, the limit per victim included. A victim's shield is not theirs to lose. */
  function clearCooldown(userId) {
    if (read(userId).triedAt) change(userId, { triedAt: undefined, hits: {} });
  }

  function buyLock(guildId, userId) {
    if (!takesPart(userId, guildId)) return { ok: false, reason: 'in-peace' };
    if (read(userId).padlock) return { ok: false, reason: 'has-lock' };
    if (!economy.hasBalance(userId, RULES.lockPrice)) return { ok: false, reason: 'short' };
    economy.removeBalance(userId, RULES.lockPrice);
    change(userId, { padlock: true });
    return { ok: true };
  }

  return { seen, wasSeen, takesPart, isFairGame, togglePeace, oddsFor, check, rob, buyLock, clearCooldown };
}

module.exports = { createRobbery, RULES, LINES, ...createRobbery() };
