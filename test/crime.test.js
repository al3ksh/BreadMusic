const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

// The economy opens its database on load, so load it from a throwaway folder.
const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-crime-'));
process.chdir(tempDir);

const { createCrime, COOLDOWN_MS, OPEN_MS, WONDER_CHANCE } = require('../src/games/crime');
const { createCrimeCommands } = require('../src/commands/domains/crime');
const { STORIES, MARKS, WONDERS } = require('../src/games/crimeStories');

const { closeDatabases } = require('../src/state/sqliteStore');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const USER = '900000000000000001';
const OTHER = '900000000000000002';

function fakes({ balance = 0, random = () => 0.5, stories, marks } = {}) {
  const data = new Map();
  const store = { get: (key) => (data.has(key) ? structuredClone(data.get(key)) : undefined), set: (key, value) => data.set(key, value) };
  const money = { balance, paid: [] };
  const economy = {
    getBalance: () => money.balance,
    addBalance: (id, amount) => {
      money.paid.push(amount);
      money.balance = Math.max(0, money.balance + amount);
      return money.balance;
    },
  };
  const clock = { time: 1_000_000 };
  const crime = createCrime({ store, economy, now: () => clock.time, random, ...(stories && { stories }), ...(marks && { marks }) });
  return { crime, data, money, clock };
}

const script = (...values) => () => (values.length ? values.shift() : 0.5);
const story = (id, choices, extra = {}) => ({ id, title: id, text: 'One. Two.', late: 'Late.', choices, ...extra });
const choice = (amount, extra = {}, marks = {}) => ({ label: `pay ${amount}`, outcomes: [{ weight: 1, amount, text: 'Done.', ...marks }], ...extra });

test('a story pays once, however often the button is pressed', () => {
  const { crime, money } = fakes({ stories: [story('a', [choice(100), choice(5)])] });
  const { dealId } = crime.deal(USER);
  assert.equal(crime.choose(USER, dealId, 0).amount, 100);
  assert.deepEqual(crime.choose(USER, dealId, 0), { ok: false, reason: 'gone' });
  assert.deepEqual(crime.choose(USER, dealId, 1), { ok: false, reason: 'gone' });
  assert.equal(crime.expire(USER, dealId).ok, false);
  assert.deepEqual(money.paid, [100]);
});

test('the cooldown starts at the deal, so two commands give one story', () => {
  const { crime, clock } = fakes();
  const first = crime.deal(USER);
  assert.deepEqual(crime.deal(USER), { ok: false, reason: 'cooldown', retryAt: clock.time + COOLDOWN_MS });
  assert.equal(crime.deal(OTHER).ok, true);
  clock.time += COOLDOWN_MS;
  const second = crime.deal(USER);
  assert.equal(second.ok, true);
  assert.equal(crime.choose(USER, first.dealId, 0).ok, false, 'the old message is dead');
});

test('a loss never takes more than is in hand', () => {
  for (const [balance, taken] of [[500, -90], [30, -30], [0, 0]]) {
    const { crime, money } = fakes({ balance, stories: [story('a', [choice(-90), choice(1)])] });
    const result = crime.choose(USER, crime.deal(USER).dealId, 0);
    assert.equal(result.amount, taken);
    assert.equal(result.intended, -90);
    assert.equal(money.balance, balance + taken);
  }
});

test('after ten minutes the story ends on its own and costs nothing', () => {
  const { crime, clock, money } = fakes({ balance: 50, stories: [story('a', [choice(-90), choice(1)])] });
  const { dealId } = crime.deal(USER);
  clock.time += OPEN_MS;
  const result = crime.choose(USER, dealId, 0);
  assert.equal(result.expired, true);
  assert.equal(result.text, 'Late.');
  assert.deepEqual(money.paid, []);
  assert.equal(crime.choose(USER, dealId, 0).ok, false);
});

test('a choice that was not offered cannot be taken', () => {
  const { crime } = fakes({ stories: [story('a', [choice(1), choice(2), choice(999, { needs: 'x' })])], marks: { x: { label: 'x' } } });
  const dealt = crime.deal(USER);
  assert.deepEqual(dealt.choices.map(({ index }) => index), [0, 1]);
  assert.equal(crime.choose(USER, dealt.dealId, 2).ok, false);
  assert.equal(crime.choose(USER, dealt.dealId, Number.NaN).ok, false);
});

test('marks unlock stories, are carried, and fade after their count', () => {
  const marks = { pet: { label: 'a pet', stories: 2 } };
  const stories = [
    story('start', [choice(0, {}, { give: 'pet' }), choice(0)], { unless: ['pet'] }),
    story('next', [choice(1), choice(2)], { needs: 'pet' }),
    ...[1, 2, 3, 4].map((n) => story(`filler${n}`, [choice(n), choice(n)])),
  ];
  const { crime, clock } = fakes({ stories, marks, random: () => 0.1 });
  const step = () => {
    clock.time += COOLDOWN_MS;
    const dealt = crime.deal(USER);
    return [dealt, crime.choose(USER, dealt.dealId, 0)];
  };
  const [first, given] = step();
  assert.equal(first.story.id, 'start');
  assert.deepEqual(given.carried, ['a pet']);
  const [second, after] = step();
  assert.equal(second.story.id, 'next', 'the next part is pushed forward');
  assert.deepEqual(after.carried, ['a pet']);
  assert.deepEqual(step()[1].carried, []);
});

test('no story comes back until most of the others have been seen', () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const { crime, clock } = fakes({ balance: 1e6, random });
  const seen = [];
  const gap = Math.floor(STORIES.filter((entry) => !entry.needs).length * 0.75);
  for (let turn = 0; turn < 600; turn += 1) {
    clock.time += COOLDOWN_MS;
    const dealt = crime.deal(USER);
    assert.ok(!seen.slice(-gap).includes(dealt.story.id), `${dealt.story.id} came back too soon`);
    assert.ok(dealt.choices.length >= 2 && dealt.choices.length <= 3);
    seen.push(dealt.story.id);
    crime.choose(USER, dealt.dealId, dealt.choices[Math.floor(random() * dealt.choices.length)].index);
  }
  assert.equal(new Set(seen).size, STORIES.length, 'every story turns up in play');
});

test('about one story in fifty goes wonderfully', () => {
  const { crime } = fakes({ random: script(0, 0, 0) });
  const result = crime.choose(USER, crime.deal(USER).dealId, 0);
  assert.equal(result.wonder, true);
  assert.equal(result.amount, WONDERS[0].amount);
  assert.equal(WONDER_CHANCE, 0.02);
});

const sentences = (text) => text.split(/(?<=[.?!]["']?)\s+(?=["']?[A-Z])/).length;

test('content: ids, sizes and shapes', () => {
  assert.ok(STORIES.length >= 45);
  assert.equal(new Set(STORIES.map(({ id }) => id)).size, STORIES.length);
  assert.equal(new Set(STORIES.map(({ title }) => title)).size, STORIES.length);
  for (const { id, title, text, late, choices } of STORIES) {
    assert.ok(title.length <= 100, id);
    assert.ok(sentences(text) >= 2 && sentences(text) <= 4, `${id}: story of ${sentences(text)}`);
    assert.ok(text.length <= 600 && late.length <= 300, id);
    for (const option of choices) {
      assert.ok(option.label.length <= 80, `${id}: ${option.label}`);
      assert.ok(option.outcomes.length >= 2 && option.outcomes.length <= 4 || option.needs, `${id}: ${option.label}`);
      assert.ok(option.outcomes.some(({ amount }) => amount >= 0));
      for (const outcome of option.outcomes) {
        assert.ok(outcome.weight > 0 && Number.isInteger(outcome.amount));
        assert.ok(outcome.amount >= -150 && outcome.amount <= 400, `${id}: ${outcome.amount}`);
        assert.ok(sentences(outcome.text) <= 3 && outcome.text.length <= 400, `${id}: ${outcome.text}`);
      }
    }
  }
  for (const { amount, text } of WONDERS) assert.ok(amount <= 1500 && text.length <= 400);
  const all = JSON.stringify([STORIES, WONDERS]);
  assert.ok(!all.includes('\u2014') && !all.includes('BREAD ') && !all.includes('🍞'));
});

test('content: every mark that is needed is given, and every story can be reached', () => {
  const held = new Set();
  const reached = new Set();
  for (let grew = true; grew;) {
    grew = false;
    for (const entry of STORIES) {
      if (reached.has(entry.id) || (entry.needs && !held.has(entry.needs))) continue;
      reached.add(entry.id);
      grew = true;
      for (const option of entry.choices) {
        for (const { give } of option.outcomes) if (give) held.add(give);
      }
    }
  }
  assert.deepEqual(STORIES.filter(({ id }) => !reached.has(id)).map(({ id }) => id), []);
  for (const entry of STORIES) {
    const named = [entry.needs, ...(entry.unless || []), ...entry.choices.flatMap((option) => [option.needs, ...option.outcomes.flatMap(({ give, take }) => [give, take])])];
    for (const mark of named.filter(Boolean)) assert.ok(MARKS[mark] && held.has(mark), `${entry.id}: ${mark}`);
    const open = entry.choices.filter((option) => !option.needs && !option.unless);
    assert.ok(open.length >= 2 && entry.choices.length <= 3, entry.id);
  }
  for (const mark of Object.keys(MARKS)) assert.ok(STORIES.some((entry) => entry.needs === mark), `${mark} leads nowhere`);
});

// Exact expected pay, not a simulation.
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const expected = ({ outcomes }) => outcomes.reduce((sum, o) => sum + o.weight * o.amount, 0) / outcomes.reduce((sum, o) => sum + o.weight, 0);
const floor = ({ outcomes }) => Math.min(...outcomes.map(({ amount }) => amount));
const average = (pickValue) => (1 - WONDER_CHANCE) * mean(STORIES.map((entry) => pickValue(entry.choices.filter((option) => !option.needs))))
  + WONDER_CHANCE * mean(WONDERS.map(({ amount }) => amount));

test('content: a story pays 50 to 70 on average, and playing it safe pays less than playing it well', () => {
  const any = average((choices) => mean(choices.map(expected)));
  const safe = average((choices) => expected(choices.reduce((a, b) => (floor(b) > floor(a) ? b : a))));
  const best = average((choices) => Math.max(...choices.map(expected)));
  assert.ok(any >= 50 && any <= 70, `any: ${any}`);
  assert.ok(safe < any && safe >= 30, `safe: ${safe}`);
  assert.ok(best <= 80, `best: ${best}`);
});

test('content: no choice is at least as good as the rest both on average and at its worst', () => {
  for (const { id, choices } of STORIES) {
    for (const option of choices) {
      const rest = choices.filter((other) => other !== option);
      assert.ok(!rest.every((other) => expected(option) >= expected(other) && floor(option) >= floor(other)), `${id}: ${option.label}`);
    }
  }
});

function press(customId, userId) {
  const seen = { replies: [], updates: [] };
  return Object.assign(seen, {
    customId,
    user: { id: userId },
    reply: async (message) => seen.replies.push(message),
    update: async (message) => seen.updates.push(message),
    editReply: async (message) => seen.updates.push(message),
  });
}

test('command: only the player may press, the message becomes the ending, and an ignored one closes itself', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const discord = require('discord.js');
  const { crime, clock } = fakes({ balance: 10 });
  const [command] = createCrimeCommands({ ...discord, BRAND_COLORS: { primary: '#5a5494' }, crime });

  const run = press('', USER);
  await command.execute(run);
  const buttons = run.replies[0].components[0].toJSON().components;
  assert.ok(buttons.length >= 2 && buttons.every((button) => button.custom_id.length <= 100));

  const stranger = press(buttons[0].custom_id, OTHER);
  await command.handleComponent(stranger);
  assert.equal(stranger.updates.length, 0);
  assert.equal(stranger.replies[0].flags, discord.MessageFlags.Ephemeral);

  const owner = press(buttons[0].custom_id, USER);
  await command.handleComponent(owner);
  assert.deepEqual(owner.updates[0].components, []);
  assert.match(owner.updates[0].embeds[0].toJSON().description, /🍞|pockets/);

  const again = press(buttons[0].custom_id, USER);
  await command.handleComponent(again);
  assert.equal(again.updates.length, 0);

  clock.time += COOLDOWN_MS;
  const ignored = press('', USER);
  await command.execute(ignored);
  t.mock.timers.tick(OPEN_MS);
  assert.match(ignored.updates[0].embeds[0].toJSON().description, /No bread changed hands/);
});
