// @ts-check
// /health: what Bread needs fixed on this server. Its owner also sees the machine, and the buttons of the alerts land here.
const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { isGuildMod } = require('../../dashboard/access');
const { HEALTH_PREFIX, healthCard, incidentCard, lasted, stamp } = require('../../monitoring/cards');
const { countNodes, isDiscordConnected } = require('../../monitoring/connections');
const { getMonitor } = require('../../monitoring');

const QUIET_MS = 60 * 60 * 1000;
const PRIVATE = MessageFlags.Ephemeral;

const TEXT_NEEDS = [
  [PermissionFlagsBits.ViewChannel, 'View Channel'],
  [PermissionFlagsBits.SendMessages, 'Send Messages'],
  [PermissionFlagsBits.AttachFiles, 'Attach Files'],
  [PermissionFlagsBits.EmbedLinks, 'Embed Links'],
];
const VOICE_NEEDS = [
  [PermissionFlagsBits.ViewChannel, 'View Channel'],
  [PermissionFlagsBits.Connect, 'Connect'],
  [PermissionFlagsBits.Speak, 'Speak'],
];
const STATUS_NEED = [PermissionFlagsBits.SetVoiceChannelStatus, 'Set Voice Channel Status'];

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

function missingIn(channel, me, needs) {
  const allowed = channel.permissionsFor(me);
  return needs.filter(([permission]) => !allowed?.has(permission)).map(([, name]) => name);
}

/** @returns {{ ok: boolean, name: string, text: string } | null} */
function channelCheck(guild, name, channelId, needs = TEXT_NEEDS) {
  if (!channelId) return null;
  const channel = guild.channels.cache.get(channelId);
  if (!channel) return { ok: false, name, text: 'The channel in the settings is gone, or I cannot see it. Pick another one.' };
  const missing = missingIn(channel, guild.members.me, needs);
  return missing.length
    ? { ok: false, name, text: `In <#${channelId}> I am missing ${listed(missing)}. Allow it for my role, or pick another channel.` }
    : { ok: true, name, text: `<#${channelId}>` };
}

function roleCheck(guild, name, roleId, consequence) {
  if (!roleId || guild.roles.cache.has(roleId)) return null;
  return { ok: false, name, text: `The role in the settings was deleted, so ${consequence}. Pick another one.` };
}

function serverView({ client, guild, member, config, monitor }) {
  const player = client.lavalink?.players?.get(guild.id);
  const voiceId = player?.voiceChannelId ?? member.voice?.channelId ?? config.twentyFourSevenChannelId;
  const nodes = countNodes(client);
  const ping = client.ws?.ping;
  const songs = monitor?.playback.today(guild.id);
  const failing = monitor?.playback.status().failing;

  const checks = [
    isDiscordConnected(client)
      ? { ok: true, name: 'Discord', text: ping >= 0 ? `${Math.round(ping)} ms` : 'connected' }
      : { ok: false, name: 'Discord', text: 'The connection dropped and is coming back. Nothing for you to do.' },
    nodes.connected > 0
      ? { ok: true, name: 'Music server', text: 'connected' }
      : { ok: false, name: 'Music server', text: 'It is down, so nothing plays on any server. Nothing for you to do.' },
    failing && { ok: false, name: 'Songs', text: 'Many songs fail right now, on every server. A different source in the settings may help.' },
    config.playerTextChannelId !== 'disabled' && channelCheck(guild, 'Player channel', config.playerTextChannelId),
    channelCheck(guild, 'Voice channel', voiceId, config.voiceChannelStatus ? [...VOICE_NEEDS, STATUS_NEED] : VOICE_NEEDS),
    channelCheck(guild, 'Town paper', config.townChannelId),
    channelCheck(guild, 'Monthly recap', config.recapChannelId),
    roleCheck(guild, 'DJ role', config.djRoleId, 'only moderators count as DJs'),
    roleCheck(guild, 'Mod role', config.modRoleId, 'nobody gets in with it'),
  ].filter(Boolean);

  const facts = [];
  if (songs && songs.played + songs.lost > 0) {
    const trouble = [
      songs.replaced && `${songs.replaced} swapped for another copy`,
      songs.lost && `${songs.lost} could not be played`,
    ].filter(Boolean);
    facts.push(`🎵 **Songs today** · ${songs.played} started${trouble.length ? `, ${trouble.join(', ')}` : ''}`);
  }
  return { name: guild.name, checks, facts };
}

async function ownerView(client, monitor, now) {
  if (!monitor) return ['Monitoring is not running.'];
  const { memory, disk } = await monitor.machine();
  const [autoplay, dm] = monitor.geminiStatuses();
  const players = [...(client.lavalink?.players?.values() ?? [])];
  const open = monitor.incidents.current();
  const last = monitor.incidents.last();
  const quiet = monitor.incidents.quietUntil();
  const names = { lavalink: 'music server', discord: 'Discord', playback: 'songs failing', gemini: 'Gemini', memory: 'memory', disk: 'disk', restart: 'crash' };
  const gemini = [
    autoplay?.enabled && `autoplay ${autoplay.consecutiveFailures ? `failed ${autoplay.consecutiveFailures} times in a row` : 'fine'}`,
    dm?.enabled && `DMs ${dm.dailyCount} of ${dm.dailyLimit} today${dm.consecutiveFailures ? ', failing' : ''}`,
  ].filter(Boolean);
  return [
    `Up since ${stamp(now - (client.uptime ?? 0), 'R')}, on ${client.guilds.cache.size} servers, playing on ${players.filter((player) => player.playing).length}`,
    memory,
    disk,
    `Gemini: ${gemini.join(', ') || 'off'}`,
    open.length
      ? `Wrong right now: ${open.map((one) => `${names[one.key] ?? one.key} since ${stamp(one.startedAt)}`).join(', ')}`
      : last
        ? `Last trouble: ${names[last.key] ?? last.key} ${stamp(last.startedAt, 'R')}, ${lasted((last.endedAt ?? now) - last.startedAt)}`
        : 'No trouble written down yet',
    quiet ? `Alerts are quiet until ${stamp(quiet)}` : '',
  ].filter(Boolean);
}

const createHealthCommands = (context) => {
  const { SlashCommandBuilder, getConfig, buildDashboardUrl, CommandError, monitor: given } = context;
  const monitorNow = () => given ?? getMonitor();

  async function view(interaction, { onlyOwner = false } = {}) {
    const monitor = monitorNow();
    const guild = onlyOwner ? null : interaction.guild;
    const isOwner = Boolean(await monitor?.isOwner(interaction.user.id));
    const config = guild && getConfig(guild.id);
    if (guild ? !isOwner && !isGuildMod(interaction.member, config) : !isOwner) {
      throw new CommandError(guild
        ? 'This one is for people who manage the server or have the mod role.'
        : 'Use `/health` on a server you manage.');
    }
    return healthCard({
      server: guild && serverView({ client: interaction.client, guild, member: interaction.member, config, monitor }),
      owner: isOwner ? await ownerView(interaction.client, monitor, Date.now()) : null,
      settingsUrl: guild && buildDashboardUrl(guild.id, 'settings'),
    });
  }

  return [
    {
      data: new SlashCommandBuilder()
        .setName('health')
        .setDescription('For moderators: is Bread all right here, and what to fix if not.'),
      componentPrefix: HEALTH_PREFIX,
      async execute(interaction) {
        await interaction.deferReply({ flags: PRIVATE });
        await interaction.editReply(await view(interaction));
      },
      async handleComponent(interaction) {
        const action = interaction.customId.slice(HEALTH_PREFIX.length);
        if (action === 'again' || action === 'owner-again') {
          await interaction.deferUpdate();
          await interaction.editReply(await view(interaction, { onlyOwner: action === 'owner-again' }));
          return;
        }
        if (action === 'owner') {
          await interaction.deferReply({ flags: PRIVATE });
          await interaction.editReply(await view(interaction, { onlyOwner: true }));
          return;
        }
        const monitor = monitorNow();
        if (!monitor || !(await monitor.isOwner(interaction.user.id))) throw new CommandError('Those alerts are not yours.');
        const { incidents } = monitor;
        const quietUntil = incidents.quiet(action === 'quiet' ? QUIET_MS : 0);
        const incident = incidents.find(interaction.message.id);
        if (incident) await interaction.update(incidentCard(incident, { ...incidents.about(incident), quietUntil }));
        else await interaction.reply({ content: quietUntil ? `🤫 No alerts until ${stamp(quietUntil)}.` : '🔔 Alerts are back on.', flags: PRIVATE });
      },
    },
  ];
};

module.exports = { createHealthCommands };
