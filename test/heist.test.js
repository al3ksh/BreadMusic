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
const { createHeist, oddsFor, RULES, TARGETS } = require('../src/games/heist');
const { createHeistCommands } = require('../src/commands/domains/heist');
const { closeDatabases, flushPendingSaves } = require('../src/state/sqliteStore');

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

function world(random = () => 0.9) {
  const clock = { at: Date.parse('2026-06-10T12:00:00Z') };
  next += 1;
  return { clock, guild: `g${next}`, heist: createHeist({ now: () => clock.at, random }) };
}

test('joining costs 100 once, and a lonely host gets it back', () => {
  const { guild, heist } = world();
  const host = rich();
  const { crew } = heist.open(guild, host, 'Host');
  assert.equal(economy.getBalance(host), 900);
  assert.equal(heist.join(guild, crew.id, host, 'Host').reason, 'in');
  assert.equal(heist.open(guild, rich(), 'x').reason, 'running');
  assert.equal(heist.join(guild, crew.id, rich(99), 'x').reason, 'short');
  assert.equal(heist.resolve(guild, crew.id).reason, 'too-few');
  assert.equal(economy.getBalance(host), 1000);
  assert.equal(heist.resolve(guild, crew.id).reason, 'closed');
  assert.equal(heist.open(guild, host, 'Host').ok, true, 'no cooldown for a called off job');
});

test('it pays once, then server and players cool down', () => {
  const { clock, guild, heist } = world();
  const ids = [rich(), rich()];
  const { crew } = heist.open(guild, ids[0], 'A');
  heist.join(guild, crew.id, ids[1], 'B');
  const result = heist.resolve(guild, crew.id);
  assert.equal(result.steps.length, 3);
  assert.ok(result.steps[0].includes('**A**, **B**'));
  for (const id of ids) assert.equal(economy.getBalance(id), 900 + RULES.stake + result.share);
  assert.equal(heist.resolve(guild, crew.id).reason, 'closed');
  assert.equal(heist.open(guild, rich(), 'x').reason, 'guild-cooldown');
  assert.equal(heist.open('another', ids[0], 'A').reason, 'player-cooldown');
  clock.at += RULES.playerCooldown;
  assert.equal(heist.open(guild, ids[0], 'A').ok, true);
});

test('the caught lose their stake, nobody else pays, eight is the most', () => {
  const { guild, heist } = world(() => 0);
  const ids = Array.from({ length: 9 }, () => rich());
  const { crew } = heist.open(guild, ids[0], 'n0');
  ids.slice(1, 8).forEach((id, i) => assert.equal(heist.join(guild, crew.id, id, `n${i + 1}`).ok, true));
  assert.equal(heist.join(guild, crew.id, ids[8], 'n8').reason, 'full');
  assert.equal(heist.join('another', crew.id, ids[0], 'n0').reason, 'closed');
  const result = heist.resolve(guild, crew.id);
  assert.ok(result.results.every((member) => member.step && member.payout === 0));
  for (const id of ids.slice(0, 8)) assert.equal(economy.getBalance(id), 900);
  assert.equal(economy.getBalance(ids[8]), 1000);
});

test('one crew per person, and a late join is refused', () => {
  const { clock, guild, heist } = world();
  const host = rich();
  const { crew } = heist.open(guild, host, 'A');
  assert.equal(heist.open('another-server', host, 'A').reason, 'busy');
  clock.at = crew.closesAt;
  assert.equal(heist.join(guild, crew.id, rich(), 'B').reason, 'closed');
  heist.cancel(guild, crew.id);
  assert.equal(economy.getBalance(host), 1000);
});

test('a restart gives open stakes back once', () => {
  const { guild, heist } = world();
  const ids = [rich(), rich()];
  const { crew } = heist.open(guild, ids[0], 'A');
  heist.join(guild, crew.id, ids[1], 'B');
  // What a new process would find: the database written out, then read again.
  flushPendingSaves();
  const restarted = createHeist();
  assert.equal(restarted.refundOpenHeists(), 2);
  assert.equal(restarted.refundOpenHeists(), 0);
  for (const id of ids) assert.equal(economy.getBalance(id), 1000);
});

test('the average gain is between 50 and 100 and grows with the crew', () => {
  assert.ok(TARGETS.length >= 5);
  for (const target of TARGETS) {
    let last = null;
    for (let size = RULES.minCrew; size <= RULES.maxCrew; size += 1) {
      const odds = oddsFor(target, size);
      const average = (1 - odds.caughtChance) * odds.share - odds.caughtChance * RULES.stake;
      assert.ok(Math.abs(average - odds.gain) < 1e-9);
      assert.ok(average >= 50 && average <= 100);
      if (last) assert.ok(odds.gain > last.gain && odds.caughtChance < last.caughtChance);
      last = odds;
    }
  }
});

test('the command edits its one message, and settles even when Discord refuses', async () => {
  const { guild, heist } = world();
  const timers = [];
  const [command] = createHeistCommands({
    ...discord,
    BRAND_COLORS: { primary: '#5a5494' },
    heist,
    schedule: (run, ms) => { timers.push({ run, ms }); if (ms < RULES.joinWindow) run(); return timers.length; },
    unschedule: () => {},
  });
  const ids = [rich(), rich()];
  const edits = [];
  const host = {
    guildId: guild,
    user: { id: ids[0], username: 'a_b' },
    reply: async () => {},
    editReply: async (payload) => { edits.push(payload); throw new Error('Unknown Message'); },
  };
  await command.execute(host);
  const { id } = heist.getCrew(guild);
  const updates = [];
  const join = () => command.handleComponent({
    guildId: guild,
    customId: `heist:join:${id}`,
    user: { id: ids[1], username: 'b' },
    update: async (payload) => { updates.push(payload); },
    reply: async () => {},
  });
  await Promise.all([join(), join()]);
  assert.equal(updates.length, 1);
  assert.equal(economy.getBalance(ids[1]), 900);
  await timers[0].run();
  assert.equal(edits.length, 3);
  assert.ok(economy.getBalance(ids[0]) > 1000);
  await join();
});
