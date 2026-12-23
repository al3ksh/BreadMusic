const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

// The economy opens its database on load, so load it from a throwaway folder.
const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-work-'));
process.chdir(tempDir);

const { createWork, scoreOf, RANKS, REAL_NOTE, COOLDOWN_MS, OPEN_MS, PATIENCE_MS, BASE_SHARE } = require('../src/games/work');
const { createWorkCommands } = require('../src/commands/domains/work');
const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const USER = '900000000000000001';
const OTHER = '900000000000000002';

function seeded(seed = 7) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

function fakes({ random = seeded(), good = 0 } = {}) {
  const data = new Map(good ? [[USER, { good }]] : []);
  const store = { get: (key) => (data.has(key) ? structuredClone(data.get(key)) : undefined), set: (key, value) => data.set(key, structuredClone(value)) };
  const money = { balance: 0, paid: [] };
  const economy = {
    getBalance: () => money.balance,
    addBalance: (id, amount) => {
      money.paid.push(amount);
      money.balance += amount;
      return money.balance;
    },
  };
  const clock = { time: 1_000_000 };
  const work = createWork({ store, economy, now: () => clock.time, random });
  /** Starts shifts until one of this kind comes up. */
  const shift = (kind) => {
    for (let turn = 0; turn < 100; turn += 1) {
      clock.time += COOLDOWN_MS;
      const { view } = work.start(USER);
      if (view.game.kind === kind) return view;
    }
    throw new Error(`no ${kind}`);
  };
  return { work, data, money, clock, shift };
}

function perfect({ work }, { id, game }) {
  if (game.kind === 'order') {
    work.act(USER, id, 'ready', 0);
    return game.wanted.map((index) => work.act(USER, id, 'add', index)).at(-1);
  }
  if (game.kind === 'oven') {
    for (let minute = 0; minute < game.burnsAt - 1; minute += 1) work.act(USER, id, 'wait', minute);
    return work.act(USER, id, 'take', game.burnsAt - 1);
  }
  return game.rounds.map(({ answer }, round) => work.act(USER, id, `say${round}`, answer)).at(-1);
}

test('one shift an hour, never the same game twice in a row', () => {
  const { work, clock } = fakes();
  const kinds = [];
  for (let turn = 0; turn < 60; turn += 1) {
    const started = work.start(USER);
    kinds.push(started.view.game.kind);
    assert.deepEqual(work.start(USER), { ok: false, reason: 'cooldown', retryAt: clock.time + COOLDOWN_MS });
    clock.time += COOLDOWN_MS;
  }
  assert.equal(new Set(kinds).size, 3);
  assert.ok(kinds.every((kind, index) => kind !== kinds[index - 1]));
  assert.equal(work.start(OTHER).ok, true);
});

for (const kind of ['order', 'oven', 'till']) {
  test(`a perfect shift at the ${kind} pays in full, and only once`, () => {
    const game = fakes();
    const view = game.shift(kind);
    const result = perfect(game, view);
    assert.equal(result.done, true);
    assert.equal(result.score, 1);
    assert.equal(result.pay, RANKS[0].pay);
    assert.equal(result.left, RANKS[1].at - 1);
    assert.deepEqual(game.money.paid, [RANKS[0].pay]);
    for (const action of ['add', 'take', 'wait', 'say2']) assert.deepEqual(game.work.act(USER, view.id, action, 0), { ok: false, reason: 'gone' });
    assert.equal(game.work.expire(USER, view.id).ok, false);
    assert.deepEqual(game.money.paid, [RANKS[0].pay]);
  });
}

test('the order: nothing counts before the note is gone, a slip is forgiven, a mistake ends it', () => {
  const { work, shift } = fakes();
  const { id, game } = shift('order');
  assert.equal(work.act(USER, id, 'add', game.wanted[0]).reason, 'ignored');
  assert.equal(work.act(USER, id, 'ready', 0).view.game.hidden, true);
  assert.equal(work.act(USER, id, 'ready', 0).reason, 'ignored', 'the timer comes after the button');
  assert.equal(work.act(USER, id, 'add', game.wanted[0]).view.game.right, 1);
  assert.equal(work.act(USER, id, 'add', game.wanted[0]).reason, 'ignored');
  assert.equal(work.act(USER, id, 'add', 99).reason, 'ignored');
  const result = work.act(USER, id, 'add', game.wanted[2]);
  assert.equal(result.done, true);
  assert.equal(result.score, 1 / game.wanted.length);
  assert.equal(result.counted, false);
});

test('the oven: a double press bakes once, too long burns, too early sells for less', () => {
  const { work, shift } = fakes();
  const { id, game } = shift('oven');
  assert.equal(work.act(USER, id, 'wait', 0).view.game.waited, 1);
  assert.equal(work.act(USER, id, 'wait', 0).reason, 'ignored');
  let last;
  for (let minute = 1; minute < game.burnsAt; minute += 1) last = work.act(USER, id, 'wait', minute);
  assert.equal(last.done, true);
  assert.equal(last.score, 0);
  assert.equal(last.pay, Math.round(RANKS[0].pay * BASE_SHARE));
  assert.equal(scoreOf({ kind: 'oven', burnsAt: 4, waited: 2 }), 0.8);
  assert.equal(scoreOf({ kind: 'oven', burnsAt: 6, waited: 0 }), 0.2);
});

test('the till: slow counts half, wrong counts nothing, an old button does nothing', () => {
  const { work, clock, shift } = fakes();
  const { id, game } = shift('till');
  clock.time += PATIENCE_MS + 1;
  assert.equal(work.act(USER, id, 'say0', game.rounds[0].answer).view.game.points, 0.5);
  assert.equal(work.act(USER, id, 'say0', game.rounds[0].answer).reason, 'ignored');
  assert.equal(work.act(USER, id, 'say1', 9).reason, 'ignored');
  assert.equal(work.act(USER, id, 'say1', (game.rounds[1].answer + 1) % 4).view.game.points, 0.5);
  assert.equal(work.act(USER, id, 'say2', game.rounds[2].answer).score, 1.5 / 3);
});

test('the till always has four different sums with one right answer, and one round of notes', () => {
  const { work, clock } = fakes();
  let seen = 0;
  for (let turn = 0; turn < 900; turn += 1) {
    clock.time += COOLDOWN_MS;
    const { game } = work.start(USER).view;
    if (game.kind !== 'till') continue;
    seen += 1;
    assert.equal(game.rounds.filter(({ options }) => options.includes(REAL_NOTE)).length, 1);
    for (const { question, options, answer } of game.rounds) {
      assert.equal(options.length, 4);
      if (options.includes(REAL_NOTE)) {
        assert.deepEqual(options.map((option) => option !== REAL_NOTE), [0, 1, 2, 3].map((index) => index === answer));
        continue;
      }
      assert.equal(new Set(options).size, 4);
      const [count, each, extra, paid] = question.match(/^(\d+) \w+ at (\d+) and one \w+ at (\d+)\. They hand you (\d+)\./).slice(1).map(Number);
      assert.equal(Number(options[answer]), paid - count * each - extra);
      assert.ok(options.every((option) => Number(option) > 0));
    }
  }
  assert.ok(seen > 200);
});

test('good shifts lead to a promotion and better pay, bad ones never take a rank away', () => {
  const game = fakes({ good: RANKS[1].at - 1 });
  const promoted = perfect(game, game.shift('oven'));
  assert.equal(promoted.promoted, true);
  assert.equal(promoted.rank.title, RANKS[1].title);
  assert.equal(promoted.pay, RANKS[0].pay, 'the shift was still worked at the old rank');
  const view = game.shift('order');
  game.work.act(USER, view.id, 'ready', 0);
  const bad = game.work.act(USER, view.id, 'add', view.game.wanted[1]);
  assert.equal(bad.rank.title, RANKS[1].title);
  assert.equal(bad.promoted, false);

  const top = fakes({ good: 5000 });
  const last = perfect(top, top.shift('order'));
  assert.deepEqual([last.left, last.nextTitle, last.pay], [0, null, RANKS.at(-1).pay]);
});

test('a shift nobody finishes pays nothing and counts for nothing', () => {
  const { work, clock, money, shift, data } = fakes({ good: 3 });
  const { id } = shift('oven');
  clock.time += OPEN_MS;
  const result = work.act(USER, id, 'take', 0);
  assert.deepEqual([result.done, result.expired, result.pay], [true, true, 0]);
  assert.deepEqual(money.paid, []);
  assert.equal(data.get(USER).good, 3);
});

function commandFor(game) {
  return createWorkCommands({ ...discord, BRAND_COLORS: { primary: 0x7771b1 }, work: game.work })[0];
}

function press(customId, userId) {
  const seen = { replies: [], updates: [], deferred: 0 };
  return Object.assign(seen, {
    customId,
    user: { id: userId },
    reply: async (message) => seen.replies.push(message),
    update: async (message) => seen.updates.push(message),
    editReply: async (message) => seen.updates.push(message),
    deferUpdate: async () => { seen.deferred += 1; },
  });
}

const textOf = (message) => JSON.stringify(message.embeds[0].toJSON());
const buttonsOf = (message) => message.components.flatMap((row) => row.toJSON().components);

test('every shift can be played to the end with its buttons, and says nothing it should not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const random = seeded(11);
  const game = fakes({ random });
  const command = commandFor(game);
  const ended = new Set();
  for (let turn = 0; turn < 150; turn += 1) {
    game.clock.time += COOLDOWN_MS;
    const slash = press('', USER);
    await command.execute(slash);
    let message = slash.replies[0];
    for (let step = 0; message.components.length; step += 1) {
      assert.ok(step < 12, 'a shift is short');
      const buttons = buttonsOf(message);
      assert.equal(new Set(buttons.map(({ custom_id }) => custom_id)).size, buttons.length);
      assert.ok(buttons.every(({ custom_id, label }) => custom_id.length <= 100 && label.length <= 80));
      const open = buttons.filter(({ disabled }) => !disabled);
      const click = press(open[Math.floor(random() * open.length)].custom_id, USER);
      await command.handleComponent(click);
      assert.equal(click.updates.length, 1);
      message = click.updates[0];
    }
    const text = textOf(message);
    assert.ok(!/undefined|NaN|null|\[object|\u2014/.test(text), text);
    ended.add(message.embeds[0].toJSON().title);
  }
  assert.deepEqual([...ended].sort(), ['The order', 'The oven', 'The till']);
});

test('the note goes away by itself, and an abandoned shift closes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fakes();
  const command = commandFor(game);
  let slash;
  do {
    game.clock.time += COOLDOWN_MS;
    slash = press('', USER);
    await command.execute(slash);
  } while (slash.replies[0].embeds[0].toJSON().title !== 'The order');
  assert.match(textOf(slash.replies[0]), /1\. /);
  t.mock.timers.tick(6000);
  assert.equal(slash.updates.length, 1);
  assert.doesNotMatch(textOf(slash.updates[0]), /1\. /);
  t.mock.timers.tick(OPEN_MS);
  assert.equal(slash.updates.length, 2);
  assert.match(textOf(slash.updates[1]), /wandered off/);
  assert.deepEqual(slash.updates[1].components, []);
});

test('nobody can work somebody else\'s shift, and a second /work says when the next one is', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const command = commandFor(fakes());
  const slash = press('', USER);
  await command.execute(slash);
  const stranger = press(buttonsOf(slash.replies[0])[0].custom_id, OTHER);
  await command.handleComponent(stranger);
  assert.equal(stranger.updates.length, 0);
  assert.match(stranger.replies[0].content, /somebody else's shift/);
  const again = press('', USER);
  await command.execute(again);
  assert.match(again.replies[0].content, /Your next shift starts <t:\d+:R>/);
});

test('someone who follows the smell earns well at the oven, and guessing earns less', () => {
  // Out of the oven at the first bad smell, or always after two minutes.
  const average = (strategy) => {
    const game = fakes({ random: seeded(3) });
    let sum = 0;
    for (let turn = 0; turn < 400; turn += 1) {
      const { id, game: oven } = game.shift('oven');
      let state = oven;
      let result;
      while (!result?.done) {
        result = game.work.act(USER, id, strategy(state) ? 'take' : 'wait', state.waited);
        state = result.view?.game;
      }
      sum += result.score;
    }
    return sum / 400;
  };
  const nose = average(({ waited, smell }) => waited >= 2 && /grey line|dark|campfire|alarm/.test(smell));
  const habit = average(({ waited }) => waited === 2);
  assert.ok(nose > habit + 0.02, `${nose} against ${habit}`);
  assert.ok(nose < 0.95);
});

