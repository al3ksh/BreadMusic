// @ts-check
const fs = require('node:fs/promises');
const path = require('node:path');
const { ComponentType, MessagePayload } = require('discord.js');

const ASSETS_DIR = path.join(__dirname, '..', 'assets');
const PLAYER_DIR = path.join(ASSETS_DIR, 'discord-player-icons');
const BREAD_DIR = path.join(ASSETS_DIR, 'bread-emojis');
const ICON_NAMES = [
  'previous', 'play', 'pause', 'skip', 'stop', 'loop', 'shuffle',
  'lyrics', 'activity', 'heart', 'like', 'dislike', 'reroll',
  // Filled in: someone who is listening pressed it.
  'heart_on', 'like_on', 'dislike_on',
  // The progress bar. Its ends are round, and the knob has three places in each cell.
  'bar_left_full', 'bar_left_knob1', 'bar_left_knob2', 'bar_left_knob3',
  'bar_mid_empty', 'bar_mid_full', 'bar_mid_knob1', 'bar_mid_knob2', 'bar_mid_knob3',
  'bar_right_empty', 'bar_right_knob1', 'bar_right_knob2', 'bar_right_knob3',
];

// The rest of the code writes ordinary emojis, and Discord gets our own picture in their place.
// Music has thin lines, games have pixels. Draw them with scripts/generate-bread-emojis.js.
const PICTURES = {
  // Music, the panel and stats
  '💿': 'record_spin', '📀': 'record', '➕': 'added', '⏭️': 'upnext', '📜': 'queue', '🕘': 'history',
  '⏺️': 'live', '📻': 'radio', '⭐': 'saved', '🎚️': 'sound', '🎵': 'music', '🤖': 'robot', '🗳️': 'vote',
  '👍': 'thumb_up', '👎': 'thumb_down', '🚫': 'blocked', '❤️': 'liked', '💜': 'liked',
  '⬅️': 'prev_page', '➡️': 'next_page', '↩️': 'undo',
  '👋': 'hello', '⚙️': 'settings', '🎧': 'headphones', '🌐': 'web',
  '⏩': 'seek', '🔊': 'volume', '🗑️': 'removed', '↕️': 'moved', '💔': 'unliked', '⚠️': 'notice',
  '📊': 'chart', '🥇': 'ranking', '📅': 'calendar', '🗓️': 'calendar', '🔗': 'link', '🕒': 'hours',
  // Money and games
  '🍞': 'bread', '💰': 'bag', '🪙': 'coin', '👜': 'handbag', '🤷': 'shrug', '🚨': 'siren', '🧾': 'receipt', '🌟': 'star',
  '🔔': 'bell', '💎': 'gem', '7️⃣': 'seven', '🎰': 'slots', '🎡': 'roulette', '🃏': 'cards', '🎲': 'dice', '🎱': 'ball8',
  '⚀': 'die1', '⚁': 'die2', '⚂': 'die3', '⚃': 'die4', '⚄': 'die5', '⚅': 'die6',
  '🎮': 'gamepad', '⚔️': 'swords', '🪨': 'rock', '📄': 'paper', '✂️': 'scissors', '🤝': 'handshake', '😢': 'sad',
  '👑': 'crown', '🥈': 'medal2', '🥉': 'medal3', '🏆': 'trophy', '🎉': 'party', '⏰': 'clock', '⏳': 'hourglass',
  '✅': 'check', '❌': 'cross', '❔': 'question', '👉': 'pointer', '▫️': 'empty', '⚡': 'energy', '✨': 'sparkles',
  '🔴': 'dot_red', '🟢': 'dot_green', '🟡': 'dot_yellow', '🔵': 'dot_blue', '🟣': 'dot_purple', '⚪': 'dot_white', '⚫': 'dot_black',
  '🟥': 'block_red', '🟧': 'block_orange', '🟨': 'block_yellow', '⬛': 'block_dark',
  // The bakery
  '🥚': 'egg', '🧈': 'butter', '🧂': 'salt', '🍯': 'honey', '🥛': 'milk', '🍫': 'chocolate', '🧀': 'cheese', '🍎': 'apple',
  '🧄': 'garlic', '🍌': 'banana', '🍓': 'strawberry', '🍋': 'lemon', '🥕': 'carrot', '🧅': 'onion', '🌶️': 'chili',
  '🥜': 'peanuts', '🥥': 'coconut', '🫐': 'blueberries', '🥓': 'bacon', '🍄': 'mushroom', '🍍': 'pineapple', '🌽': 'corn',
  '🫒': 'olives', '🥑': 'avocado', '🍒': 'cherry', '🧊': 'ice', '🧦': 'sock', '🔋': 'battery', '🦷': 'tooth', '🎊': 'glitter',
  '🦆': 'duck', '👔': 'tie', '🦀': 'crab', '💡': 'bulb', '🥐': 'croissant', '🥨': 'pretzel', '🥯': 'bagel', '🥖': 'baguette',
  '🍩': 'donut', '🧁': 'cupcake', '🧇': 'waffle', '☕': 'coffee', '🎂': 'cake',
  '🐭': 'mouse', '🦔': 'hedgehog', '🕵️': 'inspector', '🐤': 'chick',
  // Heists and the alley
  '🛞': 'wheel', '🗝️': 'key', '🔭': 'telescope', '💬': 'speech', '🪑': 'chair', '🪟': 'curtain', '🌾': 'sack', '🗿': 'statue',
  '🧺': 'basket', '🕰️': 'clocktower', '💪': 'muscle', '🎶': 'notes', '🦘': 'kangaroo', '👃': 'nose', '☎️': 'phone',
  '🕳️': 'hole', '🏠': 'house', '🚪': 'door', '🛶': 'canoe', '💒': 'chapel', '🚚': 'van', '🚲': 'bicycle', '🌀': 'vent',
  '🦝': 'raccoon', '🪿': 'goose', '🐈': 'cat', '🥋': 'robe', '🪪': 'idcard', '⚖️': 'scales', '🗺️': 'map', '🚶': 'person',
  '🤫': 'shush', '📣': 'megaphone', '🔒': 'padlock', '🔨': 'gavel',
};
const ANIMATED = new Set(['record_spin']);
// Application emoji names are shared by everything the app owns, so ours get a prefix.
const EMOJI_PREFIX = 'bread_';

/** @typedef {{ name: string, id: string, animated?: boolean }} OwnEmoji */
/** @type {Map<string, OwnEmoji>} */
const emojiIds = new Map(parseEmojiIds(process.env.PLAYER_EMOJI_IDS));

/** @returns {Array<[string, OwnEmoji]>} */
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

const plain = (character) => character.replaceAll('\uFE0F', '');
const nameByCharacter = new Map(Object.entries(PICTURES).map(([character, name]) => [plain(character), name]));
const characterByName = new Map(Object.entries(PICTURES).map(([character, name]) => [name, character]));
// A person emoji with a skin tone or a job attached is a different emoji, so those stay as they are.
const CHARACTERS = new RegExp(
  `(?<!\\u200D)(?:${[...nameByCharacter.keys()].map((key) => [...key].join('\\uFE0F?')).join('|')})\\uFE0F?(?![\\uFE0F\\u200D\\u{1F3FB}-\\u{1F3FF}])`,
  'gu',
);
// Code would show the raw emoji code, and a link belongs to somebody's song title.
const UNTOUCHED = /(```[\s\S]*?```|`[^`\n]*`|\[[^\]\n]*\]\([^)\n]*\))/;

/** @param {OwnEmoji} emoji */
const markup = ({ name, id, animated }) => `<${animated ? 'a' : ''}:${name}:${id}>`;

function drawText(value) {
  return value.split(UNTOUCHED).map((part, index) => (index % 2 ? part : part.replace(CHARACTERS, (character) => {
    const emoji = emojiIds.get(nameByCharacter.get(plain(character)) ?? '');
    return emoji ? markup(emoji) : character;
  }))).join('');
}

// An emoji code is about thirty characters long, and Discord refuses a message that is over a limit.
// Text without the room for them keeps its ordinary emojis.
function drawWithin(value, limit, budget) {
  if (typeof value !== 'string') return value;
  const drawn = drawText(value);
  const extra = drawn.length - value.length;
  if (drawn.length > limit || extra > budget.left) return value;
  budget.left -= extra;
  return drawn;
}

function drawIcon(emoji) {
  if (!emoji || emoji.id || !emoji.name) return emoji;
  const own = emojiIds.get(nameByCharacter.get(plain(emoji.name)) ?? '');
  return own ? { id: own.id, name: own.name, animated: Boolean(own.animated) } : emoji;
}

function drawComponent(component, budget) {
  const drawn = { ...component };
  if (drawn.type === ComponentType.TextDisplay) drawn.content = drawWithin(drawn.content, 4000, budget);
  if (drawn.emoji) drawn.emoji = drawIcon(drawn.emoji);
  if (drawn.options) drawn.options = drawn.options.map((option) => (option.emoji ? { ...option, emoji: drawIcon(option.emoji) } : option));
  if (drawn.accessory) drawn.accessory = drawComponent(drawn.accessory, budget);
  if (drawn.components) drawn.components = drawn.components.map((child) => drawComponent(child, budget));
  return drawn;
}

function textLength(component) {
  return (component.type === ComponentType.TextDisplay ? component.content.length : 0)
    + (component.components ?? []).reduce((sum, child) => sum + textLength(child), 0);
}

function embedLength(embed) {
  return [embed.title, embed.description, embed.footer?.text, embed.author?.name, ...(embed.fields ?? []).flatMap(({ name, value }) => [name, value])]
    .reduce((sum, part) => sum + (part?.length ?? 0), 0);
}

function drawEmbed(embed, budget) {
  const drawn = { ...embed };
  // Discord shows no emoji pictures in the footer or the author line.
  drawn.title = drawWithin(embed.title, 256, budget);
  drawn.description = drawWithin(embed.description, 4096, budget);
  if (embed.fields) {
    drawn.fields = embed.fields.map((field) => ({
      ...field, name: drawWithin(field.name, 256, budget), value: drawWithin(field.value, 1024, budget),
    }));
  }
  return drawn;
}

/** Swaps ordinary emojis for ours in the body of a message. Leaves the given objects alone. */
function drawMessage(body) {
  if (!emojiIds.size) return body;
  const drawn = { ...body };
  if (body.content) drawn.content = drawWithin(body.content, 2000, { left: Infinity });
  if (body.embeds) {
    const budget = { left: 6000 - body.embeds.reduce((sum, embed) => sum + embedLength(embed), 0) };
    drawn.embeds = body.embeds.map((embed) => drawEmbed(embed, budget));
  }
  if (body.components) {
    const budget = { left: 4000 - body.components.reduce((sum, component) => sum + textLength(component), 0) };
    drawn.components = body.components.map((component) => drawComponent(component, budget));
  }
  return drawn;
}

/** One of our pictures as text, for the few places that are not messages. Without the picture it is `otherwise`. */
function ownEmojiText(character, otherwise) {
  const emoji = emojiIds.get(nameByCharacter.get(plain(character)) ?? '');
  return emoji ? markup(emoji) : otherwise;
}

// Turns the codes in a message read back from Discord into ordinary emojis, for places that show plain text.
function plainEmojis(value) {
  return String(value).replace(/<a?:bread_(\w+):\d+>/g, (code, name) => characterByName.get(name) ?? '');
}

// Every reply, edit and message of the bot builds its body here, so one step covers them all.
function installOwnEmojis() {
  const { resolveBody } = MessagePayload.prototype;
  MessagePayload.prototype.resolveBody = function resolveBodyWithOwnEmojis() {
    if (this.body) return this;
    resolveBody.call(this);
    this.body = /** @type {any} */ (drawMessage(this.body));
    return this;
  };
}

function pictureFiles() {
  return new Map([
    ...ICON_NAMES.map((name) => /** @type {[string, string]} */ ([name, path.join(PLAYER_DIR, `${name}.png`)])),
    ...[...characterByName.keys()].map((name) => /** @type {[string, string]} */ (
      [name, path.join(BREAD_DIR, `${name}.${ANIMATED.has(name) ? 'gif' : 'png'}`)])),
  ]);
}

// Uploads our missing pictures as application emojis, without hand-copied ids. Ids from
// PLAYER_EMOJI_IDS still win. The ones Discord already has work at once, before any upload.
async function syncOwnEmojis(application, { log = console } = {}) {
  if (!application?.emojis) return 0;
  const missing = [...pictureFiles()].filter(([name]) => !emojiIds.has(name));
  if (!missing.length) return 0;

  let existing;
  try {
    existing = await application.emojis.fetch();
  } catch (error) {
    log.warn?.('Could not fetch application emojis:', error.message);
    return 0;
  }

  const remember = (name, emoji) => emojiIds.set(name, { name: emoji.name, id: emoji.id, animated: ANIMATED.has(name) });
  const uploads = missing.filter(([name]) => {
    const emoji = existing.find((entry) => entry.name === `${EMOJI_PREFIX}${name}`);
    if (emoji) remember(name, emoji);
    return !emoji;
  });

  let added = 0;
  for (const [name, file] of uploads) {
    try {
      const attachment = await fs.readFile(file);
      remember(name, await application.emojis.create({ attachment, name: `${EMOJI_PREFIX}${name}` }));
      added += 1;
    } catch (error) {
      log.warn?.(`Could not upload emoji ${name}:`, error.message);
    }
  }
  return added;
}

module.exports = {
  ICON_NAMES,
  playerEmoji,
  plainEmojis,
  ownEmojiText,
  installOwnEmojis,
  syncOwnEmojis,
  PICTURES,
  __testing: { ANIMATED, drawMessage, emojiIds, parseEmojiIds, pictureFiles },
};
