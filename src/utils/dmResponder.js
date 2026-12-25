// @ts-check
// Bread in private messages: a short talk, now and then songs to queue or save, and a card with the way to real help.
const { ButtonBuilder, ButtonStyle, ComponentType, escapeMarkdown } = require('discord.js');
const { card, divider, row, text } = require('../cards');
const { createMentions } = require('../commands/help');
const { createSelection: defaultCreateSelection } = require('../state/searchCache');
const { getVoiceContext: defaultGetVoiceContext, validatePersonaPicks } = require('./dmPersona');
const { DM_RECOMMEND_PREFIX, DM_RECOMMEND_TTL_MS } = require('./dmRecommendQueue');

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** A talk is forgotten after this long without a message. It only ever lives in memory. */
const TALK_MS = 15 * MINUTE;
const MAX_EXCHANGES = 4;
const BURST_MS = 10 * MINUTE;
const BURST_LIMIT = 8;
const DAY_LIMIT = 30;
/** Ready-made lines get old fast, so they come one at a time. */
const CANNED_EVERY_MS = 30 * 1000;
const HELP_EVERY_MS = 10 * MINUTE;
const HELP_DELAY_MS = 1500;
const MAX_TRACKED_USERS = 1_000;

const WANTS_MUSIC = /recommend|suggest|music|song|tune|playlist|listen|polec|zapropon|muzyk|muze|nut[aeykę]|piosenk|kawałek|kawalek|posłucha|poslucha|słucha|slucha/i;

const COMMUNITY_REPLIES = [
  'Chat, is this real?',
  'Mods are asleep. Deploying customer support...',
  'Good message. Wrong inbox.',
  'The council is reviewing your DM. The council is one loaf of bread.',
  'Copium reserves are stable. Checking the important part now...',
  'This DM has been ratioed by a music bot.',
  'Certified skill issue. Recalculating...',
  'I checked the source. The source said trust me.',
  'One moment, the bread is buffering...',
  'This interaction has been reviewed by absolutely nobody.',
  'Support diff detected. Preparing the useful answer...',
  'Your message reached the aux cord committee.',
  'The message was received. The command was not.',
  'You have reached Bread after dark. The dashboard is still awake.',
  'A moderator has been notified. Unfortunately, it was me.',
  'No command found, but the vibes passed validation.',
  'Your ticket number is 404. This is not a coincidence.',
  'The queue heard you. It chose not to comment.',
  'DM support is currently running on thoughts and prayers.',
  'Bread is sentient enough to reply, not enough to troubleshoot.',
];
const SLOW_DOWN = 'Give me a few minutes. I am one loaf and you are typing like a whole bakery.';
const DONE_TODAY = 'That is all the talking I do with one person in a day. Come back tomorrow, I will be fresh.';

function waitFor(delayMs) {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

/** What a message says, with a word about what came without words. */
function wordsOf(message) {
  const parts = [typeof message.content === 'string' ? message.content.trim() : ''];
  const stickers = [...(message.stickers?.values?.() ?? [])];
  const files = [...(message.attachments?.values?.() ?? [])];
  if (stickers.length) parts.push(`[a sticker: ${stickers.map(({ name }) => name).join(', ').slice(0, 80)}]`);
  if (files.length) parts.push(files.every(({ contentType }) => contentType?.startsWith('image/')) ? '[a picture]' : '[a file]');
  return parts.filter(Boolean).join(' ');
}

function picksCard(reply, picks, selectionId) {
  const button = (what, label, emoji) => new ButtonBuilder()
    .setCustomId(`${DM_RECOMMEND_PREFIX}${selectionId}:${what}`).setLabel(label).setEmoji(emoji).setStyle(ButtonStyle.Secondary);
  return card([
    text(reply),
    divider(),
    ...picks.map(({ title, artist }, index) => ({
      type: ComponentType.Section,
      components: [text(`**${escapeMarkdown(title)}**\n${escapeMarkdown(artist)}`)],
      accessory: button(index, 'Queue', '➕').toJSON(),
    })),
    row(...(picks.length > 1 ? [button('all', 'Queue all', '⏭️')] : []), button('save', 'Save to a playlist', '📜')),
  ]);
}

function helpCard({ mention, dashboardUrl, contact }) {
  return card([
    text('### Bread, in short'),
    text([
      `🎵 **Music** · join a voice channel on a server and send \`/play\` there`,
      `🍞 **BREAD and games** · work right here too: ${mention('/work')}, ${mention('/balance')}, ${mention('/slots')}`,
      `👋 **All commands** · ${mention('/help')}`,
      `💬 **Something broken?** · write to **${escapeMarkdown(contact)}**, a human`,
    ].join('\n')),
    row(new ButtonBuilder().setLabel('Open the dashboard').setURL(dashboardUrl).setStyle(ButtonStyle.Link)),
  ]);
}

/**
 * @typedef {{ turns: { message: string, reply: string }[], answered: number[], warned: boolean, busy: boolean,
 *   waiting: any[], cannedAt: number, helpAt: number, met: boolean, forget: NodeJS.Timeout | null }} Talk
 */

/** @param {Record<string, any>} [options] */
function createDmResponder({
  dashboardUrl = 'https://breadmusic.aleksh.xyz/dashboard',
  contact = 'aleksh8',
  now = Date.now,
  random = Math.random,
  wait = waitFor,
  persona = null,
  getTasteHints = null,
  getVoiceContext = null,
  createSelection = defaultCreateSelection,
  mentions = createMentions(),
} = {}) {
  /** @type {Map<string, Talk>} */
  const talks = new Map();
  let previousCommunityReply = '';

  function talkWith(userId) {
    const talk = talks.get(userId)
      ?? { turns: [], answered: [], warned: false, busy: false, waiting: [], cannedAt: 0, helpAt: 0, met: false, forget: null };
    // Set again, so the one dropped at the limit is whoever has been quiet the longest.
    talks.delete(userId);
    if (talks.size >= MAX_TRACKED_USERS) {
      const oldest = talks.keys().next().value;
      if (oldest) {
        clearTimeout(talks.get(oldest)?.forget ?? undefined);
        talks.delete(oldest);
      }
    }
    talks.set(userId, talk);
    return talk;
  }

  /** @param {Talk} talk */
  function remember(talk, message, reply) {
    talk.turns = [...talk.turns, { message, reply }].slice(-MAX_EXCHANGES);
    clearTimeout(talk.forget ?? undefined);
    talk.forget = setTimeout(() => { talk.turns = []; }, TALK_MS);
    talk.forget.unref?.();
  }

  function pickCommunityReply() {
    let index = Math.floor(random() * COMMUNITY_REPLIES.length);
    if (COMMUNITY_REPLIES[index] === previousCommunityReply) index = (index + 1) % COMMUNITY_REPLIES.length;
    previousCommunityReply = COMMUNITY_REPLIES[index];
    return previousCommunityReply;
  }

  /** Discord keeps the history, so the card does not come back after every restart. */
  async function isFirstTalk(message) {
    const botId = message.client?.user?.id;
    try {
      const recent = await message.channel.messages.fetch({ limit: 20 });
      return ![...recent.values()].some(({ author }) => author?.id === botId);
    } catch {
      return false;
    }
  }

  /** @param {Talk} talk */
  async function askPersona(message, said, talk) {
    if (typeof persona?.reply !== 'function') return null;
    const { author } = message;
    const wantsMusic = WANTS_MUSIC.test(said);
    const quietly = async (read) => {
      try {
        return await read();
      } catch {
        return null;
      }
    };
    const tasteHints = typeof getTasteHints === 'function' && (wantsMusic || random() < 1 / 3)
      ? await quietly(() => getTasteHints(author.id))
      : null;
    const nowPlaying = await quietly(() => (typeof getVoiceContext === 'function'
      ? getVoiceContext(author.id)
      : defaultGetVoiceContext(message.client, author.id)));
    return quietly(() => persona.reply({
      text: said,
      userName: author.globalName || author.displayName || author.username || '',
      tasteHints: Array.isArray(tasteHints) ? tasteHints : [],
      nowPlaying,
      history: talk.turns,
    }));
  }

  /** One answer for everything somebody sent since the last one. */
  async function answer(messages, talk) {
    const message = messages.at(-1);
    const { channel } = message;
    const userId = message.author.id;
    const say = (content) => channel.send({ content, allowedMentions: { parse: [] } });
    const at = now();

    talk.answered = talk.answered.filter((time) => time > at - DAY);
    const tooMany = talk.answered.length >= DAY_LIMIT ? DONE_TODAY
      : talk.answered.filter((time) => time > at - BURST_MS).length >= BURST_LIMIT ? SLOW_DOWN : '';
    if (tooMany) {
      if (talk.warned) return false;
      talk.warned = true;
      await say(tooMany);
      return true;
    }
    talk.warned = false;

    const said = messages.map(wordsOf).filter(Boolean).join('\n');
    if (!said) return false;

    const first = !talk.met && await isFirstTalk(message);
    talk.met = true;
    await channel.sendTyping?.().catch(() => {});
    const reply = await askPersona(message, said, talk);
    const helpDue = first || (reply?.wantsHelp && at - talk.helpAt >= HELP_EVERY_MS);

    if (reply?.text) {
      const picks = validatePersonaPicks(reply.picks);
      await (picks.length
        ? channel.send(picksCard(reply.text, picks, createSelection(picks, userId, null, DM_RECOMMEND_TTL_MS)))
        : say(reply.text));
      talk.answered.push(at);
      const suggested = picks.map(({ title, artist }) => `${title} - ${artist}`).join('; ');
      remember(talk, said, suggested ? `${reply.text} [suggested: ${suggested}]` : reply.text);
    } else {
      if (!first && at - talk.cannedAt < CANNED_EVERY_MS) return false;
      talk.cannedAt = at;
      await say(pickCommunityReply());
    }

    if (helpDue) {
      talk.helpAt = at;
      await channel.sendTyping?.().catch(() => {});
      await wait(HELP_DELAY_MS);
      const mention = await mentions(message.client).catch(() => (name) => `\`${name}\``);
      await channel.send(helpCard({ mention, dashboardUrl, contact }));
    }
    return true;
  }

  return async function handleDirectMessage(message) {
    if (!message || message.guildId || message.system || message.author?.bot || !message.author?.id) return false;
    if (typeof message.channel?.send !== 'function') return false;

    const talk = talkWith(message.author.id);
    talk.waiting.push(message);
    // Sent while Bread is still answering the one before: the answer after it covers them all.
    if (talk.busy) return true;
    talk.busy = true;
    let answered = false;
    try {
      while (talk.waiting.length) answered = await answer(talk.waiting.splice(0), talk) || answered;
    } finally {
      talk.waiting = [];
      talk.busy = false;
    }
    return answered;
  };
}

module.exports = {
  BURST_LIMIT,
  COMMUNITY_REPLIES,
  DAY_LIMIT,
  createDmResponder,
};
