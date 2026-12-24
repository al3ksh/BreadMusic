// @ts-check
// The /ping card: a letter on its way to Discord and back, carried by whatever the latency deserves.
const { toPng } = require('./toPng');
const { createCanvas, breadRows, mix } = require('./pixelArt');

const CELL = 6;
const ROOM = { width: 200, height: 76, floor: 62 };
const WIDTH = ROOM.width * CELL;
const HEIGHT = ROOM.height * CELL;
const INK = '#1c1220';

// `under` is in milliseconds, there and back.
const TIERS = [
  { id: 'rocket', under: 120, color: '#7be0a5', lines: ['Arrived before you asked.', 'That was barely legal.', 'The letter is still smoking.'] },
  { id: 'board', under: 220, color: '#8fd0ff', lines: ['Smooth. Nothing to see here.', 'Delivered, with a kickflip.', 'Quick enough to look casual.'] },
  { id: 'walk', under: 400, color: '#ffd84d', lines: ['On foot, but it got there.', 'Stopped once to pet a dog.', 'A nice day for a walk, apparently.'] },
  { id: 'snail', under: 900, color: '#ff9445', lines: ['The snail is doing its best.', 'There was a queue. It was one snail.', 'Express delivery was not available.'] },
  { id: 'fossil', under: Infinity, color: '#ff6a6a', lines: ['The courier has passed away.', 'Sent as bread, arrived as a fossil.', 'Somebody unplug it and plug it back in.'] },
];
const tierOf = (ms) => TIERS.find(({ under }) => ms < under) || TIERS[TIERS.length - 1];

/** What a line of text may take of the panel, with its margins left alone in the widest font. */
const LINE_ROOM = 404;

const LETTER = ['KKKKKKKKK', 'KSWWWWWSK', 'KWSWWWSWK', 'KWWSRSWWK', 'KWWWWWWWK', 'KKKKKKKKK'];
const LETTER_COLORS = { K: INK, W: '#fffaf0', S: '#a99bb5', R: '#e0483f' };

const SKIES = {
  rocket: ['#141637', '#3d2f73'],
  board: ['#5fb4e6', '#cdeffa'],
  walk: ['#7cc7d8', '#f6ecc0'],
  snail: ['#8b4a86', '#ffb26b'],
  fossil: ['#12121d', '#39394f'],
};

function drawSky(c, id) {
  const [top, low] = SKIES[id];
  for (let y = 0; y < ROOM.height; y += 1) c.rect(0, y, ROOM.width, 1, mix(top, low, Math.floor(y / 6) / Math.floor(ROOM.height / 6)));
}

const cloud = (c, x, y, w, color) => {
  c.rect(x, y + 3, w, 3, color);
  c.rect(x + 3, y + 1, Math.floor(w * 0.5), 3, color);
  c.rect(x + Math.floor(w * 0.45), y, Math.floor(w * 0.3), 4, color);
};

function stars(c, color = '#ffffff') {
  for (let i = 0; i < 46; i += 1) c.dot((i * 47 + 13) % ROOM.width, (i * 29 + 5) % (ROOM.floor - 6), i % 4 ? mix(color, '#3d2f73', 0.45) : color);
}

function ground(c, top, edge, fill, tuft) {
  c.rect(0, top, ROOM.width, ROOM.height - top, fill);
  c.rect(0, top, ROOM.width, 2, edge);
  for (let x = 3; x < ROOM.width; x += 11) c.rect(x, top + 4 + ((x * 7) % 8), 3, 1, tuft);
}

const speedLines = (c, x, y, h, color) => {
  for (let i = 0; i < h / 5; i += 1) c.rect(x - 14 - ((i * 13) % 17), y + i * 5, 10 + ((i * 7) % 12), 1, color);
};

const SCENES = {
  rocket(c, rows) {
    stars(c);
    // The planet it left a moment ago.
    for (let y = -14; y <= 14; y += 1) for (let x = -14; x <= 14; x += 1) if (Math.hypot(x, y) < 13.5) c.dot(104 + x, 70 + y, x + y > 8 ? '#2f7a63' : Math.sin(x / 3) + Math.cos(y / 2.5 + x / 6) > 0.35 ? '#5fc49a' : '#8fd0ff');
    const x = 116;
    const y = 41;
    /** @type {[number, number, string][]} */
    const flames = [[30, 8, '#e0482c'], [21, 6, '#ff9445'], [12, 4, '#ffe07a']];
    for (const [length, height, color] of flames) {
      for (let row = 0; row < height; row += 1) {
        const reach = length - Math.abs(row - (height - 1) / 2) * 5;
        c.rect(Math.round(x - reach), y + 7 - height / 2 + row, Math.round(reach), 1, color);
      }
    }
    c.glow(x - 8, y + 7, 28, '#ff9a4a', 0.4);
    speedLines(c, x + 8, 6, 30, '#6f64b0');
    c.box(x - 3, y - 4, 8, 22, '#e0483f', INK);
    c.box(x, y, 50, 14, '#f4f2f8', INK);
    c.rect(x + 1, y + 10, 48, 3, '#c9c2d6');
    c.rect(x + 14, y + 1, 4, 12, '#e0483f');
    for (let i = 0; i < 7; i += 1) {
      c.rect(x + 49 + i, y + i, 1, 14 - i * 2, INK);
      c.rect(x + 49 + i, y + i + 1, 1, 12 - i * 2, '#e0483f');
    }
    c.rect(x + 48, y + 1, 1, 12, INK);
    c.box(x + 37, y + 3, 7, 7, '#8fd0ff', INK);
    c.sprite(x + 14, y - 25, rows, { scale: 2 });
    c.sprite(x + 38, y - 15, LETTER, { palette: LETTER_COLORS });
  },
  board(c, rows) {
    cloud(c, 96, 8, 26, '#ffffff');
    cloud(c, 168, 15, 22, '#eefaff');
    for (const [x, w, h] of [[84, 14, 20], [100, 10, 28], [112, 16, 16], [158, 12, 26], [172, 18, 19], [190, 10, 30]]) {
      c.rect(x, ROOM.floor - h, w, h, '#8fc3dc');
      for (let wy = ROOM.floor - h + 3; wy < ROOM.floor - 3; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) c.rect(wx, wy, 2, 2, '#c4e6f2');
    }
    ground(c, ROOM.floor, '#8d93a8', '#6c7288', '#d9dce6');
    speedLines(c, 120, 26, 36, '#ffffff');
    c.sprite(126, 18, rows, { scale: 3 });
    c.box(119, 57, 50, 4, '#e0483f', INK);
    c.rect(116, 55, 5, 3, INK);
    c.rect(167, 55, 5, 3, INK);
    for (const x of [126, 155]) {
      c.box(x, 60, 7, 6, '#ffd84d', INK);
      c.rect(x + 3, 62, 1, 2, INK);
    }
    c.sprite(164, 34, LETTER, { palette: LETTER_COLORS });
  },
  walk(c, rows) {
    cloud(c, 104, 7, 24, '#ffffff');
    c.rect(180, 7, 10, 10, '#fff2a8');
    for (const [x, size] of [[90, 12], [176, 15]]) {
      c.rect(x + size / 2 - 1, ROOM.floor - 14, 4, 14, '#7a4a2c');
      for (const [dx, dy, w, h] of [[-4, -30, size + 8, 13], [0, -35, size, 22]]) c.rect(x + dx, ROOM.floor + dy, w, h, '#5fae6a');
      c.rect(x + 2, ROOM.floor - 33, 4, 3, '#8fd18a');
    }
    ground(c, ROOM.floor - 2, '#7cc46a', '#5a9c55', '#8fd18a');
    c.rect(0, ROOM.floor + 3, ROOM.width, 7, '#d9b98a');
    c.rect(0, ROOM.floor + 3, ROOM.width, 1, '#efd9b0');
    c.sprite(124, 27, rows, { scale: 3 });
    c.sprite(161, 43, LETTER, { palette: LETTER_COLORS });
  },
  snail(c, rows) {
    for (let y = -10; y <= 10; y += 1) for (let x = -10; x <= 10; x += 1) if (Math.hypot(x, y) < 10) c.dot(104 + x, 44 + y, '#ffe08a');
    for (let x = 0; x < ROOM.width; x += 1) c.rect(x, Math.round(ROOM.floor - 9 - Math.sin(x / 17) * 5), 1, 22, '#6b3f6e');
    ground(c, ROOM.floor, '#7a8a4c', '#5b6a3c', '#93a55c');
    // Everything it has covered so far today.
    c.rect(94, ROOM.floor + 1, 34, 2, '#d8e6b0');
    c.box(118, 56, 58, 8, '#c9b27c', INK);
    c.box(164, 41, 11, 21, '#c9b27c', INK);
    c.rect(165, 56, 9, 6, '#c9b27c');
    for (const x of [165, 172]) {
      c.rect(x, 34, 2, 8, '#c9b27c');
      c.box(x - 1, 31, 4, 4, '#ffffff', INK);
    }
    c.rect(169, 51, 4, 1, INK);
    for (let y = -15; y <= 15; y += 1) for (let x = -17; x <= 17; x += 1) {
      const far = Math.hypot(x / 17, y / 15);
      if (far > 1) continue;
      const turn = (far * 3 + Math.atan2(y, x) / (2 * Math.PI) + 3) % 1;
      c.dot(140 + x, 47 + y, far > 0.92 ? INK : turn < 0.24 ? '#7a3a2c' : '#c96a4a');
    }
    c.sprite(129, 9, rows, { scale: 2 });
    c.sprite(151, 21, LETTER, { palette: LETTER_COLORS });
  },
  fossil(c, rows) {
    stars(c, '#9a9ab8');
    c.rect(98, 9, 12, 12, '#e8e4cf');
    c.rect(101, 12, 3, 3, '#c9c4aa');
    ground(c, ROOM.floor, '#4a4a56', '#33333d', '#5c5c6a');
    const dust = (color) => mix(color, '#8b8f86', 0.68);
    c.box(168, 34, 22, 29, '#7d8190', INK);
    c.rect(170, 33, 18, 2, '#7d8190');
    c.rect(171, 32, 16, 1, INK);
    c.rect(169, 35, 20, 1, '#a3a8b8');
    for (const [y, w] of [[41, 12], [45, 8], [49, 12]]) c.rect(173, y, w, 1, '#4d505e');
    c.sprite(120, 25, rows, { scale: 3, tint: dust });
    // Cobwebs in the corner between the crust and the headstone, and one more on the crust.
    const thread = (x, y, w, sag) => {
      for (let i = 0; i <= w; i += 1) c.dot(x + i, y + Math.round(4 * sag * (i / w) * (1 - i / w)), '#c9ccd6');
    };
    for (const [y, sag] of [[35, 2], [38, 4], [42, 6]]) thread(155, y, 13, sag);
    c.rect(161, 37, 1, 11, '#c9ccd6');
    for (let i = 0; i < 9; i += 1) for (const [dx, dy] of [[i, 0], [0, i], [i, i]]) if (dx + dy < 11) c.dot(127 + dx, 29 + dy, '#c9ccd6');
    for (const reach of [4, 7]) for (let i = 0; i <= reach; i += 1) c.dot(127 + i, 29 + reach - i, '#c9ccd6');
    c.sprite(108, 58, LETTER, { palette: LETTER_COLORS, tint: (color) => mix(color, '#8b8f86', 0.5) });
    for (const [x, h] of [[116, 5], [164, 6], [193, 4]]) for (let i = 0; i < h; i += 1) c.rect(x + (i % 2), ROOM.floor - i, 1, 1, '#6c8a5c');
  },
};

const escapeXml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * @param {{ latency: number, there?: number, gateway?: number, bread?: string, line?: string }} input latency there and back, how much of it was the way there, and the gateway's own heartbeat, below zero until the first one
 */
function buildPingSvg({ latency, there = -1, gateway = -1, bread = 'toast', line }) {
  const tier = tierOf(latency);
  const c = createCanvas(ROOM.width, ROOM.height);
  drawSky(c, tier.id);
  SCENES[tier.id](c, breadRows(bread));
  const words = String(line ?? tier.lines[0]);
  const way = there >= 0 && there <= latency ? `${Math.round(there)} ms to get here, ${Math.round(latency) - Math.round(there)} ms to answer` : 'There and back, message to message';
  const step = TIERS.length - TIERS.indexOf(tier);
  const bars = TIERS.map((_, index) => `<rect x="${64 + index * 26}" y="${232 - index * 11}" width="18" height="${18 + index * 11}" fill="${index < step ? tier.color : '#4a3a52'}"/>`).join('');
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .big { font-size: 84px; font-weight: 850; }
      .line { font-size: 21px; font-weight: 700; fill: #fff8e8; }
      .detail { font-size: 17px; font-weight: 500; fill: #b9abc4; }
    </style>
    ${c.svg({ size: CELL })}
    <path d="M36 48H48V36H492V48H504V408H492V420H48V408H36Z" fill="${INK}"/>
    <path d="M42 54H54V42H486V54H498V402H486V414H54V402H42Z" fill="#2b1f33"/>
    <text x="64" y="138" class="big" fill="${tier.color}">${Math.round(latency)}<tspan font-size="34" dx="10">ms</tspan></text>
    ${bars}
    <text x="64" y="310" class="line" style="font-size: ${Math.min(21, Math.floor(LINE_ROOM / words.length / 0.0575) / 10)}px">${escapeXml(words)}</text>
    <text x="64" y="350" class="detail">${way}</text>
    <text x="64" y="378" class="detail">${gateway >= 0 ? `Heartbeat to Discord ${Math.round(gateway)} ms` : 'No heartbeat measured yet'}</text>
  </svg>`;
}

/** @param {Parameters<typeof buildPingSvg>[0]} input */
async function renderPingImage(input) {
  return toPng(buildPingSvg(input));
}

module.exports = { TIERS, tierOf, buildPingSvg, renderPingImage };
