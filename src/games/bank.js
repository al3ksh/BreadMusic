// @ts-check
// BREAD put away. No interest, fee or limit, and nothing in here can be robbed.
const { FileStore } = require('../state/fileStore');
const defaultEconomy = require('./economy');

/**
 * @param {{ store?: any, economy?: any }} [options]
 */
function createBank({ store = new FileStore('bank.json', {}), economy = defaultEconomy } = {}) {
  /** @returns {number} */
  const getSaved = (userId) => store.get(userId)?.saved || 0;
  const setSaved = (userId, saved) => store.set(userId, { ...store.get(userId), saved });

  const summary = (userId) => ({ hand: economy.getBalance(userId), saved: getSaved(userId) });

  function move(userId, amount, available, apply) {
    const moved = amount === 'all' ? available : amount;
    if (amount === 'all' && moved === 0) return { ok: false, reason: 'empty', ...summary(userId) };
    if (!Number.isSafeInteger(moved) || moved <= 0) return { ok: false, reason: 'amount', ...summary(userId) };
    if (moved > available) return { ok: false, reason: 'short', ...summary(userId) };
    apply(moved);
    return { ok: true, moved, ...summary(userId) };
  }

  /** @param {number | 'all'} amount */
  function deposit(userId, amount) {
    return move(userId, amount, economy.getBalance(userId), (moved) => {
      economy.removeBalance(userId, moved);
      setSaved(userId, getSaved(userId) + moved);
    });
  }

  /** @param {number | 'all'} amount */
  function withdraw(userId, amount) {
    return move(userId, amount, getSaved(userId), (moved) => {
      setSaved(userId, getSaved(userId) - moved);
      economy.addBalance(userId, moved);
    });
  }

  /** Everybody by what they own, in hand and in here, richest first. */
  function getLeaderboard(limit = 10) {
    return economy.getLeaderboard(Infinity)
      .map((entry) => ({ ...entry, balance: entry.balance + getSaved(entry.userId) }))
      .sort((a, b) => b.balance - a.balance)
      .slice(0, limit);
  }

  return { getSaved, summary, deposit, withdraw, getLeaderboard };
}

module.exports = { createBank, ...createBank() };
