// @ts-check
const sharp = require('sharp');
const { UPGRADES } = require('./bakery');
const { createCanvas, breadRows, mix } = require('./pixelArt');

const WIDTH = 1200;
const HEIGHT = 720;
/** One cell of the scene, in pixels of the card. */
const CELL = 6;
const ROOM = { width: WIDTH / CELL, height: 86, floor: 66 };

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function truncate(value, maxLength) {
  const chars = [...String(value ?? '')];
  return chars.length > maxLength ? `${chars.slice(0, maxLength - 1).join('')}...` : chars.join('');
}

const number = (value) => new Intl.NumberFormat('en-US').format(value);

function duration(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes}m`;
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

// ---- The scene ----------------------------------------------------------------------------

const INK = '#1c1220';
const WOOD = { dark: '#5a3423', mid: '#7d4b30', light: '#a56a42', edge: '#c98a57' };

const LOAVES = [
  { rows: ['..OOOO..', '.ObbbBO.', 'ObBCBCCO', 'OBBBBBCO', '.OOOOOO.'] },
  { rows: ['.OOOOOO.', 'O99C99CO', 'O79C79CO', 'O77C77CO', '.OOOOOO.'] },
  { rows: ['..OOOO..', '.O7997O.', 'O79OO97O', 'O879978O', '.OOOOOO.'] },
  { rows: ['........', '.OOOOOO.', 'O9b9b9CO', 'OB9B9BCO', '.OOOOOO.'] },
];
// What the better shelves sell: a layer cake, a cupcake, a cherry tart and a croissant with icing.
const PASTRIES = [
  ['...R....', '.WWWWWW.', '.PWPPWP.', '.CCCCCC.', '.PPPPPP.'],
  ['...R....', '..PPPP..', '.PPWPPP.', '..DCDC..', '..CDCD..'],
  ['........', '.R.RR.R.', 'RRWRRWRR', 'CDCDCDCD', '.DDDDDD.'],
  ['........', '..CWWC..', '.CWCCWC.', 'CCD..DCC', '.D....D.'],
];
const PASTRY_COLORS = { R: '#e0483f', W: '#fff6ea', P: '#f59ac0', C: '#e2a35a', D: '#a8652f' };
// One thing on each board that is never for sale, so an empty shelf still looks lived in.
const KEEPSAKES = [
  ['..GG..', '.GGgG.', '..GG..', '.TTTT.', '..TT..'], // a plant
  ['.LLLL.', '.JJJJ.', '.JWJJ.', '.JJJJ.', '.JJJJ.'], // jam
  ['K..K..', 'KKKK..', 'KEKE.K', 'KKKKKK', 'KKKKK.'], // a china cat
  ['.YYYY.', 'Y.YY.Y', '..YY..', '..YY..', '.TTTT.'], // a trophy
  ['...U..', '.UUUU.', 'UUuUUU', '.UUUUU', '..UUU.'], // a teapot
];
const KEEPSAKE_COLORS = { G: '#5fae6a', g: '#a5dc8f', T: '#c2603f', L: '#f4f2f8', J: '#c23a5b', W: '#ffd0dc', U: '#6fb7d6', u: '#e8f8ff', Y: '#ffd84d', K: '#f4f0e6', E: '#2a2440' };
const HAT = ['...WWWWWW...', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWWWWWWWWWSW', '.WWWWWWWWSS.', '..WSWWSWWS..', '..SSSSSSSS..'];
const CAT = ['............K..K..', '............KKKK..', '..KKKKKKKKKKKYKYK.', '.KKkKKkKKkKKKKKKK.', 'KKKKKKKKKKKKKKPK..', 'K.KKKKKKKKKKKKK...', '.KKK..............'];
const NOTE = ['..N..', '..NN.', '..N.N', '..N..', 'NNN..', 'NNN..'];

/** What the window shows: the hour in UTC is close enough for a bakery that has no address. */
function sky(now) {
  const hour = new Date(now).getUTCHours();
  if (hour >= 7 && hour < 16) return { top: '#7fc4e8', low: '#c9ecf2', sun: '#fff2a8', stars: false };
  if (hour >= 5 && hour < 19) return { top: '#d9718a', low: '#ffb976', sun: '#ffe08a', stars: false };
  return { top: '#1f2350', low: '#3a3f7a', sun: '#f4f0d8', stars: true };
}

function drawWalls(c, now) {
  const { width, height, floor } = ROOM;
  c.rect(0, 0, width, floor, '#4a3050');
  for (let x = 0; x < width; x += 12) c.rect(x, 0, 6, floor, '#50355a');
  for (let y = 7; y < floor - 16; y += 12) for (let x = (y % 24 === 7 ? 3 : 9); x < width; x += 12) c.rect(x, y, 1, 2, '#6b4a74');
  // Panelling, then the floor.
  c.rect(0, floor - 15, width, 15, WOOD.dark);
  c.rect(0, floor - 16, width, 1, WOOD.edge);
  c.rect(0, floor - 15, width, 1, WOOD.light);
  for (let x = 4; x < width; x += 14) c.box(x, floor - 11, 10, 8, '#643c29', '#462818');
  for (let y = floor; y < height; y += 1) c.rect(0, y, width, 1, (y - floor) % 5 === 4 ? '#6d4730' : '#8f6242');
  for (let y = floor, shift = 0; y < height; y += 5, shift += 17) for (let x = shift % 34; x < width; x += 34) c.rect(x, y, 1, 4, '#6d4730');
  c.rect(0, floor, width, 1, '#3d2416');

  const { top, low, sun, stars } = sky(now);
  c.box(66, 7, 30, 27, WOOD.light, INK);
  for (let y = 0; y < 23; y += 1) c.rect(68, 9 + y, 26, 1, mix(top, low, Math.floor(y / 4) / 5));
  c.rect(85, 12, 4, 6, sun);
  c.rect(84, 13, 6, 4, sun);
  if (stars) for (const [x, y] of [[71, 12], [76, 18], [80, 11], [90, 24], [73, 24]]) c.dot(x, y, '#ffffff');
  c.rect(68, 27, 26, 5, stars ? '#20264a' : '#5b8a5a');
  c.rect(70, 24, 7, 8, stars ? '#2c2f58' : '#8a5a4a');
  c.rect(72, 26, 2, 2, '#ffd98a');
  c.rect(80, 9, 2, 23, WOOD.light);
  c.rect(68, 20, 26, 1, WOOD.light);
  c.box(64, 33, 34, 4, WOOD.edge, INK);
  // A plant on the sill.
  c.box(88, 27, 6, 6, '#c2603f', INK);
  for (const [x, y] of [[88, 24], [90, 22], [92, 23], [93, 25], [89, 26], [91, 25]]) c.rect(x, y, 2, 2, '#5fae6a');
}

// Clay, brick, iron, gold, then stone nobody should bake in: a new look every few levels, and a bigger one.
const OVENS = [
  { from: 1, body: '#b98263', dark: '#8f5f47', light: '#d6a283', trim: '#6f4636', width: 38, height: 36 },
  { from: 4, body: '#a94f3d', dark: '#7a3328', light: '#c96a52', trim: '#5a2a24', width: 44, height: 42, bricks: true },
  { from: 7, body: '#4d5468', dark: '#343949', light: '#6c7590', trim: '#c98a57', width: 48, height: 46, bolts: true },
  { from: 10, body: '#e0aa3e', dark: '#a87420', light: '#ffdc7a', trim: '#7a4d12', width: 50, height: 48, bolts: true, shine: true },
  { from: 13, body: '#8a5fd0', dark: '#573a94', light: '#c3a0ff', trim: '#e0aa3e', width: 50, height: 48, bolts: true, shine: true },
  { from: 16, body: '#54bcd0', dark: '#2f7f99', light: '#c4f6ff', trim: '#f4f2f8', width: 50, height: 48, bolts: true, shine: true },
  { from: 20, body: '#2a2358', dark: '#17132f', light: '#7a6ad8', trim: '#ffd84d', width: 50, height: 48, bolts: true, stars: true },
];

function drawOven(c, level, hot) {
  const { body, dark, light, trim, width, height, bricks, bolts, shine, stars } = OVENS.findLast(({ from }) => level >= from) || OVENS[0];
  const x = 8 + Math.floor((50 - width) / 2);
  const y = ROOM.floor + 4 - height;
  // The chimney, up through the ceiling.
  c.box(x + width / 2 - 6, -1, 12, y + 4, dark, INK);
  c.rect(x + width / 2 - 5, 0, 2, y + 2, body);
  c.box(x + width / 2 - 8, y - 5, 16, 5, trim, INK);
  c.rect(x + 3, y - 1, width - 6, 1, INK);
  c.box(x, y, width, height, body, INK);
  c.rect(x + 1, y + 1, width - 2, 2, light);
  c.rect(x + width - 4, y + 3, 3, height - 4, dark);
  if (bricks) for (let row = 0; y + 4 + row * 4 < y + height - 2; row += 1) {
    c.rect(x + 1, y + 6 + row * 4, width - 2, 1, dark);
    for (let brick = x + (row % 2 ? 4 : 8); brick < x + width - 2; brick += 9) c.rect(brick, y + 3 + row * 4, 1, 3, dark);
  }
  if (bolts) for (const [bx, by] of [[3, 5], [width - 6, 5], [3, height - 5], [width - 6, height - 5]]) c.rect(x + bx, y + by, 2, 2, trim);
  if (shine) for (let i = 0; i < 9; i += 1) c.rect(x + 5 + i, y + 14 - i, 2, 1, '#fff6cf');
  /** @type {[number, number, string][]} */
  const sparks = [[8, 8, '#ffffff'], [15, 14, '#ffd84d'], [22, 6, '#8fd0ff'], [29, 12, '#ffffff'], [36, 7, '#f59ac0'], [41, 16, '#ffd84d'], [12, 18, '#8fd0ff'], [33, 18, '#ffffff'], [24, 16, '#f59ac0']];
  if (stars) for (const [sx, sy, color] of sparks) {
    c.dot(x + sx, y + sy, color);
    if (color === '#ffd84d') for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.dot(x + sx + dx, y + sy + dy, color);
  }
  // The mouth, with an arch.
  const mouth = { x: x + 7, y: y + height - 25, w: width - 14, h: 17 };
  c.box(mouth.x - 2, mouth.y - 2, mouth.w + 4, mouth.h + 4, trim, INK);
  c.rect(mouth.x, mouth.y, mouth.w, mouth.h, hot ? '#3a120c' : '#17121a');
  for (const [cx, w] of [[mouth.x, 3], [mouth.x + mouth.w - 3, 3]]) c.rect(cx, mouth.y, w, 1, trim);
  if (hot) {
    const heights = [4, 7, 5, 9, 6, 10, 7, 9, 5, 8, 6, 4];
    for (let i = 0; i * 3 < mouth.w - 2; i += 1) {
      const tall = heights[(i + level) % heights.length];
      c.rect(mouth.x + 1 + i * 3, mouth.y + mouth.h - tall, 3, tall, '#e0482c');
      c.rect(mouth.x + 1 + i * 3, mouth.y + mouth.h - Math.ceil(tall * 0.65), 3, Math.ceil(tall * 0.65), '#ff9445');
      c.rect(mouth.x + 2 + i * 3, mouth.y + mouth.h - Math.ceil(tall * 0.35), 2, Math.ceil(tall * 0.35), '#ffe07a');
    }
  } else c.rect(mouth.x + 4, mouth.y + mouth.h - 2, mouth.w - 8, 2, '#3a3440');
  c.sprite(mouth.x + Math.floor(mouth.w / 2) - 4, mouth.y + mouth.h - 7, LOAVES[0].rows, { tint: hot ? (color) => mix(color, '#ff7a2c', 0.25) : (color) => mix(color, '#17121a', 0.55) });
  c.rect(mouth.x, mouth.y + mouth.h - 1, mouth.w, 1, INK);
  c.box(x - 2, y + height - 4, width + 4, 5, dark, INK);
  if (hot) c.glow(mouth.x + mouth.w / 2, mouth.y + mouth.h - 4, 46, '#ff9a4a', 0.42);
}

const SHELF = { x: 101, y: 6, width: 58, slots: 5, boards: 5 };

function drawShelf(c, level, fill) {
  const gap = 9;
  // The wall has room for five boards. After that each level turns one of them into a pastry case.
  const boards = Math.min(level, SHELF.boards);
  const cases = level - boards;
  const total = boards * SHELF.slots;
  // A shelf with anything on it never looks empty, and only a full one looks full.
  const count = fill >= 1 ? total : Math.min(total - 1, Math.ceil(fill * total));
  const height = boards * gap + 3;
  c.box(SHELF.x, SHELF.y, SHELF.width, height, '#3b2333', INK);
  for (let row = 0; row < boards; row += 1) {
    const board = SHELF.y + (row + 1) * gap;
    const fancy = row < cases;
    if (fancy) c.rect(SHELF.x + 1, board - 8, SHELF.width - 2, 8, '#6a3f63');
    c.rect(SHELF.x + 1, board, SHELF.width - 2, 1, fancy ? '#ffd84d' : WOOD.edge);
    c.rect(SHELF.x + 1, board + 1, SHELF.width - 2, 1, fancy ? '#a87420' : WOOD.dark);
    // The baker stands in front of the lower boards, so only the second one has its keepsake on the right.
    const left = row !== 1;
    c.sprite(SHELF.x + (left ? 4 : SHELF.width - 10), board - 5, KEEPSAKES[row], { palette: KEEPSAKE_COLORS });
    for (let slot = 0; slot < SHELF.slots; slot += 1) {
      // The top board fills first: the till hides the lowest one, and a first loaf nobody sees looks like none.
      if (row * SHELF.slots + slot >= count) continue;
      const x = SHELF.x + (left ? 12 : 4) + slot * 8 + Math.floor(slot / 2);
      if (fancy) c.sprite(x, board - 5, PASTRIES[(row + slot) % PASTRIES.length], { palette: PASTRY_COLORS });
      else c.sprite(x, board - 5, LOAVES[(row + slot * 3) % LOAVES.length].rows);
    }
  }
  c.rect(SHELF.x + 1, SHELF.y + 1, 2, height - 2, WOOD.mid);
  c.rect(SHELF.x + SHELF.width - 3, SHELF.y + 1, 2, height - 2, WOOD.mid);
  c.box(SHELF.x - 1, SHELF.y - 1, SHELF.width + 2, 3, cases ? '#ffd84d' : WOOD.edge, INK);
}

/** Past the fifth radio it is a jukebox, with one more light for each level. */
function drawJukebox(c, level, x, bottom) {
  const lights = level - 5;
  const width = 22;
  const height = 21 + lights;
  const y = bottom - height;
  c.box(x + 2, y, width - 4, 4, '#ffd84d', INK);
  c.box(x, y + 2, width, height - 2, '#a83a5c', INK);
  c.rect(x + 1, y + 3, 1, height - 4, '#e0708c');
  c.box(x + 4, y + 4, width - 8, 7, '#ffe9a8', INK);
  c.rect(x + 7, y + 6, 8, 3, '#2a2440');
  c.rect(x + 10, y + 7, 2, 1, '#e0483f');
  for (let light = 0; light < lights; light += 1) {
    const color = ['#7be0a5', '#8fd0ff', '#ffd84d', '#f59ac0', '#c3a0ff'][light];
    c.rect(x + 4 + light * 3, y + 12, 2, 2, color);
  }
  for (let row = y + 16; row < bottom - 2; row += 2) c.rect(x + 4, row, width - 8, 1, '#5a1f38');
  for (let note = 0; note < 3; note += 1) {
    c.sprite(x - 1 + note * 9, y - 9 - ((note * 5) % 7), NOTE, { palette: { N: ['#ffd84d', '#a29ce5', '#8fd0ff'][note] } });
  }
  c.glow(x + width / 2, y + 8, 18, '#ff9ac0', 0.25);
}

function drawRadio(c, level, x, bottom) {
  if (level > 5) {
    drawJukebox(c, level, x + 1, bottom);
    return;
  }
  const width = 12 + level * 2;
  const height = 8 + level;
  const y = bottom - height;
  const body = ['#8a5a44', '#4f8a8b', '#c2603f', '#5d4a86', '#d9a441'][level - 1] || '#8a5a44';
  c.rect(x + width - 3, y - 4 - level, 1, 5 + level, '#c9c2d6');
  c.dot(x + width - 3, y - 5 - level, '#ff6a6a');
  c.box(x, y, width, height, body, INK);
  c.rect(x + 1, y + 1, width - 2, 1, mix(body, '#ffffff', 0.35));
  const speaker = (left) => {
    c.rect(left, y + 3, 5, height - 5, INK);
    c.rect(left + 1, y + 4, 3, height - 7, '#8b84a0');
    c.rect(left + 2, y + 4 + Math.floor((height - 7) / 2), 1, 1, INK);
  };
  speaker(x + 2);
  if (level >= 3) speaker(x + width - 7);
  c.rect(x + 8, y + 3, Math.max(2, width - (level >= 3 ? 16 : 10)), 2, '#ffe9a8');
  for (let note = 0; note < Math.min(3, level - 1); note += 1) {
    c.sprite(x + 2 + note * 8, y - 10 - ((note * 5) % 7), NOTE, { palette: { N: ['#ffd84d', '#a29ce5', '#8fd0ff'][note] } });
  }
}

function drawCounter(c, { levels, bread, full }) {
  const top = ROOM.floor - 8;
  const left = 100;
  // The baker stands behind the counter, twice the size of the bread on the shelves.
  const baker = { x: 143, y: top - 21 };
  c.sprite(baker.x, baker.y, breadRows(bread), { scale: 2 });
  c.sprite(baker.x, baker.y - 11, HAT, { scale: 2, palette: { W: '#fffaf0', S: '#d8cfe0' } });
  c.box(left, top, ROOM.width - left - 4, 4, '#e2ab74', INK);
  c.rect(left + 1, top + 1, ROOM.width - left - 6, 1, '#f5cf9d');
  c.box(left + 2, top + 3, ROOM.width - left - 8, 21, WOOD.mid, INK);
  for (let x = left + 5; x < ROOM.width - 12; x += 15) {
    c.box(x, top + 7, 12, 13, WOOD.light, WOOD.dark);
    c.rect(x + 1, top + 8, 10, 1, WOOD.edge);
  }
  c.rect(left + 2, top + 24, ROOM.width - left - 8, 1, '#3d2416');
  drawRadio(c, levels.radio, 172, top + 1);
  // The till.
  c.box(108, top - 9, 15, 10, '#6c66b8', INK);
  c.rect(109, top - 8, 13, 1, '#a29ce5');
  c.box(111, top - 13, 9, 5, '#2a2440', INK);
  c.rect(113, top - 11, 5, 1, full ? '#ffd84d' : '#7be0a5');
  for (const [x, y] of [[110, 5], [113, 5], [116, 5], [119, 5], [110, 3], [113, 3], [116, 3]]) c.rect(x, top - y, 2, 1, '#f4f2f8');
  if (full) c.sprite(70, ROOM.floor + 8, CAT, { palette: { K: '#3b3550', k: '#5a5274', Y: '#7be0a5', P: '#f2928a' } });
}

function buildScene({ levels, fill, full }, bread, now) {
  const c = createCanvas(ROOM.width, ROOM.height);
  drawWalls(c, now);
  drawShelf(c, levels.shelf, fill);
  drawOven(c, levels.oven, !full);
  drawCounter(c, { levels, bread, full });
  // Two lamps over the counter.
  for (const x of [177, 189]) {
    c.rect(x, 0, 1, 9, INK);
    c.box(x - 4, 9, 9, 4, '#e0574f', INK);
    c.rect(x - 1, 13, 3, 1, '#fff2a8');
    c.glow(x, 14, 22, '#ffd98a', 0.22);
  }
  return c.svg({ size: CELL });
}

// ---- The board underneath -----------------------------------------------------------------

const EFFECT = {
  oven: (value) => `${value} an hour`,
  shelf: (value) => `${value} hours of room`,
  radio: (value) => `+${Math.round(value * 100)}% with music`,
};
const NAMES = { oven: 'Oven', shelf: 'Shelf', radio: 'Radio' };
const BOARD = { y: ROOM.height * CELL, x: 24, gap: 16 };

/** A panel with stepped corners, the way a pixel would round them. */
function panel(x, y, w, h, fill, stroke) {
  const shape = (inset) => `M${x + 6 + inset} ${y + inset}H${x + w - 6 - inset}V${y + 6 + inset}H${x + w - inset}V${y + h - 6 - inset}H${x + w - 6 - inset}V${y + h - inset}H${x + 6 + inset}V${y + h - 6 - inset}H${x + inset}V${y + 6 + inset}H${x + 6 + inset}Z`;
  return `<path d="${shape(0)}" fill="${stroke}"/><path d="${shape(4)}" fill="${fill}"/>`;
}

function upgradeCard(kind, level, next, x, y, width) {
  const max = UPGRADES[kind].length;
  const pip = Math.min(18, (width - 40) / max - 4);
  const pips = UPGRADES[kind].map((_, index) => `<rect x="${x + 20 + index * (pip + 4)}" y="${y + 47}" width="${pip}" height="8" fill="${index < level ? '#f3bd6b' : '#4a3a52'}"/>`).join('');
  return `${panel(x, y, width, 164, '#2b1f33', '#4d3a58')}
    <text x="${x + 20}" y="${y + 36}" class="name">${NAMES[kind]}</text>
    <text x="${x + width - 20}" y="${y + 36}" text-anchor="end" class="detail">level ${level}</text>
    ${pips}
    <text x="${x + 20}" y="${y + 82}" class="now">${escapeXml(EFFECT[kind](UPGRADES[kind][level - 1].value))}</text>
    <text x="${x + 20}" y="${y + 112}" class="detail">${next ? escapeXml(`Then ${EFFECT[kind](next.value)}`) : 'As good as it gets'}</text>
    <text x="${x + 20}" y="${y + 144}" class="price" fill="${!next || next.affordable ? '#7be0a5' : '#a99bb5'}">${next ? `${number(next.price)} BREAD` : 'MAX'}</text>`;
}

/**
 * @param {{ view: any, username: string, bread?: string, now?: number }} input
 */
function buildBakerySvg({ view, username, bread = 'toast', now = Date.now() }) {
  const { levels, full, fill, ready, capacity, next } = view;
  const status = full ? 'Full. The oven is resting.' : `Full in ${duration(view.fullAt - now)}`;
  const y = BOARD.y + 20;
  const bar = 30;
  const lit = fill > 0 ? Math.max(1, Math.floor(fill * bar)) : 0;
  const blocks = Array.from({ length: bar }, (_, index) => `<rect x="${BOARD.x + 20 + index * 11}" y="${y + 95}" width="9" height="16" fill="${index < lit ? (full ? '#ffd84d' : '#f3bd6b') : '#4a3a52'}"/>`).join('');
  const width = 244;
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <style>
        text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
        .sign { font-size: 22px; font-weight: 800; fill: #ffe9b8; }
        .big { font-size: 46px; font-weight: 850; fill: #fff8e8; }
        .name { font-size: 22px; font-weight: 800; fill: #fff8e8; }
        .now { font-size: 18px; font-weight: 700; fill: #f3d9a8; }
        .detail { font-size: 16px; font-weight: 500; fill: #b9abc4; }
        .price { font-size: 19px; font-weight: 800; }
      </style>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#1c1220"/>
    ${buildScene(view, bread, now)}
    <rect y="${BOARD.y}" width="${WIDTH}" height="6" fill="#1c1220"/>
    ${panel(BOARD.x, y, 372, 164, '#3a2638', full ? '#ffd84d' : '#7d5a4a')}
    <text x="${BOARD.x + 20}" y="${y + 33}" class="sign">${escapeXml(truncate(username, 16))}</text>
    <text x="${BOARD.x + 352}" y="${y + 33}" text-anchor="end" class="detail">${number(view.balance)} in hand</text>
    <text x="${BOARD.x + 20}" y="${y + 81}" class="big">${number(ready)}<tspan class="detail" dx="10">of ${number(capacity)} BREAD ready</tspan></text>
    ${blocks}
    <text x="${BOARD.x + 20}" y="${y + 144}" class="name">${escapeXml(status)}</text>
    ${['oven', 'shelf', 'radio'].map((kind, i) => upgradeCard(kind, levels[kind], next[kind], BOARD.x + 372 + BOARD.gap + i * (width + BOARD.gap), y, width)).join('')}
  </svg>`;
}

async function renderBakeryImage(input) {
  return sharp(Buffer.from(buildBakerySvg(input))).png({ compressionLevel: 9, palette: true }).toBuffer();
}

module.exports = { buildBakerySvg, renderBakeryImage, duration };
