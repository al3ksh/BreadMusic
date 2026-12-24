// @ts-check
// The picture of a lot: the room, the thing itself, and what the auctioneer has to say about it.
// Prices and names are left out on purpose, so one picture lasts the whole weekend and serves every server.
const { toPng } = require('./toPng');
const { auctionScene, ROOM } = require('./auctionArt');
const { lotOf, numberOf } = require('./auctionLots');
const { escapeXml } = require('./plotRenderer');

const CELL = 5;
const WIDTH = ROOM.width * CELL;
const TOP = ROOM.height * CELL;
const HEIGHT = TOP + 320;
const MARGIN = 32;
const ROOM_FOR_TEXT = WIDTH - MARGIN * 2;

/** In ems of bold DejaVu Sans, the widest font this can end up in, and rounded up a little. */
const widthOf = (text) => [...text].reduce((sum, letter) => {
  if (/[ilj ]/.test(letter)) return sum + 0.36;
  if (/[frt.,:;'"!-]/.test(letter)) return sum + 0.5;
  if (/[mwMW%]/.test(letter)) return sum + 1.08;
  return sum + (/[a-z0-9]/.test(letter) ? 0.71 : 0.84);
}, 0);

/** Breaks a text into lines of at most `ems`. @param {string} text @param {number} ems */
function wrap(text, ems) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && widthOf(longer) > ems) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** The largest of these sizes at which a text still fits on `most` lines. @param {string} text @param {number[]} sizes @param {number} most */
function set(text, sizes, most) {
  const size = sizes.find((one) => wrap(text, ROOM_FOR_TEXT / one).length <= most) || sizes.at(-1) || 0;
  return { size, lines: wrap(text, ROOM_FOR_TEXT / size) };
}

/** @param {{ lot: import('./auctionLots').Lot, number?: number }} input */
function buildAuctionSvg({ lot, number = numberOf(lot.id) }) {
  const name = set(lot.name, [58, 52, 46, 40], 1);
  const line = set(lot.line, [40, 37, 34], 3);
  const from = set(lot.from, [28, 26, 24], 1);
  const step = line.size * 1.24;
  // The description sits in the middle of what the name and the last line leave free.
  const first = TOP + 176 - ((line.lines.length - 1) * step) / 2 + line.size * 0.35;
  const text = (type, words, y, size) => `<text x="${MARGIN}" y="${y.toFixed(1)}" class="${type}" font-size="${size}">${escapeXml(words)}</text>`;
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .name { font-weight: 800; fill: #ffd84d; }
      .line { font-weight: 600; fill: #fff8e8; }
      .from { font-weight: 600; fill: #b9abc4; }
    </style>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#2b1f33"/>
    <g transform="scale(${CELL})">${auctionScene(lot.id, number)}</g>
    <rect y="${TOP}" width="${WIDTH}" height="5" fill="#1c1220"/>
    <rect y="${TOP + 5}" width="${WIDTH}" height="5" fill="#4d3a58"/>
    ${name.lines.map((words, row) => text('name', words, TOP + 76 + row * name.size, name.size)).join('')}
    ${line.lines.map((words, row) => text('line', words, first + row * step, line.size)).join('')}
    ${from.lines.map((words, row) => text('from', words, HEIGHT - 30 - (from.lines.length - 1 - row) * from.size * 1.2, from.size)).join('')}
  </svg>`;
}

/** @param {string} id */
async function renderAuctionImage(id) {
  const lot = lotOf(id);
  if (!lot) throw new Error(`No such lot: ${id}`);
  return toPng(buildAuctionSvg({ lot }));
}

module.exports = { buildAuctionSvg, renderAuctionImage, wrap, widthOf };
