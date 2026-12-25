// @ts-check
const { secureRandom } = require('../utils/secureRandom');

const SLOTS_SYMBOLS = ['🍞', '🍒', '🔔', '💎', '7️⃣'];
const SLOTS_MULTIPLIERS = {
  '🍞🍞🍞': 2,
  '🍒🍒🍒': 3,
  '🔔🔔🔔': 5,
  '💎💎💎': 10,
  '7️⃣7️⃣7️⃣': 25,
};
const SLOTS_PAIR_MULTIPLIER = 1.5;
const COINFLIP_WIN_CHANCE = 0.48;
const COINFLIP_MULTIPLIER = 2;
const ROULETTE_EVEN_MONEY_MULTIPLIER = 2;
const ROULETTE_GREEN_MULTIPLIER = 35;
const ROULETTE_NUMBER_MULTIPLIER = 35;

/**
 * Three of a kind pays by symbol. Two pay only when they sit next to each other.
 * @param {string[]} symbols
 * @returns {{ multiplier: number, reels: number[] }} What the bet is multiplied by, and the reels that earned it.
 */
function readSlots([left, middle, right]) {
  if (left === middle && middle === right) return { multiplier: SLOTS_MULTIPLIERS[left + middle + right], reels: [0, 1, 2] };
  if (left === middle) return { multiplier: SLOTS_PAIR_MULTIPLIER, reels: [0, 1] };
  if (middle === right) return { multiplier: SLOTS_PAIR_MULTIPLIER, reels: [1, 2] };
  return { multiplier: 0, reels: [] };
}

function roundExpectedPayout(value, random = secureRandom) {
  const base = Math.floor(value);
  const fraction = value - base;
  return base + (fraction > 0 && random() < fraction ? 1 : 0);
}

function calculateFixedOddsRtp() {
  const spins = SLOTS_SYMBOLS.flatMap((left) => SLOTS_SYMBOLS.flatMap((middle) => SLOTS_SYMBOLS.map((right) => [left, middle, right])));

  return {
    slots: spins.reduce((total, spin) => total + readSlots(spin).multiplier, 0) / spins.length,
    coinflip: COINFLIP_WIN_CHANCE * COINFLIP_MULTIPLIER,
    rouletteEvenMoney: (18 / 37) * ROULETTE_EVEN_MONEY_MULTIPLIER,
    rouletteGreen: (1 / 37) * ROULETTE_GREEN_MULTIPLIER,
    rouletteNumber: (1 / 37) * ROULETTE_NUMBER_MULTIPLIER,
  };
}

module.exports = {
  COINFLIP_MULTIPLIER,
  COINFLIP_WIN_CHANCE,
  ROULETTE_EVEN_MONEY_MULTIPLIER,
  ROULETTE_GREEN_MULTIPLIER,
  ROULETTE_NUMBER_MULTIPLIER,
  SLOTS_SYMBOLS,
  calculateFixedOddsRtp,
  readSlots,
  roundExpectedPayout,
};
