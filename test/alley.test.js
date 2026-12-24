const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-alley-'));
process.chdir(tempDir);
const economy = require('../src/games/economy');
const { createAlley, GOODS } = require('../src/games/alley');
const { createAlleyCommands, ATMOSPHERE } = require('../src/commands/domains/alley');
const { createHeist, JOBS } = require('../src/games/heist');
const { VAULTS, PETS } = require('../src/games/heistStories');
const { createHeistCommands } = require('../src/commands/domains/heist');
const { createCrime } = require('../src/games/crime');
const { howItWent } = require('../src/commands/domains/crime');
const { createRobbery } = require('../src/games/robbery');
const { createBank } = require('../src/games/bank');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const DAY = 86_400_000;
const START = Date.parse('2026-06-10T12:00:00Z');
let next = 0;
const rich = (amount = 3000) => {
  next += 1;
  economy.addBalance(`a${next}`, amount);
  return `a${next}`;
};
const seeded = (seed) => {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
};

/** A market over its own memory. `buy` moves to a day that has the good on sale, so tests can ask for any of them. */
function market() {
  const data = new Map();
  const store = { get: (key) => data.get(key), set: (key, value) => data.set(key, value) };
  const clock = { at: START };
  const alley = createAlley({ store, economy, now: () => clock.at });
  const buy = (userId, id) => {
    while (!alley.today().some((good) => good.id === id)) clock.at += DAY;
    const result = alley.buy(userId, id);
    assert.equal(result.ok, true, `${id}: ${result.reason}`);
    return result;
  };
  return { alley, clock, buy };
}

test('three goods a day, the same for everybody, changing at midnight UTC', () => {
  const { alley, clock } = market();
  const seen = new Set();
  for (let day = 0; day < 8; day += 1) {
    const ids = alley.today().map(({ id }) => id);
    assert.equal(new Set(ids).size, 3);
    ids.forEach((id) => seen.add(id));
    assert.equal(alley.endsAt() % DAY, 0);
    clock.at = alley.endsAt() - 1;
    assert.deepEqual(alley.today().map(({ id }) => id), ids);
    clock.at += 1;
    assert.notDeepEqual(alley.today().map(({ id }) => id), ids);
  }
  assert.equal(seen.size, GOODS.length);
  assert.deepEqual(Object.fromEntries(GOODS.map(({ id, price }) => [id, price])), {
    lawyer: 400, goose: 500, alibi: 120, blueprint: 300, raccoon: 300, cutters: 350, cat: 400, fakeid: 150,
  });
  for (const { pet } of GOODS) if (pet) assert.ok(PETS[pet], pet);
});

test('buying: one of each, never above the price on the button, not for debtors or empty pockets', () => {
  const { alley, clock } = market();
  const [good, , third] = alley.today();
  const user = rich();
  assert.equal(alley.buy(user, 'nothing').reason, 'unknown');
  assert.equal(alley.buy(user, good.id, { expected: good.price - 1 }).reason, 'price');
  assert.equal(economy.getBalance(user), 3000);
  assert.equal(alley.buy(user, good.id, { expected: good.price }).ok, true);
  assert.equal(alley.buy(user, good.id, { expected: good.price }).reason, 'owned');
  assert.equal(economy.getBalance(user), 3000 - good.price);
  assert.deepEqual(alley.held(user), [good]);

  assert.equal(alley.buy(rich(good.price - 1), good.id).reason, 'funds');
  const debtor = rich(0);
  economy.charge(debtor, 200);
  assert.equal(alley.buy(debtor, third.id).reason, 'debt');

  assert.equal(alley.use(user, good.id), true);
  assert.equal(alley.use(user, good.id), false);
  assert.deepEqual(alley.held(user), []);
  clock.at += DAY;
  assert.equal(alley.buy(user, good.id).reason, 'gone');
});

test('the card is private, only its owner can press, and a stale button charges nothing', async () => {
  const { alley, clock } = market();
  const commands = createAlleyCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, alley, random: () => 0 });
  const [command] = commands;
  const user = rich(450);
  const sent = [];
  const press = async (customId, userId = user) => {
    await command.handleComponent({
      customId,
      user: { id: userId },
      reply: async (payload) => sent.push(['reply', payload]),
      update: async (payload) => sent.push(['update', payload]),
    });
    return sent.at(-1);
  };
  await command.execute({ user: { id: user }, reply: async (payload) => sent.push(['reply', payload]) });
  const [, opened] = sent[0];
  assert.equal(opened.flags, discord.MessageFlags.Ephemeral);
  assert.ok(opened.embeds[0].data.description.includes(ATMOSPHERE[0]));
  assert.match(opened.embeds[0].data.description, /New goods <t:\d+:R>/);
  const buttons = opened.components[0].toJSON().components;
  assert.equal(buttons.length, 3);
  for (const [index, good] of alley.today().entries()) {
    assert.equal(buttons[index].custom_id, `alley:buy:${user}:${good.id}:${good.price}`);
    assert.equal(buttons[index].disabled, good.price > 450);
  }

  const good = alley.today().find(({ price }) => price <= 450);
  const id = `alley:buy:${user}:${good.id}:${good.price}`;
  const [kind, stranger] = await press(id, 'someone');
  assert.equal(kind, 'reply');
  assert.match(stranger.content, /somebody else/);
  assert.equal(economy.getBalance(user), 450);

  const [, cheap] = await press(`alley:buy:${user}:${good.id}:1`);
  assert.match(cheap.embeds[0].data.description, /price went up/);
  assert.equal(economy.getBalance(user), 450);

  await press(id);
  const [, again] = await press(id);
  assert.match(again.embeds[0].data.description, /one already/);
  assert.equal(economy.getBalance(user), 450 - good.price);

  clock.at += DAY;
  const [, late] = await press(id);
  assert.match(late.embeds[0].data.description, /left at midnight/);
});

/** A heist over the same market, with `/crime` helpers as given. */
function heistWorld({ alley, random = seeded(5), pets = {} }) {
  const clock = { at: START };
  next += 1;
  const guild = `ag${next}`;
  const data = new Map();
  const store = {
    get: (key) => data.get(key), set: (key, value) => data.set(key, value), delete: (key) => data.delete(key), entries: () => [...data],
  };
  const heist = createHeist({ store, alley, now: () => clock.at, random, petsOf: (id) => pets[id] || [] });
  const gather = (ids) => {
    heist.clearGuildCooldown(guild);
    const { crew } = heist.open(guild, ids[0], 'Name0');
    ids.slice(1).forEach((id, i) => assert.equal(heist.join(guild, crew.id, id, `Name${i + 1}`, 'driver').ok, true));
    return crew.id;
  };
  /** Lets every scene run out until the paper is printed. */
  const finish = (id) => {
    let result;
    do {
      const { game } = heist.getCrew(guild);
      clock.at = heist.wakeAt(game);
      result = heist.tick(guild, id, game.step);
    } while (!result.done);
    return result;
  };
  return { clock, guild, heist, gather, finish };
}

test('hired helpers are used up when the heist begins, not by a lobby that comes to nothing', () => {
  const { alley, buy } = market();
  const host = rich();
  const mate = rich();
  const { guild, heist, gather } = heistWorld({ alley, pets: { [mate]: ['raccoon'] } });
  buy(host, 'goose');
  buy(host, 'cat');
  buy(mate, 'raccoon');

  let id = gather([host]);
  assert.deepEqual(heist.company(heist.getCrew(guild).members[0]), ['goose', 'mayor']);
  assert.equal(heist.begin(guild, id).reason, 'too-few');
  id = gather([host, mate]);
  assert.equal(heist.cancel(guild, id), 2);
  assert.equal(alley.has(host, 'goose') && alley.has(host, 'cat'), true);

  id = gather([host, mate]);
  const { crew } = heist.begin(guild, id);
  assert.deepEqual(crew.game.members[0].pets, ['goose', 'mayor']);
  assert.deepEqual(crew.game.members[1].pets, ['raccoon']);
  assert.equal(alley.has(host, 'goose') || alley.has(host, 'cat'), false);
  assert.equal(alley.has(mate, 'raccoon'), true, 'their own raccoon went, the hired one stays');

  assert.equal(heist.refundOpenHeists(), 2);
  assert.equal(alley.has(host, 'goose') && alley.has(host, 'cat'), true, 'a restart gives them back');
});

test('a blueprint tells its owner what the heist will find, and nobody else', () => {
  const { alley, buy } = market();
  const host = rich();
  const onlooker = rich();
  const { guild, heist, gather, finish } = heistWorld({ alley });
  const id = gather([host, rich()]);
  const { vault } = heist.getCrew(guild);
  assert.equal(heist.peek(guild, id, onlooker).reason, 'no-blueprint');
  buy(onlooker, 'blueprint');
  const seen = heist.peek(guild, id, onlooker);
  assert.deepEqual(seen, { ok: true, whisper: VAULTS[vault].whisper });
  assert.equal(alley.has(onlooker, 'blueprint'), false);
  assert.deepEqual(heist.peek(guild, id, onlooker), seen, 'the same heist repeats itself for free');
  assert.equal(heist.peek(guild, id, host).reason, 'no-blueprint');
  assert.equal(heist.peek(guild, 'old', onlooker).reason, 'closed');

  heist.begin(guild, id);
  assert.equal(heist.peek(guild, id, onlooker).reason, 'closed');
  const { events } = finish(id).crew.game;
  const found = events.find(({ what }) => what === 'vault');
  if (found) assert.ok(VAULTS[vault].texts.includes(found.text));
});

test('the vault found is the one that was settled in the lobby', () => {
  const { alley } = market();
  let reached = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const { guild, heist, gather, finish } = heistWorld({ alley, random: seeded(seed) });
    const id = gather([rich(), rich()]);
    const { vault } = heist.getCrew(guild);
    heist.begin(guild, id);
    const found = finish(id).crew.game.events.find(({ what }) => what === 'vault');
    if (!found) continue;
    reached += 1;
    assert.ok(VAULTS[vault].texts.includes(found.text));
  }
  assert.ok(reached);
});

test('the lobby never shows the vault, a restart returns the blueprint and a fizzled lobby does not', async () => {
  const { alley, buy } = market();
  const host = rich();
  const { guild, heist, gather } = heistWorld({ alley });
  buy(host, 'blueprint');
  let id = gather([host]);
  heist.peek(guild, id, host);
  assert.equal(heist.refundOpenHeists(), 1);
  assert.equal(alley.has(host, 'blueprint'), true);
  id = gather([host]);
  heist.peek(guild, id, host);
  assert.equal(heist.begin(guild, id).reason, 'too-few');
  assert.equal(alley.has(host, 'blueprint'), false);

  const sent = [];
  const [command] = createHeistCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, heist, schedule: () => null, unschedule: () => {} });
  const base = { guildId: `${guild}-card`, user: { id: host, username: 'host' }, reply: async (payload) => sent.push(payload) };
  await command.execute(base);
  const card = JSON.stringify(sent[0]);
  for (const { whisper, texts } of VAULTS) for (const words of [whisper, ...texts]) assert.ok(!card.includes(words));
  const peek = card.match(/heist:peek:[a-z0-9]+/)[0];
  await command.handleComponent({ ...base, customId: peek });
  assert.match(sent[1].content, /blueprint/i);
  assert.equal(sent[1].flags, discord.MessageFlags.Ephemeral);
  buy(host, 'blueprint');
  await command.handleComponent({ ...base, customId: peek });
  assert.ok(VAULTS.some(({ whisper }) => sent[2].content.includes(whisper)));
  assert.equal(sent[2].flags, discord.MessageFlags.Ephemeral);
});

test('the lawyer waives one bill and a fake ID keeps a name out of one paper', () => {
  const { alley, buy } = market();
  let billed = 0;
  let caughtInPrint = 0;
  for (let seed = 1; seed <= 80 && !(billed && caughtInPrint); seed += 1) {
    const ids = [rich(), rich(), rich()];
    const { guild, heist, gather, finish } = heistWorld({ alley, random: seeded(seed) });
    ids.forEach((userId) => buy(userId, 'lawyer'));
    buy(ids[0], 'fakeid');
    const id = gather(ids);
    heist.begin(guild, id);
    const before = ids.map((userId) => economy.getBalance(userId));
    const { crew, paper, printed } = finish(id);

    crew.game.members.forEach((member, i) => {
      const landed = member.jailed && !member.payout;
      assert.equal(Boolean(member.waived), landed);
      assert.equal(alley.has(member.userId, 'lawyer'), !landed);
      assert.equal(member.bill, 0);
      assert.equal(economy.getBalance(member.userId), before[i] + member.payout);
      if (landed) billed += 1;
    });
    assert.equal(printed[0].name, 'Somebody else');
    assert.equal(printed[1].name, 'Name1');
    assert.equal(crew.game.members[0].name, 'Name0', 'only the newspaper is fooled');
    assert.ok(!/name0/i.test(JSON.stringify(paper)), JSON.stringify(paper));
    if (/somebody else/i.test(JSON.stringify(paper))) caughtInPrint += 1;
    assert.equal(alley.has(ids[0], 'fakeid'), false);
  }
  assert.ok(billed && caughtInPrint);
});

test('a bill without a lawyer is still charged', () => {
  const { alley } = market();
  let charged = 0;
  for (let seed = 1; seed <= 80 && !charged; seed += 1) {
    const { guild, heist, gather, finish } = heistWorld({ alley, random: seeded(seed) });
    const id = gather([rich(), rich()]);
    heist.begin(guild, id);
    charged = finish(id).crew.game.members.filter((member) => member.bill === JOBS.quick.stake / 2).length;
  }
  assert.ok(charged);
});

test('an alibi ignores one loss of 100 or more and waits out smaller ones', () => {
  const { alley, buy } = market();
  const user = rich(1000);
  buy(user, 'alibi');
  const lose = (amount) => {
    const data = new Map();
    const story = {
      id: 's', title: 's', text: 'One.', late: 'Late.',
      choices: [{ label: 'go', outcomes: [{ weight: 1, amount, text: 'Done.' }] }, { label: 'stay', outcomes: [{ weight: 1, amount: 0, text: 'No.' }] }],
    };
    const crime = createCrime({
      store: { get: (key) => data.get(key), set: (key, value) => data.set(key, value) },
      economy, alley, stories: [story], marks: {}, wonders: [], random: () => 0.5,
    });
    const before = economy.getBalance(user);
    const result = crime.choose(user, crime.deal(user).dealId, 0);
    return { ...result, lost: before - economy.getBalance(user) };
  };
  assert.equal(lose(-99).lost, 99);
  assert.equal(alley.has(user, 'alibi'), true);
  const covered = lose(-100);
  assert.deepEqual([covered.lost, covered.amount, covered.alibi], [0, 0, true]);
  assert.equal(howItWent(covered).name, 'Alibi');
  assert.equal(lose(-100).lost, 100);
});

test('bolt cutters are only spent on a padlock that is there', () => {
  const { alley, buy } = market();
  const bank = createBank();
  const data = new Map();
  const clock = { at: START };
  const robbery = createRobbery({
    store: { get: (key) => data.get(key), set: (key, value) => data.set(key, value) },
    bank, alley, now: () => clock.at, random: () => 0,
  });
  const player = () => {
    const id = rich(2000);
    robbery.join('g', id);
    return id;
  };
  const robber = player();
  buy(robber, 'cutters');
  const open = robbery.rob('g', robber, player());
  assert.equal(open.cut, false);
  assert.equal(alley.has(robber, 'cutters'), true);

  const locked = player();
  assert.equal(robbery.buyLock('g', locked).ok, true);
  clock.at += 3 * 3_600_000;
  const cut = robbery.rob('g', robber, locked);
  assert.equal(cut.outcome, 'success');
  assert.ok(cut.amount > 0);
  assert.match(cut.line, /bolt cutters/);
  assert.equal(alley.has(robber, 'cutters'), false);
  assert.equal(robbery.buyLock('g', locked).ok, true, 'the old lock is gone');
  clock.at += 8 * 3_600_000;
  robbery.seen(locked);
  assert.equal(robbery.rob('g', robber, locked).outcome, 'lock');
});
