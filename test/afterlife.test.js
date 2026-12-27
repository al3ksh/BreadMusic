const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');
const sharp = require('sharp');

// The economy opens its database on load, so load it from a throwaway folder.
const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-afterlife-'));
process.chdir(tempDir);

const { createAfterlife, judge, rulesAt, windowAt, windowStart, POOLS, SOULS, LOOKS, PAY, payFor, GOOD_SHIFT, BRIBE, WINDOW_MS } = require('../src/games/afterlife');
const { DOWN, UP, OTHER, RULES } = require('../src/games/afterlifeRules');
const stories = require('../src/games/afterlifeStories');
const { WORN, THINGS } = require('../src/games/afterlifeArt');
const { renderDeskImage } = require('../src/games/afterlifeRenderer');
const { canSpell, textWidth } = require('../src/games/pixelText');
const { createAfterlifeCommands } = require('../src/commands/domains/afterlife');
const { closeDatabases } = require('../src/state/sqliteStore');
const { buttonsOf, sceneOf, textOf } = require('./helpers/cards');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const USER = '900000000000000001';
const OTHER_USER = '900000000000000002';

function seeded(seed = 7) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

function fakes({ random = seeded() } = {}) {
  const data = new Map();
  const store = {
    get: (key) => (data.has(key) ? structuredClone(data.get(key)) : undefined),
    set: (key, value) => data.set(key, structuredClone(value)),
    delete: (key) => data.delete(key),
    entries: () => [...data.entries()],
  };
  const money = { balance: 0, paid: [], charged: [] };
  const economy = {
    getBalance: () => money.balance,
    addBalance: (id, amount) => { money.paid.push(amount); return (money.balance += amount); },
    charge: (id, amount) => { money.charged.push(amount); money.balance -= amount; return amount; },
  };
  const rests = { count: 0, room: true };
  const work = { refresh: () => { rests.count += 1; return rests.room; } };
  const clock = { time: Date.UTC(2026, 11, 26, 11) };
  const make = () => createAfterlife({ store, economy, work, now: () => clock.time, random });
  return { desk: make(), make, data, money, rests, clock };
}

const wrongFor = (answer) => (answer === 'up' ? 'down' : 'up');

/** Plays a shift to the end. `choose` gets every soul and names the action. */
function play(desk, choose = (soul) => soul.answer || 'up', user = USER) {
  let { view } = desk.start(user);
  const souls = [];
  let result = desk.act(user, view.id, 'next', view.at);
  for (;;) {
    ({ view } = result);
    souls.push(view.soul);
    result = desk.act(user, view.id, choose(view.soul, souls.length - 1), view.at);
    if (result.done) return { result, souls, rules: view.rules, view };
    result = desk.act(user, view.id, 'next', view.at);
  }
}

test('the list is the same for everybody, changes at midnight, and the same three take years to come back', () => {
  assert.equal(WINDOW_MS, 24 * 60 * 60 * 1000);
  // Midnight in Warsaw in winter, and the date on the desk is the one over there.
  assert.equal(windowStart(windowAt(Date.UTC(2026, 11, 26, 11))), Date.UTC(2026, 11, 25, 23));
  const { desk, clock } = fakes();
  clock.time = Date.UTC(2026, 11, 26, 23, 30);
  assert.equal(desk.start(USER).view.today, '27 Dec 2026');
  const cycle = DOWN.length * UP.length * OTHER.length;
  const seen = new Set();
  for (let window = 0; window < cycle; window += 1) {
    const rules = rulesAt(window);
    assert.equal(rules.length, 3);
    const counting = rules.findIndex((rule) => rule.count);
    assert.ok(counting === -1 || counting === 2);
    assert.deepEqual(rules.slice(0, 3).map(({ to }) => to || 'count').sort(), [counting === -1 ? 'back' : 'count', 'down', 'up'].sort());
    const ids = rules.map(({ id }) => id).sort().join();
    assert.ok(!seen.has(ids));
    seen.add(ids);
    assert.ok(rules.every(({ id }) => !rulesAt(window + 1).some((next) => next.id === id)));
  }
});

test('every shift can be read without a guess, and needs every line of the list', () => {
  const { desk, clock } = fakes();
  for (let turn = 0; turn < 300; turn += 1) {
    clock.time += WINDOW_MS;
    const { result, souls, rules } = play(desk);
    assert.equal(result.right, SOULS);
    assert.equal(souls.length, SOULS + 1);
    const ordinary = souls.filter((soul) => !soul.shared);
    assert.equal(ordinary.length, SOULS);
    const position = souls.findIndex((soul) => soul.shared);
    assert.ok(position >= 2 && position <= 5);
    const lines = new Set(ordinary.map(({ line }) => line));
    rules.forEach((rule, index) => assert.ok(rule.count || lines.has(index + 1), `${rule.id} decides nobody`));
    for (const soul of ordinary) {
      assert.equal(soul.good.length > 0 && soul.bad.length > 0, true);
      assert.ok(['up', 'down', 'back'].includes(soul.answer));
    }
    // Proof that hides in a pocket always comes with somebody nervous or somebody who claims something.
    const claims = new Set([...stories.NERVOUS, ...POOLS.claim.map(({ says }) => says)]);
    const special = new Set(stories.SPECIALS.map(({ says }) => says));
    const odd = ordinary.filter(({ says }) => claims.has(says));
    assert.equal(odd.length, LOOKS);
    const pockets = new Map([...POOLS.pocket, ...POOLS.claim].map((fact) => [fact.text, fact]));
    for (const soul of ordinary.filter(({ says }) => !claims.has(says) && !special.has(says))) {
      const fact = pockets.get(soul.pocket);
      assert.ok(!rules.some(({ id }) => fact.tag === id || fact.also === id), soul.pocket);
    }
    assert.equal(new Set(souls.map(({ bread }) => bread)).size, souls.length);
  }
});

test('nothing is told twice in a shift, and hardly ever in the next few', () => {
  const { desk, clock } = fakes();
  const last = new Map();
  let told = 0;
  let again = 0;
  for (let turn = 0; turn < 200; turn += 1) {
    clock.time += WINDOW_MS;
    const { souls } = play(desk);
    const words = souls.filter((soul) => !soul.shared).flatMap((soul) => [soul.name.join(' '), soul.story, ...soul.good.map(({ text }) => text), ...soul.bad.map(({ text }) => text)]);
    // Death says the same thing for and against itself, which is the joke.
    assert.deepEqual(words.filter((line, index) => words.indexOf(line) !== index && line !== 'Always on time.'), []);
    for (const line of words) {
      told += 1;
      if (last.has(line) && turn - last.get(line) <= 3) again += 1;
      last.set(line, turn);
    }
  }
  assert.ok(again / told < 0.03, `${again} of ${told}`);
});

test('the lines of a rule are only decided by that rule, and the first line that fits wins', () => {
  const rules = rulesAt(1);
  const deeds = { job: {}, death: {}, good: [{ points: 50 }], bad: [{ points: 10 }], pocket: null };
  assert.deepEqual(judge(deeds, rules), { answer: 'up', line: 4 });
  assert.deepEqual(judge({ ...deeds, late: true, job: { tag: rules[0].id } }, rules), { answer: 'back', line: 0 });
  assert.deepEqual(judge({ ...deeds, job: { tag: rules[1].id }, death: { tag: rules[0].id } }, rules), { answer: rules[0].to, line: 1 });
  const camera = OTHER.find(({ id }) => id === 'camera');
  assert.deepEqual(judge({ ...deeds, good: [{ points: 50, tag: 'camera' }] }, [camera]), { answer: 'down', line: 2 });
  assert.deepEqual(judge({ ...deeds, good: [{ points: 10 }] }, []), { answer: 'down', line: 1 });
});

test('everything on a file fits in the picture and has one', () => {
  const people = [...stories.SHARED, ...stories.SPECIALS];
  const names = [...stories.FIRST, ...stories.LAST, ...people.flatMap(({ name }) => name)];
  for (const name of names) assert.ok(canSpell(name) && textWidth(name) <= 53, name);
  const how = [...POOLS.death, ...people].flatMap((one) => one.how);
  for (const line of how) assert.ok(canSpell(line) && textWidth(line, { font: 'small' }) <= 63, line);
  for (const { worn } of [...POOLS.job, ...people]) assert.ok(!worn || WORN[worn], worn);
  for (const { had } of [...POOLS.pocket, ...POOLS.claim, ...people]) assert.ok(THINGS[had], had);
  for (const rows of [...Object.values(THINGS), ...Object.values(WORN).map((one) => one[2])]) assert.equal(new Set(rows.map(({ length }) => length)).size, 1);
  for (const pool of ['job', 'death', 'good', 'bad', 'pocket', 'claim']) {
    const texts = POOLS[pool].map(({ text }) => text);
    assert.equal(new Set(texts).size, texts.length, pool);
  }
  assert.equal(new Set(RULES.map(({ id }) => id)).size, RULES.length);
  assert.ok(!JSON.stringify([POOLS, RULES, stories.SHARED]).includes('\u2014'));
});

test('a shift is paid once, by how many were right, and a good one gives an energy back', () => {
  const { desk, money, rests, clock } = fakes();
  const perfect = play(desk);
  assert.deepEqual(money.paid, [1500]);
  assert.equal(payFor(SOULS), 1500);
  // Blind stamping gets about two right, which has to stay well below a careful shift.
  assert.ok(payFor(2) <= payFor(SOULS) / 3);
  assert.equal(perfect.result.rested, true);
  assert.equal(desk.act(USER, perfect.view.id, 'up', perfect.view.at).reason, 'gone');
  assert.deepEqual(desk.start(USER), { ok: false, reason: 'closed', nextAt: windowStart(windowAt(clock.time) + 1), poll: { name: perfect.souls.find((soul) => soul.shared).name, all: 1, votes: { up: 1, down: 0, back: 0 } } });

  clock.time += WINDOW_MS;
  const awful = play(desk, (soul) => (soul.shared ? 'back' : wrongFor(soul.answer)));
  assert.equal(awful.result.right, 0);
  assert.equal(awful.result.pay, PAY.base);
  assert.equal(awful.result.rested, false);
  assert.equal(rests.count, 1);

  // The one with no right answer never counts, so the fourth right one is what makes it good.
  clock.time += WINDOW_MS;
  let right = 0;
  const enough = play(desk, (soul) => (soul.shared || right >= GOOD_SHIFT ? wrongFor(soul.answer) : (right += 1, soul.answer)));
  assert.equal(enough.result.right, GOOD_SHIFT);
  assert.equal(enough.result.rested, true);
});

test('a mistake writes a letter, which is on the desk next time and then gone', () => {
  const { desk, clock } = fakes();
  let missed = '';
  play(desk, (soul) => {
    if (soul.shared || missed) return soul.answer || 'up';
    missed = soul.name.filter(Boolean).join(' ');
    return wrongFor(soul.answer);
  });
  clock.time += WINDOW_MS;
  const { view } = desk.start(USER);
  assert.equal(view.letter.name, missed);
  assert.match(view.letter.text, /\{name\}/);
  play(desk);
  clock.time += WINDOW_MS;
  assert.equal(desk.start(USER).view.letter, null);
});

test('double presses, wrong moments and somebody without an envelope change nothing', () => {
  const { desk } = fakes();
  const { view } = desk.start(USER);
  assert.equal(view.soul, null);
  assert.equal(desk.act(USER, view.id, 'up', -1).reason, 'ignored');
  const first = desk.act(USER, view.id, 'next', -1).view;
  assert.equal(desk.act(USER, view.id, 'next', -1).reason, 'ignored');
  assert.equal(desk.act(USER, view.id, 'next', 0).reason, 'ignored');
  if (!first.soul.bribe) assert.equal(desk.act(USER, view.id, 'take', 0).reason, 'ignored');
  assert.equal(desk.act(USER, view.id, 'sideways', 0).reason, 'ignored');
  const looked = desk.act(USER, view.id, 'look', 0).view;
  assert.equal(looked.looks, LOOKS - 1);
  assert.equal(looked.looked, true);
  assert.equal(desk.act(USER, view.id, 'look', 0).reason, 'ignored');
  assert.ok(desk.act(USER, view.id, 'up', 0).ok);
  assert.equal(desk.act(USER, view.id, 'down', 0).reason, 'ignored');
  assert.equal(desk.act(OTHER_USER, view.id, 'next', 0).reason, 'gone');
});

test('a shift left in the middle is still there after a restart, with its own list, and the new one opens right after it', () => {
  const { desk, make, clock } = fakes();
  const { view } = desk.start(USER);
  desk.act(USER, view.id, 'next', -1);
  desk.act(USER, view.id, 'up', 0);
  clock.time += 2 * WINDOW_MS;
  const later = make();
  const resumed = later.start(USER);
  assert.equal(resumed.resumed, true);
  assert.equal(resumed.view.stamped.verdict, 'up');
  assert.deepEqual(resumed.view.rules.map(({ id }) => id), view.rules.map(({ id }) => id));
  let result = later.act(USER, view.id, 'next', 0);
  while (!result.done) {
    result = later.act(USER, view.id, 'down', result.view.at);
    if (!result.done) result = later.act(USER, view.id, 'next', result.view.at);
  }
  assert.equal(result.nextAt, null);
  assert.equal(later.start(USER).ok, true);
});

test('an envelope opens the lift up, pays, and sometimes costs double', () => {
  const { desk, money, clock } = fakes();
  const outcomes = new Set();
  for (let turn = 0; turn < 200 && outcomes.size < 2; turn += 1) {
    clock.time += WINDOW_MS;
    let taken = 0;
    const { result, souls } = play(desk, (soul) => {
      if (!soul.bribe) return soul.answer || 'up';
      taken = soul.bribe;
      return 'take';
    });
    if (!taken) continue;
    const briber = souls.find((soul) => soul.bribe);
    assert.notEqual(briber.answer, 'up');
    assert.equal(briber.had, 'envelope');
    assert.ok(taken >= BRIBE.min && taken <= BRIBE.max);
    assert.equal(result.right, SOULS - 1);
    assert.equal(result.bribes, taken);
    assert.equal(money.paid.at(-1), result.pay + taken);
    assert.ok(result.fine === 0 || result.fine === taken * BRIBE.fine);
    assert.ok(result.inspection);
    outcomes.add(result.fine > 0);
  }
  assert.equal(outcomes.size, 2);
});

test('everybody gets the same one with no right answer, and sees how the others stamped it', () => {
  const { desk, data, clock } = fakes();
  const stamps = [];
  const stampShared = (verdict, user) => {
    let { view } = desk.start(user);
    let result = desk.act(user, view.id, 'next', -1);
    for (;;) {
      ({ view } = result);
      if (view.soul.shared) {
        stamps.push([view.soul.name.join(' '), desk.act(user, view.id, verdict, view.at).view.stamped]);
        return;
      }
      desk.act(user, view.id, 'up', view.at);
      result = desk.act(user, view.id, 'next', view.at);
    }
  };
  ['up', 'down', 'down'].forEach((verdict, index) => stampShared(verdict, `90000000000000001${index}`));
  assert.equal(new Set(stamps.map(([name]) => name)).size, 1);
  assert.deepEqual(stamps.map(([, stamped]) => stamped), [
    { verdict: 'up', all: 1, votes: { up: 1, down: 0, back: 0 } },
    { verdict: 'down', all: 2, votes: { up: 1, down: 1, back: 0 } },
    { verdict: 'down', all: 3, votes: { up: 1, down: 2, back: 0 } },
  ]);
  // The next day opens with how it ended.
  clock.time += WINDOW_MS;
  assert.deepEqual(desk.start(USER).view.yesterday, { name: stamps[0][0].split(' '), all: 3, votes: { up: 1, down: 2, back: 0 } });
  // The counts of long ago are thrown away, and so are the ones from when the list changed every three hours.
  data.set('window:165433', { up: 1, down: 0, back: 0 });
  for (let turn = 0; turn < 40; turn += 1) { clock.time += WINDOW_MS; play(desk, undefined, OTHER_USER); }
  assert.ok([...data.keys()].filter((key) => key.startsWith('day:')).length <= 5);
  assert.ok(!data.has('window:165433'));
});

test('somebody who meets the person of the day twice has one vote, the later one', () => {
  const { desk } = fakes();
  play(desk);
  desk.clearCooldown(USER);
  play(desk, (soul) => soul.answer || 'back');
  assert.deepEqual(desk.start(USER).poll.votes, { up: 0, down: 0, back: 1 });
});

test('a shift left open from when the list changed every three hours can be finished, and today is open after it', () => {
  const { desk, data, clock } = fakes();
  desk.start(USER);
  const record = data.get(USER);
  record.window = record.open.window = windowAt(clock.time) * 8 + 4;
  assert.equal(desk.start(USER).view.changesAt, windowStart(windowAt(clock.time) + 1));
  assert.equal(play(desk).result.nextAt, null);
  assert.equal(desk.start(USER).ok, true);
  play(desk);
  assert.equal(desk.start(USER).poll.all, 1);
});

test('the owner can open the desk again at once', () => {
  const { desk } = fakes();
  play(desk);
  assert.equal(desk.start(USER).ok, false);
  desk.clearCooldown(USER);
  assert.equal(desk.start(USER).ok, true);
  desk.clearCooldown(OTHER_USER);
});

test('the desk is drawn small and quickly, and looks different after the stamp', async () => {
  const { souls } = play(fakes().desk);
  const pictures = await Promise.all(['', 'up', 'down', 'back'].map((verdict) => renderDeskImage({ soul: souls[0], serving: 4_812_345, verdict })));
  assert.equal(new Set(pictures.map((png) => png.toString('base64'))).size, 4);
  for (const png of pictures) {
    const { width, height, format } = await sharp(png).metadata();
    assert.deepEqual({ width, height, format }, { width: 1200, height: 624, format: 'png' });
    assert.ok(png.length < 60_000, `${png.length}`);
  }
  await renderDeskImage({ soul: souls.find((soul) => soul.shared), serving: 1 });
});

function interactionFor(customId, user = USER) {
  const answers = [];
  const note = (kind) => async (payload) => { answers.push([kind, payload]); };
  return {
    answers,
    interaction: { customId, user: { id: user }, message: { flags: new discord.MessageFlagsBitField(discord.MessageFlags.IsComponentsV2) }, reply: note('reply'), deferReply: note('deferReply'), deferUpdate: note('deferUpdate'), editReply: note('editReply') },
  };
}

test('the whole shift on cards: the list, seven files, seven stamps and the report, all within what Discord allows', async () => {
  for (const seed of [3, 11, 29]) {
    const { desk, clock } = fakes({ random: seeded(seed) });
    const [command] = createAfterlifeCommands({ ...discord, afterlife: desk });
    clock.time += seed * WINDOW_MS;
    const opened = interactionFor();
    await command.execute(opened.interaction);
    let card = opened.answers.at(-1)[1];
    assert.equal(sceneOf(card), 'attachment://afterlife.png');
    assert.match(textOf(card), /1\. \*\*Back:\*\*[\s\S]*5\. \*\*Everybody else:\*\*/);
    const press = async (label) => {
      const button = buttonsOf(card).find((one) => one.label.startsWith(label));
      assert.ok(button && !button.disabled, label);
      const { interaction, answers } = interactionFor(button.custom_id);
      await command.handleComponent(interaction);
      assert.deepEqual(answers.map(([kind]) => kind), ['deferUpdate', 'editReply']);
      [, card] = answers[1];
      assert.ok(textOf(card).length <= 4000);
      assert.ok(buttonsOf(card).every(({ custom_id: id, label: words }) => id.length <= 100 && words.length <= 80));
    };
    await press('Call the first one');
    for (let at = 0; at < SOULS + 1; at += 1) {
      const { soul } = desk.start(USER).view;
      assert.equal(sceneOf(card), 'attachment://desk.png');
      assert.equal(card.files.length, 1);
      assert.ok(textOf(card).includes(soul.story));
      if (!soul.shared) {
        assert.ok(!textOf(card).includes(soul.pocket));
        if (at < LOOKS) {
          await press('Closer look');
          assert.ok(textOf(card).includes(soul.pocket));
        }
      }
      await press({ up: 'Up', down: 'Down', back: 'Send back' }[soul.answer || 'back']);
      assert.match(textOf(card), soul.shared ? /first clerk/ : /Right\.\*\* Line \d: /);
      if (at < SOULS) await press('Next');
    }
    assert.match(textOf(card), /Shift over: 6 of 6 right[\s\S]*\+1500 🍞/);
    assert.equal(buttonsOf(card).length, 0);

    const again = interactionFor();
    await command.execute(again.interaction);
    assert.equal(again.answers[0][0], 'reply');
    assert.match(again.answers[0][1].content, /next one goes up <t:\d+:R>/);
    assert.match(again.answers[0][1].content, /`█{10} 100%` Back\n-# 1 clerk so far/);
    clock.time += WINDOW_MS;
    const tomorrow = interactionFor();
    await command.execute(tomorrow.interaction);
    assert.match(textOf(tomorrow.answers.at(-1)[1]), /Yesterday everybody met [\s\S]*`█{10} 100%` Back\n-# 1 clerk decided/);
    assert.ok(textOf(tomorrow.answers.at(-1)[1]).length <= 4000);
  }
});

test('the desk belongs to whoever opened it, and a card from a finished shift says so', async () => {
  const { desk } = fakes();
  const [command] = createAfterlifeCommands({ ...discord, afterlife: desk });
  const { view } = desk.start(USER);
  const stranger = interactionFor(`afterlife:${USER}:${view.id}:next:-1`, OTHER_USER);
  await command.handleComponent(stranger.interaction);
  assert.match(stranger.answers[0][1].content, /This desk is taken/);
  const old = interactionFor(`afterlife:${USER}:old-1:up:3`);
  await command.handleComponent(old.interaction);
  assert.match(old.answers[0][1].content, /shift is over/);
  const twice = interactionFor(`afterlife:${USER}:${view.id}:next:4`);
  await command.handleComponent(twice.interaction);
  assert.deepEqual(twice.answers.map(([kind]) => kind), ['deferUpdate']);
});
