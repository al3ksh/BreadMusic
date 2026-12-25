const test = require('node:test');
const assert = require('node:assert/strict');
const { createSuggestions } = require('../src/music/suggestions');
const { getCompleteMembers, getKnownMembers } = require('../src/utils/guildMembers');

const settled = () => new Promise((resolve) => setImmediate(resolve));

test('the same words within a minute cost one search', async () => {
  let time = 0;
  let searches = 0;
  const suggest = createSuggestions({ now: () => time });
  const search = async () => { searches += 1; return ['song']; };
  assert.deepEqual(await Promise.all([suggest('a', search), suggest('a', search)]), [['song'], ['song']]);
  await suggest('a', search);
  assert.equal(searches, 1);
  await suggest('b', search);
  assert.equal(searches, 2);
  time = 60_000;
  await suggest('a', search);
  assert.equal(searches, 3);
});

test('a search that failed or found nothing is tried again', async () => {
  const suggest = createSuggestions();
  await assert.rejects(suggest('a', async () => { throw new Error('down'); }));
  await settled();
  assert.deepEqual(await suggest('a', async () => []), []);
  await settled();
  assert.deepEqual(await suggest('a', async () => ['song']), ['song']);
});

test('two people asking for the members of a server share one lookup', async () => {
  let lookups = 0;
  const all = new Map([['a', {}], ['b', {}]]);
  const guild = { memberCount: 2, members: { cache: new Map([['a', {}]]), fetch: async () => { lookups += 1; return all; } } };
  assert.deepEqual(await Promise.all([getCompleteMembers(guild), getKnownMembers(guild)]), [all, all]);
  assert.equal(lookups, 1);
  guild.members.cache = all;
  assert.equal(await getCompleteMembers(guild), all);
  assert.equal(lookups, 1);
});

test('half a list never passes for a whole one', async () => {
  const cache = new Map([['a', {}]]);
  const guild = { memberCount: 2, members: { cache, fetch: async () => { throw new Error('rate limited'); } } };
  assert.equal(await getCompleteMembers(guild), null);
  assert.equal(await getKnownMembers(guild), cache);
});

test('nobody waits long for a slow lookup, and the next one gets what it found', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cache = new Map([['a', {}]]);
  const all = new Map([['a', {}], ['b', {}]]);
  let answer;
  const guild = { memberCount: 2, members: { cache, fetch: () => new Promise((resolve) => { answer = resolve; }) } };
  const first = getKnownMembers(guild);
  t.mock.timers.tick(2_500);
  assert.equal(await first, cache);
  const second = getKnownMembers(guild);
  answer(all);
  assert.equal(await second, all);
});
