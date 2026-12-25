// @ts-check
// What the owner reads when something breaks, and what moderators see in /health.
const { ButtonBuilder, ButtonStyle, escapeMarkdown } = require('discord.js');
const { card, divider, row, text } = require('../cards');

const HEALTH_PREFIX = 'health:';
/** @type {Record<'good' | 'bad' | 'warn', `#${string}`>} */
const COLORS = { good: '#4fbf7a', bad: '#e5534b', warn: '#e8a33d' };

/** @type {Record<string, { down: string, up: string, means: string, warn?: boolean }>} */
const KINDS = {
  lavalink: { down: 'The music server is down', up: 'The music server is back', means: 'Nothing can play on any server. Bread keeps trying to reconnect.' },
  discord: { down: 'Bread lost Discord', up: 'Bread lost Discord for a while', means: 'Commands and buttons got no answer in that time.' },
  playback: { down: 'Songs keep failing', up: 'Songs play again', means: 'Bread and the music server are fine, so it is most likely the source.' },
  gemini: { down: 'Gemini is not answering', up: 'Gemini answers again', means: 'Autoplay picks songs without it, and DMs fall back to ready-made lines.', warn: true },
  memory: { down: 'Bread is eating too much memory', up: 'Memory is back to normal', means: 'Restart it before Docker does.' },
  disk: { down: 'The disk is almost full', up: 'There is room on the disk again', means: 'Queues, balances and uploads stop saving once it is full.' },
  restart: { down: 'Bread crashed', up: 'Bread crashed and came back', means: '' },
};

const stamp = (at, style = 't') => `<t:${Math.floor(at / 1000)}:${style}>`;

function lasted(ms) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return 'less than a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  return `${Math.round(hours / 24)} days`;
}

const button = (id, label, emoji, style = ButtonStyle.Secondary) => new ButtonBuilder()
  .setCustomId(`${HEALTH_PREFIX}${id}`).setLabel(label).setEmoji(emoji).setStyle(style);

/**
 * @param {import('./incidents').Incident} incident
 * @param {{ week?: number, quietUntil?: number }} [about]
 */
function incidentCard(incident, { week = 1, quietUntil = 0 } = {}) {
  const kind = KINDS[incident.key] ?? { down: `Trouble with ${incident.key}`, up: `${incident.key} is fine again`, means: '' };
  const over = incident.endedAt !== null;
  const crash = incident.key === 'restart';
  const lines = [`### ${over ? '🟢' : kind.warn ? '🟡' : '🔴'} ${over ? kind.up : kind.down}`];
  if (crash) {
    lines.push(incident.times > 1
      ? `${incident.times} times since ${stamp(incident.startedAt)}, the last one ${stamp(incident.endedAt ?? incident.startedAt, 'R')}.`
      : `It stopped around ${stamp(incident.startedAt)} and was back at ${stamp(incident.endedAt ?? incident.startedAt)}.`);
  } else if (over) {
    lines.push(`It took ${lasted((incident.endedAt ?? 0) - incident.startedAt)}, ${stamp(incident.startedAt)} to ${stamp(incident.endedAt ?? 0)}.`);
  } else {
    lines.push(`${kind.means} It started ${stamp(incident.startedAt, 'R')}.`);
  }
  const small = [
    incident.detail && escapeMarkdown(incident.detail),
    over && incident.key === 'discord' && kind.means,
    week > 1 && !(crash && incident.times > 1) && `Number ${week} this week.`,
  ].filter(Boolean);
  if (small.length) lines.push(...small.map((line) => `-# ${line}`));
  return card([
    text(lines.join('\n')),
    !over && row(
      quietUntil
        ? button('loud', 'Tell me again', '🔔')
        : button('quiet', 'Quiet for an hour', '🤫'),
      button('owner', 'Details', '🔭'),
    ),
    !over && quietUntil && text(`-# No new alerts until ${stamp(quietUntil)}.`),
  ], over ? COLORS.good : kind.warn ? COLORS.warn : COLORS.bad);
}

/**
 * @param {{ server?: { name: string, checks: { ok: boolean, name: string, text: string }[], facts: string[] } | null,
 *   owner?: string[] | null, settingsUrl?: string | null }} view
 */
function healthCard({ server = null, owner = null, settingsUrl = null }) {
  const broken = server?.checks.filter((check) => !check.ok) ?? [];
  const title = broken.length === 0 ? 'Everything is in order'
    : broken.length === 1 ? 'One thing needs a hand'
      : `${broken.length} things need a hand`;
  return card([
    server && text(`### ${broken.length ? '⚠️' : '🟢'} ${title}\n-# Bread on ${escapeMarkdown(server.name)}`),
    server && divider(),
    ...broken.map((check) => text(`**${check.name}**\n${check.text}`)),
    server && broken.length > 0 && divider(),
    server && text([
      ...server.checks.filter((check) => check.ok).map((check) => `🟢 **${check.name}** · ${check.text}`),
      ...server.facts,
    ].join('\n')),
    server && owner && divider(),
    owner && text(`### ⚙️ The machine\n${server ? '-# Only you see this part\n' : ''}${owner.join('\n')}`),
    row(
      button(server ? 'again' : 'owner-again', 'Check again', '↩️'),
      ...(server && settingsUrl ? [new ButtonBuilder().setLabel('Open settings').setURL(settingsUrl).setStyle(ButtonStyle.Link)] : []),
    ),
  ], broken.length ? COLORS.warn : COLORS.good);
}

module.exports = { HEALTH_PREFIX, healthCard, incidentCard, lasted, stamp };
