const fs = require('node:fs/promises');
const path = require('node:path');
const React = require('../web/node_modules/react');
const { renderToStaticMarkup } = require('../web/node_modules/react-dom/server');
const sharp = require('../web/node_modules/sharp');
const {
  BookOpenText,
  Dices,
  Heart,
  MonitorPlay,
  Pause,
  Play,
  Repeat2,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  ThumbsDown,
  ThumbsUp,
} = require('../web/node_modules/lucide-react');

const OUTPUT_DIR = path.join(__dirname, '..', 'assets', 'discord-player-icons');
const ICON_SIZE = 128;
const GLYPH_SIZE = 92;
const GLYPH_OFFSET = (ICON_SIZE - GLYPH_SIZE) / 2;
const ICON_COLOR = '#ffffff';

const icons = [
  ['previous', SkipBack],
  ['play', Play],
  ['pause', Pause],
  ['skip', SkipForward],
  ['stop', Square],
  ['loop', Repeat2],
  ['shuffle', Shuffle],
  ['lyrics', BookOpenText],
  ['activity', MonitorPlay],
  ['heart', Heart],
  ['like', ThumbsUp],
  ['dislike', ThumbsDown],
  ['reroll', Dices],
  // Filled in: someone who is listening pressed it.
  ['heart_on', Heart, '#f07aa5'],
  ['like_on', ThumbsUp, '#aaa4ed'],
  ['dislike_on', ThumbsDown, '#aaa4ed'],
];

function renderIcon(Icon, filled) {
  const glyph = renderToStaticMarkup(React.createElement(Icon, {
    color: filled ?? ICON_COLOR,
    fill: filled ?? 'none',
    size: GLYPH_SIZE,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    strokeWidth: 2.35,
  }));

  return Buffer.from([
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}">`,
    `<g transform="translate(${GLYPH_OFFSET} ${GLYPH_OFFSET})">${glyph}</g>`,
    '</svg>',
  ].join(''));
}

function escapeXml(value) {
  return value.replace(/[<>&"']/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[character]);
}

const BAR_FILL = '#a29ce5';
const BAR_TRACK = '#80848e';
const BAR_HEIGHT = 30;
const BAR_CAP = 10;
const KNOB_RADIUS = 27;
const KNOB_X = [30, 64, 98];

// One slice of the progress bar. The slices sit side by side in a line of text, so a bar runs
// to the very edge of its picture and only the two ends are round.
function renderBarCell(side, fill) {
  const top = (ICON_SIZE - BAR_HEIGHT) / 2;
  const x = side === 'left' ? BAR_CAP : -ICON_SIZE;
  const right = side === 'right' ? ICON_SIZE - BAR_CAP : ICON_SIZE * 2;
  const knob = fill.startsWith('knob') ? KNOB_X[Number(fill.slice(4)) - 1] : null;
  const played = knob ?? (fill === 'full' ? ICON_SIZE : 0);
  const bar = (color, opacity, from, to) => (to > from
    ? `<clipPath id="c${from}"><rect x="${from}" width="${to - from}" height="${ICON_SIZE}"/></clipPath>` +
      `<rect x="${x}" y="${top}" width="${right - x}" height="${BAR_HEIGHT}" rx="${BAR_HEIGHT / 2}" fill="${color}" fill-opacity="${opacity}" clip-path="url(#c${from})"/>`
    : '');
  return Buffer.from([
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}">`,
    bar(BAR_FILL, 1, 0, played),
    bar(BAR_TRACK, 0.45, played, ICON_SIZE),
    knob === null ? '' : `<circle cx="${knob}" cy="64" r="${KNOB_RADIUS}" fill="${BAR_FILL}"/>`,
    '</svg>',
  ].join(''));
}

const barCells = [
  ['left', ['full', 'knob1', 'knob2', 'knob3']],
  ['mid', ['empty', 'full', 'knob1', 'knob2', 'knob3']],
  ['right', ['empty', 'knob1', 'knob2', 'knob3']],
].flatMap(([side, fills]) => fills.map((fill) => [side, fill]));

async function buildPreview(generated) {
  const tileWidth = 156;
  const tileHeight = 184;
  const padding = 20;
  const width = padding * 2 + tileWidth * generated.length;
  const height = padding * 2 + tileHeight;
  const tiles = generated.map(({ name, png }, index) => {
    const x = padding + index * tileWidth;
    const icon = png.toString('base64');
    return [
      `<rect x="${x + 8}" y="${padding + 8}" width="140" height="140" rx="18" fill="#232326" stroke="#3b3b42"/>`,
      `<image href="data:image/png;base64,${icon}" x="${x + 14}" y="${padding + 14}" width="128" height="128"/>`,
      `<text x="${x + 78}" y="${padding + 172}" text-anchor="middle" fill="#d8d8df" font-family="Arial, sans-serif" font-size="15" font-weight="600">${escapeXml(name)}</text>`,
    ].join('');
  }).join('');

  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="#111113"/>${tiles}</svg>`,
  );
  await sharp(svg).png().toFile(path.join(OUTPUT_DIR, 'preview.png'));
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const generated = [];

  for (const [name, Icon, filled] of icons) {
    const png = await sharp(renderIcon(Icon, filled)).png().toBuffer();
    await fs.writeFile(path.join(OUTPUT_DIR, `${name}.png`), png);
    generated.push({ name, png });
  }

  for (const [side, fill] of barCells) {
    await sharp(renderBarCell(side, fill)).png().toFile(path.join(OUTPUT_DIR, `bar_${side}_${fill}.png`));
  }

  await buildPreview(generated);
  console.log(`Generated ${generated.length + barCells.length} Discord player icons in ${OUTPUT_DIR}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
