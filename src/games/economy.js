// @ts-check
const { FileStore } = require('../state/fileStore');

const economyStore = new FileStore('economy.json', {});

const HOURLY_MIN = 100;
const HOURLY_MAX = 200;
const HOURLY_COOLDOWN = 60 * 60 * 1000;
const GAMBLING_COOLDOWN = 3000; 
const LISTENING_PER_MINUTE = 2;
// Three hours a day, so leaving the bot on overnight does not beat playing.
const LISTENING_DAILY_CAP = 360;

const gamblingCooldowns = new Map();

function getUserData(userId) {
  return economyStore.get(userId, { balance: 0, lastHourly: 0 });
}

function saveUserData(userId, data) {
  economyStore.set(userId, data);
}

function getBalance(userId) {
  return getUserData(userId).balance;
}

function addBalance(userId, amount) {
  const data = getUserData(userId);
  data.balance = Math.max(0, data.balance + amount);
  saveUserData(userId, data);
  return data.balance;
}

function removeBalance(userId, amount) {
  return addBalance(userId, -amount);
}

function hasBalance(userId, amount) {
  return getBalance(userId) >= amount;
}

/**
 * Takes a bet that stays open until the hand ends. The amount is kept next to the balance, so a
 * restart in the middle of a hand can give it back.
 * @param {string} userId
 * @param {number} amount
 */
function placeStake(userId, amount) {
  const data = getUserData(userId);
  data.balance = Math.max(0, data.balance - amount);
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

  const reward = Math.floor(Math.random() * (HOURLY_MAX - HOURLY_MIN + 1)) + HOURLY_MIN;
  data.balance += reward;
  data.lastHourly = now;
  saveUserData(userId, data);

  return { success: true, reward, newBalance: data.balance };
}

// Today's listening pay; the stored day rolls over at midnight UTC.
function listeningPay(data) {
  const day = new Date().toISOString().slice(0, 10);
  return data.listening?.day === day ? data.listening : { day, earned: 0 };
}

/**
 * Pays for time spent listening, up to the daily cap.
 * @param {string} userId
 * @param {number} ms
 * @returns {number} the BREAD added
 */
function rewardListening(userId, ms) {
  const data = getUserData(userId);
  const pay = listeningPay(data);
  const reward = Math.min(Math.floor(ms / 60_000) * LISTENING_PER_MINUTE, LISTENING_DAILY_CAP - pay.earned);
  if (!(reward > 0)) return 0;
  data.balance += reward;
  data.listening = { day: pay.day, earned: pay.earned + reward };
  saveUserData(userId, data);
  return reward;
}

function getListeningEarned(userId) {
  return listeningPay(getUserData(userId)).earned;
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
  hasBalance,
  placeStake,
  settleStake,
  refundOpenStakes,
  claimHourly,
  rewardListening,
  getListeningEarned,
  getLeaderboard,
  getUserData,
  checkGamblingCooldown,
  HOURLY_COOLDOWN,
  LISTENING_DAILY_CAP,
  GAMBLING_COOLDOWN,
};
