const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// The bot's stores open in the working directory, so this one must not be the project.
const originalDirectory = process.cwd();
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-player-card-'));
process.chdir(temporary);

const { closeDatabases } = require('../src/state/sqliteStore');
const { plotScene } = require('../src/games/plotArt');
const { GOOSE_CAPTIONS, SIGNS } = require('../src/games/prankStories');
const { buildPlayerCardSvg, renderPlayerCard } = require('../src/games/playerCardRenderer');

test.after(() => {
  closeDatabases();
  process.chdir(originalDirectory);
  fs.rmSync(temporary, { recursive: true, force: true });
});

const NOON = Date.UTC(2026, 11, 23, 12);
const BASE = { name: 'aleks', balance: 1200, saved: 300, now: NOON };

test('shows what somebody has, and what they owe', () => {
  const rich = buildPlayerCardSvg({ ...BASE, rank: 'Baker', bakery: 'Oven 4', title: 'Friend of geese' });
  for (const text of ['In hand', '>1,200<', '>300<', '1,500 BREAD altogether', 'Baker', 'Oven 4', 'Friend of geese']) assert.ok(rich.includes(text), text);
  const poor = buildPlayerCardSvg({ ...BASE, balance: -1000 });
  assert.ok(poor.includes('In debt') && poor.includes('>-1,000<'));
  assert.ok(!poor.includes('In hand'));
});

test('long numbers shrink until they fit their column', () => {
  const sizes = (input) => [...buildPlayerCardSvg({ ...BASE, ...input }).matchAll(/class="money" font-size="(\d+)"/g)].map((match) => Number(match[1]));
  assert.deepEqual(sizes({}), [54, 54]);
  const [hand, bank] = sizes({ balance: -999_999_999, saved: 999_999_999 });
  // Ten figures and signs at 0.7 of an em, two commas at 0.39.
  assert.ok(hand * (10 * 0.7 + 2 * 0.39) <= 236);
  assert.ok(bank * (9 * 0.7 + 2 * 0.39) <= 222);
});

test('escapes everything a player can type, and counts what does not fit', () => {
  const svg = buildPlayerCardSvg({ ...BASE, name: '<script>&', title: '"\'', carrying: ['a <raccoon>', 'a debt to a duck', 'a lanyard you never applied for', 'a robe in your size'] });
  assert.ok(!svg.includes('<script>') && svg.includes('&lt;script&gt;&amp;'));
  assert.ok(svg.includes('&quot;&apos;') && svg.includes('&lt;raccoon&gt;'));
  assert.match(svg, / \+\d</);
});

test('a prank stays off the numbers, and a card without one does not change', () => {
  const plain = buildPlayerCardSvg(BASE);
  assert.equal(buildPlayerCardSvg({ ...BASE, prank: {} }), plain);
  const board = (svg) => svg.slice(svg.indexOf('class="player"'));
  for (const plot of [{}, { placed: { back: 'dish' }, seizedSlot: 'water' }, { placed: { back: 'dish' }, seizedSlot: 'house' }]) {
    const goose = buildPlayerCardSvg({ ...BASE, plot, prank: { goose: { until: 0 }, sign: { text: SIGNS.honk } } });
    assert.ok(goose.includes(GOOSE_CAPTIONS[0]));
    assert.equal(board(goose), board(buildPlayerCardSvg({ ...BASE, plot })));
    // The feet end ten pixels below the edge of the board, and the first line of text begins thirty below it.
    const [, y, size, path] = goose.match(/translate\(\d+ (\d+)\) scale\((\d+)\)" shape-rendering="crispEdges">((?:<path[^>]*>)+)<\/g><path/);
    const bottom = Math.max(...[...path.matchAll(/M\d+ (\d+)h/g)].map((match) => Number(match[1]))) + 1;
    assert.ok(Number(y) + bottom * Number(size) <= 650);
  }
});

test('every sign is drawn whole, at every hour', () => {
  const drawn = Object.values(SIGNS).flatMap((sign) => [12, 23].map((hour) => plotScene({ placed: { lawn: 'gnome' }, sign, now: Date.UTC(2026, 11, 23, hour) })));
  assert.equal(new Set(drawn).size, drawn.length);
});

test('renders with everything and with nothing', async () => {
  const bare = await renderPlayerCard({ name: '', balance: 0, saved: 0, now: NOON });
  const full = await renderPlayerCard({ ...BASE, name: 'W'.repeat(80), balance: -5, plot: { placed: { sky: 'moon' }, seizedSlot: 'lawn' }, pets: ['goose', 'robe'], bread: 'king', prank: { goose: { until: NOON }, sign: { text: SIGNS.mud } } });
  for (const image of [bare, full]) {
    assert.equal(image.subarray(1, 4).toString(), 'PNG');
    assert.ok(image.length < 300_000);
  }
});
