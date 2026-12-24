// Draws assets/bread-emojis: pixels for the games, thin lines for the music, and the spinning record.
// After changing a picture that Discord already has, give it a new name in src/emojis.js, or delete the old one.
const fs = require('node:fs/promises');
const path = require('node:path');
const React = require('../web/node_modules/react');
const { renderToStaticMarkup } = require('../web/node_modules/react-dom/server');
const sharp = require('../web/node_modules/sharp');
const lucide = require('../web/node_modules/lucide-react');
const { spriteSvg } = require('./emoji-art/kit');

const OUTPUT_DIR = path.join(__dirname, '..', 'assets', 'bread-emojis');
const SIZE = 128;
const GLYPH = 104;
const LAVENDER = '#9d91f2';
const AMBER = '#ffb84f';
const RED = '#ee5b69';

const LINES = {
  added: ['ListPlus'], upnext: ['ListStart'], queue: ['ListMusic'], history: ['History'], undo: ['Undo2', '#ffffff'],
  prev_page: ['ChevronLeft', '#ffffff'], next_page: ['ChevronRight', '#ffffff'],
  music: ['Music'], liked: ['Heart'], settings: ['Settings'], hello: ['Hand'], headphones: ['Headphones'], web: ['Globe'],
  sound: ['SlidersHorizontal'], radio: ['RadioTower'], saved: ['Star', AMBER], robot: ['Bot'], blocked: ['Ban', RED],
  thumb_up: ['ThumbsUp'], thumb_down: ['ThumbsDown'], vote: ['SkipForward'],
  seek: ['FastForward'], volume: ['Volume2'], removed: ['Trash2'], moved: ['ArrowDownUp'], unliked: ['HeartOff'], notice: ['CircleAlert', AMBER],
  chart: ['ChartColumn'], ranking: ['Trophy'], calendar: ['CalendarDays'], link: ['Link'], hours: ['Clock3'],
};

function line(name, color = LAVENDER) {
  const Icon = lucide[name];
  if (!Icon) throw new Error(`lucide has no ${name}`);
  const glyph = renderToStaticMarkup(React.createElement(Icon, { color, size: GLYPH, strokeWidth: 2.4 }));
  const offset = (SIZE - GLYPH) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><g transform="translate(${offset} ${offset})">${glyph}</g></svg>`;
}

const live = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><circle cx="64" cy="64" r="44" fill="${RED}" fill-opacity=".3"/><circle cx="64" cy="64" r="27" fill="${RED}"/></svg>`;

const record = (angle) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="15" fill="#6c5ad0"/><circle cx="16" cy="16" r="13.7" fill="#2a2450"/>
  <g transform="rotate(${angle} 16 16)"><g fill="none" stroke="#9d91f2" stroke-width="1.5" stroke-linecap="round">
  <path d="M16 5A11 11 0 0 1 27 16M16 27A11 11 0 0 1 5 16"/><path d="M16 8.4A7.6 7.6 0 0 1 23.6 16M16 23.6A7.6 7.6 0 0 1 8.4 16"/></g>
  <circle cx="16" cy="16" r="5.4" fill="${AMBER}"/><path d="M16 10.6a5.4 5.4 0 0 1 5.4 5.4H16z" fill="#fff3d6"/></g>
  <circle cx="16" cy="16" r="1.5" fill="#160f2e"/></svg>`;

async function spinningRecord() {
  const turns = 36;
  const frames = await Promise.all(Array.from({ length: turns }, (_, turn) => sharp(Buffer.from(record((turn * 360) / turns))).ensureAlpha().raw().toBuffer()));
  return sharp(Buffer.concat(frames), { raw: { width: SIZE, height: SIZE * turns, channels: 4, pageHeight: SIZE } })
    .gif({ loop: 0, delay: Array(turns).fill(60), colours: 64, dither: 0 }).toBuffer();
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const pictures = {};
  for (const [name, args] of Object.entries(LINES)) pictures[name] = line(...args);
  pictures.live = live;
  pictures.record = record(0);
  for (const file of ['ui', 'food', 'props']) {
    for (const [name, rows] of Object.entries(require(`./emoji-art/${file}`))) {
      if (pictures[name]) throw new Error(`Two emojis are called ${name}`);
      pictures[name] = spriteSvg(rows);
    }
  }
  await Promise.all(Object.entries(pictures).map(([name, svg]) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(OUTPUT_DIR, `${name}.png`))));
  await fs.writeFile(path.join(OUTPUT_DIR, 'record_spin.gif'), await spinningRecord());
  console.log(`Generated ${Object.keys(pictures).length + 1} emojis in ${OUTPUT_DIR}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
