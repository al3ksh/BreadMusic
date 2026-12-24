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
  const openedToday = (userId) => {
    const day = new Date().toISOString().slice(0, 10);
    const opened = store.get(userId)?.opened;
    return opened?.day === day ? opened : { day, saved: getSaved(userId) };
  };
  const setSaved = (userId, saved) => store.set(userId, { ...store.get(userId), opened: openedToday(userId), saved });

  const summary = (userId) => ({ hand: economy.getBalance(userId), saved: getSaved(userId) });

  function move(userId, amount, available, apply) {
    const moved = amount === 'all' ? available : amount;
    if (amount === 'all' && moved <= 0) return { ok: false, reason: 'empty', ...summary(userId) };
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

  /** The bot owner's view of everybody: what they own and how much of it is from today. */
  function getAccounts() {
    return getLeaderboard(Infinity).map(({ userId, balance }) => ({
      userId,
      balance,
      saved: getSaved(userId),
      today: economy.getChangeToday(userId) + getSaved(userId) - openedToday(userId).saved,
    }));
  }

  /** Corrects what a player owns. What has to go is taken from the hand first, then from in here. */
  function setTotal(userId, total) {
    const { hand, saved } = summary(userId);
    // Nobody is put into debt from here, and somebody who is in debt does not get out of it by losing more.
    const wanted = Math.max(total, Math.min(0, hand + saved));
    const change = wanted - hand - saved;
    const fromBank = Math.min(saved, Math.max(0, -change - hand));
    economy.addBalance(userId, change + fromBank);
    if (fromBank > 0) setSaved(userId, saved - fromBank);
    return wanted;
  }

  return { getSaved, summary, deposit, withdraw, getLeaderboard, getAccounts, setTotal };
}

module.exports = { createBank, ...createBank() };
