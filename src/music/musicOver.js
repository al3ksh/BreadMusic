// @ts-check
const { ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');
const { card, row, text, withPicture } = require('../cards');
const { playerEmoji } = require('../emojis');
const { getFavouriteTracks } = require('../state/analyticsStore');
const { BRAND_COLORS } = require('../theme');
const { isAutoplayEnabled } = require('./autoplay');
const { getLeaveTime } = require('./idleTracker');
const { canHeartTrack } = require('./library');
const { formatAuthor, formatTitleLink, resolveArtwork } = require('./trackCards');

const OPTION_MAX_LENGTH = 100;
const clip = (value) => (value.length > OPTION_MAX_LENGTH ? `${value.slice(0, OPTION_MAX_LENGTH - 1)}…` : value);

/**
 * What is left in the chat when the music ends: the last song, and ways to start again.
 * @param {any} player
 * @param {any} last The song that ended, if the bot remembers one.
 * @param {{ customId?: (action: string) => string, saved?: boolean }} [options] Without `customId` the card has
 *   no buttons. `saved` fills the heart: someone listening has the song in their Library.
 */
function buildMusicOverCard(player, last, { customId, saved = false } = {}) {
  const leavesAt = getLeaveTime(player.guildId);
  const status = `-# The queue is empty.${leavesAt ? ` Bread leaves <t:${Math.floor(leavesAt / 1000)}:R>.` : ''}`;
  const head = last
    ? withPicture(`### 📀 That was the last one\n${formatTitleLink(last)}\n${formatAuthor(last)}\n${status}`, resolveArtwork(last))
    : text(`### 📀 Nothing playing\nPut something on with \`/play\`.\n${status}`);
  if (!customId) return card([head], BRAND_COLORS.secondary);

  const favourites = getFavouriteTracks(player.guildId, { except: last?.info?.identifier });
  const button = (action, label, emoji) => new ButtonBuilder()
    .setCustomId(customId(action)).setLabel(label).setEmoji(emoji).setStyle(ButtonStyle.Secondary);
  const buttons = [
    last && button('again', 'Play again', playerEmoji('loop', '🔁')),
    last && canHeartTrack(last) && button('heart', saved ? 'Saved' : 'Save', saved ? playerEmoji('heart_on', '❤️') : playerEmoji('heart', '🤍')),
    last && !isAutoplayEnabled(player.guildId) && button('autoplay', 'Autoplay on', playerEmoji('robot', '🤖')),
  ].filter(Boolean);
  return card([
    head,
    favourites.length && row(new StringSelectMenuBuilder()
      .setCustomId(customId('favourite'))
      .setPlaceholder('Play a server favourite')
      .addOptions(favourites.map((track) => ({ label: clip(track.title), description: clip(track.author), value: track.key })))),
    buttons.length && row(...buttons),
  ], BRAND_COLORS.secondary);
}

module.exports = { buildMusicOverCard };
