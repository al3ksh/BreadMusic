// @ts-check
const { FileStore } = require('../state/fileStore');
const { secureRandom } = require('../utils/secureRandom');

const economyStore = new FileStore('economy.json', {});

const HOURLY_MIN = 100;
const HOURLY_MAX = 200;
const HOURLY_COOLDOWN = 60 * 60 * 1000;
const GAMBLING_COOLDOWN = 3000; 
const LISTENING_PER_MINUTE = 2;
// Three hours a day, so leaving the bot on overnight does not beat playing.
const LISTENING_DAILY_CAP = 360;
// Reaching the first boss makes about 3500 points and beating all three about 21000, so 23 and 140 BREAD.
const RUN_POINTS_PER_BREAD = 150;
const RUN_DAILY_CAP = 360;

/** How far below zero somebody can end up. Only a fine goes there; bets and purchases need the BREAD in hand. */
const DEBT_LIMIT = 1000;

const gamblingCooldowns = new Map();

const today = () => new Date().toISOString().slice(0, 10);

function getUserData(userId) {
  const data = economyStore.get(userId, { balance: 0, lastHourly: 0 });
  // Every change starts here, so this is what the player had before the first one of the day.
  if (data.opened?.day !== today()) data.opened = { day: today(), balance: data.balance };
  return data;
}

/** How much more, or less, a player holds than at the start of the day (UTC). */
function getChangeToday(userId) {
  const data = getUserData(userId);
  return data.balance - data.opened.balance;
}

function saveUserData(userId, data) {
  economyStore.set(userId, data);
}

function getBalance(userId) {
  return getUserData(userId).balance;
}

// Taking something stops at zero, and never wipes a debt that is there already.
const without = (balance, amount) => Math.max(Math.min(0, balance), balance - amount);

function addBalance(userId, amount) {
  const data = getUserData(userId);
  data.balance = amount < 0 ? without(data.balance, -amount) : data.balance + amount;
  saveUserData(userId, data);
  return data.balance;
}

/**
 * Takes a fine, also from somebody who cannot pay it: the rest is a debt, and whatever they earn next pays it off.
 * @param {string} userId
 * @param {number} amount
 * @returns {number} the BREAD taken, less than asked once they are as deep in as it goes
 */
function charge(userId, amount) {
  const data = getUserData(userId);
  const taken = Math.max(0, Math.min(amount, data.balance + DEBT_LIMIT));
  data.balance -= taken;
  saveUserData(userId, data);
  return taken;
}

function removeBalance(userId, amount) {
  return addBalance(userId, -amount);
}

function hasBalance(userId, amount) {
  return amount <= 0 || getBalance(userId) >= amount;
}

/**
 * Takes a bet that stays open until the hand ends. The amount is kept next to the balance, so a
 * restart in the middle of a hand can give it back.
 * @param {string} userId
 * @param {number} amount
 */
function placeStake(userId, amount) {
  const data = getUserData(userId);
  data.balance = without(data.balance, amount);
  data.openStake = (data.openStake || 0) + amount;
  saveUserData(userId, data);
}

/**
 * @param {string} userId
 * @param {number} payout
 */
function settleStake(userId, payout) {
  const data = getUserData(userId);
  data.balance += Math.max(0, payout);
  delete data.openStake;
  saveUserData(userId, data);
}

/** Returns bets whose hands were lost with the previous process. */
function refundOpenStakes() {
  let refunded = 0;
  for (const [userId, data] of economyStore.entries()) {
    if (!(data?.openStake > 0)) continue;
    settleStake(userId, data.openStake);
    refunded += 1;
  }
  return refunded;
}

function checkGamblingCooldown(userId) {
  const lastGamble = gamblingCooldowns.get(userId) || 0;
  const now = Date.now();
  const remaining = GAMBLING_COOLDOWN - (now - lastGamble);
  
  if (remaining > 0) {
    return { onCooldown: true, remaining };
  }
  
  gamblingCooldowns.set(userId, now);
  return { onCooldown: false };
}

function claimHourly(userId) {
  const data = getUserData(userId);
  const now = Date.now();
  const timeSinceLastClaim = now - (data.lastHourly || 0);

  if (timeSinceLastClaim < HOURLY_COOLDOWN) {
    const remaining = HOURLY_COOLDOWN - timeSinceLastClaim;
    return { success: false, remaining };
  }

  const reward = Math.floor(secureRandom() * (HOURLY_MAX - HOURLY_MIN + 1)) + HOURLY_MIN;
  data.balance += reward;
  data.lastHourly = now;
  saveUserData(userId, data);

  return { success: true, reward, newBalance: data.balance };
}

/** When /hourly pays again; in the past when it is ready. @param {string} userId */
const hourlyReadyAt = (userId) => (getUserData(userId).lastHourly || 0) + HOURLY_COOLDOWN;

/** @param {string} userId */
function clearHourlyCooldown(userId) {
  const data = getUserData(userId);
  if (!data.lastHourly) return;
  data.lastHourly = 0;
  saveUserData(userId, data);
}

// Today's pay from one source, listening or runner; the stored day rolls over at midnight UTC.
function paidToday(data, source) {
  const day = today();
  return data[source]?.day === day ? data[source] : { day, earned: 0 };
}

/** Pays into a balance until the source's cap for the day is reached, and returns the BREAD added. */
function payDaily(userId, source, amount, cap, save = saveUserData) {
  const data = getUserData(userId);
  const pay = paidToday(data, source);
  const reward = Math.min(amount, cap - pay.earned);
  if (!(reward > 0)) return 0;
  data.balance += reward;
  data[source] = { day: pay.day, earned: pay.earned + reward };
  save(userId, data);
  return reward;
}

/**
 * Pays for time spent listening, up to the daily cap.
 * @param {string} userId
 * @param {number} ms
 * @returns {number} the BREAD added
 */
function rewardListening(userId, ms) {
  return payDaily(userId, 'listening', Math.floor(ms / 60_000) * LISTENING_PER_MINUTE, LISTENING_DAILY_CAP,
    // Everybody listening is paid every minute, and none of it is worth a write of its own.
    (id, data) => economyStore.setLazily(id, data));
}

/**
 * Pays for a finished run in the Activity's game, up to a daily cap of its own.
 * @param {string} userId
 * @param {number} score what the bot counted, never what the player claims
 * @returns {number} the BREAD added
 */
function rewardRun(userId, score) {
  return payDaily(userId, 'runner', Math.floor(score / RUN_POINTS_PER_BREAD), RUN_DAILY_CAP);
}

function getListeningEarned(userId) {
  return paidToday(getUserData(userId), 'listening').earned;
}

function getRunEarned(userId) {
  return paidToday(getUserData(userId), 'runner').earned;
}

function getLeaderboard(limit = 10) {
  const entries = economyStore.entries();
  return entries
    .map(([userId, data]) => ({ userId, balance: data.balance || 0 }))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, limit);
}

module.exports = {
  getBalance,
  addBalance,
  removeBalance,
  charge,
  hasBalance,
  placeStake,
  settleStake,
  refundOpenStakes,
  claimHourly,
  clearHourlyCooldown,
  hourlyReadyAt,
  HOURLY_MIN,
  HOURLY_MAX,
  rewardListening,
  getListeningEarned,
  rewardRun,
  getRunEarned,
  getLeaderboard,
  getChangeToday,
  getUserData,
  checkGamblingCooldown,
  HOURLY_COOLDOWN,
  LISTENING_DAILY_CAP,
  RUN_POINTS_PER_BREAD,
  RUN_DAILY_CAP,
  GAMBLING_COOLDOWN,
  DEBT_LIMIT,
};
