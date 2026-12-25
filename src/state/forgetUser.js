// @ts-check
const { forgetListener } = require('./analyticsStore');
const { forgetLibrary } = require('../music/library');
const { forgetTaste } = require('../music/autoplay/userTaste');
const { createRunnerBoard } = require('../games/runnerBoard');
const { flushPendingSaves } = require('./sqliteStore');

/**
 * Deletes what Bread keeps about a person because they listen and play in the Activity. BREAD, debts and
 * cooldowns are left alone: forgetting those would be the cheapest way out of them.
 * @param {string} userId
 */
function forgetUser(userId) {
  forgetListener(userId);
  forgetLibrary(userId);
  forgetTaste(userId);
  createRunnerBoard().forget(userId);
  flushPendingSaves();
}

module.exports = { forgetUser };
