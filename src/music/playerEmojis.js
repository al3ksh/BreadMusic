// @ts-check
const fs = require('node:fs/promises');
const path = require('node:path');

const ICON_DIR = path.join(__dirname, '..', '..', 'assets', 'discord-player-icons');
const ICON_NAMES = [
  'previous', 'play', 'pause', 'skip', 'stop', 'loop', 'shuffle',
  'lyrics', 'activity', 'heart', 'like', 'dislike', 'reroll',
  // The progress bar. Its ends are round, and the knob has three places in each cell.
  'bar_left_full', 'bar_left_knob1', 'bar_left_knob2', 'bar_left_knob3',
  'bar_mid_empty', 'bar_mid_full', 'bar_mid_knob1', 'bar_mid_knob2', 'bar_mid_knob3',
  'bar_right_empty', 'bar_right_knob1', 'bar_right_knob2', 'bar_right_knob3',
];
// Application emoji names are shared by everything the app owns, so the player ones get a prefix.
const EMOJI_PREFIX = 'bread_';

const emojiIds = new Map(parseEmojiIds(process.env.PLAYER_EMOJI_IDS));

/** @returns {Array<[string, { name: string, id: string }]>} */
function parseEmojiIds(value) {
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim().split(':'))
    .filter(([name, id]) => name && /^\d{17,20}$/.test(id))
    .map(([name, id]) => [name, { name, id }]);
}

function playerEmoji(name, fallback) {
  return emojiIds.get(name) ?? fallback;
}

// Uploads any missing player icon as an application emoji, so the buttons use them without
// hand-copied ids. Ids from PLAYER_EMOJI_IDS still win.
async function syncPlayerEmojis(application, { iconDir = ICON_DIR, log = console } = {}) {
  if (!application?.emojis) return 0;
  const missing = ICON_NAMES.filter((name) => !emojiIds.has(name));
  if (!missing.length) return 0;

  let existing;
  try {
    existing = await application.emojis.fetch();
  } catch (error) {
    log.warn?.('Could not fetch application emojis:', error.message);
    return 0;
  }

  let added = 0;
  for (const name of missing) {
    const emojiName = `${EMOJI_PREFIX}${name}`;
    let emoji = existing.find((entry) => entry.name === emojiName);
    if (!emoji) {
      try {
        const attachment = await fs.readFile(path.join(iconDir, `${name}.png`));
        emoji = await application.emojis.create({ attachment, name: emojiName });
        added += 1;
      } catch (error) {
        log.warn?.(`Could not upload player icon ${name}:`, error.message);
        continue;
      }
    }
    emojiIds.set(name, { name: emoji.name, id: emoji.id });
  }
  return added;
}

module.exports = {
  ICON_NAMES,
  playerEmoji,
  syncPlayerEmojis,
  __testing: { emojiIds, parseEmojiIds },
};
