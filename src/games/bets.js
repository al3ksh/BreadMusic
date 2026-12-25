// @ts-check
// What a player may type as an amount of BREAD, shared by the bank and every game with a bet.
const defaultEconomy = require('./economy');

/** 'all', a whole number, or NaN for anything else. */
function parseAmount(text) {
  const clean = String(text).trim().toLowerCase().replace(/[,_ ]/g, '');
  if (clean === 'all') return 'all';
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
}

/** @param {any} option */
const betOption = (option) => option
  .setName('bet')
  .setDescription('Amount to bet, or "all" (optional)')
  .setMaxLength(20)
  .setAutocomplete(true);

/**
 * The bet in a command: 0 when there is none, everything in hand for "all", or as much of it as the game takes.
 * @param {any} interaction
 * @param {{ getBalance: (userId: string) => number }} [economy]
 * @param {number} [most]
 * @returns {{ bet: number, error?: string }}
 */
function readBet(interaction, economy = defaultEconomy, most = Infinity) {
  // Read without a type: until Discord refreshes its commands, some clients still send a number.
  const given = interaction.options.get('bet')?.value;
  if (given === undefined || given === null || String(given).trim() === '') return { bet: 0 };
  const amount = parseAmount(given);
  if (amount === 'all') {
    const bet = Math.min(most, economy.getBalance(interaction.user.id));
    return bet > 0 ? { bet } : { bet: 0, error: 'You have no 🍞 in hand to bet.' };
  }
  if (!Number.isSafeInteger(amount) || amount < 1) return { bet: 0, error: 'Bet a whole number above zero, or `all`.' };
  return { bet: amount };
}

/**
 * What everybody reads when something costs more than they hold.
 * @param {string} userId
 * @param {{ getBalance: (userId: string) => number }} [economy]
 */
function shortOfBread(userId, economy = defaultEconomy) {
  const balance = economy.getBalance(userId);
  return balance < 0
    ? `That is more than you have. You are **${(-balance).toLocaleString('en-US')}** 🍞 in debt.`
    : `That is more than you have. You have **${balance.toLocaleString('en-US')}** 🍞 in hand.`;
}

const opponentShortOfBread = (name) => `**${name}** does not have that much 🍞 in hand.`;

/**
 * Offers "all" with what it comes to. A number being typed is offered first, so Enter never picks "all" instead.
 * @param {any} interaction
 * @param {{ getBalance: (userId: string) => number }} [economy]
 * @param {number} [most] what the game takes in one go
 */
async function suggestBet(interaction, economy = defaultEconomy, most = Infinity) {
  const typed = String(interaction.options.getFocused() ?? '').trim();
  const amount = parseAmount(typed);
  const balance = economy.getBalance(interaction.user.id);
  const choices = [];
  const top = `The most it takes: ${most.toLocaleString('en-US')} BREAD`;
  if (typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0) {
    choices.push(amount > most ? { name: top, value: String(most) } : { name: `${amount.toLocaleString('en-US')} BREAD`, value: String(amount) });
  }
  if (balance > 0 && 'all'.startsWith(typed.toLowerCase())) {
    choices.push({ name: balance > most ? top : `All in: ${balance.toLocaleString('en-US')} BREAD`, value: 'all' });
  }
  await interaction.respond(choices).catch(() => {});
}

module.exports = { betOption, parseAmount, readBet, suggestBet, shortOfBread, opponentShortOfBread };
