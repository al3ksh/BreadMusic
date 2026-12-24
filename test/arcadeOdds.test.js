const test = require('node:test');
const assert = require('node:assert/strict');

const { calculateFixedOddsRtp, readSlots, roundExpectedPayout } = require('../src/games/arcadeOdds');

test('fixed-odds Arcade games retain a sustainable house edge', () => {
  const { slots, ...rtp } = calculateFixedOddsRtp();
  // The machine is quick and can pay 25 times the bet, so it keeps more than the tables do.
  assert.equal(slots, 0.84);
  for (const [game, value] of Object.entries(rtp)) {
    assert.ok(value >= 0.94, `${game} RTP ${value} is too punitive`);
    assert.ok(value <= 0.98, `${game} RTP ${value} does not preserve a house edge`);
  }
  assert.equal(rtp.coinflip, 0.96);
  assert.ok(Math.abs(rtp.rouletteEvenMoney - (36 / 37)) < Number.EPSILON);
  assert.ok(Math.abs(rtp.rouletteGreen - (35 / 37)) < Number.EPSILON);
});

test('slots pay for three of a kind and for two next to each other, and light those reels', () => {
  assert.deepEqual(readSlots(['7️⃣', '7️⃣', '7️⃣']), { multiplier: 25, reels: [0, 1, 2] });
  assert.deepEqual(readSlots(['🍒', '🍒', '🔔']), { multiplier: 1.5, reels: [0, 1] });
  assert.deepEqual(readSlots(['🍒', '🔔', '🔔']), { multiplier: 1.5, reels: [1, 2] });
  assert.deepEqual(readSlots(['🍒', '🔔', '🍒']), { multiplier: 0, reels: [] });
  assert.deepEqual(readSlots(['🍒', '🔔', '💎']), { multiplier: 0, reels: [] });
});

test('fractional slot payouts retain integer balances without changing expected value', () => {
  assert.equal(roundExpectedPayout(1.25, () => 0.20), 2);
  assert.equal(roundExpectedPayout(1.25, () => 0.30), 1);
  assert.equal(roundExpectedPayout(5, () => 0), 5);
});
