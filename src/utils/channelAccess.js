// @ts-check
const { PermissionFlagsBits } = require('discord.js');

// Since November 2026 Discord marks channels the bot has no access to with this flag and
// sends "___hidden___" instead of their name. The bot can still read the list, not the channel.
const CHANNEL_OBFUSCATED = 1 << 17;

/** Whether the bot can open this channel. Lists and pickers leave out the ones it cannot. */
function botCanView(guild, channel) {
  if ((Number(channel.flags?.bitfield) || 0) & CHANNEL_OBFUSCATED) return false;
  const me = guild.members?.me;
  return Boolean(me && channel.permissionsFor?.(me)?.has(PermissionFlagsBits.ViewChannel));
}

/**
 * Whether the person behind a request holds these permissions in a channel. The dashboard acts through the bot,
 * which often sees more than they do. `null` instead of a member means an extension let them in on its own terms.
 * @param {any} channel
 * @param {any} member
 * @param {...bigint} permissions
 */
function memberCan(channel, member, ...permissions) {
  return member === null || Boolean(member && channel.permissionsFor?.(member)?.has(permissions));
}

module.exports = { CHANNEL_OBFUSCATED, botCanView, memberCan };
