// @ts-check
// The /help panel: a welcome with a banner, then one page per group of commands picked from a menu.
const path = require('node:path');
const { ButtonStyle, ComponentType, MessageFlags } = require('discord.js');
const { RUN_POINTS_PER_BREAD } = require('../games/economy');
const { BRAND_COLORS } = require('../theme');

const HELP_PREFIX = 'help:';
const BANNER = path.join(__dirname, '../../assets/help-banner.jpg');

/** @type {{ name: string, emoji: string, hint: string, description: string, commands: { group?: string, name: string, value: string }[] }[]} */
const HELP_CATEGORIES = [
  {
    name: 'Music',
    emoji: '🎵',
    hint: 'Play, queue, sound and lyrics',
    description: 'Control playback, queue, and sound.',
    commands: [
      { group: 'Playing', name: '/play', value: 'Play or queue a track/playlist.' },
      { group: 'Playing', name: '/radio', value: 'Play a live radio station (name, genre, country or link).' },
      { group: 'Playing', name: '/pause', value: 'Pause playback.' },
      { group: 'Playing', name: '/resume', value: 'Resume playback.' },
      { group: 'Playing', name: '/skip', value: 'Skip the track or start/join a listener vote.' },
      { group: 'Playing', name: '/back', value: 'Play previous track.' },
      { group: 'Playing', name: '/replay', value: 'Replay current track.' },
      { group: 'Playing', name: '/seek', value: 'Seek to a specific time.' },
      { group: 'Playing', name: '/nowplaying', value: 'Show current track info.' },
      { group: 'Playing', name: '/stop', value: 'Stop playback and clear queue.' },
      { group: 'Playing', name: '/leave', value: 'Disconnect the bot.' },
      { group: 'Playing', name: '/sleep', value: 'Fade the music out and leave after so many minutes.' },
      { group: 'Queue', name: '/queue', value: 'Show the queue.' },
      { group: 'Queue', name: '/loop', value: 'Set repeat mode (off/track/queue).' },
      { group: 'Queue', name: '/shuffle', value: 'Shuffle the queue.' },
      { group: 'Queue', name: '/autoplay', value: 'Toggle autoplay, like, dislike or reroll its picks, or review your dislikes.' },
      { group: 'Queue', name: '/move', value: 'Move a track in the queue.' },
      { group: 'Queue', name: '/remove', value: 'Remove specific tracks.' },
      { group: 'Queue', name: '/skipto', value: 'Skip to a specific track.' },
      { group: 'Queue', name: '/clearqueue', value: 'Clear upcoming tracks.' },
      { group: 'Sound and lyrics', name: '/volume', value: 'Set volume.' },
      { group: 'Sound and lyrics', name: '/sound', value: 'Equalizer, presets, speed and pitch in one panel.' },
      { group: 'Sound and lyrics', name: '/lyrics', value: 'Show lyrics for the current track or a search.' },
    ],
  },
  {
    name: 'Library',
    emoji: '💜',
    hint: 'Playlists, liked tracks and history',
    description: 'What you liked, saved and played. The same library is in the dashboard and the Activity.',
    commands: [
      { name: '/playlist', value: 'Play, save, share and copy your own playlists.' },
      { name: '/liked', value: 'Queue the tracks you liked.' },
      { name: '/history', value: 'Recently played tracks; queue any of them again.' },
    ],
  },
  {
    name: 'Arcade',
    emoji: '🎰',
    hint: 'Blackjack, slots, roulette and quick games',
    description: 'Arcade games and casual commands.',
    commands: [
      { name: '/blackjack', value: 'Play blackjack (bet optional, `all` works too).' },
      { name: '/slots', value: 'Three of a kind pays, and so do two next to each other. Three sevens pay 100 times the bet, once in a blue moon. Up to 500 a spin.' },
      { name: '/roulette', value: 'Spin the roulette wheel.' },
      { name: '/coinflip', value: 'Flip a coin.' },
      { name: '/rps', value: 'Rock, paper, scissors.' },
      { name: '/8ball', value: 'Ask the magic 8-ball.' },
      { name: '/roll', value: 'Roll dice.' },
    ],
  },
  {
    name: 'Economy',
    emoji: '🍞',
    hint: 'Earn BREAD, spend it, lose it',
    description: `Listening with Bread earns BREAD every minute, and the running game in the Activity pays 1 for every ${RUN_POINTS_PER_BREAD} points. Each has its own daily limit.`,
    commands: [
      { name: '/today', value: 'What you can collect right now, and when the rest is back.' },
      { name: '/hourly', value: 'Claim hourly reward.' },
      { name: '/work', value: 'Shifts at the bakery, each a small game, until you are tired. Good ones get you promoted.' },
      { name: '/afterlife', value: 'Send the dead up, down or back home. One shift a day, and it pays well.' },
      { name: '/rent', value: 'Dice, a landlord and the odd people who move in. Play as often as you like, your best game in three hours pays.' },
      { name: '/balance', value: 'Your card: BREAD, bank, job, bakery, what you carry and your plot.' },
      { name: '/leaderboard', value: 'See who has the most BREAD here.' },
      { name: '/shop', value: 'New breads for the running game, for you or as a gift.' },
      { name: '/plot', value: 'Your land behind the town, and expensive things to put on it that do nothing at all.' },
      { name: '/bakery', value: 'A bakery that makes BREAD while you are away.' },
      { name: '/bank', value: 'Put BREAD away where no robbery or crime can touch it.' },
      { name: '/crime', value: 'A strange situation with bad options. It can leave you in debt, or with something a heist crew could use.' },
      { name: '/rob', value: 'Rob somebody, or get caught and pay them. Padlocks too, and `peace` if you want none of it.' },
      { name: '/heist', value: 'A few minutes, a crew, a job for everybody and one red button nobody may press. Pick how big.' },
      { name: '/alley', value: 'Three things a day that help with a crime, a robbery or a heist. No receipts.' },
      { name: '/auction', value: 'One useless, unique thing goes under the hammer in the town channel every weekend.' },
      { name: '/notice', value: 'Pay for a notice in The Daily Crumb, about yourself or somebody else here.' },
      { name: '/prank', value: 'A goose on their card, a sign on their plot, or an invoice for nothing. `/rob peace` keeps you out of it.' },
      { name: '/market', value: 'Trade shares in five companies, plus a new one every week that goes to the moon or bust.' },
      { name: '/lottery', value: 'Buy tickets for the Sunday draw. The house plays too, so one player is enough.' },
    ],
  },
  {
    name: 'Misc',
    emoji: '⚙️',
    hint: 'Dashboard, stats and settings',
    description: 'Configuration and system commands.',
    commands: [
      { name: '/help', value: 'Show this help menu.' },
      { name: '/ping', value: 'See how fast Bread answers, and who carried it.' },
      { name: '/health', value: 'For moderators: is Bread all right here, and what to fix if not.' },
      { name: '/privacy', value: 'See what Bread keeps about you, and delete it.' },
      { name: '/dashboard', value: 'Open the web dashboard for this server.' },
      { name: '/stats', value: 'Listening, sources, rhythm, Arcade and your last bets as an image.' },
      { name: '/config', value: 'Manage guild settings (or use the dashboard).' },
    ],
  },
];

const text = (content) => ({ type: ComponentType.TextDisplay, content });
const divider = { type: ComponentType.Separator, divider: true, spacing: 1 };

function menu(page) {
  const pages = [{ name: 'Start', emoji: '👋', hint: 'What Bread is and how to begin' }, ...HELP_CATEGORIES];
  return {
    type: ComponentType.ActionRow,
    components: [{
      type: ComponentType.StringSelect,
      custom_id: `${HELP_PREFIX}page`,
      placeholder: 'Browse the commands',
      options: pages.map(({ name, emoji, hint }, index) => ({
        label: name,
        value: String(index),
        description: hint,
        emoji: { name: emoji },
        // The welcome keeps the placeholder: it says what the menu is for.
        default: index > 0 && index === page,
      })),
    }],
  };
}

function welcome(mention, dashboardUrl) {
  return [
    { type: ComponentType.MediaGallery, items: [{ media: { url: 'attachment://help-banner.jpg' }, description: 'Bread Music' }] },
    text(`## Good music, fresh bread\nJoin a voice channel and send ${mention('/play')} with a song name or a link.`),
    divider,
    text(`🎧 **In the voice channel** · open the Bread Activity to queue songs together, sing along and play the running game`),
    text(`🌐 **In your browser** · ${mention('/dashboard')} has the queue, sound, your library and the server settings`),
    text(`🍞 **BREAD** · you earn it by listening. Grow a bakery with it, or lose it all on ${mention('/roulette')}`),
    divider,
    menu(0),
    {
      type: ComponentType.ActionRow,
      components: [{ type: ComponentType.Button, style: ButtonStyle.Link, label: 'Open dashboard', url: dashboardUrl }],
    },
  ];
}

function commandPage(page, mention) {
  const category = HELP_CATEGORIES[page - 1];
  const sections = [];
  for (const { group = '', name, value } of category.commands) {
    if (sections.at(-1)?.group !== group) sections.push({ group, lines: group ? [`### ${group}`] : [] });
    sections.at(-1).lines.push(`${mention(name)} · ${value}`);
  }
  return [
    text(`## ${category.emoji} ${category.name}\n${category.description}`),
    divider,
    ...sections.map(({ lines }) => text(lines.join('\n'))),
    divider,
    menu(page),
  ];
}

/**
 * @param {number} page 0 is the welcome, then one page per category
 * @param {{ dashboardUrl: string, mention?: (name: string) => string }} options
 * `mention` turns "/play" into a command people can click; without it the name is plain code.
 */
function buildHelpMessage(page, { dashboardUrl, mention = (name) => `\`${name}\`` }) {
  const known = HELP_CATEGORIES[page - 1] ? page : 0;
  return {
    components: [{
      type: ComponentType.Container,
      accent_color: Number.parseInt(BRAND_COLORS.primary.slice(1), 16),
      components: known ? commandPage(known, mention) : welcome(mention, dashboardUrl),
    }],
    files: known ? [] : [{ attachment: BANNER, name: 'help-banner.jpg' }],
    // An edit keeps the old files unless they are cleared.
    attachments: [],
    flags: /** @type {const} */ (MessageFlags.IsComponentsV2),
  };
}

// Names stay plain when Discord is slow to say the ids: the command has three seconds to answer.
const IDS_TIMEOUT = 1000;

/** Makes command names clickable. That needs their ids, which only Discord knows. */
function createMentions() {
  let ids = null;
  return async (client) => {
    if (!ids) {
      const found = await Promise.race([
        client.application.commands.fetch().catch(() => null),
        new Promise((resolve) => setTimeout(resolve, IDS_TIMEOUT, null).unref()),
      ]);
      // A command with subcommands cannot be clicked as a whole.
      const whole = found && [...found.values()].filter(({ options }) => !options?.some(({ type }) => type <= 2));
      if (whole?.length) ids = new Map(whole.map(({ name, id }) => [`/${name}`, id]));
    }
    return (name) => (ids?.has(name) ? `<${name}:${ids.get(name)}>` : `\`${name}\``);
  };
}

module.exports = { HELP_CATEGORIES, HELP_PREFIX, buildHelpMessage, createMentions };
