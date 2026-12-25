const test = require('node:test');
const assert = require('node:assert/strict');

const { calculateFixedOddsRtp, readSlots, roundExpectedPayout, SLOTS_STOPS, spinSlots } = require('../src/games/arcadeOdds');

test('fixed-odds Arcade games retain a sustainable house edge', () => {
  const rtp = calculateFixedOddsRtp();
  assert.ok(Math.abs(rtp.slots - 0.9605) < 1e-9);
  for (const [game, value] of Object.entries(rtp)) {
    assert.ok(value >= 0.94, `${game} RTP ${value} is too punitive`);
    assert.ok(value <= 0.98, `${game} RTP ${value} does not preserve a house edge`);
  }
  assert.equal(rtp.coinflip, 0.96);
  assert.ok(Math.abs(rtp.rouletteEvenMoney - (36 / 37)) < Number.EPSILON);
  assert.ok(Math.abs(rtp.rouletteGreen - (35 / 37)) < Number.EPSILON);
});

test('slots pay something four times in ten, and the jackpot once in a thousand', () => {
  const spins = SLOTS_STOPS.flatMap((left) => SLOTS_STOPS.flatMap((middle) => SLOTS_STOPS.map((right) => readSlots([left, middle, right]).multiplier)));
  const share = (test) => spins.filter(test).length / spins.length;
  assert.equal(share((multiplier) => multiplier === 100), 1 / 1000);
  assert.equal(share((multiplier) => multiplier >= 10), 99 / 8000);
  assert.equal(share((multiplier) => multiplier > 0), 0.395);
  assert.deepEqual(spinSlots(() => 0), ['🍞', '🍞', '🍞']);
  assert.deepEqual(spinSlots(() => 0.999), ['7️⃣', '7️⃣', '7️⃣']);
});

test('slots pay for three of a kind and for two next to each other, and light those reels', () => {
  assert.deepEqual(readSlots(['7️⃣', '7️⃣', '7️⃣']), { multiplier: 100, reels: [0, 1, 2] });
  assert.deepEqual(readSlots(['🍞', '7️⃣', '7️⃣']), { multiplier: 3, reels: [1, 2] });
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
