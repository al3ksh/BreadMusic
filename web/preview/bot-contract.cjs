// Renders the bot's real cards for the landing demo to be checked against, and copies the emojis it shows.
// Reads only the presentation modules: no bot startup, storage or config.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const discord = require('../../node_modules/discord.js');
const { __testing: { pictureFiles }, PICTURES } = require('../../src/emojis');
const root = path.resolve(__dirname, '../..');
const demo = path.join(root, 'web/components/landing-preview');
const pictures = path.join(root, 'web/public/assets/bread-emojis');
const cache = new Map();
let autoplayOn = false;
const allowed = new Set(['src/cards.js', 'src/music/trackCards.js', 'src/music/nowPlayingMessage.js', 'src/music/musicOver.js', 'src/music/progressBar.js', 'src/music/ui.js', 'src/music/queueFormatter.js', 'src/music/sourceNames.js', 'src/music/trackLabels.js', 'src/utils/time.js', 'src/theme.js', 'src/music/autoplay/normalize.js', 'src/utils/trackTitles.js']);
function load(relative) {
  if (cache.has(relative)) return cache.get(relative);
  if (!allowed.has(relative)) throw new Error(`Unexpected presenter dependency: ${relative}`);
  const filename = path.join(root, relative);
  const module = { exports: {} };
  const requirePresenter = (name) => {
    if (name === 'discord.js') return discord;
    if (name === './autoplay') return { isAutoplayEnabled: () => autoplayOn, getAutoplayNext: () => null, getListenerIds: () => [], getTrackFeedback: () => null };
    // The bar is drawn with our emojis. Buttons keep plain ones here: the demo has its own icons.
    if (name === '../emojis') return { playerEmoji: (icon, fallback) => (icon.startsWith('bar_') ? { name: `bread_${icon}`, id: '0' } : fallback) };
    if (name === './playbackErrors') return {};
    if (name === './idleTracker') return { getLeaveTime: () => null };
    if (name === './sleepTimer') return { getSleepTime: () => null };
    if (name === '../state/analyticsStore') return { getFavouriteTracks: () => [] };
    if (name === './library') return { canHeartTrack: () => true, isHearted: () => false };
    if (name === './uploadArtworkUrls') return { uploadArtworkUrl: () => null };
    const resolved = path.relative(root, path.resolve(path.dirname(filename), `${name}.js`)).replaceAll('\\', '/');
    return load(resolved);
  };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { module, exports: module.exports, require: requirePresenter, process: { env: {} } }, { filename });
  cache.set(relative, module.exports);
  return module.exports;
}
const { buildTrackCard } = load('src/music/trackCards.js');
const { buildNowPlayingMessage } = load('src/music/nowPlayingMessage.js');
const { buildMusicOverCard } = load('src/music/musicOver.js');
const { BAR_CELLS, KNOB_PLACES } = load('src/music/progressBar.js');
const { MusicUI } = load('src/music/ui.js');
const { buildQueueCard } = load('src/music/queueFormatter.js');

const makeTrack = (title, duration, info = {}) => ({ info: { title, author: `Artist of ${title}`, duration, uri: `https://example.invalid/${title}`, sourceName: 'youtube', artworkUrl: `https://example.invalid/${title}.jpg`, ...info }, requester: { username: 'You' } });
const [one, two, three] = [makeTrack('One', 337_000), makeTrack('Two', 274_000), makeTrack('Three', 284_000)];
const station = { ...makeTrack('Station', 0, { isStream: true, sourceName: 'http' }), radioStation: { id: 'preview' } };
const makePlayer = (current, tracks = [], overrides = {}) => ({ guildId: 'preview', queue: { current, tracks }, position: 84_000, volume: 100, repeatMode: 'off', paused: false, ...overrides });

// A card the way the demo keeps it: colour, texts with their picture, and dividers.
function simplify(message) {
  const [container] = message.components;
  return {
    color: container.accent_color,
    parts: container.components.flatMap((part) => {
      if (part.type === discord.ComponentType.ActionRow) return [];
      if (part.type === discord.ComponentType.Separator) return [{ divider: true }];
      if (part.type === discord.ComponentType.Section) return [{ text: part.components[0].content, picture: part.accessory.media.url }];
      return [{ text: part.content }];
    }),
  };
}
const nowPlaying = (player) => simplify(buildNowPlayingMessage(player, player.queue.current));
const added = (player, track) => simplify(buildTrackCard(player, track));
function withAutoplay(build) {
  autoplayOn = true;
  try { return build(); } finally { autoplayOn = false; }
}
const controlRows = () => new MusicUI(null).buildControlRows(makePlayer(one, [two])).map((row) => row.toJSON());

const data = {
  bar: { cells: BAR_CELLS, places: KNOB_PLACES },
  playing: nowPlaying(makePlayer(one, [two, three])),
  paused: nowPlaying(makePlayer(one, [], { paused: true, volume: 40, repeatMode: 'track' })),
  autoplay: withAutoplay(() => nowPlaying(makePlayer(one, [], { repeatMode: 'queue' }))),
  radio: nowPlaying(makePlayer(station)),
  started: added(makePlayer(one), one),
  addedNext: added(makePlayer(one, [two]), two),
  added: added(makePlayer(one, [two, three]), three),
  addedToRadio: added(makePlayer(station, [two]), two),
  queue: simplify(buildQueueCard(makePlayer(one, [two, three]))),
  empty: simplify(buildMusicOverCard(makePlayer(null), null)),
  emptyQueue: simplify(buildQueueCard(makePlayer(one))),
  longQueue: simplify(buildQueueCard(makePlayer(one, Array.from({ length: 12 }, () => two)), 1)),
  radioQueue: simplify(buildQueueCard(makePlayer(station, [two]))),
  controls: controlRows(),
  autoplayControls: withAutoplay(controlRows),
};

// Only the emojis the demo can show are copied for the web, and only as still pictures.
const shown = ['demo-cards.ts', 'demo-state.ts'].map((name) => fs.readFileSync(path.join(demo, name), 'utf8')).join('') + JSON.stringify(data);
const STILL = { record_spin: 'record' };
const emojis = Object.fromEntries(Object.entries(PICTURES).filter(([character]) => shown.includes(character)).map(([character, name]) => [character, STILL[name] ?? name]));
const files = new Map([...pictureFiles()].filter(([name]) => name.startsWith('bar_') || Object.values(emojis).includes(name)));

const target = path.join(demo, 'bot-contract.json');
const serialized = `${JSON.stringify({ ...data, emojis }, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target, 'utf8') !== serialized) throw new Error('Bot presentation changed. Regenerate the preview contract.');
  const copied = fs.readdirSync(pictures).sort();
  if (copied.join() !== [...files.keys()].map((name) => `${name}.png`).sort().join()) throw new Error('The demo shows other emojis now. Regenerate the preview contract.');
  for (const [name, file] of files) {
    if (!fs.readFileSync(file).equals(fs.readFileSync(path.join(pictures, `${name}.png`)))) throw new Error(`The ${name} emoji changed. Regenerate the preview contract.`);
  }
  console.log('Preview contract matches real bot presenters.');
} else {
  fs.writeFileSync(target, serialized);
  fs.rmSync(pictures, { recursive: true, force: true });
  fs.mkdirSync(pictures, { recursive: true });
  for (const [name, file] of files) fs.copyFileSync(file, path.join(pictures, `${name}.png`));
  console.log(`Generated the bot cards, control rows and ${files.size} emojis without starting the bot.`);
}
