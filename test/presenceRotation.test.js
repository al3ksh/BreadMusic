const test = require('node:test');
const assert = require('node:assert/strict');
const { createPresenceRotation } = require('../src/utils/presenceRotation');
const { PRESENCE } = require('../src/utils/presenceLines');
const { commands } = require('../src/commands');

const lists = [['a1', 'a2'], [], ['b1', 'b2', 'b3']].map((names) => names.map((name) => ({ name })));

test('the lists take turns, and an empty one is skipped', () => {
  const next = createPresenceRotation(lists, () => 0.5);
  assert.deepEqual(Array.from({ length: 6 }, () => next().name[0]), ['a', 'b', 'a', 'b', 'a', 'b']);
  assert.equal(createPresenceRotation([[]])(), null);
});

test('every line of a list comes up before one is back, and never twice in a row', () => {
  const next = createPresenceRotation(lists, () => 0);
  const names = Array.from({ length: 24 }, () => next().name).filter((name) => name[0] === 'b');
  for (let at = 0; at < names.length; at += 3) assert.equal(new Set(names.slice(at, at + 3)).size, 3);
  names.forEach((name, at) => assert.notEqual(name, names[at + 1]));
});

test('every status names something that exists, fits, and is said once', () => {
  const known = new Set(['Activity', ...commands.map(({ data }) => `/${data.name}`)]);
  const lines = PRESENCE.flat();
  assert.ok(lines.length > 90);
  assert.equal(new Set(lines.map(({ name }) => name)).size, lines.length);
  for (const { name, type } of lines) {
    const [about, words] = name.split(' • ');
    assert.ok(known.has(about), name);
    assert.ok(words && name.length <= 60, name);
    assert.ok([0, 2, 3].includes(type), name);
  }
});
