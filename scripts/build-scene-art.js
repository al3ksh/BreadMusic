// Draws assets/scenes/*.png, the pictures on top of the arcade commands. They never change while the bot runs,
// so they are drawn here once and kept as files. Run from the repo root: node scripts/build-scene-art.js [name ...]
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { breadRows, createCanvas, mix } = require('../src/games/pixelArt');
const { textWidth, write } = require('../src/games/pixelText');
const { lift, wear } = require('../src/games/afterlifeArt');
const { rentScenes } = require('./scene-art/rent');

const CELL = 6;
const WIDTH = 200;
const HEIGHT = 84;
const STAGE = 62;
const INK = '#1c1220';
const GOLD = { light: '#ffdc7a', mid: '#e0aa3e', dark: '#a87420' };
const GOOSE = ['..WWW..........', '.WWKW..........', 'OOWWW..........', '..WWW..........', '...WW..........', '...WW.....WW...', '...WWWWWWWWWWW.', '...WWWWWWWWWWS.', '...WWWWSSSSSS..', '....WWWWWWSS...', '.....WWWSS.....', '......O..O.....', '.....OO.OO.....'];
const GOOSE_COLORS = { W: '#fffdf6', S: '#cfd0df', K: INK, O: '#ff9445' };
const RACCOON = ['.GG......GG.....', '.GDGGGGGGDG.....', '.GGGGGGGGGG.....', '.WKKKGGKKKW.....', '.KKWKGGKWKK.....', '..GKKWWKKG....DD', '..WWWKKWWW...GG.', '...GGGGGG...DD..', '..GGGGGGGG.GG...', '..GGLLLLGGGDD...', '..GGLLLLGGG.....', '..KK.KK.KK......'];
const RACCOON_COLORS = { G: '#8b8fa3', D: '#4a4c5e', K: '#262634', W: '#f4f2f8', L: '#c9cad6' };
const PIGEON = ['.GG....', 'YGG....', '.PGGGG.', '..GGGGG', '...O...'];
const PIGEON_COLORS = { G: '#7d8398', P: '#8f6fa8', Y: '#ffb84d', O: '#ff8a72' };
const COIN = ['.KKKK.', 'KYYyYK', 'KYyYYK', 'KyYYyK', '.KKKK.'];
const COIN_COLORS = { K: INK, Y: '#ffd84d', y: '#fff2a8' };
const flip = (rows) => rows.map((r) => [...r].reverse().join(''));
const coin = (c, x, y) => c.sprite(x, y, COIN, { palette: COIN_COLORS });
const stars = (c, h, list) => list.forEach(([x, y, b]) => { c.dot(x, y, '#fff3d6'); if (b) for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.dot(x + a, y + d, mix(c.at(x + a, y + d) || INK, '#fff3d6', 0.45)); });
function disc(c, cx, cy, r, color) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.hypot(x, y) <= r + 0.3) c.dot(cx + x, cy + y, typeof color === 'function' ? color(x, y) : color); }
/** A bread at scale 2 with an optional burglar mask. */
function bread(c, id, x, y, { scale = 2, mask = false, left = false, tint } = {}) {
  const rows = left ? flip(breadRows(id)) : breadRows(id);
  c.sprite(x, y, rows, { scale, tint });
  if (mask) {
    const s = scale;
    const eye = rows.findIndex((r) => /E/.test(r)) - 1;
    c.rect(x + 1 * s, y + eye * s, 10 * s, 2 * s, '#262634');
    for (const col of [3, 8]) { c.rect(x + col * s, y + eye * s, s, 2 * s, '#fff8e8'); c.rect(x + col * s + (left ? 0 : s - 1), y + eye * s + 1, 1, 2, INK); }
  }
}
const dim = (amount, to = '#1a1433') => (color) => mix(color, to, amount);
function plate(c, words, cx, y, { font = 'tall', back = '#3a1c3e', rim = GOLD.mid, color = '#ffe9b8', pad = 6 } = {}) {
  const w = textWidth(words, { font }) + pad * 2;
  const h = (font === 'tall' ? 7 : 5) + 6;
  const x = Math.round(cx - w / 2);
  c.box(x, y, w, h, back, INK);
  c.box(x + 1, y + 1, w - 2, h - 2, back, rim);
  write(c, words, cx, y + 3, { font, align: 'middle', color, shade: INK });
}
const skyline = (c, foot, color, lit, list) => list.forEach(([x, w, h]) => { c.rect(x, foot - h, w, h, color); for (let yy = foot - h + 2; yy < foot - 2; yy += 4) for (let xx = x + 2; xx < x + w - 2; xx += 4) if ((xx * 7 + yy * 13 + h) % 5 < 2) c.rect(xx, yy, 2, 2, lit); });

function curtain(c, from, to, tieAt) {
  for (let y = 0; y < STAGE + 2; y += 1) {
    // Gathered at the tie, loose above and below it.
    const pull = Math.round(9 * Math.exp(-(((y - tieAt) / 13) ** 2)));
    const left = from === 0 ? 0 : from + pull;
    const right = from === 0 ? to - pull : to;
    for (let x = left; x < right; x += 1) {
      const fold = (from === 0 ? x : WIDTH - 1 - x) % 6;
      c.dot(x, y, fold === 0 ? '#7a1f30' : fold < 3 ? '#b8324a' : fold === 3 ? '#d9485c' : '#9c2a3e');
    }
    c.dot(from === 0 ? right : left - 1, y, INK);
  }
  const middle = from === 0 ? 0 : from + 8;
  c.box(middle, tieAt - 1, to - from - 8, 4, GOLD.mid, INK);
}

function sign(c) {
  const words = 'The bread lottery';
  const width = textWidth(words) + 16;
  const left = Math.round(100 - width / 2);
  c.box(left, 3, width, 17, '#3a1c3e', INK);
  c.box(left + 1, 4, width - 2, 15, '#4d2450', GOLD.mid);
  // Bulbs all the way round, every other one lit.
  for (let x = left + 3; x < left + width - 2; x += 4) for (const y of [4, 18]) c.dot(x, y, ((x - left) >> 2) % 2 ? '#fff8e0' : GOLD.dark);
  for (let y = 7; y < 18; y += 4) for (const x of [left + 1, left + width - 2]) c.dot(x, y, '#fff8e0');
  write(c, words, 100, 8, { align: 'middle', color: '#ffe9b8', shade: '#1c1220' });
}

/** A glass ball full of numbered balls, one of which has already made up its mind. */
function machine(c, cx, cy, radius) {
  c.box(cx - 13, STAGE - 5, 27, 9, GOLD.mid, INK);
  c.rect(cx - 12, STAGE - 4, 25, 1, GOLD.light);
  c.rect(cx - 12, STAGE + 2, 25, 1, GOLD.dark);
  for (let y = -radius - 1; y <= radius + 1; y += 1) {
    for (let x = -radius - 1; x <= radius + 1; x += 1) {
      const far = Math.hypot(x, y);
      if (far > radius + 0.6) continue;
      if (far > radius - 0.7) c.dot(cx + x, cy + y, INK);
      else c.dot(cx + x, cy + y, mix('#2a2a5a', '#7fb4e8', Math.max(0, (radius - y - x) / (radius * 4))));
    }
  }
  const colors = ['#ff7a7a', '#ffd84d', '#7be0a5', '#8fd0ff', '#f0709c', '#a29ce5', '#ff9445'];
  const balls = [[-10, 9], [-5, 11], [0, 12], [5, 11], [10, 9], [-12, 4], [-7, 6], [-2, 7], [3, 7], [8, 5], [12, 3], [-4, 2], [5, 1], [-9, -4], [1, -7], [9, -6], [-3, -11]];
  balls.forEach(([x, y], index) => {
    const color = colors[index % colors.length];
    c.sprite(cx + x - 2, cy + y - 2, ['.###.', '#w###', '#####', '####d', '.##d.'], { palette: { '#': color, w: '#ffffff', d: mix(color, INK, 0.35) } });
  });
  // The shine on the glass, the crank, and the slide the winner comes down.
  for (const [x, y] of [[-10, -9], [-11, -8], [-12, -7], [-12, -6], [-13, -5], [-8, -11], [-7, -12]]) c.dot(cx + x, cy + y, '#dff0ff');
  c.rect(cx + radius, cy - 1, 6, 2, GOLD.dark);
  c.rect(cx + radius + 5, cy - 7, 2, 8, GOLD.mid);
  c.box(cx + radius + 3, cy - 11, 6, 5, '#e0483f', INK);
}

function ticket(c, x, y, color, dark) {
  c.box(x, y, 13, 7, color, INK);
  for (const dy of [2, 4]) c.dot(x, y + dy, color);
  c.rect(x + 3, y + 2, 1, 3, dark);
  c.rect(x + 5, y + 2, 5, 1, dark);
  c.rect(x + 5, y + 4, 3, 1, dark);
}

/** @type {Record<string, (c: any) => void>} */
const scenes = {
  // Three breads in masks, a fourth on a rope, one museum, and a van that says it only sells jam.
  heist(c) {
    c.fade(0, 0, WIDTH, 66, ['#0f1030', '#1f1c4e', '#4a2f6b']);
    stars(c, 60, [[8, 8], [22, 20, 1], [33, 6], [52, 14], [60, 5], [141, 6], [152, 16, 1], [170, 34], [186, 10], [194, 26], [12, 34], [40, 30]]);
    disc(c, 176, 16, 9, (x, y) => (x + y > 5 ? '#d8cda8' : '#fff3c9'));
    c.rect(172, 13, 2, 2, '#e4d9b4');
    c.rect(178, 18, 3, 2, '#d0c39a');
    skyline(c, 64, '#1b1840', '#8a6a4a', [[0, 14, 22], [14, 11, 32], [25, 12, 18], [160, 13, 26], [173, 12, 38 - 14], [185, 15, 30]]);
    c.rect(0, 64, WIDTH, 20, '#3a3654');
    c.rect(0, 64, WIDTH, 1, INK);
    c.rect(0, 65, WIDTH, 3, '#5c5678');
    c.rect(0, 68, WIDTH, 1, INK);
    for (let x = 6; x < WIDTH; x += 26) c.rect(x, 77, 12, 2, '#d8c98a');
    // The museum.
    const S = '#cfc3dc', D = '#9d8fb4', L = '#ece4f4';
    for (let y = 0; y < 15; y++) { const half = Math.round(4 + y * 3.4); c.rect(100 - half, 9 + y, half * 2, 1, INK); if (half > 3) c.rect(101 - half, 9 + y, half * 2 - 2, 1, y < 2 ? L : S); }
    c.box(45, 23, 110, 6, L, INK);
    c.rect(46, 26, 108, 2, S);
    c.box(49, 28, 102, 33, '#4a4070', INK);
    for (const x of [51, 67, 83, 110, 126, 142]) { c.box(x, 28, 8, 33, S, INK); c.rect(x + 1, 29, 2, 31, L); c.rect(x + 5, 29, 2, 31, D); c.box(x - 1, 28, 10, 4, L, INK); c.box(x - 1, 57, 10, 4, L, INK); }
    c.box(42, 60, 116, 5, S, INK);
    c.rect(43, 61, 114, 1, L);
    write(c, 'Museum', 100, 15, { font: 'small', align: 'middle', color: '#4a3a5e' });
    // The door, open by a hair, with something golden behind it.
    c.box(93, 36, 15, 25, '#2a1f3e', INK);
    c.rect(94, 37, 6, 23, '#7a4a2c');
    c.rect(95, 38, 4, 21, '#935c38');
    c.rect(101, 37, 6, 23, '#ffd98a');
    c.rect(103, 47, 3, 4, '#ffb84f');
    c.dot(98, 49, GOLD.light);
    c.glow(104, 52, 24, '#ffd98a', 0.4);
    // A window with a rope, and a bread who read about this.
    for (const y of [36]) for (const x of [61, 77, 119, 135]) { c.box(x, y, 6, 13, '#20183c', INK); }
    for (let y = 9; y < 41; y++) c.dot(64 + (y % 2), y, '#e4c890');
    c.sprite(58, 39, breadRows('bagel'));
    c.rect(59, 44, 10, 2, '#262634');
    c.rect(61, 44, 2, 2, '#fff8e8');
    c.rect(66, 44, 2, 2, '#fff8e8');
    // The torch of a guard who is about to look the wrong way.
    c.sprite(136, 48, breadRows('rye'));
    c.box(137, 45, 10, 4, '#3a5aa8', INK);
    c.rect(136, 48, 12, 1, INK);
    c.dot(142, 46, GOLD.light);
    for (let x = 0; x < 40; x++) for (let y = -Math.round(x / 5); y <= Math.round(x / 5); y++) if ((x + y) % 2 === 0) c.dot(150 + x, 55 + y, mix(c.at(150 + x, 55 + y) || INK, '#fff2b0', 0.4 - x / 130));
    c.box(147, 54, 4, 3, '#c9cad6', INK);
    // The van.
    c.box(4, 47, 39, 25, '#e9e2f2', INK);
    c.rect(5, 48, 37, 2, '#ffffff');
    c.rect(5, 64, 37, 6, '#b9aecb');
    c.box(35, 51, 8, 9, '#8fd0ff', INK);
    c.rect(36, 52, 3, 2, '#dff0ff');
    c.rect(5, 62, 37, 1, '#7be0a5');
    write(c, 'Only', 20, 50, { font: 'small', align: 'middle', color: '#3f7a5a' });
    write(c, 'Jam', 20, 56, { font: 'small', align: 'middle', color: '#3f7a5a' });
    for (const x of [13, 34]) { disc(c, x, 72, 4, INK); disc(c, x, 72, 2, '#8d86a0'); }
    // The crew, on tiptoe.
    [['croissant', 50, 0], ['pretzel', 80, 1], ['cinnamon', 108, 0]].forEach(([id, x, up]) => { bread(c, id, x, 58 - up, { mask: true }); });
    c.box(126, 70, 11, 10, '#b89a64', INK);
    c.rect(128, 68, 6, 3, '#8a7040');
    write(c, '?', 131, 73, { font: 'small', align: 'middle', color: INK });
    c.sprite(166, 59, GOOSE, { palette: GOOSE_COLORS });
  },
  // Somebody counting money out loud, somebody else in very soft shoes.
  rob(c) {
    c.fade(0, 0, WIDTH, 60, ['#2a1c50', '#6a3a78', '#d9707a', '#ffb27a']);
    disc(c, 156, 45, 13, (x, y) => (y < -3 ? '#ffe9a8' : '#ffd07a'));
    skyline(c, 60, '#4a2a5c', '#ffcf8a', [[0, 16, 30], [16, 12, 22], [120, 14, 24], [134, 11, 15], [168, 15, 20], [183, 17, 33]]);
    // Two shopfronts.
    c.box(24, 14, 52, 48, '#8a4a5e', INK);
    for (let y = 17; y < 60; y += 5) for (let x = 25 + ((y % 2) * 4); x < 74; x += 9) c.rect(x, y, 5, 1, '#743c50');
    c.box(29, 31, 28, 22, '#ffe2a0', INK);
    c.rect(42, 32, 1, 20, INK);
    c.box(61, 33, 11, 28, '#5a3020', INK);
    c.dot(69, 47, GOLD.light);
    c.box(63, 35, 7, 9, '#ffe2a0', INK);
    for (let x = 27; x < 60; x += 1) for (let y = 25; y < 31; y++) c.dot(x, y, (x - 27) % 8 < 4 ? '#e0574f' : '#fff3d6');
    c.rect(26, 24, 34, 1, INK);
    c.rect(26, 31, 34, 1, INK);
    c.sprite(31, 43, ['.OOOO.', 'OBBBBO', 'OBbbBO', '.OOOO.']);
    c.sprite(45, 42, ['..OO..', '.OBBO.', 'OBbbBO', 'OOOOOO']);
    plate(c, 'Shoes', 50, 9, { font: 'small', pad: 4 });
    c.box(82, 20, 34, 42, '#5a6a9c', INK);
    for (const [x, y] of [[86, 26], [102, 26], [86, 41]]) { c.box(x, y, 10, 11, '#33406e', INK); c.rect(x + 1, y + 5, 8, 1, INK); } c.box(101, 41, 11, 21, '#3a2c50', INK);
    // The one witness.
    c.sprite(87, 28, breadRows('mouldy').slice(0, 9).map((r) => r.slice(2, 10)), {});
    c.rect(0, 60, WIDTH, 24, '#7d6a8c');
    c.rect(0, 60, WIDTH, 1, INK);
    for (let x = 0; x < WIDTH; x += 1) if ((x + 6) % 22 === 0) c.rect(x, 61, 1, 9, '#665577');
    c.rect(0, 70, WIDTH, 1, INK);
    c.rect(0, 71, WIDTH, 13, '#453a5c');
    // The lamp post with a sign that has never been true.
    c.rect(122, 12, 3, 50, INK);
    c.rect(123, 13, 1, 48, '#6b6286');
    c.box(116, 6, 15, 8, '#ffe9a8', INK);
    c.rect(114, 5, 19, 2, INK);
    c.glow(123, 14, 26, '#ffe2a0', 0.4);
    plate(c, 'Safe street', 144, 22, { font: 'small', back: '#2f7a5a', rim: '#f4f0e0', color: '#fffdf0', pad: 4 });
    // The victim, lost in thought and in cash.
    bread(c, 'croissant', 138, 50);
    c.box(157, 60, 13, 10, '#c94f7c', INK);
    c.rect(160, 57, 7, 4, INK);
    c.rect(161, 58, 5, 3, '#c94f7c');
    c.rect(158, 63, 11, 1, INK);
    c.rect(162, 62, 3, 3, GOLD.light);
    coin(c, 155, 53);
    coin(c, 165, 51);
    coin(c, 172, 65);
    coin(c, 128, 71);
    coin(c, 118, 73);
    // The thief.
    bread(c, 'toast', 78, 51, { mask: true });
    c.rect(101, 62, 7, 3, INK);
    c.rect(101, 63, 6, 1, '#f0c27a');
    for (const [x, y] of [[70, 74], [62, 76], [54, 74], [46, 76]]) { c.rect(x, y, 4, 1, '#6a5a80'); }
    // A bush that is also a policeman, on a break.
    for (const [x, y, r] of [[10, 62, 8], [20, 58, 9], [30, 64, 7]]) { disc(c, x, y, r + 1, INK); }
    for (const [x, y, r] of [[10, 62, 8], [20, 58, 9], [30, 64, 7]]) disc(c, x, y, r, (a, b) => ((a + b) % 5 === 0 ? '#5fae6a' : '#3f8a56'));
    c.rect(6, 62, 28, 10, '#3f8a56');
    c.rect(4, 71, 33, 1, INK);
    for (const [x, y] of [[10, 66], [18, 68], [25, 66], [31, 69]]) c.rect(x, y, 2, 1, '#5fae6a');
    c.rect(15, 57, 11, 5, INK);
    for (const x of [17, 22]) { c.rect(x, 58, 3, 3, '#fff8e8'); c.rect(x + 1, 59, 1, 2, INK); } c.box(14, 46, 13, 6, '#3a5aa8', INK);
    c.rect(12, 51, 17, 2, INK);
    c.rect(19, 48, 3, 2, GOLD.light);
    c.sprite(182, 65, flip(PIGEON), { palette: PIGEON_COLORS });
    c.sprite(38, 76, PIGEON, { palette: PIGEON_COLORS });
  },
  // The usual suspects. One of them is a goose.
  crime(c) {
    c.fade(0, 0, WIDTH, 66, ['#5e6a8c', '#7f8bab', '#a2adc6']);
    for (let i = 0; i < 6; i++) { const y = 12 + i * 9; c.rect(0, y, WIDTH, 1, i % 2 ? '#6f7b9b' : '#4a5474'); for (const x of [4, 186]) { c.rect(x - 1, y - 3, 13, 7, '#8792b2'); write(c, String(180 - i * 20), x + 5, y - 2, { font: 'small', align: 'middle', color: '#333c5a' }); } }
    c.rect(0, 66, WIDTH, 18, '#3a3f5c');
    c.rect(0, 66, WIDTH, 1, INK);
    c.rect(0, 67, WIDTH, 1, '#565d80');
    // Hard light from above, one lamp each.
    for (const cx of [38, 70, 101, 132, 163]) { c.box(cx - 6, 0, 13, 4, '#2a2d44', INK); c.rect(cx - 4, 3, 9, 1, '#fff6c9'); for (let y = 4; y < 66; y++) for (let x = -Math.round(4 + y * 0.18); x <= Math.round(4 + y * 0.18); x++) if ((x + y) % 2 === 0) c.dot(cx + x, y, mix(c.at(cx + x, y), '#fff6c9', 0.3 * (1 - y / 90))); }
    const board = (cx, name) => { const w = textWidth(name, { font: 'small' }) + 6; const x = Math.round(cx - w / 2); c.box(x, 61, w, 11, '#262634', INK); c.box(x + 1, 62, w - 2, 9, '#262634', '#f4f0e0'); write(c, name, cx, 64, { font: 'small', align: 'middle', color: '#fffdf0' }); };
    const guilty = [['toast', 38, 'Toast'], ['pretzel', 70, 'Knot me'], ['donut', 132, 'Hole'], ['rye', 163, 'Al']];
    guilty.forEach(([id, cx, name]) => { c.sprite(cx - 12, 44, breadRows(id).slice(0, 11), { scale: 2 }); board(cx, name); });
    c.sprite(86, 40, GOOSE, { palette: GOOSE_COLORS, scale: 2 });
    board(101, 'Honk');
    // Marks of the trade: an eyepatch, a plaster, a very fake moustache.
    c.rect(28, 52, 22, 1, INK);
    c.box(43, 52, 6, 5, INK, INK);
    c.rect(127, 57, 5, 2, INK);
    c.rect(133, 57, 5, 2, INK);
    c.dot(126, 56, INK);
    c.dot(138, 56, INK);
    c.rect(153, 47, 7, 3, '#f7d9b8');
    c.rect(155, 47, 1, 3, '#d9a878');
    c.rect(157, 47, 1, 3, '#d9a878');
    // The glass, and the witness behind it who saw everything and liked it.
    c.rect(0, 76, WIDTH, 8, '#1d1a30');
    c.rect(0, 76, WIDTH, 1, INK);
    bread(c, 'french', 6, 64, { scale: 2, tint: dim(0.62) });
    bread(c, 'king', 176, 64, { scale: 2, tint: dim(0.62) });
  },
  // Rush hour. Everything is on fire, but in the oven, where it belongs.
  work(c) {
    c.rect(0, 0, WIDTH, 62, '#f0dcb8');
    for (let y = 0; y < 62; y += 7) { c.rect(0, y, WIDTH, 1, '#d8bd92'); for (let x = (y % 2) * 6; x < WIDTH; x += 12) c.rect(x, y, 1, 7, '#d8bd92'); }
    c.rect(0, 0, WIDTH, 5, '#8a4e30');
    c.rect(0, 5, WIDTH, 1, INK);
    c.rect(0, 62, WIDTH, 22, '#a8583f');
    for (let y = 62; y < 84; y += 6) for (let x = ((y - 62) / 6 % 2) * 6; x < WIDTH; x += 12) c.rect(x, y, 6, 6, '#8d4534');
    c.rect(0, 62, WIDTH, 1, INK);
    // The oven.
    c.box(8, 14, 54, 49, '#9a5a44', INK);
    for (let y = 17; y < 61; y += 5) for (let x = 9 + (y % 2) * 5; x < 58; x += 11) c.rect(x, y, 6, 1, '#7d4433');
    c.box(24, 0, 22, 15, '#8a4e3a', INK);
    c.box(16, 31, 38, 24, INK, INK);
    c.fade(18, 33, 34, 21, ['#5a1c18', '#c9442c', '#ff9a3c', '#ffd84d']);
    for (const x of [20, 27, 34, 42, 47]) { c.sprite(x, 45, ['..Y..', '.YY..', '.YWY.', 'YWWYY', 'YWWWY', 'YWWWY', 'YWWWY', 'YWWWY'], { palette: { Y: '#ffc02e', W: '#fff2a8' } }); }
    c.rect(16, 44, 38, 1, '#3a2430');
    for (const x of [21, 32, 43]) c.sprite(x, 39, ['..OOOO..', '.OBbbBO.', 'OBBBBBBO', 'OBBBBBBO', '.OOOOOO.']);
    c.glow(35, 48, 34, '#ffb84f', 0.32);
    c.box(13, 27, 44, 5, '#5c5678', INK);
    write(c, 'Hot', 35, 20, { font: 'small', align: 'middle', color: '#ffe9b8', shade: INK });
    // A clock that has given up, and the employee of the month.
    disc(c, 79, 17, 8, INK);
    disc(c, 79, 17, 7, '#fff8e8');
    c.rect(79, 11, 1, 7, INK);
    c.rect(79, 17, 5, 1, '#e0483f');
    for (const [x, y] of [[79, 11], [79, 23], [73, 17], [85, 17]]) c.dot(x, y, INK);
    c.box(96, 9, 24, 20, '#c98a57', INK);
    c.box(98, 11, 20, 16, '#8fd0ff', INK);
    c.sprite(102, 12, breadRows('mouldy').slice(0, 11));
    c.box(98, 28, 20, 4, GOLD.mid, INK);
    // Shelves.
    for (const y of [22, 38]) { c.box(130, y, 64, 4, '#a86a40', INK); }
    ['bagel', 'pretzel', 'croissant', 'cinnamon'].forEach((id, i) => c.sprite(132 + i * 15, 11, breadRows(id).slice(0, 11)));
    ['donut', 'butter', 'rye', 'french'].forEach((id, i) => c.sprite(132 + i * 15, 27, breadRows(id).slice(0, 11)));
    // The counter.
    c.box(118, 56, 82, 28, '#8a4e30', INK);
    c.rect(119, 57, 81, 3, '#c98a57');
    c.rect(118, 60, 82, 1, INK);
    for (let x = 128; x < 200; x += 14) c.rect(x, 61, 1, 22, '#6f3c24');
    c.box(170, 43, 22, 14, '#4a7a9c', INK);
    c.box(173, 45, 11, 5, '#c4f5dd', INK);
    for (const x of [173, 177, 181, 185]) c.rect(x, 53, 2, 2, '#fff3d6');
    // Bills on a rail: seven orders, one baker.
    c.rect(120, 47, 44, 1, INK);
    [[122, 7], [131, 9], [140, 6], [150, 8]].forEach(([x, h]) => { c.box(x, 47, 8, h + 2, '#fffdf0', INK); for (let y = 50; y < 47 + h; y += 2) c.rect(x + 2, y, 4, 1, '#b0a4b8'); });
    // The baker, three trays, no hands.
    bread(c, 'toast', 78, 52);
    c.sprite(82, 44, ['..KKKKKKKKKKKK..', '.KWWWKWWWWKWWWK.', 'KWWWWWWWWWWWWWWK', 'KWWWWWWWWWWWWWSK', 'KWWWWWWWWWWWWSSK', '.KWWWWWWWWWWSSK.', '..KWWWWWWWWWSK..', '..KWWWWWWWWWSK..', '..KKKKKKKKKKKK..'].map((r) => r.padEnd(18, '.')), { palette: { K: INK, W: '#fffdf6', S: '#d9cfe2' } });
    c.box(100, 60, 22, 4, '#a9adc1', INK);
    for (const x of [102, 109, 115]) c.sprite(x, 55, ['.OOOO.', 'OBbBBO', 'OBBBBO', 'OOOOOO'].map((r) => r));
    for (const [x, y] of [[74, 50], [72, 54], [104, 50]]) { c.rect(x, y, 1, 2, '#8fd0ff'); }
    // Smoke, from a tray nobody mentions.
    c.box(58, 70, 20, 4, '#72768d', INK);
    c.rect(61, 67, 6, 3, '#2a1e28');
    c.rect(69, 67, 6, 3, '#2a1e28');
    for (const [x, y] of [[64, 63], [63, 60], [65, 57], [72, 62], [73, 58]]) c.rect(x, y, 2, 2, '#8d7f8c');
    c.sprite(6, 70, RACCOON.map((r) => r), { palette: RACCOON_COLORS });
  },
  // Two lifts, one queue, and the goose has seen your file.
  afterlife(c) {
    const FOOT = 74;
    c.fade(0, 0, WIDTH, FOOT, ['#4a4670', '#6a6690', '#8d88ac']);
    for (let x = 0; x < WIDTH; x += 16) c.rect(x, 0, 1, FOOT, '#5a5680');
    c.rect(0, FOOT, WIDTH, HEIGHT - FOOT, '#57527a');
    for (let y = FOOT; y < HEIGHT; y += 5) for (let x = ((y - FOOT) / 5 % 2) * 8; x < WIDTH; x += 16) c.rect(x, y, 8, 5, '#4b4669');
    c.rect(0, FOOT, WIDTH, 1, INK);
    lift(c, 3, 'up', true);
    lift(c, 169, 'down', true);
    c.glow(17, 48, 30, '#fff2b0', 0.4);
    c.glow(183, 52, 30, '#ff7a3c', 0.45);
    // Now serving. It has been serving for a while.
    c.box(66, 4, 68, 20, '#262634', INK);
    write(c, 'Now serving', 100, 7, { font: 'small', align: 'middle', color: '#8d86a0' });
    write(c, '4817203', 100, 14, { align: 'middle', color: '#ff8a72' });
    const pale = (color) => mix(color, '#cfe4ff', 0.16);
    for (const [id, worn, x] of [['rye', 'curls', 35], ['bagel', 'cap', 57], ['croissant', 'tophat', 119], ['donut', 'party', 142]]) {
      c.sprite(x, FOOT - 25, breadRows(id), { scale: 2, tint: pale });
      wear(c, worn, x, FOOT - 25, 2);
    }
    // The desk, three stamps and the management.
    c.sprite(93, 41, GOOSE, { palette: GOOSE_COLORS });
    c.box(78, 54, 44, 26, '#7a4a2c', INK);
    c.rect(79, 55, 42, 3, '#c98a57');
    c.rect(78, 58, 44, 1, INK);
    c.box(86, 63, 28, 11, '#fbf3dc', INK);
    write(c, 'Next', 100, 66, { font: 'small', align: 'middle', color: '#8f2430' });
    for (const [x, color] of [[80, '#4caf6a'], [110, '#e0483f'], [116, '#5a86e8']]) { c.rect(x + 1, 48, 2, 3, '#c98a57'); c.box(x, 50, 5, 5, color, INK); }
    // Somebody's file did not make it to the desk.
    for (const [x, y] of [[44, 78], [138, 79], [150, 77]]) { c.box(x, y, 8, 5, '#fbf3dc', INK); c.rect(x + 2, y + 2, 4, 1, '#b0a4b8'); }
  },
  // Cash only. Obviously.
  alley(c) {
    c.fade(0, 0, WIDTH, 64, ['#0d1026', '#1c2044', '#2c2c58']);
    c.rect(68, 0, 64, 62, '#141632');
    disc(c, 100, 14, 7, '#e8e4c8');
    disc(c, 103, 12, 6, '#141632');
    skyline(c, 62, '#1f2248', '#7a6a50', [[70, 12, 24], [82, 10, 34], [106, 11, 28], [118, 13, 20]]);
    const wall = (x0, x1, base, line) => { c.rect(x0, 0, x1 - x0, 64, base); for (let y = 0; y < 64; y += 5) { c.rect(x0, y, x1 - x0, 1, line); for (let x = x0 + ((y / 5) % 2) * 5; x < x1; x += 10) c.rect(x, y, 1, 5, line); } };
    wall(0, 68, '#4a3350', '#382640');
    wall(132, WIDTH, '#3c3a5c', '#2c2a48');
    c.rect(67, 0, 1, 64, INK);
    c.rect(132, 0, 1, 64, INK);
    c.rect(0, 63, WIDTH, 21, '#2a2840');
    c.rect(0, 63, WIDTH, 1, INK);
    for (const [x, y, w] of [[14, 74, 26], [120, 78, 34], [70, 70, 14]]) { c.rect(x, y, w, 2, '#3f4a78'); c.rect(x + 4, y, w - 14, 1, '#7a8ad0'); }
    // Neon: two letters out of order.
    c.box(8, 8, 50, 17, '#1d1030', INK);
    write(c, 'Op', 13, 13, { color: '#ff7fb0' });
    write(c, 'en', 25, 13, { color: '#5a2c4a' });
    write(c, 'ish', 39, 13, { color: '#7be0ff' });
    c.glow(20, 17, 22, '#ff7fb0', 0.25);
    c.glow(46, 17, 18, '#7be0ff', 0.25);
    // Lamp with a flicker.
    c.rect(178, 9, 22, 2, INK);
    c.box(170, 8, 12, 6, '#5c5678', INK);
    c.rect(172, 13, 8, 2, '#fff2b0');
    for (let y = 15; y < 80; y++) { const w = Math.round(4 + (y - 15) * 0.5); for (let x = -w; x <= w; x++) if ((x + y) % 2 === 0) c.dot(176 + x, y, mix(c.at(176 + x, y) || INK, '#ffe9a0', 0.3)); }
    // Washing line, for the coats.
    c.rect(68, 26, 64, 1, '#8d86a0');
    c.sprite(76, 27, ['RRRR.', 'RRRR.', 'RRRR.', '.RR..'], { palette: { R: '#e0574f' } });
    c.sprite(88, 27, ['.BBBB.', 'BBBBBB', 'BBBBBB', 'BB..BB', 'BB..BB'], { palette: { B: '#6c66b8' } });
    c.sprite(112, 27, ['YY', 'YY', 'YYY'], { palette: { Y: '#ffd84d' } });
    // Bins, and the door across them.
    for (const x of [92, 146]) { c.box(x, 58, 18, 19, '#59627e', INK); for (let i = 3; i < 16; i += 4) c.rect(x + i, 60, 1, 15, '#3f4660'); }
    c.box(82, 53, 92, 6, '#7a4a2c', INK);
    c.rect(83, 54, 90, 1, '#a86a40');
    c.dot(166, 56, GOLD.light);
    c.rect(98, 56, 26, 1, '#5a3420');
    c.rect(130, 56, 26, 1, '#5a3420');
    // The man in three coats. One of them is open.
    bread(c, 'rye', 134, 20);
    c.box(131, 18, 30, 4, '#3a2c50', INK);
    c.box(137, 11, 18, 8, '#3a2c50', INK);
    c.rect(138, 16, 16, 2, '#e0574f');
    c.box(128, 41, 36, 13, '#6b5a3a', INK);
    c.rect(130, 42, 3, 11, '#8a7650');
    c.rect(159, 42, 3, 11, '#8a7650');
    c.rect(136, 42, 20, 11, '#a8324a');
    c.rect(135, 42, 1, 11, INK);
    c.rect(156, 42, 1, 11, INK);
    for (const [x, y] of [[138, 44], [145, 44], [151, 44], [141, 49], [148, 49]]) { c.box(x, y, 5, 4, GOLD.light, INK); }
    // Today's goods.
    c.box(88, 45, 10, 9, '#262634', INK);
    c.rect(90, 47, 6, 2, '#7be0a5');
    c.sprite(103, 45, ['..KKKK..', '.KPPPPK.', 'KPpPPPPK', 'KPPPPPPK', 'KKKKKKKK', '...KK...', '..KKKK..', '.KKKKKK.'], { palette: { K: INK, P: '#a29ce5', p: '#ece9ff' } });
    c.sprite(115, 47, ['KKKKKKKK', 'KFFFFFFK', 'KKKKKKKK', 'KFFFFFFK', 'KKKKKKKK', 'KFFFFFFK'], { palette: { K: INK, F: '#c4f5dd' } });
    // A customer who is not here, and the police, who is a goose.
    bread(c, 'cinnamon', 44, 52, { left: false });
    c.box(43, 47, 24, 6, '#59627e', INK);
    c.rect(42, 52, 28, 2, INK);
    c.rect(47, 58, 7, 4, INK);
    c.rect(57, 58, 7, 4, INK);
    c.rect(54, 59, 3, 1, INK);
    c.sprite(12, 61, flip(GOOSE), { palette: GOOSE_COLORS });
    c.sprite(178, 64, RACCOON, { palette: RACCOON_COLORS });
    for (const [x, y] of [[4, 42], [34, 34]]) { c.box(x, y, 21, 13, '#e8dcc0', INK); write(c, x < 10 ? 'Lost' : 'No', x + 11, y + 3, { font: 'small', align: 'middle', color: '#7a3328' }); c.rect(x + 4, y + 9, 13, 1, '#a89a80'); }
  },
  // Nobody has ever robbed it. Nobody has ever found the opening hours either.
  bank(c) {
    c.fade(0, 0, WIDTH, 62, ['#1f3a44', '#2f5a5e', '#4a7f78']);
    for (const x of [6, 48, 142, 184]) { c.box(x, 6, 11, 56, '#d8ccb0', INK); c.rect(x + 1, 7, 3, 54, '#f0e8d0'); c.rect(x + 7, 7, 3, 54, '#b0a284'); c.box(x - 2, 4, 15, 5, '#f0e8d0', INK); c.box(x - 2, 58, 15, 5, '#f0e8d0', INK); }
    c.rect(0, 0, WIDTH, 5, GOLD.dark);
    c.rect(0, 1, WIDTH, 2, GOLD.mid);
    c.rect(0, 5, WIDTH, 1, INK);
    for (let y = 62; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) c.dot(x, y, (Math.floor((x + (y - 62) * 0.8) / 12) + Math.floor((y - 62) / 6)) % 2 ? '#c9bfa6' : '#8f866f');
    c.rect(0, 62, WIDTH, 1, INK);
    // The vault, taller than the wall it is in.
    disc(c, 100, 38, 27, INK);
    disc(c, 100, 38, 26, (x, y) => (Math.hypot(x, y) > 22 ? (x + y < 0 ? '#c9d0dc' : '#8a93a8') : '#5c6580'));
    disc(c, 100, 38, 20, (x, y) => mix('#aab3c6', '#6f7890', Math.min(1, Math.max(0, (x + y + 20) / 40))));
    for (let a = 0; a < 12; a++) { const x = 100 + Math.round(24 * Math.cos((a * Math.PI) / 6)), y = 38 + Math.round(24 * Math.sin((a * Math.PI) / 6)); c.rect(x - 1, y - 1, 2, 2, '#eef2f8'); }
    for (let a = 0; a < 6; a++) for (let r = 4; r < 13; r++) { const x = 100 + Math.round(r * Math.cos((a * Math.PI) / 3 + 0.26)), y = 38 + Math.round(r * Math.sin((a * Math.PI) / 3 + 0.26)); c.rect(x - 1, y - 1, 3, 3, r > 10 ? GOLD.light : GOLD.mid); }
    disc(c, 100, 38, 5, INK);
    disc(c, 100, 38, 4, GOLD.mid);
    c.rect(98, 36, 2, 2, GOLD.light);
    c.glow(100, 38, 30, '#fff2c0', 0.18);
    // Money that did not fit.
    for (const [x, y] of [[64, 60], [70, 60], [76, 60], [67, 56], [73, 56], [70, 52], [124, 60], [130, 60], [127, 56]]) coin(c, x, y);
    [[133, 57], [133, 61]].forEach(([x, y]) => { c.box(x + 4, y, 13, 6, '#7be0a5', INK); c.rect(x + 9, y + 2, 3, 2, '#2f7a5a'); });
    // The teller and the customer, with a piggy bank he has grown fond of.
    c.box(150, 50, 46, 26, '#7a4a2c', INK);
    c.rect(151, 51, 44, 3, '#c98a57');
    c.rect(150, 54, 46, 1, INK);
    c.box(158, 60, 30, 11, '#5a3420', GOLD.dark);
    write(c, 'Next', 173, 63, { font: 'small', align: 'middle', color: '#ffe9b8' });
    c.sprite(160, 30, breadRows('french').slice(0, 11), { scale: 2 });
    c.rect(164, 38, 6, 5, INK);
    c.rect(175, 38, 6, 5, INK);
    c.rect(165, 39, 4, 3, '#dff0ff');
    c.rect(176, 39, 4, 3, '#dff0ff');
    c.rect(170, 40, 5, 1, INK);
    c.rect(167, 40, 1, 2, INK);
    c.rect(178, 40, 1, 2, INK);
    c.box(150, 50, 46, 5, '#c98a57', INK);
    for (const x of [153, 158, 185, 190]) c.rect(x, 16, 1, 34, GOLD.mid);
    c.rect(150, 15, 46, 2, GOLD.mid);
    c.rect(150, 17, 46, 1, INK);
    bread(c, 'bagel', 18, 52);
    c.sprite(42, 60, ['..K......K..', '.KPKKKKKKPK.', '.KPPPYYPPPPK', 'KPKPPPPPKPPK', 'PPPPNNPPPPPK', 'KPPPNNPPPPPK', '.KPPPPPPPPK.', '..KPKKKKPK..', '..KKK..KKK..'], { palette: { K: INK, P: '#ff9ab8', N: '#e8688f', Y: INK } });
    coin(c, 45, 52);
    // The guard. Asleep, but on duty.
    bread(c, 'mouldy', 118, 64, { scale: 1 });
    plate(c, 'Bread Bank', 100, 2, { back: '#1f3a34' });
  },
  // Six in the morning. The list is up, the coffee is up, one of the three is not.
  today(c) {
    c.fade(0, 0, WIDTH, 62, ['#4a3f7a', '#6a5596', '#8c6ca4']);
    for (let x = 8; x < WIDTH; x += 16) for (let y = 0; y < 56; y += 1) if (y % 4 < 2) c.dot(x, y, '#7d67a6');
    c.rect(0, 56, WIDTH, 6, '#efe2cc');
    c.rect(0, 56, WIDTH, 1, INK);
    c.rect(0, 60, WIDTH, 2, '#c4b196');
    for (let y = 62; y < HEIGHT; y += 1) for (let x = 0; x < WIDTH; x += 1) c.dot(x, y, (y - 62) % 6 === 5 || (x + Math.floor((y - 62) / 6) * 23) % 46 === 0 ? '#7a4428' : '#a8683e');
    c.rect(0, 62, WIDTH, 1, INK);
    // The window, with the sun halfway through its own alarm.
    c.box(9, 7, 46, 38, '#f0e4d0', INK);
    c.fade(12, 10, 40, 32, ['#4f7fc0', '#ffb08a', '#ffe0a0']);
    disc(c, 32, 38, 9, '#fff0b0');
    disc(c, 32, 38, 7, '#ffd84d');
    for (const [x, y, w] of [[15, 16, 9], [18, 14, 5], [40, 22, 9], [42, 20, 4]]) c.rect(x, y, w, 2, '#fff3e6');
    for (const [x, h] of [[12, 7], [18, 4], [40, 5], [46, 9]]) c.rect(x, 42 - h, 6, h, '#5a4a86');
    c.rect(31, 10, 2, 32, '#f0e4d0');
    c.rect(12, 25, 40, 2, '#f0e4d0');
    c.box(6, 44, 52, 4, '#fff6e6', INK);
    c.glow(32, 40, 44, '#ffd98a', 0.35);
    // The list: four things done and one that has been looking at everybody since Monday.
    c.box(68, 10, 64, 46, '#7a4a2c', INK);
    c.rect(69, 11, 62, 1, '#c98a57');
    c.rect(71, 13, 58, 40, '#d9a066');
    for (let y = 14; y < 53; y += 3) for (let x = 72 + (y % 5); x < 129; x += 7) c.dot(x, y, '#b97f48');
    const note = (x, y, paper, pin, done) => {
      c.box(x, y, 16, 15, paper, INK);
      c.rect(x + 7, y - 1, 3, 3, pin);
      c.rect(x + 3, y + 10, 10, 1, mix(paper, INK, 0.45));
      c.rect(x + 3, y + 12, 6, 1, mix(paper, INK, 0.45));
      const [mark, color] = done ? [['......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'], '#2f8a5a'] : [['.###.', '#...#', '...#.', '..#..', '.....', '..#..'], '#c8372f'];
      c.sprite(x + (done ? 5 : 6), y + 3, mark, { palette: { '#': color } });
    };
    note(74, 19, '#fff6d8', '#e0483f', true);
    note(92, 18, '#cfe8ff', '#ffd84d', true);
    note(110, 20, '#ffd3dc', '#7be0a5', true);
    note(82, 36, '#d8f5dc', '#8fd0ff', true);
    note(102, 37, '#fff6d8', '#e0483f', false);
    // Up already, and unbearable about it.
    for (let y = 0; y < 13; y += 1) { const half = Math.round(34 * Math.sqrt(1 - ((y - 6) / 6.6) ** 2)); c.rect(36 - half, 69 + y, half * 2, 1, INK); c.rect(37 - half, 69 + y, half * 2 - 2, 1, y > 1 && y < 11 && Math.abs(y - 6) === 3 ? '#ffe0a0' : '#3f7f8a'); }
    bread(c, 'croissant', 20, 50);
    c.box(48, 62, 9, 9, '#fffdf6', INK);
    c.rect(49, 63, 7, 2, '#5a3420');
    c.rect(57, 64, 2, 1, INK);
    c.rect(58, 65, 1, 3, INK);
    c.rect(57, 68, 1, 1, INK);
    for (const [x, y] of [[50, 54], [51, 53], [50, 52], [50, 51], [54, 53], [53, 52], [54, 51], [54, 50]]) c.dot(x, y, '#fff3e6');
    // Not up. The blanket goes all the way to the eyes.
    c.box(188, 30, 9, 45, '#7a4a2c', INK);
    c.rect(189, 31, 2, 43, '#b0733c');
    c.box(137, 52, 5, 23, '#7a4a2c', INK);
    c.box(140, 62, 50, 9, '#efe2cc', INK);
    c.box(164, 48, 25, 15, '#fff6e6', INK);
    bread(c, 'toast', 163, 40, { left: true });
    for (const x of [169, 179]) { c.rect(x, 48, 2, 4, c.at(x, 54)); c.rect(x - 1, 50, 4, 1, INK); }
    c.box(140, 57, 49, 13, '#4f8fc8', INK);
    c.rect(141, 58, 47, 2, '#8fd0ff');
    for (let x = 145; x < 187; x += 8) for (const y of [62, 66]) if (y === 62 || x < 180) c.rect(x + (y === 66 ? 4 : 0), y, 2, 2, '#ffd84d');
    write(c, 'z', 158, 40, { font: 'small', color: '#fff3d6', shade: INK });
    write(c, 'z', 152, 32, { font: 'small', color: '#fff3d6', shade: INK });
    write(c, 'Z', 143, 21, { color: '#fff3d6', shade: INK });
    // The alarm clock is not electric.
    c.sprite(112, 61, flip(GOOSE), { palette: GOOSE_COLORS });
    plate(c, 'Today', 100, 1);
    for (const [x, y] of [[66, 74], [73, 76], [80, 73]]) coin(c, x, y);
  },
  // One winner, one toast with a bow tie, and a very full front row.
  lottery(c) {
    c.fade(0, 0, WIDTH, STAGE, ['#1d1538', '#3a2458', '#5a2f62']);
    // Two spotlights that meet on the machine.
    for (let y = 0; y < STAGE; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const wide = 3 + y * 0.32;
        if (Math.abs(x - (44 + y * 0.9)) < wide || Math.abs(x - (156 - y * 0.9)) < wide) if ((x + y) % 2) c.dot(x, y, mix(c.at(x, y), '#ffe9b8', 0.2));
      }
    }
    c.glow(100, 42, 36, '#ffd98a', 0.45);
    for (let y = STAGE; y < HEIGHT; y += 1) c.rect(0, y, WIDTH, 1, (y - STAGE) % 5 === 4 ? '#5a3020' : '#8a4e30');
    c.rect(0, STAGE, WIDTH, 1, INK);
    c.rect(0, STAGE + 1, WIDTH, 1, '#c98a57');

    machine(c, 100, 41, 17);
    // The host, with a bow tie, and the prize, with a lid that gave up.
    c.sprite(49, STAGE - 25, breadRows('toast'), { scale: 2 });
    c.sprite(58, STAGE - 8, ['.K...K.', 'KRK.KRK', 'KRRKRRK', 'KRK.KRK', '.K...K.'], { palette: { K: INK, R: '#e0483f' } });
    c.box(130, STAGE - 12, 25, 14, '#8a5228', INK);
    c.rect(131, STAGE - 11, 23, 2, '#b0733c');
    c.rect(131, STAGE - 5, 23, 1, INK);
    c.box(139, STAGE - 8, 7, 6, GOLD.mid, INK);
    for (const [x, y] of [[133, 15], [139, 17], [145, 16], [149, 14], [136, 19], [142, 21], [147, 19]]) {
      c.sprite(x, STAGE - y, ['.KKKK.', 'KYYyYK', 'KYyYYK', 'KyYYyK', '.KKKK.'], { palette: { K: INK, Y: '#ffd84d', y: '#fff2a8' } });
    }
    c.rect(131, STAGE - 12, 23, 1, INK);

    for (const [x, y, color, dark] of [[36, 27, '#ffd84d', '#a87420'], [66, 24, '#ff9aa8', '#a8324a'], [125, 25, '#8fd0ff', '#3a6a9c'], [156, 30, '#7be0a5', '#2f7a5a']]) ticket(c, x, y, color, dark);
    for (const [x, y, color] of [[40, 40, '#ffd84d'], [46, 24, '#7be0a5'], [62, 34, '#8fd0ff'], [73, 38, '#ff7a7a'], [79, 25, '#ffd84d'], [120, 34, '#ffd84d'], [128, 38, '#f0709c'], [144, 27, '#ff9445'], [151, 24, '#a29ce5'], [159, 42, '#ffd84d'], [84, 58, '#ff7a7a'], [118, 57, '#7be0a5']]) c.rect(x, y, 2, 1, color);

    curtain(c, 0, 34, 38);
    curtain(c, WIDTH - 34, WIDTH, 38);
    sign(c);

    // The front row, where everybody has a ticket and a good feeling.
    const crowd = ['croissant', 'bagel', 'rye', 'butter', 'pretzel', 'donut', 'mouldy', 'french', 'bagel', 'toast', 'cinnamon', 'rye'];
    crowd.forEach((id, index) => c.sprite(3 + index * 16 + (index % 2), HEIGHT - 10 + (index % 3), breadRows(id), { tint: (color) => mix(color, '#2a1630', 0.28) }));
  },
};

Object.assign(scenes, rentScenes);

/** @param {string} name */
async function build(name) {
  const c = createCanvas(WIDTH, HEIGHT, INK);
  scenes[name](c);
  const svg = `<svg width="${WIDTH * CELL}" height="${HEIGHT * CELL}" xmlns="http://www.w3.org/2000/svg">${c.svg({ size: CELL })}</svg>`;
  const image = await sharp(Buffer.from(svg)).png({ palette: true, compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(path.join(__dirname, `../assets/scenes/${name}.png`), image);
  return `${name}.png ${(image.length / 1024).toFixed(1)} KB`;
}

const wanted = process.argv.slice(2);
Promise.all((wanted.length ? wanted : Object.keys(scenes)).map(build))
  .then((lines) => console.log(lines.join('\n')))
  .catch((error) => { console.error(error); process.exitCode = 1; });
