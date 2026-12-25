// @ts-check
const crypto = require('node:crypto');

/** Numbers in [0, 1) that depend only on the market's seed, the hour and the label. */
function draws(seed, hour, label) {
  const digest = crypto.createHash('sha256').update(`${seed}:${hour}:${label}`).digest();
  return Array.from({ length: 4 }, (_, index) => digest.readUInt32BE(index * 4) / 2 ** 32);
}

/** A bell curve out of the first two of them. @param {number[]} numbers */
const gaussian = ([a, b]) => Math.sqrt(-2 * Math.log(1 - a)) * Math.cos(2 * Math.PI * b);

module.exports = { draws, gaussian };
