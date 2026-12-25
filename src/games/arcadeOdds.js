// @ts-check
const { secureRandom } = require('../utils/secureRandom');

/** How many of the 20 stops on a reel show each symbol. Bread comes up all the time, three sevens once in a thousand spins. */
const SLOTS_REEL = { '🍞': 6, '🍒': 5, '🔔': 4, '💎': 3, '7️⃣': 2 };
const SLOTS_STOPS = Object.entries(SLOTS_REEL).flatMap(([symbol, stops]) => Array(stops).fill(symbol));
const SLOTS_MULTIPLIERS = {
  '🍞🍞🍞': 3,
  '🍒🍒🍒': 5,
  '🔔🔔🔔': 10,
  '💎💎💎': 25,
  '7️⃣7️⃣7️⃣': 100,
};
/** Like the plate on a real machine: the most one spin takes, so one jackpot cannot buy the whole town. */
const SLOTS_MAX_BET = 500;
const pairMultiplier = (symbol) => (symbol === '7️⃣' ? 3 : 1.5);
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
  if (left === middle) return { multiplier: pairMultiplier(middle), reels: [0, 1] };
  if (middle === right) return { multiplier: pairMultiplier(middle), reels: [1, 2] };
  return { multiplier: 0, reels: [] };
}

/** Every reel stops on its own. @returns {string[]} */
const spinSlots = (random = secureRandom) => Array.from({ length: 3 }, () => SLOTS_STOPS[Math.floor(random() * SLOTS_STOPS.length)]);

function roundExpectedPayout(value, random = secureRandom) {
  const base = Math.floor(value);
  const fraction = value - base;
  return base + (fraction > 0 && random() < fraction ? 1 : 0);
}

function calculateFixedOddsRtp() {
  const spins = SLOTS_STOPS.flatMap((left) => SLOTS_STOPS.flatMap((middle) => SLOTS_STOPS.map((right) => [left, middle, right])));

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
  SLOTS_MAX_BET,
  SLOTS_STOPS,
  calculateFixedOddsRtp,
  readSlots,
  roundExpectedPayout,
  spinSlots,
};
