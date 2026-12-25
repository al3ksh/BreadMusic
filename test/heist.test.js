const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-heist-'));
process.chdir(tempDir);
const economy = require('../src/games/economy');
const { createHeist, RULES, JOBS } = require('../src/games/heist');
const {
  EVENTS, TARGETS, VAULTS, ADVERTS, WEATHER, ELSEWHERE, PRICES, FOOTERS, tell, frontPage,
} = require('../src/games/heistStories');
const { buildHeistPaperSvg, renderHeistPaper } = require('../src/games/heistPaperRenderer');
const { createHeistCommands } = require('../src/commands/domains/heist');
const { closeDatabases, flushPendingSaves } = require('../src/state/sqliteStore');
const { buttonsOf, partsOf, sceneOf, textOf } = require('./helpers/cards');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

let next = 0;
const rich = (amount = 1000) => {
  next += 1;
  economy.addBalance(`h${next}`, amount);
  return `h${next}`;
};

function seeded(seed) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

function world({ random = seeded(5), pets = {} } = {}) {
  const clock = { at: Date.parse('2026-06-10T12:00:00Z') };
  next += 1;
  const guild = `g${next}`;
  const heist = createHeist({ now: () => clock.at, random, petsOf: (id) => pets[id] || [] });
  /** A crew of this size, ready to go. */
  const gather = (size, roles = []) => {
    const ids = Array.from({ length: size }, () => rich());
    const { crew } = heist.open(guild, ids[0], 'n0');
    if (roles[0]) heist.join(guild, crew.id, ids[0], 'n0', roles[0]);
    ids.slice(1).forEach((id, i) => assert.equal(heist.join(guild, crew.id, id, `n${i + 1}`, roles[i + 1] || 'driver').ok, true));
    return { ids, id: crew.id };
  };
  const game = () => heist.getCrew(guild)?.game;
  const press = (id, userId, action, value) => heist.press(guild, id, userId, game().step, action, value);
  /** Lets the time run out on this scene. */
  const wait = (id) => {
    const { step } = game();
    let result;
    do {
      clock.at = heist.wakeAt(game());
      result = heist.tick(guild, id, step);
    } while (result.ok && !result.done && result.crew.game.step === step);
    return result;
  };
  /** Starts heists until the wanted scene comes up, and lets the ones before it pass. */
  const reach = (kind, size = 3, roles = [], options = {}) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const crew = gather(size, roles);
      heist.begin(guild, crew.id, options);
      while (game() && game().scene.kind !== kind) wait(crew.id);
      if (game()) return crew;
      heist.clearGuildCooldown(guild);
    }
    throw new Error(`no ${kind}`);
  };
  return { clock, guild, heist, gather, game, press, wait, reach };
}

test('joining costs 100 once, picks a job, and a lonely host gets it back', () => {
  const { guild, heist } = world();
  const host = rich();
  const { crew } = heist.open(guild, host, 'Host');
  assert.equal(economy.getBalance(host), 900);
  assert.equal(heist.join(guild, crew.id, host, 'Host', 'talker').crew.members[0].role, 'talker');
  assert.equal(heist.join(guild, crew.id, host, 'Host', 'talker').reason, 'in');
  assert.equal(heist.join(guild, crew.id, host, 'Host', 'king').reason, 'in');
  assert.equal(economy.getBalance(host), 900);
  assert.equal(heist.open(guild, rich(), 'x').reason, 'running');
  assert.equal(heist.join(guild, crew.id, rich(99), 'x', 'driver').reason, 'short');
  assert.equal(heist.begin(guild, crew.id, { by: 'somebody' }).reason, 'not-host');
  assert.equal(heist.begin(guild, crew.id, { by: host }).reason, 'alone');
  assert.equal(heist.begin(guild, crew.id).reason, 'too-few');
  assert.equal(economy.getBalance(host), 1000);
  assert.equal(heist.begin(guild, crew.id).reason, 'closed');
  assert.equal(heist.open(guild, host, 'Host').ok, true, 'no cooldown for a called off job');
});

test('a bigger job takes a bigger stake from everybody, and gives the same one back', () => {
  const { guild, heist } = world();
  const { stake } = JOBS.big;
  const [host, friend] = [rich(stake + 500), rich(stake)];
  assert.deepEqual(heist.open(guild, rich(stake - 1), 'x', 'big'), { ok: false, reason: 'short', until: undefined, stake });
  assert.equal(heist.open(guild, host, 'Host', 'enormous').ok, false);
  const { crew } = heist.open(guild, host, 'Host', 'big');
  assert.equal(heist.join(guild, crew.id, rich(100), 'x', 'driver').stake, stake, 'whoever joins hears the price of this one');
  assert.equal(heist.join(guild, crew.id, friend, 'Friend', 'driver').ok, true);
  assert.deepEqual([host, friend].map(economy.getBalance), [500, 0]);
  heist.begin(guild, crew.id);
  assert.equal(heist.getCrew(guild).game.target.job, 'big');
  heist.cancel(guild, crew.id);
  assert.deepEqual([host, friend].map(economy.getBalance), [stake + 500, stake]);
});

test('a crew from before the jobs had sizes gets its 100 back', () => {
  const { guild, heist } = world();
  const host = rich();
  const { crew } = heist.open(guild, host, 'Host');
  delete crew.job;
  heist.cancel(guild, crew.id);
  assert.equal(economy.getBalance(host), 1000);
});

test('every size has places to rob, and what is inside is only known at the vault', () => {
  for (const job of Object.keys(JOBS)) assert.ok(TARGETS.filter((target) => target.job === job).length >= 3, job);
  assert.ok(TARGETS.every(({ job }) => JOBS[job]));
  const found = new Set();
  for (let seed = 1; seed < 60; seed += 1) {
    const { heist, guild, reach, game } = world({ random: seeded(seed * 7919) });
    reach('greed');
    const vault = VAULTS.find(({ worth }) => worth === game().worth);
    found.add(vault.worth);
    const told = game().events.filter(({ what }) => what === 'vault');
    assert.equal(told.length, 1);
    assert.ok(vault.texts.includes(tell(told[0])));
    assert.ok(heist.bagOf(game()) > 0);
    heist.cancel(guild, heist.getCrew(guild).id);
  }
  assert.ok(found.size >= 3, [...found].join());
});

test('whoever is caught owes the lawyer, also with empty pockets, and nobody else does', () => {
  let caught = 0;
  for (let seed = 1; seed < 30; seed += 1) {
    const { guild, heist, wait } = world({ random: seeded(seed * 104729) });
    const ids = [rich(JOBS.big.stake), rich(JOBS.big.stake)];
    const { crew } = heist.open(guild, ids[0], 'A', 'big');
    heist.join(guild, crew.id, ids[1], 'B', 'driver');
    heist.begin(guild, crew.id);
    let result;
    while (!result?.done) result = wait(crew.id);
    for (const { userId, payout, bill, jailed } of result.crew.game.members) {
      assert.equal(bill, jailed ? JOBS.big.stake * RULES.lawyer : 0);
      assert.equal(economy.getBalance(userId), payout - bill);
      if (jailed) caught += 1;
    }
  }
  assert.ok(caught > 5, `${caught}`);
});

test('one crew per person, eight at most, and nobody joins late', () => {
  const { clock, guild, heist, gather } = world();
  const { ids, id } = gather(8);
  assert.equal(heist.join(guild, id, rich(), 'n8', 'driver').reason, 'full');
  assert.equal(heist.open('another-server', ids[0], 'A').reason, 'busy');
  assert.equal(heist.join('another', id, ids[0], 'n0', 'driver').reason, 'closed');
  heist.cancel(guild, id);
  for (const user of ids) assert.equal(economy.getBalance(user), 1000);
  const { crew } = heist.open(guild, ids[0], 'A');
  clock.at = crew.closesAt;
  assert.equal(heist.join(guild, crew.id, ids[1], 'B', 'driver').reason, 'closed');
});

test('a crew that does nothing at all still gets through it, is paid once, and then lies low', () => {
  const { clock, guild, heist, gather, game, wait } = world();
  const { ids, id } = gather(4);
  heist.begin(guild, id);
  assert.equal(heist.begin(guild, id).reason, 'closed');
  const before = clock.at;
  let result;
  for (let turn = 0; turn < 12 && !result?.done; turn += 1) result = wait(id);
  assert.equal(result.done, true);
  // Discord takes edits for fifteen minutes after the command, and gathering the crew is part of that.
  assert.ok(clock.at - before + RULES.joinWindow < 11 * 60_000);
  assert.equal(game(), undefined);
  for (const { userId, payout, bill } of result.crew.game.members) assert.equal(economy.getBalance(userId), 900 + payout - bill);
  assert.equal(heist.tick(guild, id, result.crew.game.step).ok, false);
  assert.equal(heist.press(guild, id, ids[0], 1, 'move').reason, 'over');
  assert.equal(heist.open(guild, rich(), 'x').reason, 'guild-cooldown');
  assert.equal(heist.open('another', ids[0], 'A').reason, 'player-cooldown');
  clock.at += RULES.playerCooldown;
  assert.equal(heist.open(guild, ids[0], 'A').ok, true);
});

test('a restart gives stakes back once, also in the middle of a heist', () => {
  const { guild, heist, gather } = world();
  const { ids, id } = gather(3);
  heist.begin(guild, id);
  // What a new process would find: the database written out, then read again.
  flushPendingSaves();
  const restarted = createHeist();
  assert.equal(restarted.refundOpenHeists(), 3);
  assert.equal(restarted.refundOpenHeists(), 0);
  for (const user of ids) assert.equal(economy.getBalance(user), 1000);
  assert.equal(restarted.open(guild, ids[0], 'A').ok, true);
});

test('the guard takes one person, and a goose does not let that happen', () => {
  for (const pet of [[], ['goose']]) {
    const w = world();
    const all = {};
    const heist = createHeist({ now: () => w.clock.at, random: seeded(3), petsOf: () => pet });
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const ids = [rich(), rich(), rich()];
      const { crew } = heist.open(w.guild, ids[0], 'a');
      ids.slice(1).forEach((id) => heist.join(w.guild, crew.id, id, 'b', 'driver'));
      const { game } = heist.begin(w.guild, crew.id).crew;
      if (game.scene.kind === 'hide') {
        let last;
        for (const id of ids) last = heist.press(w.guild, crew.id, id, 1, 'hide', game.scene.checks);
        all.game = last.crew.game;
        break;
      }
      heist.cancel(w.guild, crew.id);
    }
    assert.equal(all.game.members.filter(({ jailed }) => jailed).length, pet.length ? 0 : 1);
    assert.equal(all.game.last[0].what, pet.length ? 'gooseSaved' : 'found');
    assert.equal(all.game.step, 2, 'everybody chose, so nobody waits for the clock');
  }
});

/** Starts heists where everybody has this with them until the scene comes up. */
const withPets = (kind, petsOf, size = 3) => {
  const w = world();
  const heist = createHeist({ now: () => w.clock.at, random: seeded(3), petsOf });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ids = Array.from({ length: size }, () => rich());
    const { crew } = heist.open(w.guild, ids[0], 'n0');
    ids.slice(1).forEach((id, i) => heist.join(w.guild, crew.id, id, `n${i + 1}`, 'driver'));
    const game = () => heist.getCrew(w.guild)?.game;
    heist.begin(w.guild, crew.id);
    while (game() && game().scene.kind !== kind) {
      w.clock.at = heist.wakeAt(game());
      heist.tick(w.guild, crew.id, game().step);
    }
    if (game()) return { heist, ids, id: crew.id, game, press: (user, action, value) => heist.press(w.guild, crew.id, user, game().step, action, value) };
    heist.clearGuildCooldown(w.guild);
  }
  throw new Error(`${kind} never came up`);
};

test('a robe fools the guard, who then takes nobody', () => {
  const { ids, game, press } = withPets('hide', () => ['robe']);
  const { alarm } = game();
  const { checks } = game().scene;
  ids.forEach((id) => press(id, 'hide', checks));
  assert.equal(game().members.some(({ jailed }) => jailed), false);
  assert.equal(game().last[0].what, 'statue');
  assert.equal(game().alarm, alarm);
});

test('a duck gets its owner out once, and keeps a third of the loot', () => {
  const { ids, game, press } = withPets('hide', () => ['duck']);
  const { checks } = game().scene;
  ids.forEach((id) => press(id, 'hide', checks));
  assert.equal(game().last[0].what, 'duckBail');
  const owing = game().members.filter(({ owesDuck }) => owesDuck);
  assert.equal(owing.length, 1);
  assert.deepEqual([owing[0].jailed, owing[0].pets], [false, []]);
});

test('a lanyard opens the front door, however many there are, and the first card says so', () => {
  const w = world();
  const start = (pets) => {
    const heist = createHeist({ now: () => w.clock.at, random: () => 0.4, petsOf: () => pets });
    const { crew } = heist.open(w.guild, rich(), 'a');
    heist.join(w.guild, crew.id, rich(), 'b', 'driver');
    const { game } = heist.begin(w.guild, crew.id).crew;
    heist.cancel(w.guild, crew.id);
    return game;
  };
  const [plain, badge] = [start([]), start(['lanyard'])];
  assert.equal(badge.alarm, Math.max(0, plain.alarm - RULES.calm.badge));
  assert.deepEqual(badge.last.map(({ what }) => what), ['badge']);
});

test('the mayor opens one way out, but never all of them', () => {
  const plain = withPets('escape', () => []).game();
  const { blocked } = withPets('escape', () => ['mayor']).game().scene;
  assert.equal(plain.scene.blocked.length - blocked.length, 1);
  assert.ok(blocked.length >= 1);
});

test('all together: the first press starts a short count, and the missing ones are loud', () => {
  const { clock, reach, game, press, wait } = world();
  const { ids, id } = reach('together', 3);
  const { alarm } = game();
  press(id, ids[0], 'go');
  assert.ok(game().scene.endsAt <= clock.at + RULES.togetherWindow);
  assert.equal(press(id, ids[0], 'go').reason, 'ignored');
  press(id, ids[1], 'go');
  const { crew } = wait(id);
  assert.deepEqual(crew.game.last[0].who, ['n2']);
  assert.equal(crew.game.alarm, alarm + RULES.noise.apart / 3);
});

test('the code: every piece is with somebody, a wrong try is loud, and only the right one opens it', () => {
  const { guild, heist, reach, game, press } = world();
  const { ids, id } = reach('code', 3);
  const free = game().members.filter(({ jailed }) => !jailed).map(({ userId }) => userId);
  const { secret, keys, pieces } = game().scene;
  assert.deepEqual([...new Set(Object.values(pieces).flat())].sort(), [0, 1, 2, 3]);
  assert.deepEqual(Object.keys(pieces).sort(), [...free].sort());
  assert.deepEqual(heist.secret(guild, id, free[0]).pieces, pieces[free[0]]);
  assert.equal(heist.secret(guild, id, 'stranger').reason, 'outsider');
  const { alarm, step } = game();
  const type = (symbols) => symbols.map((key) => press(id, free[0], 'key', keys.indexOf(key))).at(-1);
  type([secret[1], secret[0], secret[2], secret[3]]);
  assert.deepEqual(game().scene.tries.map(({ right }) => right), [2]);
  assert.equal(game().alarm, alarm + RULES.noise.wrongCode);
  press(id, free[0], 'key', keys.indexOf(secret[0]));
  assert.equal(press(id, free[0], 'key', keys.indexOf(secret[0])).reason, 'ignored');
  press(id, free[0], 'clear');
  const opened = type(secret);
  assert.equal(opened.crew.game.opened, true);
  assert.equal(opened.crew.game.step, step + 1);
  assert.equal(heist.press(guild, id, ids[0], step, 'key', 0).reason, 'ignored', 'an old keypad does nothing');
});

test('a piece nobody looked at is said out loud halfway, so one sleeper cannot lock the door', () => {
  const { clock, guild, heist, reach, game } = world();
  const { id } = reach('wires', 3);
  const { scene, step } = game();
  const [reader, ...sleepers] = Object.keys(scene.pieces);
  heist.secret(guild, id, reader);
  assert.equal(heist.tick(guild, id, step).reason, 'early');
  clock.at = scene.aloudAt;
  heist.tick(guild, id, step);
  const told = sleepers.flatMap((user) => scene.pieces[user]);
  assert.deepEqual([...game().scene.known].sort(), [...new Set(told)].sort());
  assert.ok(!game().scene.known.includes(scene.right));
  assert.equal(game().step, step);
});

test('do not touch: one press is enough, the one who did it is named and paid', () => {
  const { reach, game, press } = world();
  const first = reach('tempt', 3);
  const { alarm } = game();
  const free = game().members.find(({ jailed }) => !jailed);
  const { crew } = press(first.id, free.userId, 'touch');
  assert.equal(crew.game.alarm, Math.min(100, alarm + RULES.noise.touched));
  assert.deepEqual(crew.game.last[0].who, [free.name]);
  assert.equal(crew.game.members.find(({ userId }) => userId === free.userId).prize, RULES.touchedPrize);
  const other = world();
  const second = other.reach('tempt', 3);
  assert.equal(other.wait(second.id).crew.game.last[0].what, 'resisted');
});

test('bags are paid and loud, whoever leaves stays by the door, and 100% brings the police at once', () => {
  const { reach, game, press } = world();
  const { id } = reach('greed', 2);
  const { round } = game().scene;
  assert.equal(round, 1);
  const two = game().members;
  const [a, b] = two.filter(({ jailed }) => !jailed);
  if (b) press(id, b.userId, 'out');
  press(id, a.userId, 'bag');
  assert.equal(game().members.find(({ userId }) => userId === a.userId).bags, 1);
  if (b) assert.equal(press(id, b.userId, 'bag').reason, 'ignored');
  const loud = world();
  const crew = loud.reach('greed', 8);
  let guard = 0;
  while (loud.game().scene.kind === 'greed' && guard < 8) {
    guard += 1;
    for (const { userId, jailed } of loud.game().members) if (!jailed && loud.game().scene.kind === 'greed') loud.press(crew.id, userId, 'bag');
  }
  assert.equal(loud.game().scene.kind, 'escape');
  if (loud.game().alarm >= 100) assert.equal(loud.game().police, true);
});

test('each big move works once: the lookout is right, the driver opens a way, the talker calms it down', () => {
  const { reach, game, press } = world();
  const { ids, id } = reach('greed', 4, ['lookout', 'driver', 'talker', 'talker']);
  const free = (role) => game().members.find((member) => member.role === role && !member.jailed)?.userId;
  assert.equal(press(id, 'stranger', 'move').reason, 'outsider');
  if (free('lookout')) assert.equal(press(id, free('lookout'), 'move').reason, 'no-lookout');
  const { alarm } = game();
  if (free('talker')) {
    press(id, free('talker'), 'move');
    assert.equal(game().alarm, Math.max(0, alarm - RULES.calm.talk));
  }
  const driver = free('driver');
  if (driver) {
    assert.equal(press(id, driver, 'move').ok, true);
    assert.equal(press(id, driver, 'move').reason, 'used');
  }
  for (const user of ids) if (game().scene.kind === 'greed') press(id, user, 'out');
  const { scene } = game();
  assert.equal(scene.kind, 'escape');
  assert.equal(scene.blocked.length, (game().alarm < RULES.policeAt ? 2 : 3) - (driver ? 1 : 0));
  if (free('lookout')) {
    const { whisper } = press(id, free('lookout'), 'move');
    assert.ok(scene.blocked.map((index) => scene.routes[index].label).includes(whisper[1]));
  }
});

test('the caught can be bought out for a share of the loot, and only get their stake back', () => {
  const { reach, game, press } = world({ random: seeded(21) });
  const { id } = reach('rescue', 4);
  const free = game().members.filter(({ jailed }) => !jailed);
  const stuck = game().members.filter(({ jailed }) => jailed);
  assert.ok(free.length && stuck.length);
  assert.equal(press(id, stuck[0].userId, 'back').reason, 'jailed');
  let result;
  for (const { userId } of free) result = press(id, userId, 'back');
  assert.equal(result.done, true);
  for (const { userId } of stuck) assert.equal(economy.getBalance(userId), 1000);
  for (const { userId } of free) assert.ok(economy.getBalance(userId) > 1000);
});

test('no mole unless it is switched on, and never in a crew of two', () => {
  const { guild, heist, gather, game } = world();
  for (const [size, mole] of [[4, false], [2, true]]) {
    const { ids, id } = gather(size);
    heist.begin(guild, id, { mole });
    assert.ok(game().members.every((member) => member.mole === null));
    assert.ok(!game().plan.includes('vote'));
    assert.equal(heist.betray(guild, id, ids[0], 'yes').reason, 'ignored');
    heist.cancel(guild, id);
  }
});

test('a mole can tip the bank off once, loses everything when named, and is only told about it in private', () => {
  const { guild, heist, gather, game, press, wait } = world({ random: seeded(8) });
  const { ids, id } = gather(4);
  heist.begin(guild, id, { mole: true });
  const mole = game().members.find((member) => member.mole === 'asked').userId;
  assert.deepEqual(ids.filter((user) => heist.secret(guild, id, user).offer), [mole]);
  assert.equal(heist.betray(guild, id, mole, 'tip').reason, 'ignored');
  assert.equal(heist.betray(guild, id, mole, 'yes').ok, true);
  assert.equal(heist.secret(guild, id, mole).canTip, true);
  const { alarm } = game();
  heist.betray(guild, id, mole, 'tip');
  assert.equal(game().alarm, alarm + RULES.noise.tip);
  assert.deepEqual(game().events.at(-1), { what: 'tipped', who: [] });
  assert.equal(heist.betray(guild, id, mole, 'tip').reason, 'ignored');
  while (game().scene.kind !== 'vote') wait(id);
  const at = game().members.findIndex(({ userId }) => userId === mole);
  assert.equal(press(id, mole, 'name', at).reason, 'ignored', 'nobody points at themselves');
  let result;
  for (const user of ids) result = press(id, user, 'name', user === mole ? -1 : at);
  assert.equal(result.done, true);
  const caught = result.crew.game.members[at];
  assert.equal(caught.payout, 0);
  assert.equal(economy.getBalance(mole), 900 - caught.bill);
  assert.equal(result.crew.game.last.at(-1).what, 'named');
});

test('every event can be told and every heist makes a front page that fits', async () => {
  const sample = { at: 'under the desk', did: 'ate it', win: 'w', fail: 'f', thing: 'gong', text: 't' };
  for (const what of Object.keys(EVENTS)) {
    for (const who of [['Ann'], ['Ann', 'Bo', 'Cy']]) assert.doesNotMatch(tell({ what, who, ...sample }), /undefined|\u2014/);
  }
  const members = Array.from({ length: 8 }, (_, index) => ({ name: `<b>&Somebody with a long name ${index}`, jailed: index % 2 === 0 }));
  const paper = frontPage({ target: TARGETS[0], members, haul: 900, events: Object.keys(EVENTS).map((what) => ({ what, who: ['<Ann>'], ...sample })) }, (list) => list[0]);
  const svg = buildHeistPaperSvg({ paper, members, now: 1_800_000_000_000 });
  assert.ok(!svg.includes('<b>') && !svg.includes('<Ann>') && !svg.includes('undefined'));
  const image = await renderHeistPaper({ paper, members });
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
});

test('the small print of the paper is never cut off', () => {
  const plain = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text).join(' ')
    .replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');
  const members = [{ name: 'Ann', jailed: false }];
  const base = { headline: 'H', sub: 's', story: ['One line.'], haul: '1 BREAD missing', advert: 'a', weather: 'w', price: 'p', footer: 'f', elsewhere: [] };
  const shown = (more) => plain(buildHeistPaperSvg({ paper: { ...base, ...more }, members }));
  for (const advert of ADVERTS) assert.ok(shown({ advert }).includes(advert), advert);
  for (const weather of WEATHER) assert.ok(shown({ weather }).includes(weather), weather);
  for (const price of PRICES) assert.ok(shown({ price }).includes(price), price);
  for (const footer of FOOTERS) assert.ok(shown({ footer }).includes(footer), footer);
  for (const item of ELSEWHERE) assert.ok(shown({ elsewhere: [item] }).includes(item), item);
  // A long night leaves no room for the rest of the town, and nothing prints over the advert.
  assert.ok(!shown({ story: Array(40).fill('The guard looks under the desk and goes back to the sandwich.'), elsewhere: ELSEWHERE }).includes('ELSEWHERE'));
});

function table({ broken = false, mole = true, random = seeded(4), renderHeistPaper: render = async () => Buffer.from('png') } = {}) {
  const w = world({ random });
  const timers = new Map();
  let ids = 0;
  const sent = [];
  const [command] = createHeistCommands({
    ...discord,
    BRAND_COLORS: { primary: '#5a5494' },
    heist: w.heist,
    renderHeistPaper: render,
    outfitOf: () => 'toast',
    withMole: () => mole,
    schedule: (run) => { ids += 1; timers.set(ids, run); return ids; },
    unschedule: (timer) => timers.delete(timer),
  });
  const channel = { lastMessageId: 'm1' };
  const show = async (payload) => {
    if (broken) throw new Error('Unknown Message');
    sent.push(payload);
    return { id: 'm1' };
  };
  const slash = (userId) => ({
    guildId: w.guild, channel, user: { id: userId, username: `a_b${userId}` }, reply: async (payload) => { sent.push(payload); }, editReply: show, followUp: show, deleteReply: async () => {},
  });
  const click = async (customId, userId) => {
    const seen = { replies: [], updates: [], deferred: 0 };
    await command.handleComponent({
      guildId: w.guild, customId, user: { id: userId, username: `a_b${userId}` },
      reply: async (payload) => { seen.replies.push(payload); },
      update: async (payload) => { seen.updates.push(payload); },
      deferUpdate: async () => { seen.deferred += 1; },
    });
    assert.equal(seen.replies.length + seen.updates.length + seen.deferred, 1, `${customId} is answered once`);
    return seen;
  };
  const ring = async () => {
    w.clock.at = w.game() ? w.heist.wakeAt(w.game()) : w.clock.at + RULES.joinWindow;
    const [[key, run]] = timers;
    timers.delete(key);
    await run();
    await new Promise((done) => setImmediate(done));
  };
  return { ...w, command, slash, click, ring, timers, sent };
}


test('random crews press everything they see, and every heist ends with a paper and one settlement', async () => {
  const random = seeded(99);
  const kinds = new Set();
  for (let round = 0; round < 40; round += 1) {
    const t = table({ random, mole: round % 2 === 0 });
    const ids = Array.from({ length: 2 + (round % 7) }, () => rich());
    await t.command.execute(t.slash(ids[0]));
    const { id } = t.heist.getCrew(t.guild);
    const roles = ['driver', 'locksmith', 'lookout', 'talker'];
    for (const user of ids.slice(1)) await t.click(`heist:join:${id}:${roles[Math.floor(random() * 4)]}`, user);
    await t.click(`heist:go:${id}`, ids[0]);
    let turns = 0;
    while (t.heist.getCrew(t.guild)) {
      turns += 1;
      assert.ok(turns < 400, 'it ends');
      await new Promise((done) => setImmediate(done));
      const card = t.sent.at(-1);
      if (t.game()) kinds.add(t.game().scene.kind);
      const buttons = buttonsOf(card);
      assert.ok(buttons.length && partsOf(card).length <= 9);
      assert.ok(textOf(card).length <= 4000);
      assert.equal(sceneOf(card), t.game() ? undefined : 'attachment://heist.png', 'the picture belongs to the lobby');
      assert.equal(card.files.length, t.game() ? 0 : 1);
      assert.deepEqual(card.attachments, []);
      assert.equal(new Set(buttons.map(({ custom_id }) => custom_id)).size, buttons.length);
      assert.ok(buttons.every(({ custom_id, label, emoji }) => custom_id.length <= 100 && (label || emoji)));
      assert.doesNotMatch(textOf(card), /undefined|NaN|null|\[object|\u2014/);
      if (random() < 0.3) await t.ring();
      else {
        const user = ids[Math.floor(random() * ids.length)];
        const { replies } = await t.click(buttons[Math.floor(random() * buttons.length)].custom_id, user);
        for (const reply of replies) {
          assert.equal(reply.flags, discord.MessageFlags.Ephemeral);
          assert.doesNotMatch(reply.content, /undefined|NaN|\[object|\u2014/);
          const offers = buttonsOf(reply);
          if (!offers.length) continue;
          const { updates } = await t.click(offers[Math.floor(random() * offers.length)].custom_id, user);
          for (const update of updates) assert.doesNotMatch(update.content, /undefined|NaN|\[object|\u2014/);
        }
      }
    }
    await new Promise((done) => setImmediate(done));
    const last = t.sent.at(-1);
    assert.equal(last.files.length, 1);
    assert.equal(sceneOf(last), `attachment://${last.files[0].name}`);
    assert.deepEqual(buttonsOf(last), []);
    assert.doesNotMatch(textOf(last), /undefined|NaN/);
    assert.equal(t.timers.size, 0, 'no timer is left behind');
  }
  assert.deepEqual([...kinds].sort(), ['code', 'escape', 'greed', 'hide', 'rescue', 'tempt', 'together', 'vote', 'wires']);
});

test('it plays on and pays even when Discord takes no edits and the paper will not print', async () => {
  const t = table({ broken: true, mole: false, renderHeistPaper: async () => { throw new Error('no ink'); } });
  const ids = [rich(), rich()];
  await t.command.execute(t.slash(ids[0]));
  const { id } = t.heist.getCrew(t.guild);
  await Promise.all([t.click(`heist:join:${id}:driver`, ids[1]), t.click(`heist:join:${id}:driver`, ids[1])]);
  assert.equal(economy.getBalance(ids[1]), 900);
  for (let turn = 0; turn < 20 && t.timers.size; turn += 1) await t.ring();
  assert.equal(t.heist.getCrew(t.guild), null);
  assert.equal(t.heist.open(t.guild, rich(), 'x').reason, 'guild-cooldown');
});

test('walking past ends the scene for everybody, and a red button still works after somebody walked', () => {
  const { reach, game, press } = world();
  const calm = reach('tempt');
  const { step, alarm } = game();
  for (const user of calm.ids) if (!game().members.find(({ userId }) => userId === user).jailed) press(calm.id, user, 'walk');
  assert.equal(game().step, step + 1);
  assert.equal(game().alarm, alarm);
  assert.ok(game().last.some(({ what }) => what === 'resisted'));

  const other = world();
  const loud = other.reach('tempt');
  const [one] = other.game().members.filter(({ jailed }) => !jailed);
  other.press(loud.id, one.userId, 'walk');
  other.press(loud.id, one.userId, 'touch');
  assert.ok(other.game().last.some(({ what }) => what === 'touched'));
});

test('a clue is shared with one press, and only once', () => {
  for (const kind of ['code', 'wires']) {
    const { guild, heist, reach, game, press } = world();
    const { ids, id } = reach(kind);
    for (const user of ids) {
      const { pieces } = heist.secret(guild, id, user);
      if (!pieces?.length) continue;
      press(id, user, 'share');
      assert.ok(pieces.every((piece) => game().scene.known.includes(piece)));
      assert.equal(press(id, user, 'share').reason, 'ignored');
    }
    const { known, right } = game().scene;
    assert.equal(known.length, kind === 'code' ? RULES.codeLength : 5, 'together they know all of it');
    if (kind === 'wires') assert.ok(!known.includes(right));
  }
});

test('nobody is hurried, except when only people who slept through the last scenes are missing', () => {
  const { clock, reach, game, press } = world();
  const { ids, id } = reach('greed');
  const people = game().members.filter(({ jailed }) => !jailed);
  assert.ok(people.length > 1);
  for (const member of people) member.missed = 0;
  press(id, people[0].userId, 'bag');
  assert.equal(game().scene.endsAt, clock.at + RULES.seconds.greed * 1000);
  assert.ok(ids.length);

  const other = world();
  const crew = other.reach('greed');
  const [first, ...rest] = other.game().members.filter(({ jailed }) => !jailed);
  const saved = other.heist.getCrew(other.guild);
  for (const member of saved.game.members) if (rest.some(({ userId }) => userId === member.userId)) member.missed = RULES.asleepAfter;
  other.press(crew.id, first.userId, 'bag');
  assert.equal(other.game().scene.endsAt, other.clock.at + RULES.asleepWindow);
  const { step } = other.game();
  other.press(crew.id, first.userId, 'out');
  assert.equal(other.game().step, step, 'they still get their ten seconds');
});

test('the card always says what to do, who is missing, and who could help', async () => {
  const t = table({ mole: false });
  const ids = [rich(), rich(), rich(), rich()];
  await t.command.execute(t.slash(ids[0]));
  const { id } = t.heist.getCrew(t.guild);
  const roles = ['driver', 'locksmith', 'lookout', 'talker'];
  for (const [index, user] of ids.entries()) await t.click(`heist:join:${id}:${roles[index]}`, user);
  await t.click(`heist:go:${id}`, ids[0]);
  const seen = new Set();
  while (t.game()) {
    await new Promise((done) => setImmediate(done));
    const { scene, members, parts } = t.game();
    const text = textOf(t.sent.at(-1));
    assert.match(text, new RegExp(`### Part [1-${parts}] of ${parts}: `));
    assert.equal(text.split('👉').length, 2, 'one thing to do');
    if (scene.kind === 'greed') assert.match(text, /waiting for /);
    const locksmith = members[1];
    if (scene.pieces && !locksmith.jailed && !locksmith.used) {
      assert.match(text, /the locksmith can help now/);
      const { replies } = await t.click(`heist:eyes:${id}:${t.game().step}`, ids[1]);
      assert.match(replies[0].content, /Your clue.*You are the locksmith.*You can do it now/s);
      const { updates } = await t.click(`heist:power:${id}`, ids[1]);
      assert.match(updates[0].content, /hairpin/);
      assert.equal(t.game().members[1].used, true);
      const again = await t.click(`heist:power:${id}`, ids[1]);
      assert.equal(again.replies.length, 1);
    }
    seen.add(scene.kind);
    await t.ring();
  }
  assert.ok(seen.has('greed'));
});

test('a card that was talked under moves down with the next scene', async () => {
  const t = table({ mole: false });
  const ids = [rich(), rich()];
  const slash = t.slash(ids[0]);
  const moved = [];
  slash.followUp = async (payload) => { moved.push(payload); return { id: 'm2' }; };
  slash.deleteReply = async (id) => { moved.push(id); };
  await t.command.execute(slash);
  const { id } = t.heist.getCrew(t.guild);
  await t.click(`heist:join:${id}:driver`, ids[1]);
  await t.click(`heist:go:${id}`, ids[0]);
  await new Promise((done) => setImmediate(done));
  assert.equal(moved.length, 0);
  slash.channel.lastMessageId = 'chatter';
  await t.ring();
  if (t.game().step === 1) await t.ring();
  assert.equal(moved.length, 2);
  assert.equal(moved[1], 'm1');
});
