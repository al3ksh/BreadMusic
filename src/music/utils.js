// @ts-check
const { hydratePlayer } = require('../state/queueStore');
const { getConfig } = require('../state/guildConfig');
const { CommandError } = require('../utils/commandError');

async function resolveVoiceState(interaction) {
  if (!interaction.guild) {
    throw new CommandError('This command only works in a server.');
  }

  if (interaction.member && interaction.member.voice) {
    return interaction.member.voice.channelId ?? null;
  }

  const member = await interaction.guild.members.fetch(interaction.user.id);
  return member.voice?.channelId ?? null;
}

async function ensurePlayer(interaction, options = {}) {
  const {
    requireSameChannel = false,
    allowCreate = false,
    voiceChannelId: providedChannelId,
  } = options;

  const lavalink = interaction.client.lavalink;
  if (!lavalink || !lavalink.useable) {
    throw new CommandError('The music server is not reachable right now. Try again in a minute.');
  }

  const guildId = interaction.guildId;
  const guildConfig = getConfig(guildId);
  let player = lavalink.getPlayer(guildId);
  const userChannelId = providedChannelId ?? (await resolveVoiceState(interaction));
  const playerTextChannelDisabled = guildConfig.playerTextChannelId === 'disabled';
  const configuredTextChannel = guildConfig.playerTextChannelId
    ? interaction.guild?.channels?.cache?.get(guildConfig.playerTextChannelId)
    : null;
  const preferredTextChannelId =
    configuredTextChannel &&
    configuredTextChannel.isTextBased() &&
    (typeof configuredTextChannel.isSendable !== 'function' || configuredTextChannel.isSendable())
      ? configuredTextChannel.id
      : null;

  if (requireSameChannel && !userChannelId) {
    throw new CommandError('You must be in a voice channel to use this command.');
  }

  if (!player) {
      if (!allowCreate) {
      throw new CommandError('I am not connected to any voice channel.');
    }

    if (!userChannelId) {
      throw new CommandError('Please join a voice channel first.');
    }

    player = lavalink.createPlayer({
      guildId,
      voiceChannelId: userChannelId,
      textChannelId: playerTextChannelDisabled ? null : (preferredTextChannelId || interaction.channelId || null),
      selfDeaf: true,
      volume: guildConfig.defaultVolume ?? 60,
    });

    await player.connect();
    await hydratePlayer(player, interaction.client).catch((error) => {
      console.error('Failed to restore queue from file:', error);
    });
  } else if (
    requireSameChannel &&
    player.voiceChannelId &&
    userChannelId &&
    player.voiceChannelId !== userChannelId
  ) {
    throw new CommandError('You must be in the same voice channel as the bot.');
  } else if (playerTextChannelDisabled && player.textChannelId) {
    player.textChannelId = null;
  } else if (preferredTextChannelId && player.textChannelId !== preferredTextChannelId) {
    player.textChannelId = preferredTextChannelId;
  } else if (!player.textChannelId && !playerTextChannelDisabled && interaction.channelId) {
    player.textChannelId = interaction.channelId;
  }

  return {
    player,
    voiceChannelId: player.voiceChannelId ?? userChannelId ?? null,
    config: guildConfig,
  };
}

async function ensureVoice(interaction, options = {}) {
  const channelId = await resolveVoiceState(interaction);

  if (!channelId) {
    throw new CommandError('You must be in a voice channel to use this command.');
  }

  const details = await ensurePlayer(interaction, {
    ...options,
    allowCreate: options.createPlayer ?? false,
    voiceChannelId: channelId,
  });

  return {
    voiceChannelId: channelId,
    player: details.player,
    config: details.config,
  };
}

module.exports = {
  CommandError,
  ensurePlayer,
  ensureVoice,
};
