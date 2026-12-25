// @ts-check
const crypto = require('node:crypto');

/**
 * A drop-in for `Math.random` wherever BREAD depends on it: earlier draws, such as dice anybody can roll for
 * free, say nothing about the next one.
 */
const secureRandom = () => crypto.randomInt(2 ** 47) / 2 ** 47;

module.exports = { secureRandom };
