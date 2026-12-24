// @ts-check
// What the town calls somebody. Worked out from what they have, so there is nothing to earn, store or lose.

/** @typedef {{ worth: number, owns: (item: string) => boolean, things: number, pets: string[], shifts: number }} Life */

/** The first one that fits, so the strangest come first. @type {[(life: Life) => boolean, string][]} */
const TITLES = [
  [({ things }) => things >= 24, 'Has one of everything'],
  [({ owns }) => owns('moon'), 'Owner of the other moon'],
  [({ worth }) => worth >= 250_000, 'Basically the bank'],
  [({ owns }) => owns('volcano'), 'Volcano, permit pending'],
  [({ owns }) => owns('yacht'), 'Captain, no water'],
  [({ owns }) => owns('tank'), 'Mows with a tank'],
  [({ worth }) => worth >= 100_000, 'Old money, probably stolen'],
  [({ pets }) => pets.length >= 3, 'Runs an illegal zoo'],
  [({ shifts }) => shifts >= 150, 'Has not been home in weeks'],
  [({ owns }) => owns('statue'), 'Their own biggest fan'],
  [({ pets }) => pets.includes('mayor'), 'Reports to a cat'],
  [({ pets }) => pets.includes('goose'), 'Friend of geese'],
  [({ worth }) => worth >= 25_000, 'Suspiciously comfortable'],
  [({ owns }) => owns('chair'), 'Wanted by a hotel'],
  [({ owns }) => owns('gnome'), 'Lives with a witness'],
  [({ worth }) => worth >= 5000, 'Tips in full sentences'],
  [({ shifts }) => shifts >= 30, 'Employee of some month'],
  [({ worth }) => worth >= 1000, 'Owns a wallet'],
  [({ worth }) => worth < 50, 'Between fortunes'],
];

/** @param {Partial<Life>} life */
function titleOf({ worth = 0, owns = () => false, things = 0, pets = [], shifts = 0 }) {
  return TITLES.find(([fits]) => fits({ worth, owns, things, pets, shifts }))?.[1] || 'Has potential, says mum';
}

module.exports = { titleOf, TITLES };
