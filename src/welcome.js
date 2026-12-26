// @ts-check
// The one message Bread posts by itself, when it is added to a server.
const path = require('node:path');
const { ButtonBuilder, ButtonStyle, ChannelType, ComponentType, PermissionFlagsBits } = require('discord.js');
const { card, row, text } = require('./cards');
const { buildDashboardUrl } = require('./dashboard/url');
const { createMentions } = require('./commands/help');

const PICTURE = path.join(__dirname, '../assets/scenes/welcome.gif');
const PICTURE_TEXT = 'A street party at night: a slice of toast with headphones behind the decks of a bakery called Bread, five breads, a goose and a raccoon dancing in front';

const mentions = createMentions();

function permissionsIn(channel, guild) {
  const me = guild.members?.me;
  return me ? channel?.permissionsFor?.(me) ?? null : null;
}

/** Where the server gets its own system messages, or else the topmost text channel the bot may write in. */
function firstChannel(guild) {
  const open = (channel) => Boolean(channel?.send
    && permissionsIn(channel, guild)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]));
  if (open(guild.systemChannel)) return guild.systemChannel;
  return [...guild.channels.cache.values()]
    .filter((channel) => channel.type === ChannelType.GuildText && open(channel))
    .sort((a, b) => a.rawPosition - b.rawPosition)[0] ?? null;
}

/** @param {string} guildId @param {{ mention?: (name: string) => string, picture?: boolean }} [options] */
function buildWelcome(guildId, { mention = (name) => `\`${name}\``, picture = true } = {}) {
  return {
    ...card([
      picture && { type: ComponentType.MediaGallery, items: [{ media: { url: 'attachment://welcome.gif' }, description: PICTURE_TEXT }] },
      text('## Hey, I\'m Bread\nI play music in your voice channels. I also run a small town with bad jobs, worse investments and a goose.'),
      text([
        `🎧 ${mention('/play')} Join a voice channel and name a song, or paste a link.`,
        `🪙 ${mention('/work')} Do a shift, get paid, lose it all on the slots.`,
        `👋 ${mention('/help')} Everything else I can do.`,
      ].join('\n')),
      row(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Set me up').setEmoji('⚙️').setURL(buildDashboardUrl(guildId))),
    ]),
    files: picture ? [{ attachment: PICTURE, name: 'welcome.gif' }] : [],
  };
}

/** @returns {Promise<boolean>} Whether anybody will see it. */
async function sendWelcome(guild, client) {
  const channel = firstChannel(guild);
  if (!channel) return false;
  const picture = Boolean(permissionsIn(channel, guild)?.has(PermissionFlagsBits.AttachFiles));
  const mention = await mentions(client);
  try {
    await channel.send(buildWelcome(guild.id, { mention, picture }));
    return true;
  } catch (error) {
    console.warn(`Could not say hello in guild ${guild.id}:`, error.message);
    return false;
  }
}

module.exports = { buildWelcome, firstChannel, sendWelcome };
