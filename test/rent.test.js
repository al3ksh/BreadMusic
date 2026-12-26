const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const discord = require('discord.js');

// The economy opens its database on load, so load it from a throwaway folder.
const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-rent-'));
process.chdir(tempDir);

const { createRent, getRent, handOf, scoreOf, throwsWith, rerollsWith, rentWith, tinWith, RENTS, PAY, LINES } = require('../src/games/rent');
const economy = require('../src/games/economy');
const { windowStart, windowAt, WINDOW_MS } = require('../src/games/afterlife');
const { HANDS, HELPERS } = require('../src/games/rentHelpers');
const { createRentCommands } = require('../src/commands/domains/rent');
const { __testing: { emojiIds } } = require('../src/emojis');
const { closeDatabases } = require('../src/state/sqliteStore');
const { buttonsOf, partsOf, sceneOf, textOf } = require('./helpers/cards');

after(() => {
  closeDatabases();
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const USER = '900000000000000001';
const START = Date.UTC(2026, 11, 26, 11);

function seeded(seed = 7) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

function fakes({ random = seeded() } = {}) {
  const data = new Map();
  const store = { get: (key) => structuredClone(data.get(key)), set: (key, value) => data.set(key, structuredClone(value)) };
  const money = { balance: 0, paid: [] };
  const economy = { getBalance: () => money.balance, addBalance: (id, amount) => { money.paid.push(amount); return (money.balance += amount); } };
  const clock = { time: START };
  const make = () => createRent({ store, economy, now: () => clock.time, random });
  return { rent: make(), make, data, money, clock };
}

const lodgers = (...ids) => ids.map((id) => ({ id, since: 0 }));
const edit = (game, change) => { const record = structuredClone(game.data.get(USER)); change(record.open); game.data.set(USER, record); };
const act = (game, view, action) => game.rent.act(USER, view.id, view.turn, action);

/** Plays a game that ends after this many paid months, by putting money in the tin. */
function play(game, months) {
  let { view } = game.rent.start(USER);
  const offers = [];
  for (;;) {
    if (view.phase === 'offer') {
      offers.push(view);
      ({ view } = act(game, view, 'take0'));
      continue;
    }
    edit(game, (open) => { open.throws = 1; open.tin = open.month < months ? 9999 : -9999; });
    const result = act(game, view, 'score');
    if (result.done) return { result, offers };
    ({ view } = result);
  }
}

test('the bot\'s own game keeps its place, pays into the real balance and clears', () => {
  const player = '900000000000000002';
  const before = economy.getBalance(player);
  let paid = 0;
  for (let round = 0; round < 12; round += 1) {
    let result = getRent().start(player);
    assert.deepEqual(getRent().start(player), { ...result, resumed: true });
    while (!result.done) {
      result = getRent().act(player, result.view.id, result.view.turn, result.view.phase === 'offer' ? 'take0' : 'score');
      assert.equal(result.ok, true);
    }
    paid += result.pay;
  }
  assert.equal(economy.getBalance(player), before + paid);
  getRent().clearCooldown(player);
});

test('every hand is recognised', () => {
  const hands = [[1, 2, 3, 5, 6], [1, 1, 3, 5, 6], [1, 1, 3, 3, 6], [2, 2, 2, 5, 6], [3, 4, 5, 6, 6], [2, 2, 2, 5, 5], [6, 5, 4, 3, 2], [4, 4, 4, 4, 1], [5, 5, 5, 5, 5]];
  hands.forEach((dice, index) => assert.equal(handOf(dice), index, HANDS[index].name));
  assert.equal(handOf([1, 2, 3, 4]), 4, 'four dice are enough for a short one');
});

test('every helper does what the card says', () => {
  const total = (dice, id, moment) => scoreOf(dice, lodgers(id), moment).total;
  /** @type {Record<string, [number[], number, object?]>} */
  const cases = {
    inlaw: [[1, 6, 6, 2, 3], 23 * 4], nurse: [[2, 5, 5, 1, 4], 20 * 4], magician: [[1, 2, 3, 5, 6], 22 * 2], goose: [[1, 5, 5, 5, 5], 20 * 7 * 2],
    realtor: [[1, 1, 3, 5, 6], 16 * 5], child: [[3, 3, 1, 5, 6], 38 * 2], boxer: [[6, 6, 1, 3, 4], 34 * 2], meter: [[2, 4, 6, 1, 1], 29 * 2],
    piano: [[1, 2, 3, 5, 6], 42], hoarder: [[1, 1, 3, 5, 6], 21 * 2], surfer: [[1, 1, 3, 5, 6], 36 * 2, { first: true }], twins: [[1, 1, 3, 5, 6], 16 * 5],
    triplets: [[2, 2, 2, 5, 6], 17 * 8], uncle: [[1, 1, 3, 5, 6], 16 * 5, { month: 3 }], intern: [[1, 1, 3, 5, 6], 16 * 4], union: [[1, 1, 3, 5, 6], 16 * 6, { spare: 2 }],
    gym: [[1, 1, 3, 5, 6], 16 * 5, { spare: 0 }], coach: [[1, 2, 3, 5, 6], 17 * 10], drummer: [[4, 4, 1, 2, 6], 17 * 6], ghost: [[1, 1, 3, 5, 6], 16 * 8],
    books: [[1, 1, 3, 5, 6], 16 * 4], oddjob: [[1, 1, 3, 5, 5], 15 * 6], ex: [[1, 1, 3, 5, 4], 14 * 2 * 2], lazy: [[1, 1, 3, 5, 6], 16 * 6, { used: 0 }],
    late: [[1, 1, 3, 5, 6], 16 * 4, { last: true }], early: [[1, 1, 3, 5, 6], 16 * 4, { first: true }], bent: [[1, 2, 3, 4, 6], 16 * 10],
    minimal: [[2, 2, 2, 5, 5], 16 * 5 * 2.5], dater: [[1, 2, 3, 5, 6], 17 * 2.5], psychic: [[6, 6, 5, 2, 1], 20 * 4], pessimist: [[1, 1, 2, 4, 6], 14 * 6],
    candles: [[6, 6, 6, 1, 2], 21 * 16], lawyer: [[1, 1, 3, 5, 6], 16 * 3], plant: [[1, 1, 3, 5, 6], 16 * 2 * 1.8, { month: 2 }],
  };
  const other = { gran: () => rerollsWith(lodgers('gran'), false) === 3, dog: () => rerollsWith(lodgers('dog'), true) === 5 && rerollsWith(lodgers('dog'), false) === 2, van: () => throwsWith(lodgers('van')) === 3, tenant: () => rentWith(lodgers('tenant'), 0) === RENTS[0] * 0.8, subtenant: () => tinWith(lodgers('subtenant'), 0) === RENTS[0] * 0.2 };
  assert.deepEqual([...Object.keys(cases), ...Object.keys(other)].sort(), Object.keys(HELPERS).sort());
  for (const [id, [dice, wanted, moment]] of Object.entries(cases)) {
    const quiet = { spare: 1, used: 1, ...moment };
    assert.equal(total(dice, id, quiet), Math.round(wanted), id);
    assert.ok(id in scoreOf(dice, lodgers(id), quiet).did, `${id} says so`);
  }
  for (const [id, works] of Object.entries(other)) assert.ok(works(), id);
});

test('helpers work together: dice first, then points, then what adds, then what multiplies', () => {
  const made = scoreOf([1, 1, 3, 3, 6], lodgers('lawyer', 'twins', 'child', 'inlaw'), { used: 1 });
  assert.deepEqual([made.hand, made.points, made.multiplier, made.total], ['Full house', 44, 12, 528]);
  assert.deepEqual(made.did, { inlaw: '', child: '+20 points', twins: '+3', lawyer: '×1.5' });
});

test('kept dice stay, the others are thrown again, and rerolls run out', () => {
  const game = fakes();
  let { view } = game.rent.start(USER);
  assert.equal(view.rerolls, 2);
  ({ view } = act(game, view, 'die1'));
  ({ view } = act(game, view, 'die3'));
  ({ view } = act(game, view, 'die3'));
  assert.deepEqual(view.kept, [1]);
  const before = view;
  ({ view } = act(game, view, 'roll'));
  assert.equal(view.dice[1], before.dice[1]);
  assert.notDeepEqual(view.dice, before.dice);
  assert.equal(act(game, before, 'roll').reason, 'ignored', 'a double press rolls once');
  ({ view } = act(game, view, 'roll'));
  assert.equal(view.rerolls, 0);
  for (const action of ['roll', 'die0', 'take0', 'nonsense']) assert.equal(act(game, view, action).reason, 'ignored');
  assert.equal(game.rent.act(USER, 'other', view.turn, 'score').reason, 'gone');
});

test('a game left in the middle goes on, also after a restart', () => {
  const game = fakes();
  const { view } = game.rent.start(USER);
  const later = game.make().start(USER);
  assert.equal(later.resumed, true);
  assert.deepEqual(later.view, view);
});

test('two throws make a month, and a short tin ends the game', () => {
  const game = fakes();
  let { view } = game.rent.start(USER);
  const first = view.score.total;
  edit(game, (open) => { open.tin = -5000; });
  ({ view } = act(game, view, 'score'));
  assert.equal(view.tin, first - 5000);
  assert.deepEqual([view.throws, view.first, view.before.total], [1, false, first]);
  const end = act(game, view, 'score');
  assert.deepEqual([end.done, end.survived, end.months, end.pay], [true, false, 0, 0]);
  assert.deepEqual(game.money.paid, []);
  assert.equal(act(game, view, 'score').reason, 'gone');
});

test('the best game of three hours pays, and a better one pays the difference', () => {
  const game = fakes();
  assert.equal(play(game, 2).result.pay, PAY[2]);
  assert.equal(play(game, 1).result.pay, 0);
  assert.equal(play(game, 4).result.pay, PAY[4] - PAY[2]);
  const all = play(game, 6).result;
  assert.deepEqual([all.survived, all.pay, all.left, all.best], [true, PAY[6] - PAY[4], 0, true]);
  assert.equal(play(game, 6).result.pay, 0);
  assert.equal(game.money.balance, PAY[6]);

  game.clock.time = windowStart(windowAt(START) + 1);
  assert.equal(play(game, 1).result.pay, PAY[1]);
  game.rent.clearCooldown(USER);
  assert.equal(play(game, 1).result.pay, PAY[1]);
  assert.equal(all.nextAt - windowStart(windowAt(START)), WINDOW_MS);
});

test('everybody is offered before anybody comes back, and never somebody who lives here', () => {
  const game = fakes();
  const met = [];
  const reasons = [];
  for (let round = 0; round < 6; round += 1) {
    for (const { offered, lodgers: here, raise } of play(game, 6).offers) {
      assert.equal(new Set([...offered, ...here.map(({ id }) => id)]).size, 3 + here.length);
      met.push(...offered);
      reasons.push(raise);
    }
  }
  assert.equal(new Set(met).size, Object.keys(HELPERS).length);
  assert.ok(new Set(met.slice(0, 36)).size >= 34);
  assert.equal(new Set(reasons).size, reasons.length, 'thirty reasons, none twice');
});

test('every line is there once, and short enough to read', () => {
  const lines = [...Object.values(LINES).flat(), ...Object.values(HELPERS).map(({ text }) => text)];
  assert.equal(new Set(lines).size, lines.length);
  for (const line of lines) assert.ok(line.length <= 130 && !/[\u2013\u2014!]/.test(line), line);
});

function table(game) {
  const [command] = createRentCommands({ ...discord, rent: game.rent });
  const picture = 'https://cdn.discordapp.com/attachments/1/2/rent1.png?ex=1&is=2&hm=3';
  const press = async (customId, message, userId = USER) => {
    const calls = [];
    const record = (name) => async (payload) => { calls.push([name, payload]); };
    await command.handleComponent({ customId, message, user: { id: userId }, reply: record('reply'), update: record('update'), deferUpdate: record('defer') });
    return calls[0];
  };
  return { command, press, picture };
}
const idOf = (message, label) => allButtons(message).find((button) => button.label?.startsWith(label))?.custom_id;
const allButtons = (message) => [...buttonsOf(message), ...partsOf(message).map(({ accessory }) => accessory).filter(Boolean)];

test('/rent plays from the first throw to the street, and uploads a picture only when it changes', async () => {
  const game = fakes();
  const { command, press, picture } = table(game);
  let shown;
  await command.execute({ user: { id: USER }, reply: async (payload) => { shown = payload; } });
  assert.equal(sceneOf(shown), 'attachment://rent1.png');
  assert.match(textOf(shown), /## Month 1 of 6\nRent \*\*60\*\* · you have \*\*0\*\* · 2 throws left[\s\S]*How it works/);
  const dice = allButtons(shown).slice(0, 5);
  assert.ok(dice.every(({ label, emoji }) => /^[1-6]$/.test(label) && !emoji), 'numbers until Discord has our dice');

  // Discord answers with the address of the picture it keeps.
  const onDiscord = structuredClone(shown);
  onDiscord.components[0].components[0].items[0].media.url = picture;
  onDiscord.flags = new discord.MessageFlagsBitField(discord.MessageFlags.IsComponentsV2);
  let [how, next] = await press(dice[0].custom_id, onDiscord);
  assert.equal(how, 'update');
  assert.equal(sceneOf(next), picture);
  assert.ok(!('files' in next) && !('attachments' in next));
  assert.equal(allButtons(next)[0].style, discord.ButtonStyle.Success);
  assert.ok(idOf(next, 'Reroll the rest'));

  edit(game, (open) => { open.throws = 1; open.tin = 9999; });
  [, next] = await press(`rent:${USER}:1:1:score`, onDiscord);
  assert.equal(sceneOf(next), 'attachment://rent2.png');
  assert.equal(next.files.length, 1);
  assert.match(textOf(next), /## Month 1 is paid[\s\S]*### Who moves in\?/);
  assert.equal(allButtons(next).filter(({ label }) => label === 'Move in').length, 3);

  [, next] = await press(idOf(next, 'Move in'), onDiscord);
  assert.match(textOf(next), /## Month 2 of 6/);
  edit(game, (open) => { open.throws = 1; open.tin = 0; open.lodgers = []; open.dice = [1, 1, 2, 3, 5]; });
  // One press must not lose a game that still has rerolls in it.
  const tooLittle = () => allButtons(next).find((button) => button.custom_id?.endsWith(':score'));
  [, next] = await press(allButtons(next)[0].custom_id, onDiscord);
  assert.match(tooLittle().label, /short$/);
  assert.equal(tooLittle().disabled, true);
  edit(game, (open) => { open.rerolls = 1; open.kept = [0, 1, 2, 3]; });
  [, next] = await press(idOf(next, 'Reroll'), onDiscord);
  assert.equal(tooLittle().label, 'Face the landlord');
  assert.equal(tooLittle().disabled, false);
  assert.doesNotMatch(textOf(next), /How it works/);
  [, next] = await press(tooLittle().custom_id, onDiscord);
  assert.equal(sceneOf(next), 'attachment://rentout.png');
  assert.match(textOf(next), /## Out after 1 month[\s\S]*\+30 🍞/);
  [, next] = await press(idOf(next, 'Play again'), onDiscord);
  assert.match(textOf(next), /## Month 1 of 6/);
  assert.match((await press(idOf(next, 'Take'), onDiscord, '900000000000000002'))[1].content, /Somebody else lives here/);
  assert.match((await press(`rent:${USER}:zz:1:score`, onDiscord))[1].content, /lease is over/);
});

test('a picture Discord no longer has is sent again, and any other error is not hidden', async () => {
  const game = fakes();
  const { command, picture } = table(game);
  const { view } = game.rent.start(USER);
  const message = { flags: new discord.MessageFlagsBitField(discord.MessageFlags.IsComponentsV2), components: [{ components: [{ type: discord.ComponentType.MediaGallery, items: [{ media: { url: picture } }] }] }] };
  const press = async (code) => {
    const sent = [];
    const update = async (payload) => { sent.push(payload); if (sent.length === 1) throw Object.assign(new Error('no'), { code }); };
    await command.handleComponent({ customId: `rent:${USER}:${view.id}:${view.turn}:die0`, message, user: { id: USER }, update });
    return sent;
  };
  const sent = await press(50035);
  assert.equal(sent[1].files.length, 1);
  await assert.rejects(press(10062), /no/);
});

test('the dice are our own pictures once Discord has them, and the longest card fits', async () => {
  const game = fakes();
  const { command } = table(game);
  for (let number = 1; number <= 6; number += 1) emojiIds.set(`die${number}`, { name: `bread_die${number}`, id: String(number) });
  try {
    game.rent.start(USER);
    const longest = Object.keys(HELPERS).sort((a, b) => HELPERS[b].text.length - HELPERS[a].text.length).slice(0, 5);
    edit(game, (open) => { open.month = 5; open.lodgers = longest.map((id) => ({ id, since: 0 })); });
    let shown;
    await command.execute({ user: { id: USER }, reply: async (payload) => { shown = payload; } });
    const dice = allButtons(shown).slice(0, 5);
    assert.ok(dice.every(({ label, emoji }) => !label && /^bread_die[1-6]$/.test(emoji.name)));
    assert.ok(textOf(shown).length < 2500);
  } finally {
    emojiIds.clear();
  }
});
