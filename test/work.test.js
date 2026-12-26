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

const { createWork, scoreOf, INGREDIENTS, RANKS, REST_MS, ENERGY, OPEN_MS, BASE_SHARE, TILL_ROUNDS, PACK, PANTRY, COFFEE, STREAK_MS } = require('../src/games/work');
const { createShifts, holds, linesWithOneLiar, safeRoute, straightCakes, CAKE, NEED_KINDS, PHONE_RULES, ROAD } = require('../src/games/shifts');
const { createTill, NOTES, SHOP, SWAPS } = require('../src/games/till');
const { createWorkCommands } = require('../src/commands/domains/work');
const { closeDatabases } = require('../src/state/sqliteStore');
const { buttonsOf, textOf } = require('./helpers/cards');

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
    hasBalance: (id, amount) => money.balance >= amount,
    removeBalance: (id, amount) => (money.balance -= amount),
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
    for (let turn = 0; turn < 500; turn += 1) {
      clock.time += REST_MS;
      const { view } = work.start(USER);
      // A rush pays double, which would only get in the way of the sums here.
      if (view.game.kind === kind && !view.rush) return view;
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
  if (game.kind === 'pack') return game.tray.flatMap((index, cell) => (index === game.wanted ? [work.act(USER, id, 'pack', cell)] : [])).at(-1);
  if (game.kind === 'recipe') return game.secret.map((index) => work.act(USER, id, 'mix', index)).at(-1);
  if (game.kind === 'pantry') return work.act(USER, id, 'look', game.at);
  if (game.kind === 'phone') {
    game.counts.forEach((count, item) => work.act(USER, id, `one${item}`, count));
    return work.act(USER, id, 'send', 0);
  }
  if (game.kind === 'queue') return game.line.slice(0, 3).map((seat) => work.act(USER, id, 'call', seat)).at(-1);
  if (game.kind === 'delivery') return safeRoute(game).map((cell) => work.act(USER, id, 'drive', cell)).at(-1);
  if (game.kind === 'cake') return straightCakes(game.weights)[0].map((side, step) => work.act(USER, id, `put${step}`, side)).at(-1);
  if (game.kind === 'complaint') return game.needs.map((need, round) => work.act(USER, id, `say${round}`, NEED_KINDS.indexOf(need))).at(-1);
  return game.rounds.map(({ answer }, round) => work.act(USER, id, `say${round}`, answer)).at(-1);
}

test('shifts come one after another until the energy is gone, and every game comes up before any comes back', () => {
  const { work, clock } = fakes();
  const kinds = [];
  for (let turn = 0; turn < 200; turn += 1) {
    const started = work.start(USER);
    kinds.push(started.view.game.kind);
    assert.equal(work.start(USER).reason, 'open');
    clock.time += REST_MS;
  }
  for (let round = 0; round + 11 <= kinds.length; round += 11) assert.equal(new Set(kinds.slice(round, round + 11)).size, 11);
  assert.ok(kinds.every((kind, index) => kind !== kinds[index - 1]));

  const at = clock.time;
  const finishOne = (user) => work.expire(user, work.start(user).view.id);
  for (let turn = 0; turn < ENERGY; turn += 1) assert.equal(finishOne(OTHER).energy.left, ENERGY - 1 - turn);
  const tired = work.start(OTHER);
  assert.deepEqual([tired.ok, tired.reason, tired.retryAt], [false, 'tired', at + REST_MS]);
  clock.time = at + REST_MS;
  assert.equal(finishOne(OTHER).ok, true);
  assert.equal(work.start(OTHER).reason, 'tired');
  clock.time += 100 * REST_MS;
  assert.deepEqual(work.energy(OTHER), { left: ENERGY, max: ENERGY, nextAt: null, coffeeAt: COFFEE.everyMs, coffee: false }, 'rest never adds up above full');
});

test('one coffee a day brings energy back, for money, and never above full', () => {
  const { work, clock, money } = fakes();
  clock.time += COFFEE.everyMs;
  assert.equal(work.coffee(USER).reason, 'rested');
  for (let turn = 0; turn < ENERGY; turn += 1) work.expire(USER, work.start(USER).view.id);
  assert.equal(work.coffee(USER).reason, 'short');
  money.balance = 100;
  assert.equal(work.coffee(USER).energy.left, COFFEE.energy);
  assert.equal(money.balance, 100 - COFFEE.price);
  assert.equal(work.coffee(USER).reason, 'empty');
  work.clearCooldown(USER);
  assert.equal(work.energy(USER).left, ENERGY);
});

test('good shifts in a row pay more, up to a limit, and a long break or a bad one starts over', () => {
  const game = fakes({ random: () => 0.5 });
  const play = () => perfect(game, game.work.start(USER).view).bonus;
  assert.deepEqual([play(), play(), play(), play(), play()], [1, 1.1, 1.2, 1.3, 1.3]);
  game.clock.time += STREAK_MS + REST_MS;
  assert.equal(play(), 1);
  game.clock.time += STREAK_MS;
  assert.equal(play(), 1.1);
});

test('the next button starts one shift however often it is pressed', () => {
  const { work } = fakes();
  const { shifts } = work.expire(USER, work.start(USER).view.id);
  assert.equal(work.start(USER, shifts).ok, true);
  assert.equal(work.start(USER, shifts).reason, 'ignored');
});

test('the box: wrong ones cost, too many end it, and a late box is not a good shift', () => {
  const game = fakes();
  const box = game.shift('pack');
  assert.equal(box.game.tray.filter((index) => index === box.game.wanted).length, PACK.wanted);
  const wrong = box.game.tray.flatMap((index, cell) => (index === box.game.wanted ? [] : [cell]));
  assert.equal(game.work.act(USER, box.id, 'pack', wrong[0]).done, false);
  assert.equal(game.work.act(USER, box.id, 'pack', wrong[0]).reason, 'ignored');
  assert.equal(game.work.act(USER, box.id, 'pack', 99).reason, 'ignored');
  game.work.act(USER, box.id, 'pack', wrong[1]);
  assert.deepEqual([game.work.act(USER, box.id, 'pack', wrong[2])].map(({ done, score }) => [done, score]), [[true, 0]]);
  const late = game.shift('pack');
  game.clock.time += PACK.ms + 1;
  assert.deepEqual([perfect(game, late)].map(({ score, counted }) => [score, counted]), [[PACK.late, false]]);
});

test('the recipe: honest clues, one step back, and the fifth wrong mix ends it', () => {
  const { work, shift } = fakes();
  const { id, game } = shift('recipe');
  const [a, b, c] = game.secret;
  assert.equal(work.act(USER, id, 'undo', 0).reason, 'ignored');
  work.act(USER, id, 'mix', c);
  assert.equal(work.act(USER, id, 'mix', c).reason, 'ignored');
  assert.deepEqual(work.act(USER, id, 'undo', 0).view.game.guess, []);
  let last;
  for (let turn = 0; turn < 5; turn += 1) last = [b, a, c].map((index) => work.act(USER, id, 'mix', index)).at(-1);
  assert.deepEqual(last.game.guesses[0], { guess: [b, a, c] });
  assert.deepEqual([last.done, last.score], [true, 0.2]);
});

test('the pantry: the number is the way there, so nobody has to guess', () => {
  const { work, shift } = fakes();
  for (let turn = 0; turn < 40; turn += 1) {
    const { id } = shift('pantry');
    let left = Array.from({ length: PANTRY.width * PANTRY.height }, (_, cell) => cell);
    const steps = (one, two) => Math.abs((one % PANTRY.width) - (two % PANTRY.width)) + Math.abs(Math.floor(one / PANTRY.width) - Math.floor(two / PANTRY.width));
    let result;
    while (!result?.done) {
      const cell = left[0];
      result = work.act(USER, id, 'look', cell);
      const seen = (result.game || result.view.game).looked.at(-1).steps;
      left = left.filter((other) => steps(cell, other) === seen);
    }
    assert.equal(result.game.found, true);
  }
});

for (const kind of ['order', 'oven', 'till', 'pack', 'recipe', 'pantry', 'phone', 'queue', 'delivery', 'cake', 'complaint']) {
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

test('the phone: only the last word counts, everything has to be answered, and a lost caller costs', () => {
  const { work, shift, clock } = fakes();
  for (let turn = 0; turn < 60; turn += 1) {
    const { game } = shift('phone');
    assert.ok(game.counts.every((count) => Number.isInteger(count) && count >= 0 && count <= PHONE_RULES.most) && game.counts.some(Boolean));
    assert.ok(game.said.length >= 5 && game.said.every((line) => /^[A-Z]/.test(line) && !/[{}]|undefined/.test(line)), game.said.join(' '));
    assert.ok(game.said.slice(0, -2).every((line) => !/as many|same as/i.test(line)), 'nothing changes after "as many as"');
  }
  const { id, game } = shift('phone');
  work.act(USER, id, 'one0', game.counts[0]);
  assert.equal(work.act(USER, id, 'one0', game.counts[0]).reason, 'ignored');
  assert.equal(work.act(USER, id, 'one0', 9).reason, 'ignored');
  assert.equal(work.act(USER, id, 'send', 0).reason, 'ignored');
  work.act(USER, id, 'one1', game.counts[1]);
  work.act(USER, id, 'one2', game.counts[2]);
  clock.time += PHONE_RULES.ms + 1;
  assert.equal(work.act(USER, id, 'send', 0).score, PHONE_RULES.late);
});

test('the queue: one liar, one order that fits, and no way to be sure of two', () => {
  const { work, shift } = fakes();
  for (let turn = 0; turn < 60; turn += 1) {
    const { line, liar, claims } = shift('queue').game;
    assert.deepEqual(linesWithOneLiar(claims), [line]);
    assert.deepEqual(claims.filter((claim) => !holds(claim, line)).map(({ by }) => by), [liar]);
    assert.equal(new Set(claims.map(({ by }) => by)).size, 4);
  }
  const { id, game } = shift('queue');
  assert.equal(work.act(USER, id, 'undo', 0).reason, 'ignored');
  const [a, b, c, d] = game.line;
  work.act(USER, id, 'call', a);
  assert.equal(work.act(USER, id, 'call', a).reason, 'ignored');
  work.act(USER, id, 'call', b);
  assert.deepEqual(work.act(USER, id, 'call', d).view.game.tried, [{ line: [a, b, d, c], right: 2 }]);
  assert.equal(perfect({ work }, { id, game }).score, 0.8);
});

test('the queue: the puzzle kept for a bad run of the dice is a fair one too', () => {
  // Everybody would make the same claim, so nothing that is dealt is ever good enough.
  const { deals } = createShifts({ below: () => 0, pick: (list) => list[0], between: (min) => min, shuffle: (list) => [...list], now: () => 0 });
  const { line, liar, claims } = deals.queue();
  assert.deepEqual(linesWithOneLiar(claims), [line]);
  assert.deepEqual(claims.filter((claim) => !holds(claim, line)).map(({ by }) => by), [liar]);
});

test('the delivery: always possible, never by accident, and the goose bites', () => {
  const { work, shift } = fakes();
  for (let turn = 0; turn < 60; turn += 1) {
    const { game } = shift('delivery');
    assert.ok(safeRoute(game).length < game.fuel);
    assert.equal(new Set([game.van, game.door, game.goose, ...game.rocks]).size, 3 + ROAD.rocks);
  }
  let bitten;
  while (!bitten) {
    const { id, game } = shift('delivery');
    let state = game;
    let result;
    // Straight at the goose, as long as there is a road.
    while (!result?.done) {
      const near = [state.van + 1, state.van - 1, state.van + ROAD.width, state.van - ROAD.width];
      const steps = near.map((cell) => ({ cell, result: null })).sort((one, two) => Math.abs(one.cell - state.goose) - Math.abs(two.cell - state.goose));
      for (const { cell } of steps) {
        result = work.act(USER, id, 'drive', cell);
        if (result.ok) break;
      }
      assert.ok(result.ok, 'there is always a way to go on');
      state = result.view?.game ?? result.game;
      assert.ok(![state.door, state.van, ...state.rocks].includes(state.goose));
    }
    if (!result.game.loaves) bitten = result;
  }
  assert.equal(bitten.score, 0);
});

test('the cake: it can always stand straight, a double press puts up one thing, and too much on one side ends it', () => {
  const { work, shift } = fakes();
  for (let turn = 0; turn < 60; turn += 1) assert.ok(straightCakes(shift('cake').game.weights).length > 1);
  const { id, game } = shift('cake');
  assert.equal(work.act(USER, id, 'put0', 1).view.game.lean, 0);
  assert.equal(work.act(USER, id, 'put0', 1).reason, 'ignored');
  assert.equal(work.act(USER, id, 'put1', 1).reason, 'ignored', 'the middle has room for one');
  let result;
  for (let step = 1; !result?.done; step += 1) result = work.act(USER, id, `put${step}`, 0);
  assert.ok(result.game.lean < -CAKE.tilt || result.game.sides.length === game.weights.length);
  assert.equal(result.score, result.game.fallen ? 0 : CAKE.worth[-result.game.lean]);
});

test('the complaint: every round wants something else, and an old button does nothing', () => {
  const { work, shift } = fakes();
  const { id, game } = shift('complaint');
  assert.equal(new Set(game.needs).size, game.needs.length);
  const right = game.needs.map((need) => NEED_KINDS.indexOf(need));
  assert.equal(work.act(USER, id, 'say0', right[0]).view.game.points, 1);
  assert.equal(work.act(USER, id, 'say0', right[0]).reason, 'ignored');
  assert.equal(work.act(USER, id, 'say1', 9).reason, 'ignored');
  work.act(USER, id, 'say1', right[0]);
  assert.equal(work.act(USER, id, 'say2', right[2]).score, 0.75);
});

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
  clock.time += game.rounds[0].ms + 1;
  assert.equal(work.act(USER, id, 'say0', game.rounds[0].answer).view.game.points, 0.5);
  assert.equal(work.act(USER, id, 'say0', game.rounds[0].answer).reason, 'ignored');
  assert.equal(work.act(USER, id, 'say1', 9).reason, 'ignored');
  assert.equal(work.act(USER, id, 'say1', (game.rounds[1].answer + 1) % 4).view.game.points, 0.5);
  assert.equal(work.act(USER, id, 'say2', game.rounds[2].answer).score, 1.5 / 3);
});

test('the till: three different problems a shift, and all nine before one comes back', () => {
  const { work, clock, shift, data } = fakes();
  const seen = [];
  while (seen.length < 90) {
    clock.time += REST_MS;
    const { game } = work.start(USER).view;
    if (game.kind !== 'till') continue;
    assert.equal(game.rounds.length, TILL_ROUNDS);
    assert.equal(new Set(game.rounds.map(({ customer }) => customer)).size, TILL_ROUNDS);
    seen.push(...game.rounds.map(({ task }) => task));
  }
  for (let round = 0; round < seen.length; round += 9) assert.equal(new Set(seen.slice(round, round + 9)).size, 9);
  // A pile saved before a game was renamed or taken out does not get anybody stuck.
  data.set(USER, { ...data.get(USER), open: null, tired: 0, pile: ['gone', 'till'], tasks: ['gone'] });
  assert.equal(new Set(shift('till').game.rounds.map(({ task }) => task)).size, TILL_ROUNDS);
});

test('the till: every problem can be worked out from what it says, and only one answer is right', () => {
  const random = seeded(5);
  const below = (count) => Math.floor(random() * count);
  const between = (min, max) => min + below(max - min + 1);
  const shuffle = (list) => list.map((one) => [random(), one]).sort((one, two) => one[0] - two[0]).map(([, one]) => one);
  const till = createTill({ below, between, shuffle, pick: (list) => list[below(list.length)] });
  const words = ['no', 'one', 'two', 'three', 'four', 'five'];
  const all = (text) => (text.match(/\d+/g) || []).map(Number);
  const day = (text, start) => Number(text.match(new RegExp(`${start} the (\\d+)`))[1]);
  // What a careful person at the till would say, worked out from the words alone.
  const SOLVE = {
    note: (question, options) => {
      const { real } = NOTES.find((one) => one.question === question);
      return options.find((option) => !real.includes(option));
    },
    change(question) {
      const [count, each, extra] = all(question);
      const paid = Number(question.match(/hand you (\d+)/)[1]);
      const off = /is free/.test(question) ? each : Number(question.match(/is (\d+) cheaper/)?.[1] || 0);
      return paid - count * each - extra + off;
    },
    drawer(question) {
      const [, before, back, after] = all(question);
      return after - before + back;
    },
    coupon(question) {
      if (day(question, 'Until') < day(question, 'Today is')) return 'Out of date';
      if (question.match(/Only at (.+)\." They/)[1] !== SHOP) return 'Wrong bakery';
      return question.match(/free (\w+)/)[1] === question.match(/like a (\w+)/)[1] ? 'Take it' : 'Wrong thing';
    },
    coins(question) {
      const [price, ...coins] = all(question);
      return price - coins.reduce((sum, coin) => sum + coin, 0);
    },
    bill(question) {
      const [total, water = 0] = all(question);
      return (total - water) / (words.indexOf(question.match(/table of (\w+)/)[1]) - 1);
    },
    refund(question) {
      if (question.match(/, from (.+)\. Crumb & Sons takes/)[1] !== SHOP) return 'Not our receipt';
      if (/half a/.test(question)) return 'It is half eaten';
      return question.match(/one whole (\w+)/)[1] === question.match(/receipt: one (\w+)/)[1] ? 'Give the money back' : 'Not on the receipt';
    },
    thief(question) {
      const [had, sold, left] = all(question);
      return had - sold - left - Math.max(0, words.indexOf(question.match(/raccoon had (\w+)/)?.[1]));
    },
    barter(question) {
      const [, one, first, two, second] = question.match(/Today a ([a-z ]+) is worth (\d+) and a ([a-z ]+) (\d+)/);
      const pile = question.split('On the counter: ')[1];
      const count = (name) => {
        const [single, many] = SWAPS.find(([word]) => word === name);
        return words.indexOf(pile.match(new RegExp(`(one|two|three|four) (?:${many}|${single})`))[1]);
      };
      return count(one) * Number(first) + count(two) * Number(second);
    },
  };
  assert.deepEqual(till.tasks.toSorted(), Object.keys(SOLVE).toSorted());
  const answers = Object.fromEntries(till.tasks.map((task) => [task, new Set()]));
  const texts = Object.fromEntries(till.tasks.map((task) => [task, new Set()]));
  for (let turn = 0; turn < 1500; turn += 1) {
    for (const { task, question, options, answer, ms, yes } of till.deal(till.tasks)) {
      assert.equal(options.length, 4, question);
      assert.equal(String(SOLVE[task](question, options)), options[answer], question);
      if (task !== 'note') assert.equal(new Set(options).size, 4, question);
      else assert.equal(options.filter((option) => option === options[answer]).length, 1);
      assert.ok(options.every((option) => !/^-|undefined|NaN|\./.test(option) || task === 'note'), options.join());
      assert.ok(!/undefined|NaN/.test(question + yes) && ms >= 15_000);
      answers[task].add(answer);
      texts[task].add(question);
    }
  }
  for (const task of till.tasks) assert.equal(answers[task].size, 4, `${task} gives itself away by the place`);
  assert.ok(Object.entries(texts).every(([task, set]) => set.size > (task === 'note' ? 3 : 100)));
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
  const seen = { replies: [], updates: [], deferred: 0, deleted: 0 };
  return Object.assign(seen, {
    customId,
    user: { id: userId },
    reply: async (message) => seen.replies.push(message),
    update: async (message) => seen.updates.push(message),
    editReply: async (message) => seen.updates.push(message),
    deferUpdate: async () => { seen.deferred += 1; },
    deleteReply: async () => { seen.deleted += 1; },
  });
}

const titleOf = (message) => /^## (.*)/.exec(textOf(message))[1];

test('every shift can be played to the end with its buttons, and says nothing it should not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const random = seeded(11);
  const game = fakes({ random });
  const command = commandFor(game);
  const ended = new Set();
  for (let turn = 0; turn < 400; turn += 1) {
    game.clock.time += REST_MS;
    const slash = press('', USER);
    await command.execute(slash);
    let message = slash.replies[0];
    for (let step = 0; !buttonsOf(message).some(({ custom_id }) => /:(next|coffee):/.test(custom_id)); step += 1) {
      assert.ok(step < 200, 'a shift is short');
      const buttons = buttonsOf(message);
      assert.equal(new Set(buttons.map(({ custom_id }) => custom_id)).size, buttons.length);
      assert.ok(buttons.every(({ custom_id, label }) => custom_id.length <= 100 && (label === undefined || label.length <= 80)));
      const open = buttons.filter(({ disabled }) => !disabled);
      const click = press(open[Math.floor(random() * open.length)].custom_id, USER);
      await command.handleComponent(click);
      assert.equal(click.updates.length, 1);
      message = click.updates[0];
    }
    const text = textOf(message);
    assert.ok(!/undefined|NaN|null|\[object|\u2014|\{\w+\}| a [AEIOU]/.test(text), text);
    ended.add(titleOf(message));
  }
  assert.deepEqual([...ended].sort(), [
    'Something in the pantry', 'The box', 'The complaint', 'The delivery', 'The lost recipe', 'The order', 'The oven', 'The phone', 'The queue', 'The till', 'The wedding cake',
  ]);
});

test('the recipe: every mark stands behind its own ingredient, and what is not in it cannot be picked again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fakes();
  const command = commandFor(game);
  const { id, game: { from, secret } } = game.shift('recipe');
  const [a, b, c] = secret;
  const wrong = from.find((index) => !secret.includes(index));
  let last;
  for (const index of [a, wrong, b]) {
    last = press(`work:${USER}:${id}:mix:${index}`, USER);
    await command.handleComponent(last);
  }
  const emoji = (index) => INGREDIENTS[index].emoji;
  assert.ok(textOf(last.updates[0]).includes(`1. ${emoji(a)}🟢  ${emoji(wrong)}⚫  ${emoji(b)}🟡`));
  const off = buttonsOf(last.updates[0]).filter(({ disabled }) => disabled).map(({ label }) => label);
  assert.deepEqual(off, [INGREDIENTS[wrong].name]);
  assert.ok(![a, b, c].some((index) => off.includes(INGREDIENTS[index].name)));
});

test('the cake says what it is about, what each button does to the scales, and why it paid what it paid', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fakes();
  const command = commandFor(game);
  const put = async (id, step, side) => {
    const click = press(`work:${USER}:${id}:put${step}:${side}`, USER);
    await command.handleComponent(click);
    return click.updates[0];
  };
  const labels = (message) => buttonsOf(message).map(({ label }) => label);
  const deal = () => {
    const view = game.shift('cake');
    // The shift that is really open, not the copy the card gets.
    Object.assign(game.data.get(USER).open.game, { weights: [4, 6, 3, 5, 2, 6, 2] });
    return view.id;
  };

  const good = deal();
  const card = await put(good, 0, 0);
  assert.match(textOf(card), /Both sides have to weigh the same/);
  assert.match(textOf(card), /Left 4 ⚖️ 0 Right\nThe left side is 4 heavier\./);
  assert.deepEqual(labels(card), ['Left: 4 + 6, it falls', 'Middle', 'Right: 0 + 6']);
  await put(good, 1, 2);
  await put(good, 2, 0);
  await put(good, 3, 1);
  await put(good, 4, 2);
  await put(good, 5, 0);
  assert.match(textOf(await put(good, 6, 2)), /Left 13, right 10: 3 apart\.\n+\*\*\+50 🍞\*\* \(55% of a perfect shift\)/);

  const bad = deal();
  await put(bad, 0, 0);
  assert.match(textOf(await put(bad, 1, 0)), /Left 10, right 0: 10 apart, and it only stands up to 5\.\n+\*\*\+23 🍞\*\* \(25% of a perfect shift\)/);
});

test('the note goes away by itself, and an abandoned shift closes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fakes();
  const command = commandFor(game);
  let slash;
  do {
    game.clock.time += REST_MS;
    slash = press('', USER);
    await command.execute(slash);
  } while (titleOf(slash.replies[0]) !== 'The order');
  assert.match(textOf(slash.replies[0]), /1\. /);
  t.mock.timers.tick(6000);
  assert.equal(slash.updates.length, 1);
  assert.doesNotMatch(textOf(slash.updates[0]), /1\. /);
  t.mock.timers.tick(OPEN_MS);
  assert.equal(slash.updates.length, 2);
  assert.match(textOf(slash.updates[1]), /wandered off/);
  assert.deepEqual(buttonsOf(slash.updates[1]).map(({ label }) => label), ['Next shift', 'Clock out']);
});

test('nobody can work somebody else\'s shift, and a second /work brings the open one back', async (t) => {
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
  assert.deepEqual(again.replies[0], slash.replies[0], 'the same shift, where it was left');
  assert.equal(slash.deleted, 1, 'the old card goes');
  assert.equal(again.deleted, 0);
  t.mock.timers.tick(OPEN_MS);
  assert.deepEqual(slash.updates, [], 'nothing happens to a card that is gone');
  assert.match(textOf(again.updates.at(-1)), /wandered off/);
});

test('one message carries shift after shift, and being tired says until when and offers the coffee', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fakes();
  game.clock.time += COFFEE.everyMs;
  game.money.balance = 500;
  const command = commandFor(game);
  const slash = press('', USER);
  await command.execute(slash);
  t.mock.timers.tick(OPEN_MS);
  let card = slash.updates.at(-1);
  const button = (label) => buttonsOf(card).find((one) => one.label.startsWith(label)).custom_id;
  for (let turn = 1; turn < ENERGY; turn += 1) {
    const next = press(button('Next'), USER);
    await command.handleComponent(next);
    t.mock.timers.tick(OPEN_MS);
    card = next.updates.at(-1);
  }
  assert.match(textOf(card), /dead on your feet.*<t:\d+:R>, or after a coffee/);
  const again = press('', USER);
  await command.execute(again);
  assert.match(again.replies[0].content, /dead on your feet/);
  assert.equal(again.replies[0].flags, discord.MessageFlags.Ephemeral);
  const coffee = Object.assign(press(button('Coffee'), USER), { message: { flags: new discord.MessageFlagsBitField(card.flags) } });
  await command.handleComponent(coffee);
  assert.match(textOf(coffee.updates[0]), /^## Coffee break\n☕ The coffee is terrible and it works/);
  assert.deepEqual(buttonsOf(coffee.updates[0]).map(({ label }) => label), ['Next shift', 'Clock out']);
  assert.equal(game.money.balance, 500 - COFFEE.price);
  const twice = press(coffee.customId, USER);
  await command.handleComponent(twice);
  assert.match(twice.replies[0].content, /machine is resting/);
});

test('clocking out sums the day up once, and leaves nothing to press', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = fakes();
  const command = commandFor(game);
  const slash = press('', USER);
  await command.execute(slash);
  t.mock.timers.tick(OPEN_MS);
  const find = (card, label) => buttonsOf(card).find((one) => one.label === label).custom_id;
  const early = find(slash.updates.at(-1), 'Clock out');
  const next = press(find(slash.updates.at(-1), 'Next shift'), USER);
  await command.handleComponent(next);
  const tooSoon = press(early, USER);
  await command.handleComponent(tooSoon);
  assert.deepEqual(tooSoon.updates, [], 'not in the middle of a shift, and not from an old card');
  t.mock.timers.tick(OPEN_MS);

  const home = find(next.updates.at(-1), 'Clock out');
  const out = press(home, USER);
  await command.handleComponent(out);
  assert.match(textOf(out.updates[0]), /\*\*2 shifts\*\*, 0 of them good\. \*\*\+0 🍞\*\*/);
  assert.deepEqual(buttonsOf(out.updates[0]), []);
  const twice = press(home, USER);
  await command.handleComponent(twice);
  assert.deepEqual(twice.updates, []);
});

test('the day at work adds up what was paid, and a long night starts a new one', () => {
  const game = fakes();
  const play = () => perfect(game, game.work.start(USER).view);
  const first = play();
  game.clock.time += REST_MS;
  const second = play();
  const { shifts, good, earned } = game.work.clockOut(USER, second.shifts);
  assert.deepEqual([shifts, good, earned], [2, 2, first.pay + second.pay]);
  play();
  game.clock.time += 7 * 60 * 60 * 1000;
  const late = play();
  assert.equal(game.work.clockOut(USER, late.shifts).shifts, 1);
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

test('a good shift elsewhere gives one energy back, but never more than there is room for', () => {
  const { work } = fakes();
  assert.equal(work.refresh(USER), false);
  const { view } = work.start(USER);
  assert.equal(work.energy(USER).left, view.energy.left);
  assert.equal(work.refresh(USER), true);
  assert.equal(work.energy(USER).left, ENERGY);
  assert.equal(work.refresh(USER), false);
});
