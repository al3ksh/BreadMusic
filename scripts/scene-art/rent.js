// The flat of /rent, one picture for every month: it gets fuller, and none of the repairs were made.
const { breadRows, mix } = require('../../src/games/pixelArt');
const { write } = require('../../src/games/pixelText');
const { wear } = require('../../src/games/afterlifeArt');

const WIDTH = 200;
const HEIGHT = 84;
const FLOOR = 60;
const INK = '#1c1220';
const GOOSE = ['..WWW..........', '.WWKW..........', 'OOWWW..........', '..WWW..........', '...WW..........', '...WW.....WW...', '...WWWWWWWWWWW.', '...WWWWWWWWWWS.', '...WWWWSSSSSS..', '....WWWWWWSS...', '....SSSSSSS....', '.....O...O.....', '....OO..OO.....'];
const GOOSE_COLORS = { W: '#fffdf6', S: '#cfd0df', K: INK, O: '#ff9445' };
const WALLS = ['#8fb3a4', '#8aa99a', '#86a08f', '#7f9584', '#788a78', '#717f6d'];
const SKIES = [['#7fc4e8', '#d5eef0'], ['#e8955a', '#ffd9a0'], ['#8a90a8', '#c4c4cc'], ['#b9c6dc', '#eef2f8'], ['#3a3560', '#8a5a7a'], ['#1d1a40', '#4a2f6b']];

/** Somebody at scale 2, with a hat or without. */
function person(c, id, x, y, worn) {
  c.sprite(x, y, breadRows(id), { scale: 2 });
  if (worn) wear(c, worn, x, y, 2);
}

function letter(c, x, y, red) {
  c.box(x, y, 8, 7, '#fffdf6', INK);
  c.rect(x + 2, y + 2, 4, 1, red ? '#d0342c' : '#a7a3bd');
  c.rect(x + 2, y + 4, 3, 1, red ? '#d0342c' : '#a7a3bd');
}

function bucket(c, x, dropAt) {
  c.box(x, FLOOR + 6, 13, 10, '#8f9ab0', INK);
  c.rect(x + 1, FLOOR + 7, 11, 2, '#8fd0ff');
  for (const y of [8, dropAt, dropAt + 17]) c.rect(x + 6, y, 1, 3, '#8fd0ff');
  c.rect(x + 2, 5, 9, 1, '#5f7466');
  c.rect(x + 4, 6, 5, 1, '#5f7466');
}

const crack = (c, x, y, steps) => steps.forEach(([dx, dy]) => c.rect(x + dx, y + dy, 2, 2, '#4d5a4c'));

function window_(c, month) {
  c.box(60, 12, 34, 28, '#e9e2d0', INK);
  c.fade(63, 15, 28, 22, SKIES[month]);
  // The house opposite, which is doing better.
  c.rect(66, 25, 11, 12, mix(SKIES[month][0], INK, 0.45));
  c.rect(79, 21, 9, 16, mix(SKIES[month][0], INK, 0.55));
  for (const [x, y] of [[68, 28], [72, 28], [68, 32], [81, 24], [84, 28], [81, 32]]) c.rect(x, y, 2, 2, month > 3 ? '#ffd98a' : '#dff0ff');
  if (month === 2) for (let at = 0; at < 14; at += 1) c.rect(64 + ((at * 11) % 26), 16 + ((at * 7) % 18), 1, 2, '#e4eefc');
  if (month === 3) for (let at = 0; at < 16; at += 1) c.dot(64 + ((at * 11) % 27), 16 + ((at * 7) % 20), '#ffffff');
  c.rect(76, 15, 2, 22, '#e9e2d0');
  c.rect(63, 25, 28, 1, '#e9e2d0');
  c.box(57, 39, 40, 4, '#cfc4a8', INK);
}

function calendar(c, month) {
  c.box(108, 13, 21, 23, '#fffdf6', INK);
  c.rect(109, 14, 19, 5, '#d0342c');
  c.rect(112, 11, 2, 4, INK);
  c.rect(123, 11, 2, 4, INK);
  write(c, String(month + 1), 119, 22, { align: 'middle', color: INK });
}

function door(c, month, open) {
  c.box(156, 9, 34, FLOOR - 8, '#5a3018', INK);
  if (open) {
    c.rect(159, 12, 28, FLOOR - 12, '#2a1f3e');
    c.rect(180, 12, 7, FLOOR - 12, '#8a5228');
    c.rect(180, 12, 1, FLOOR - 12, INK);
    return;
  }
  c.rect(159, 12, 28, FLOOR - 12, '#a8683a');
  c.rect(159, 12, 28, 1, '#c98a57');
  for (const y of [15, 36]) { c.rect(163, y, 20, 17, '#8a5228'); c.rect(164, y + 1, 18, 15, '#9c5f34'); }
  c.box(182, 33, 4, 4, '#ffd84d', INK);
  const letters = [[168, 18], [161, 27, 1], [174, 26], [167, 37, 1], [160, 16, 1], [177, 15], [175, 40, 1], [160, 45], [168, 28, 1]];
  letters.slice(0, 1 + month * 2).forEach(([x, y, red]) => letter(c, x, y, red));
}

function room(c, month) {
  const wall = WALLS[month];
  c.rect(0, 0, WIDTH, FLOOR, wall);
  for (let x = 4; x < WIDTH; x += 10) c.rect(x, 5, 2, FLOOR - 5, mix(wall, '#ffffff', 0.12));
  c.rect(0, 0, WIDTH, 4, '#e4dcc6');
  c.rect(0, 4, WIDTH, 1, INK);
  c.rect(0, FLOOR - 4, WIDTH, 4, '#e4dcc6');
  c.rect(0, FLOOR - 5, WIDTH, 1, mix(wall, INK, 0.5));
  for (let y = FLOOR; y < HEIGHT; y += 1) c.rect(0, y, WIDTH, 1, (y - FLOOR) % 6 === 5 ? '#6b4128' : '#8f5a38');
  for (const [x, y] of [[20, 61], [74, 61], [142, 61], [46, 67], [112, 67], [176, 67], [16, 73], [90, 73], [150, 73], [60, 79], [126, 79]]) c.rect(x, y, 1, 4, '#6b4128');
  c.rect(0, FLOOR, WIDTH, 1, INK);
  window_(c, month);
  calendar(c, month);
  if (month > 1) crack(c, 133, 12, [[0, 0], [2, 2], [1, 4], [3, 6], [5, 8], [4, 10], [6, 12]]);
  if (month > 2) crack(c, 40, 8, [[0, 0], [-2, 2], [-1, 4], [-3, 6], [-5, 8], [-4, 10]]);
  if (month > 3) { c.box(134, 27, 13, 12, '#3a3a30', INK); c.rect(136, 29, 9, 8, '#5d2f24'); c.rect(136, 32, 9, 1, '#3a1d18'); c.rect(140, 29, 1, 3, '#3a1d18'); }
}

function sofa(c) {
  c.box(10, 36, 78, 22, '#b04a58', INK);
  c.rect(11, 37, 76, 2, '#d0707a');
  c.box(12, 50, 74, 14, '#c25a66', INK);
  c.rect(48, 51, 1, 12, '#8a3444');
  c.box(5, 44, 11, 22, '#b04a58', INK);
  c.box(82, 44, 11, 22, '#b04a58', INK);
  // A patch, sewn by somebody who was guessing.
  c.rect(70, 54, 7, 6, '#7f9fc0');
  for (const x of [70, 73, 76]) { c.dot(x, 53, INK); c.dot(x, 60, INK); }
}

const LODGERS = [
  (c) => person(c, 'rye', 57, 31, 'nightcap'),
  (c) => person(c, 'croissant', 108, 48, 'headset'),
  (c) => person(c, 'bagel', 134, 52, 'glasses'),
  (c) => c.sprite(98, 69, GOOSE, { palette: GOOSE_COLORS }),
  (c) => person(c, 'pretzel', 34, 61, 'party'),
];

function flat(month) {
  return (c) => {
    room(c, month);
    door(c, month, month === 5);
    sofa(c);
    if (month === 5) { person(c, 'butter', 163, 37, 'tophat'); c.rect(157, 52, 8, 3, '#f2b84a'); c.rect(155, 51, 3, 5, '#f2b84a'); c.rect(154, 50, 1, 7, INK); c.rect(155, 50, 9, 1, INK); c.rect(155, 56, 9, 1, INK); }
    person(c, 'toast', 21, 31);
    LODGERS.slice(0, month).forEach((draw) => draw(c));
    if (month > 0) bucket(c, 187, 24);
    if (month > 2) bucket(c, 4, 20);
  };
}

const rentScenes = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((month) => [`rent${month + 1}`, flat(month)])),

  // One bread, one lamp, and a window with somebody else in it already.
  rentout(c) {
    c.fade(0, 0, WIDTH, FLOOR, ['#0f1030', '#1f1c4e', '#3a2a5c']);
    for (const [x, y] of [[8, 8], [24, 20], [15, 40], [188, 12], [180, 30], [194, 44]]) c.rect(x, y, 1, 1, '#fff3d6');
    c.box(34, -2, 134, FLOOR + 2, '#6b4a50', INK);
    for (let y = 2; y < FLOOR; y += 5) { c.rect(35, y, 132, 1, '#573a42'); for (let x = 38 + (y % 2) * 5; x < 166; x += 10) c.rect(x, y - 4, 1, 4, '#573a42'); }
    for (const [x, lit] of [[42, 0], [70, 1], [134, 0]]) {
      c.box(x, 7, 22, 21, '#e9e2d0', INK);
      c.rect(x + 2, 9, 18, 17, lit ? '#ffd98a' : '#2a2448');
      if (lit) { c.sprite(75, 15, breadRows('butter')); wear(c, 'tophat', 75, 15, 1); }
      c.box(x - 2, 27, 26, 4, '#cfc4a8', INK);
    }
    c.glow(81, 18, 30, '#ffd98a', 0.25);
    c.box(102, 20, 24, FLOOR - 19, '#4a2a1c', INK);
    c.rect(105, 23, 18, FLOOR - 23, '#7a4a2c');
    c.box(118, 40, 4, 4, '#ffd84d', INK);
    c.box(99, 27, 30, 9, '#fffdf6', INK);
    write(c, 'To let', 114, 29, { font: 'small', align: 'middle', color: '#d0342c' });
    c.rect(0, FLOOR, WIDTH, HEIGHT - FLOOR, '#4a4560');
    c.rect(0, FLOOR, WIDTH, 1, INK);
    c.rect(0, FLOOR + 1, WIDTH, 3, '#6d6886');
    for (let x = 12; x < WIDTH; x += 30) c.rect(x, FLOOR + 4, 1, HEIGHT, '#3a3654');
    // The lamp. It is a nice lamp.
    c.glow(44, 52, 26, '#ffe9a8', 0.5);
    c.rect(43, 52, 2, 22, INK);
    c.box(38, 74, 12, 4, '#8a5228', INK);
    [[39, 11], [38, 13], [37, 15], [36, 17]].forEach(([x, w], at) => { c.rect(x, 44 + at * 2, w, 2, '#ffd84d'); });
    person(c, 'toast', 60, 54);
    c.rect(66, 66, 1, 3, '#8fd0ff');
    c.box(92, 62, 24, 17, '#c99a5c', INK);
    c.rect(103, 63, 3, 15, '#e4c890');
    c.box(97, 51, 17, 12, '#b88a50', INK);
    c.rect(104, 52, 3, 10, '#e4c890');
    c.box(120, 66, 20, 13, '#c99a5c', INK);
    c.rect(129, 67, 3, 11, '#e4c890');
    c.sprite(121, 53, GOOSE, { palette: GOOSE_COLORS });
    c.rect(150, 76, 9, 3, '#8a5228');
    for (const [x, y] of [[151, 70], [154, 67], [157, 71]]) c.rect(x, y, 1, 7, '#7a7a4a');
  },

  // Six months. Nobody can explain it.
  rentpaid(c) {
    room(c, 5);
    door(c, 5, true);
    sofa(c);
    for (let x = 0; x < WIDTH; x += 1) c.rect(x, 7 + Math.round(5 * Math.sin((x / WIDTH) * Math.PI * 3) ** 2), 1, 1, INK);
    for (let at = 0; at < 20; at += 1) {
      const x = at * 10 + 3;
      const y = 8 + Math.round(5 * Math.sin((x / WIDTH) * Math.PI * 3) ** 2);
      [5, 3, 1].forEach((w, line) => c.rect(x + line, y + line * 2, w, 2, ['#ff7a7a', '#ffd84d', '#7be0a5', '#8fd0ff', '#ff9ab8'][at % 5]));
    }
    person(c, 'toast', 21, 27, 'party');
    person(c, 'rye', 57, 29, 'nightcap');
    person(c, 'croissant', 108, 45, 'headset');
    person(c, 'bagel', 134, 52, 'glasses');
    person(c, 'pretzel', 34, 60, 'party');
    c.sprite(82, 69, GOOSE, { palette: GOOSE_COLORS });
    person(c, 'butter', 162, 37, 'tophat');
    c.box(132, 25, 29, 13, '#fffdf6', INK);
    write(c, 'Paid', 146, 28, { font: 'tall', align: 'middle', color: '#2f8a4e' });
    const colors = ['#ff7a7a', '#ffd84d', '#7be0a5', '#8fd0ff', '#ff9ab8'];
    for (let at = 0; at < 46; at += 1) c.rect((at * 37) % WIDTH, 18 + ((at * 23) % 62), 2, 1, colors[at % 5]);
  },
};

module.exports = { rentScenes };
