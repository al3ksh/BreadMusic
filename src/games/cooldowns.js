// @ts-check
// Every wait between two turns of something that pays, for the bot's owner to clear at once.
// Daily caps and the shield of somebody who was just robbed stay.
const economy = require('./economy');
const heist = require('./heist');
const robbery = require('./robbery');
const { getCrime } = require('./crime');
const { getWork } = require('./work');
const { getAfterlife } = require('./afterlife');
const { getRent } = require('./rent');

/**
 * Lets a player do everything again right now: /hourly, /work, /afterlife, /rent, /crime, /rob and /heist.
 * @param {string} userId
 */
function clearPlayerCooldowns(userId) {
  economy.clearHourlyCooldown(userId);
  getWork().clearCooldown(userId);
  getAfterlife().clearCooldown(userId);
  getRent().clearCooldown(userId);
  getCrime().clearCooldown(userId);
  robbery.clearCooldown(userId);
  heist.clearPlayerCooldown(userId);
}

module.exports = { clearPlayerCooldowns, clearGuildCooldown: heist.clearGuildCooldown };
