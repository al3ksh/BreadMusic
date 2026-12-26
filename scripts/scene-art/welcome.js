// The street party in the welcome message, sixteen frames of two beats that end where they begin.
const { breadRows, mix } = require('../../src/games/pixelArt');
const { write } = require('../../src/games/pixelText');

const WIDTH = 200;
const FRAMES = 16;
const BEAT = FRAMES / 2;
const INK = '#1c1220';
const GOLD = { light: '#ffdc7a', mid: '#e0aa3e', dark: '#a87420' };
const GOOSE = ['...WWW.........', '..WWKW.........', '.OOWWW.........', '...WWW.........', '....WW.........', '....WW.....WW..', '....WWWWWWWWWWW', '....WWWWWWWWWWS', '....WWWWSSSSSS.', '.....WWWWWWSS..', '.....SSSSSSS...', '......O...O....', '.....OO..OO....'];
const GOOSE_COLORS = { W: '#fffdf6', S: '#cfd0df', K: INK, O: '#ff9445' };
const RACCOON = ['.GG......GG.', '.GDGGGGGGDG.', '.GGGGGGGGGG.', '.WKKKGGKKKW.', '.KKWKGGKWKK.', '..GKKWWKKG..', '..WWWKKWWW..', '...GGGGGG...'];
const RACCOON_COLORS = { G: '#8b8fa3', D: '#4a4c5e', K: '#262634', W: '#f4f2f8' };
const PIGEON = ['.GG....', 'YGG....', '.PGGGG.', '..GGGGG', '...O...'];
const PIGEON_COLORS = { G: '#9aa0b8', P: '#b08fd0', Y: '#ffb84d', O: '#ff8a72' };
const NOTES = [['..NNN', '..N.N', '..N.N', 'NNN.N', 'NN.NN'], ['..N.', '..NN', '..N.', 'NNN.', 'NN..']];
const PARTY = ['#ff7a7a', '#ffd84d', '#7be0a5', '#8fd0ff', '#f0709c'];

/** 1 on the beat, falling to 0 before the next. */
const kick = (t, late = 0) => 1 - (((t - late + FRAMES) % BEAT) / BEAT);
/** A hop: up on the beat and down again. */
const HOP = [0, 2, 3, 3, 2, 1, 0, 0];
const hop = (t, late = 0) => HOP[(t - late + FRAMES) % BEAT];

function sky(c, t) {
  c.fade(0, 0, WIDTH, 66, ['#17123f', '#3a2467', '#8a3f7a', '#e8776a']);
  [[8, 8], [24, 18], [36, 5], [14, 30], [166, 6], [178, 22], [191, 12], [156, 16], [186, 34], [4, 20]].forEach(([x, y], index) => {
    const bright = (t + index * 5) % FRAMES < 3;
    c.dot(x, y, '#fff3d6');
    if (bright) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.dot(x + a, y + b, mix(c.at(x + a, y + b) || INK, '#fff3d6', 0.5));
  });
  for (const [x, w, h] of [[0, 13, 24], [13, 12, 34], [25, 12, 20], [163, 12, 26], [175, 11, 38], [186, 14, 22]]) {
    c.rect(x, 64 - h, w, h, '#2a1b4a');
    for (let y = 66 - h; y < 62; y += 4) for (let column = x + 2; column < x + w - 2; column += 4) if ((column * 7 + y * 13 + h) % 5 < 2) c.rect(column, y, 2, 2, '#c98a5a');
  }
}

function street(c) {
  c.rect(0, 62, WIDTH, 22, '#4b3b66');
  c.rect(0, 62, WIDTH, 1, INK);
  c.rect(0, 63, WIDTH, 2, '#7a6596');
  for (let y = 68; y < 84; y += 5) for (let x = (y % 2) * 9; x < WIDTH; x += 18) c.rect(x, y, 9, 1, '#5b4a78');
}

function shop(c) {
  c.box(38, 17, 124, 46, '#8a4a5e', INK);
  for (let y = 20; y < 60; y += 5) for (let x = 39 + (y % 2) * 5; x < 156; x += 10) c.rect(x, y, 5, 1, '#743c50');
  // The window, warm all the way through.
  c.box(60, 31, 80, 28, '#ffcf7a', INK);
  c.fade(61, 32, 78, 26, ['#ffb35a', '#ffe2a0']);
  for (const y of [38, 46]) {
    c.rect(62, y, 13, 1, '#a8642c');
    c.rect(125, y, 13, 1, '#a8642c');
  }
  for (const [x, y] of [[63, 35], [68, 35], [63, 43], [69, 43], [126, 35], [132, 35], [127, 43], [132, 43]]) {
    c.rect(x, y, 4, 3, '#c47a36');
    c.rect(x + 1, y, 2, 1, '#f0b060');
  }
  // Doors on both sides, open.
  for (const x of [43, 145]) {
    c.box(x, 36, 12, 26, '#4a2430', INK);
    c.rect(x + 1, 37, 10, 24, '#ffb860');
    c.rect(x + 1, 37, 3, 24, '#6b3a2a');
    c.dot(x + 3, 49, GOLD.light);
  }
}

function awning(c) {
  for (let x = 56; x < 144; x += 1) {
    const stripe = Math.floor((x - 56) / 8) % 2;
    const color = stripe ? '#fff3d6' : '#e0574f';
    for (let y = 25; y < 32; y += 1) c.dot(x, y, y < 27 ? mix(color, '#ffffff', 0.18) : color);
    const edge = (x - 56) % 8;
    c.dot(x, 32, edge === 0 || edge === 7 ? INK : mix(color, INK, 0.12));
    c.dot(x, 33, INK);
  }
  c.rect(56, 24, 88, 1, INK);
  c.rect(55, 25, 1, 8, INK);
  c.rect(144, 25, 1, 8, INK);
}

function sign(c, t) {
  c.box(63, 1, 74, 23, '#3a1c3e', INK);
  c.box(64, 2, 72, 21, '#54264f', GOLD.dark);
  const glow = kick(t);
  write(c, 'Bread', 100, 5, { font: 'tall', scale: 2, align: 'middle', color: mix('#ffd98a', '#fffdf0', glow), shade: '#1c1220' });
  // The bulbs run round the frame, three dark ones and a lit one.
  const bulbs = [];
  for (let x = 65; x <= 134; x += 3) bulbs.push([x, 2]);
  for (let y = 5; y <= 19; y += 3) bulbs.push([135, y]);
  for (let x = 134; x >= 65; x -= 3) bulbs.push([x, 22]);
  for (let y = 20; y >= 5; y -= 3) bulbs.push([64, y]);
  const step = Math.floor(t / 2);
  bulbs.forEach(([x, y], index) => c.dot(x, y, (index - step + 64) % 4 === 0 ? '#fffbe0' : (index - step + 64) % 4 === 1 ? '#ffd84d' : '#8a5a2a'));
}

function dj(c, t) {
  const nod = hop(t) > 1 ? 1 : 0;
  c.sprite(88, 34 + nod, breadRows('toast'), { scale: 2 });
  // Headphones, and the shine on them.
  c.rect(90, 33 + nod, 20, 2, INK);
  c.rect(92, 32 + nod, 16, 1, '#ff7a7a');
  for (const x of [86, 109]) {
    c.box(x, 38 + nod, 5, 8, '#e0483f', INK);
    c.dot(x + 2, 40 + nod, '#ffb0a8');
  }
  c.box(72, 51, 56, 8, '#3a2c50', INK);
  c.rect(73, 52, 54, 1, '#6a568c');
  for (const [x, way] of [[80, 1], [120, -1]]) {
    for (let y = -2; y <= 1; y += 1) for (let dx = -6; dx <= 6; dx += 1) if (Math.abs(dx) / 6.5 + Math.abs(y + 0.5) / 3 < 1.25) c.dot(x + dx, 51 + y, INK);
    c.rect(x - 1, 50, 3, 1, '#ff7a7a');
    const turn = [[-4, 50], [-2, 49], [2, 49], [4, 50], [4, 51], [2, 51], [-2, 51], [-4, 51]][(way * Math.floor(t / 2) + 16) % 8];
    c.rect(x + turn[0], turn[1], 2, 1, '#cfc0ff');
  }
  // The mixer shows the beat.
  [3, 5, 2, 4, 6, 3, 5].forEach((tall, index) => {
    const height = 1 + Math.round(((tall * (0.4 + 0.6 * kick(t, index % 3))) / 6) * 4);
    c.rect(90 + index * 3, 57 - height, 2, height, index % 2 ? '#7be0a5' : '#ffd84d');
  });
}

function speaker(c, x, t) {
  c.box(x, 33, 20, 33, '#2d2440', INK);
  c.rect(x + 1, 34, 18, 1, '#5a4a78');
  const punch = kick(t);
  for (const [y, size] of [[41, 4], [55, 7]]) {
    const cone = size - 2 + Math.round(punch * 2);
    for (let dy = -size; dy <= size; dy += 1) for (let dx = -size; dx <= size; dx += 1) {
      const far = Math.hypot(dx, dy);
      if (far <= size + 0.3) c.dot(x + 10 + dx, y + dy, far > size - 0.8 ? '#0f0a18' : far <= cone * 0.45 ? '#e0483f' : far <= cone ? '#6d5c94' : '#443660');
    }
  }
}

function notes(c, t) {
  [[14, 0, 0], [30, 9, 1], [171, 4, 1], [186, 12, 0]].forEach(([x, late, shape], index) => {
    const age = (t + late) % FRAMES;
    const color = mix(PARTY[(index + 1) % PARTY.length], '#ffffff', 0.15);
    const sway = Math.round(Math.sin((age / FRAMES) * Math.PI * 2) * 2);
    const rows = age < 13 ? NOTES[shape] : NOTES[shape].map((row, line) => [...row].map((key, column) => ((line + column) % 2 ? key : '.')).join(''));
    const y = 29 - Math.round(age * 1.5);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.sprite(x + sway + dx, y + dy, rows, { palette: { N: INK } });
    c.sprite(x + sway, y, rows, { palette: { N: color } });
  });
}

function confetti(c, t) {
  // Every piece falls exactly to where the next one started.
  const gap = 32;
  for (let index = 0; index < 13; index += 1) {
    const x = (index * 47 + 11) % WIDTH;
    for (let row = -1; row < 2; row += 1) {
      const y = Math.round(row * gap + ((index * 13) % gap) + (t / FRAMES) * gap);
      if (y < 0 || y > 60) continue;
      const flat = (t + index * 3) % 8 < 4;
      c.rect(x + Math.round(Math.sin(((t / FRAMES) + index / 5) * Math.PI * 2)), y, flat ? 2 : 1, flat ? 1 : 2, PARTY[index % PARTY.length]);
    }
  }
}

function trashCan(c, t) {
  const up = hop(t, 2) + 1;
  c.box(5, 64 - up, 10, 8, '#8b8fa3', INK);
  c.sprite(4, 58 - up, RACCOON, { palette: RACCOON_COLORS });
  c.box(3, 65, 14, 16, '#7d8aa0', INK);
  for (const x of [6, 9, 12]) c.rect(x, 67, 1, 12, '#5a6478');
  c.rect(4, 66, 12, 1, '#b4c0d4');
  // The lid is a hat now.
  c.box(3, 54 - up, 14, 4, '#9aa8c0', INK);
  c.rect(8, 53 - up, 4, 1, INK);
}

function crowd(c, t) {
  [['croissant', 24, 0, 'party'], ['donut', 52, 4], ['pretzel', 80, 0], ['bagel', 108, 4], ['cinnamon', 136, 0]].forEach(([id, x, late]) => {
    const up = hop(t, /** @type {number} */ (late));
    c.rect(x + 3 + up, 82, 18 - up * 2, 2, '#35294d');
    c.sprite(x, 58 - up, breadRows(id), { scale: 2 });
  });
  const up = hop(t, 4);
  c.sprite(171, 67 - up, GOOSE, { palette: GOOSE_COLORS });
  // Somebody had to wear it.
  [[0, 5, '#f0709c'], [1, 3, '#ffd84d'], [2, 1, '#8fd0ff']].forEach(([line, width, color]) => c.rect(174 + /** @type {number} */ (line), 66 - up - /** @type {number} */ (line), /** @type {number} */ (width), 1, color));
  c.dot(176, 63 - up, '#ffffff');
}

/** @param {any} c @param {number} t */
function welcomeFrame(c, t) {
  sky(c, t);
  shop(c);
  c.glow(100, 46, 62, '#ffca70', 0.22 + 0.12 * kick(t));
  dj(c, t);
  awning(c);
  sign(c, t);
  c.sprite(142, 12 - Math.min(2, hop(t, 4)), PIGEON, { palette: PIGEON_COLORS });
  street(c);
  speaker(c, 17, t);
  speaker(c, 163, t);
  notes(c, t);
  confetti(c, t);
  trashCan(c, t);
  crowd(c, t);
}

module.exports = { welcomeFrame, FRAMES };
