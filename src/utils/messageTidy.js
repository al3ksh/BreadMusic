// @ts-check
// Bread's answers in a server go away once nobody has pressed anything on them for a few minutes.
// What waits is kept in memory and written down only at shutdown, so tidying up costs no disk writes.
const { Routes } = require('discord.js');
const { FileStore } = require('../state/fileStore');
const { getConfig } = require('../state/guildConfig');

const MINUTE = 60_000;
const SWEEP_MS = 30_000;
/** Discord lets an answer be deleted for this long after the press or command it answers. */
const TOKEN_MS = 15 * MINUTE;

const ANSWERS = [
  'help', 'dashboard', 'play', 'skip', 'pause', 'resume', 'stop', 'clearqueue', 'leave', 'queue', 'nowplaying', 'remove', 'move', 'seek', 'skipto',
  'back', 'replay', 'shuffle', 'radio', 'stats', 'autoplay', 'loop', 'volume', 'sleep', 'sound', 'history', 'playlist', 'liked', 'config', 'ping', 'health',
  'privacy', 'today', 'hourly', 'leaderboard', 'balance', 'plot', 'shop', 'bakery', 'bank', 'alley', 'market', '8ball', 'roll',
];
const GAMES = ['work', 'afterlife', 'rent', 'crime', 'slots', 'roulette', 'coinflip', 'rps'];
/** Other people are part of these, or they close themselves. */
const STAYS = ['lyrics', 'rob', 'heist', 'notice', 'prank', 'auction', 'lottery'];

/** How long the answer to each command waits after the last press. @type {Record<string, number>} */
const WAITS = {
  ...Object.fromEntries(ANSWERS.map((name) => [name, 5 * MINUTE])),
  ...Object.fromEntries(GAMES.map((name) => [name, 10 * MINUTE])),
  // A hand left alone is stood after ten minutes, and that result should be there to read.
  blackjack: 12 * MINUTE,
};

/** Already gone, or too old to reach. */
const GONE = new Set([10008, 10015, 50027]);

const kept = new WeakSet();
/** The message this interaction has just answered with is worth keeping. @param {object} interaction */
const keepMessage = (interaction) => { kept.add(interaction); };

/** A win people want to scroll back to. @param {object} interaction @param {number} bet @param {number} payout */
function keepBigWin(interaction, bet, payout) {
  if (bet > 0 && (payout - bet >= 1000 || (payout >= 200 && payout >= bet * 20))) keepMessage(interaction);
}

/** @typedef {{ name: string, guildId: string, app: string, token: string, since: number, keep?: boolean }} Waiting */

/**
 * @param {{ rest: { delete: (route: any, options: any) => Promise<unknown> }, store?: any, enabled?: (guildId: string) => boolean, now?: () => number }} options
 */
function createMessageTidy({ rest, store = new FileStore('tidy.json', {}), enabled = (guildId) => getConfig(guildId).tidyMessages, now = Date.now }) {
  // By the command or press that made the message, which every later press on it names too.
  /** @type {Map<string, Waiting>} */
  const waiting = new Map(store.get('waiting', []));
  if (waiting.size) store.delete('waiting');
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  let sweeping = false;

  /** Starts the wait of a new answer, or starts it over after a press. @param {any} interaction */
  function touch(interaction) {
    if (!interaction.guildId || !(interaction.replied || interaction.deferred) || interaction.ephemeral) return;
    const parent = interaction.message?.interactionMetadata?.id;
    const name = interaction.isChatInputCommand?.() ? interaction.commandName : waiting.get(parent)?.name;
    if (!name || !WAITS[name]) return;
    // `ephemeral` is null when a press changed the message it is on, and false when it sent a new one.
    const id = parent && interaction.ephemeral === null ? parent : interaction.id;
    waiting.set(id, { name, guildId: interaction.guildId, app: interaction.applicationId, token: interaction.token, since: now(), ...(kept.has(interaction) && { keep: true }) });
  }

  async function sweep() {
    if (sweeping) return;
    sweeping = true;
    try {
      for (const [id, entry] of waiting) {
        const age = now() - entry.since;
        // A kept message is remembered for an hour, so playing on from it puts it back in line.
        if (age < (entry.keep ? 60 * MINUTE : WAITS[entry.name] ?? 0)) continue;
        waiting.delete(id);
        if (entry.keep || age >= TOKEN_MS || !enabled(entry.guildId)) continue;
        try {
          await rest.delete(Routes.webhookMessage(entry.app, entry.token, '@original'), { auth: false });
        } catch (error) {
          // Only the code: the full error has the address in it, and the address has the token.
          if (!GONE.has(error?.code)) console.warn('Failed to tidy up a message:', error?.code ?? error?.name);
        }
      }
    } finally {
      sweeping = false;
    }
  }

  return {
    touch,
    sweep,
    run() {
      timer = setInterval(() => { sweep().catch(() => {}); }, SWEEP_MS);
      timer.unref?.();
    },
    /** Writes down what still waits, so a restart does not leave it behind. */
    stop() {
      clearInterval(timer);
      if (waiting.size) store.set('waiting', [...waiting]);
    },
    size: () => waiting.size,
  };
}

module.exports = { createMessageTidy, keepMessage, keepBigWin, WAITS, STAYS, MINUTE };
