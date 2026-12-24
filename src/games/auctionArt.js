// @ts-check
// What the lots look like, 32 cells square, and the room they are sold in. The light comes from the top left.
const { createCanvas, breadRows, mix } = require('./pixelArt');

const SIZE = 32;
const ROOM = { width: 240, height: 100 };
const INK = '#1c1220';
/** Not a colour: cells painted with it are a hole by the time anybody looks. */
const HOLE = 'hole';

/** @typedef {ReturnType<typeof createCanvas>} Canvas */
/** @typedef {[string, string, string]} Shades light, middle and dark */

/** @type {Shades} */ const STEEL = ['#e6e9f5', '#a9adc1', '#72768d'];
/** @type {Shades} */ const COAL = ['#6a6f8a', '#43465c', '#2c2d40'];
/** @type {Shades} */ const GOLD = ['#fff2a8', '#ffd84d', '#d0912a'];
/** @type {Shades} */ const RED = ['#ff8a72', '#e0483f', '#a82c34'];
/** @type {Shades} */ const WOOD = ['#d9a066', '#a9703f', '#754a2c'];
/** @type {Shades} */ const CREAM = ['#ffffff', '#f7ecd8', '#cfc2b4'];
/** @type {Shades} */ const GREEN = ['#a6de83', '#5fae5a', '#3f7f48'];
/** @type {Shades} */ const STONE = ['#d6d1de', '#aaa3b6', '#7a7388'];
/** @type {Shades} */ const BLUE = ['#8fd0ff', '#4f86cf', '#34589a'];

// ---- Small tools --------------------------------------------------------------------------

/** Three cells wide and five high, for labels. @type {Record<string, string[]>} */
const TINY = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 2: ['###', '..#', '###', '#..', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'],
  9: ['###', '#.#', '###', '..#', '###'], C: ['###', '#..', '#..', '#..', '###'], P: ['###', '#.#', '###', '#..', '#..'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], L: ['#..', '#..', '#..', '#..', '###'], N: ['#.#', '###', '###', '###', '#.#'], O: ['###', '#.#', '#.#', '#.#', '###'],
};

/** Five wide and seven high, for anything that has to be read from the back row. @type {Record<string, string[]>} */
const BIG = {
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '..#..', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '%': ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'],
};

/** @param {Canvas} c */
function write(c, x, y, text, color, { font = BIG, scale = 1 } = {}) {
  let at = x;
  for (const letter of text) {
    const rows = font[letter];
    c.sprite(at, y, rows, { palette: { '#': color }, scale });
    at += (rows[0].length + 1) * scale;
  }
}

/** @param {Canvas} c */
function line(c, x0, y0, x1, y1, color, thick = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i += 1) c.rect(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), thick, thick, color);
}

/**
 * @param {Canvas} c
 * @param {string | ((u: number, v: number, x: number, y: number) => string)} color
 */
function ellipse(c, cx, cy, rx, ry, color) {
  for (let y = Math.ceil(cy - ry); y <= cy + ry; y += 1) for (let x = Math.ceil(cx - rx); x <= cx + rx; x += 1) {
    const u = (x - cx) / (rx + 0.3);
    const v = (y - cy) / (ry + 0.3);
    if (u * u + v * v <= 1) c.dot(x, y, typeof color === 'string' ? color : color(u, v, x, y));
  }
}

/** A round thing with light on its upper left. @type {(c: Canvas, cx: number, cy: number, rx: number, ry: number, shades: Shades) => void} */
const ball = (c, cx, cy, rx, ry, [light, mid, dark]) => ellipse(c, cx, cy, rx, ry, (u, v) => (u + v > 0.6 ? dark : u + v < -0.7 ? light : mid));

/** A flat thing with a light edge and a dark one. @type {(c: Canvas, x: number, y: number, w: number, h: number, shades: Shades) => void} */
const slab = (c, x, y, w, h, [light, mid, dark]) => {
  c.rect(x, y, w, h, mid);
  c.rect(x + w - 1, y, 1, h, dark);
  c.rect(x, y + h - 1, w, 1, dark);
  c.rect(x, y, w - 1, 1, light);
  c.rect(x, y, 1, h - 1, light);
};

/** A dashed line from point to point, for what is only supposed to be there. @param {Canvas} c @param {[number, number][]} points */
function dashes(c, points, color) {
  let step = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let at = 0; at < steps; at += 1, step += 1) if (step % 3) c.dot(Math.round(x0 + ((x1 - x0) * at) / steps), Math.round(y0 + ((y1 - y0) * at) / steps), color);
  }
}

// ---- The lots -----------------------------------------------------------------------------

/**
 * Each draws colours only. The dark line round the outside is added afterwards, and whatever the function
 * returns is drawn on top of that: smoke, sparks and other things without an edge.
 * @type {Record<string, (c: Canvas) => void | ((c: Canvas) => void)>}
 */
const DRAW = {
  treadmill(c) {
    slab(c, 2, 26, 21, 4, STEEL);
    c.rect(4, 28, 13, 1, RED[1]);
    for (let x = 3; x < 25; x += 1) c.rect(x, 22, 1, 4, Math.floor(x / 3) % 2 ? COAL[1] : COAL[0]);
    c.rect(3, 25, 22, 1, INK);
    // Cut in a hurry.
    for (const [x, y, w] of [[23, 22, 2], [24, 24, 1], [22, 27, 1], [21, 29, 2]]) c.rect(x, y, w, 1, HOLE);
    line(c, 4, 25, 8, 9, STEEL[1], 3);
    line(c, 4, 25, 8, 9, STEEL[0]);
    slab(c, 7, 12, 13, 3, COAL);
    slab(c, 3, 2, 14, 9, COAL);
    c.rect(5, 4, 10, 5, INK);
    c.sprite(6, 4, ['...G.....', '..GG.....', '...G.G.G.', '...G.....', '..GGG....'], { palette: { G: '#7be0a5' } });
    c.rect(11, 5, 3, 3, '#7be0a5');
    // One shoe is all it needs.
    c.rect(12, 16, 4, 6, '#fff6ea');
    c.rect(12, 18, 8, 4, '#fff6ea');
    c.rect(19, 19, 2, 3, RED[1]);
    c.rect(12, 16, 1, 5, RED[1]);
    c.rect(12, 21, 9, 1, INK);
    c.rect(16, 18, 1, 1, RED[1]);
    c.rect(18, 18, 1, 1, RED[1]);
    return (top) => {
      line(top, 25, 24, 28, 21, RED[1]);
      line(top, 24, 28, 29, 27, '#ffd84d');
      for (const [x, y] of [[29, 19], [27, 18], [30, 22], [22, 13], [24, 11], [30, 29]]) top.dot(x, y, '#ffe07a');
    };
  },
  toaster(c) {
    // It comes up when the toast does.
    ellipse(c, 14, 8, 6, 6, (u, v) => (u + v > 0.5 ? '#a8cfd8' : '#e4fbf6'));
    c.rect(8, 8, 13, 7, '#e4fbf6');
    c.rect(18, 8, 3, 7, '#a8cfd8');
    c.rect(5, 9, 3, 3, '#e4fbf6');
    c.rect(21, 7, 3, 3, '#a8cfd8');
    c.rect(11, 6, 2, 3, INK);
    c.rect(16, 6, 2, 3, INK);
    c.rect(13, 10, 3, 3, INK);
    c.rect(4, 16, 22, 1, STEEL[1]);
    slab(c, 3, 17, 24, 12, STEEL);
    c.rect(6, 15, 17, 1, INK);
    c.rect(4, 26, 22, 2, STEEL[2]);
    c.rect(6, 19, 2, 5, '#ffffff');
    c.rect(24, 19, 1, 6, INK);
    c.rect(26, 20, 3, 2, RED[1]);
    c.rect(18, 21, 3, 3, INK);
    c.rect(19, 22, 1, 1, RED[1]);
    c.rect(5, 29, 3, 1, COAL[1]);
    c.rect(22, 29, 3, 1, COAL[1]);
  },
  argument(c) {
    slab(c, 2, 4, 28, 25, GOLD);
    c.rect(4, 6, 24, 21, GOLD[2]);
    c.rect(5, 7, 22, 19, '#fffaf0');
    c.rect(5, 7, 22, 1, '#cfc2b4');
    const said = (x, y, w, h, color, mark) => {
      c.rect(x, y, w, h, color);
      for (let row = y + 1; row < y + h - 1; row += 2) c.rect(x + 1, row, w - 2 - (row > y + 2 ? 3 : 0), 1, mark);
    };
    said(6, 9, 11, 3, '#d3d7e4', '#8f95ab');
    said(6, 13, 8, 3, '#d3d7e4', '#8f95ab');
    said(12, 17, 14, 5, '#4f86cf', '#dcecff');
    said(6, 23, 5, 3, '#d3d7e4', '#8f95ab');
    for (const [x, y] of [[2, 4], [28, 4], [2, 27], [28, 27]]) c.rect(x, y, 2, 2, GOLD[0]);
    return (top) => {
      line(top, 9, 3, 16, 1, WOOD[0]);
      line(top, 16, 1, 22, 3, WOOD[0]);
    };
  },
  trophy(c) {
    for (const x of [4, 24]) {
      c.rect(x, 10, 4, 2, GOLD[1]);
      c.rect(x + (x < 9 ? 0 : 2), 10, 2, 7, x < 9 ? GOLD[1] : GOLD[2]);
      c.rect(x + (x < 9 ? 1 : 0), 16, 3, 2, GOLD[2]);
    }
    for (let y = 8; y < 21; y += 1) {
      const half = y < 14 ? 8 : Math.max(2, 8 - Math.round(((y - 14) ** 1.4) / 2));
      c.rect(16 - half, y, half * 2, 1, GOLD[1]);
      c.rect(16 - half, y, Math.ceil(half / 2), 1, GOLD[0]);
      c.rect(16 + Math.floor(half / 2), y, Math.ceil(half / 2), 1, GOLD[2]);
    }
    c.rect(8, 8, 16, 1, '#8a5a1c');
    c.rect(14, 21, 4, 3, GOLD[2]);
    slab(c, 9, 24, 14, 6, WOOD);
    c.rect(11, 26, 10, 2, GOLD[0]);
    for (const [x, y] of [[12, 11], [18, 13]]) {
      c.rect(x - 1, y, 3, 1, INK);
      c.rect(x, y - 1, 1, 3, INK);
    }
    // The flag it was surrendered with.
    c.rect(11, 1, 2, 7, WOOD[1]);
    for (let x = 0; x < 13; x += 1) c.rect(13 + x, x > 3 && x < 9 ? 2 : 1, 1, 5, x > 3 && x < 6 ? '#cfc6d6' : '#ffffff');
    c.rect(12, 1, 1, 6, INK);
  },
  air(c) {
    slab(c, 9, 2, 14, 4, STEEL);
    for (let x = 11; x < 22; x += 3) c.rect(x, 3, 1, 2, STEEL[2]);
    c.rect(10, 6, 12, 2, '#bfe3ee');
    for (let y = 8; y < 30; y += 1) {
      const cut = y === 8 || y === 29 ? 2 : y === 9 || y === 28 ? 1 : 0;
      c.rect(5 + cut, y, 22 - cut * 2, 1, '#cdeef5');
      c.rect(24 - cut, y, 3, 1, '#93c4d6');
    }
    c.rect(7, 10, 2, 17, '#ffffff');
    c.rect(10, 9, 1, 6, '#ffffff');
    c.rect(7, 14, 19, 11, CREAM[2]);
    c.rect(6, 14, 19, 10, '#fff6ea');
    c.rect(6, 14, 19, 1, RED[1]);
    write(c, 8, 17, '2009', INK, { font: TINY });
  },
  anykey(c) {
    // Seen from above and a little from the front, the way it was found.
    for (let y = 0; y < 8; y += 1) c.rect(3 - (y > 4 ? 1 : 0), 21 + y, 26 + (y > 4 ? 2 : 0), 1, y > 5 ? '#8f8778' : '#b3aa98');
    c.rect(3, 5, 26, 17, '#cfc7b6');
    c.rect(5, 3, 22, 20, '#fbf5e6');
    c.rect(4, 5, 24, 16, '#fbf5e6');
    c.rect(26, 5, 2, 17, '#d8cfbc');
    c.rect(5, 21, 22, 2, '#d8cfbc');
    c.rect(6, 4, 19, 1, '#ffffff');
    c.rect(5, 6, 1, 13, '#ffffff');
    write(c, 8, 9, 'ANY', '#33354a');
  },
  loading(c) {
    c.rect(2, 4, 28, 24, '#e9e6f2');
    c.rect(2, 4, 28, 5, BLUE[1]);
    c.rect(2, 4, 28, 1, BLUE[0]);
    c.rect(26, 5, 3, 3, RED[1]);
    c.rect(22, 5, 3, 3, '#fff6ea');
    c.rect(4, 6, 9, 1, '#ffffff');
    c.rect(29, 9, 1, 19, '#a9a4bb');
    c.rect(2, 27, 28, 1, '#a9a4bb');
    write(c, 8, 11, '99%', '#33354a');
    c.rect(4, 20, 24, 6, INK);
    c.rect(5, 21, 22, 4, '#fffaf0');
    for (let x = 5; x < 24; x += 4) {
      c.rect(x, 21, 3, 4, '#5fc26a');
      c.rect(x, 21, 3, 1, '#b6f0a0');
    }
    c.rect(25, 21, 1, 4, '#5fc26a');
  },
  door(c) {
    slab(c, 5, 1, 22, 29, CREAM);
    c.rect(8, 3, 16, 27, INK);
    slab(c, 9, 4, 14, 26, ['#7fb0a8', '#4f8a8b', '#35686c']);
    for (const y of [15, 23]) {
      c.rect(11, y, 10, y > 20 ? 5 : 6, '#35686c');
      c.rect(12, y + 1, 9, y > 20 ? 4 : 5, '#5f9c9a');
    }
    c.rect(8, 5, 17, 8, INK);
    c.rect(8, 6, 17, 7, '#fff6ea');
    write(c, 9, 7, 'PULL', RED[2], { font: TINY });
    c.rect(20, 18, 2, 4, GOLD[1]);
    c.rect(20, 18, 1, 1, GOLD[0]);
    // Four hundred foreheads.
    c.rect(13, 14, 3, 1, '#35686c');
  },
  duck(c) {
    ball(c, 16, 22, 12, 7, ['#fff2a8', '#ffd23f', '#e09a26']);
    c.rect(25, 13, 3, 6, '#ffd23f');
    c.rect(27, 12, 2, 4, '#ffd23f');
    c.rect(26, 19, 3, 3, '#e09a26');
    ball(c, 12, 10, 7, 7, ['#fff2a8', '#ffd23f', '#e09a26']);
    c.rect(2, 11, 5, 2, '#ff9445');
    c.rect(3, 13, 5, 1, '#d9642a');
    c.rect(8, 8, 3, 4, '#ffffff');
    c.rect(8, 9, 2, 3, INK);
    line(c, 16, 21, 22, 19, '#e09a26');
    line(c, 16, 22, 21, 24, '#e09a26');
    // It was never off the call.
    for (let a = 0; a < 20; a += 1) c.rect(Math.round(12 - Math.cos((a / 19) * Math.PI) * 7), Math.round(8 - Math.sin((a / 19) * Math.PI) * 6), 2, 2, COAL[1]);
    c.rect(16, 7, 4, 7, INK);
    c.rect(16, 8, 3, 5, RED[1]);
    c.rect(16, 8, 1, 5, RED[0]);
  },
  chair(c) {
    for (let y = 2; y < 20; y += 1) {
      const half = y < 5 ? 4 : y < 9 ? 7 : 6;
      c.rect(16 - half, y, half * 2, 1, COAL[1]);
      c.rect(16 - half, y, 2, 1, RED[1]);
      c.rect(16 + half - 2, y, 2, 1, RED[2]);
    }
    c.rect(14, 5, 4, 14, RED[1]);
    c.rect(14, 5, 1, 14, RED[0]);
    c.rect(12, 4, 8, 3, INK);
    c.rect(12, 4, 8, 2, COAL[0]);
    for (const x of [4, 24]) {
      slab(c, x, 14, 4, 2, COAL);
      c.rect(x + 1, 16, 2, 4, COAL[2]);
    }
    slab(c, 6, 19, 20, 4, COAL);
    // The dent, with the crumbs of 2021.
    c.rect(11, 19, 10, 2, INK);
    c.rect(13, 21, 1, 1, GOLD[1]);
    c.rect(18, 21, 1, 1, GOLD[1]);
    c.rect(15, 23, 2, 4, STEEL[1]);
    c.rect(6, 27, 20, 1, COAL[0]);
    c.rect(15, 27, 2, 2, COAL[1]);
    for (const x of [5, 14, 24]) c.rect(x, 28, 3, 2, COAL[1]);
  },
  cone(c) {
    slab(c, 3, 26, 22, 4, ['#ffb870', '#f07a2c', '#b84f1c']);
    for (let y = 9; y < 26; y += 1) {
      const half = 2 + Math.floor((y - 9) * 0.38);
      const white = (y > 13 && y < 17) || (y > 20 && y < 24);
      c.rect(14 - half, y, half * 2, 1, white ? '#fffaf0' : '#f07a2c');
      c.rect(14 - half, y, 1, 1, white ? '#ffffff' : '#ffb870');
      c.rect(14 + half - Math.ceil(half / 2), y, Math.ceil(half / 2), 1, white ? '#cfc2c4' : '#b84f1c');
    }
    // Cap and tassel. It threw them once, and they came down on somebody else.
    c.rect(10, 7, 8, 3, COAL[2]);
    for (let y = 0; y < 5; y += 1) {
      const half = [3, 8, 12, 8, 3][y];
      c.rect(14 - half, 3 + y, half * 2, 1, y < 2 ? COAL[0] : COAL[1]);
    }
    c.rect(13, 4, 2, 1, GOLD[1]);
    c.rect(4, 6, 1, 6, GOLD[1]);
    c.rect(3, 11, 3, 3, GOLD[2]);
    c.rect(17, 24, 13, 6, INK);
    slab(c, 18, 25, 12, 4, CREAM);
    c.rect(28, 26, 1, 2, WOOD[1]);
    c.rect(22, 25, 2, 4, RED[1]);
  },
  sock(c) {
    const stripes = ['#fff6ea', '#6fb7c9', '#fff6ea', '#f2928a'];
    for (let y = 5; y < 21; y += 1) {
      const color = stripes[Math.floor((y - 5) / 4) % 4];
      c.rect(9, y, 11, 1, color);
      c.rect(18, y, 2, 1, mix(color, '#4a2a55', 0.3));
    }
    for (let y = 21; y < 30; y += 1) {
      const right = [22, 25, 27, 28, 29, 29, 29, 28, 26][y - 21];
      const left = [9, 9, 9, 9, 9, 10, 10, 11, 13][y - 21];
      c.rect(left, y, right - left, 1, y < 25 ? '#6fb7c9' : '#fff6ea');
      c.rect(Math.max(left, 24), y, Math.max(0, right - 24), 1, y < 27 ? RED[1] : RED[2]);
    }
    c.rect(9, 21, 4, 6, RED[1]);
    // In mourning, with a hat for the occasion.
    for (const x of [11, 16]) {
      c.rect(x, 12, 3, 4, '#ffffff');
      c.rect(x, 12, 3, 1, INK);
      c.rect(x + 1, 14, 2, 2, INK);
    }
    c.rect(13, 19, 4, 1, INK);
    c.dot(12, 20, INK);
    c.dot(17, 20, INK);
    slab(c, 9, 1, 11, 4, COAL);
    c.rect(6, 4, 17, 2, COAL[2]);
    c.rect(17, 0, 4, 4, RED[1]);
    c.rect(18, 1, 2, 2, RED[2]);
    return (top) => {
      for (let y = 6; y < 13; y += 1) for (let x = 7; x < 22; x += 1) if ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0) top.dot(x, y, COAL[1]);
      top.rect(11, 16, 1, 2, '#4f86cf');
      top.dot(11, 18, '#8fd0ff');
    };
  },
  router(c) {
    for (const [x, to] of [[6, 3], [16, 16], [25, 28]]) {
      line(c, x, 17, to, 5, COAL[1], 2);
      line(c, x, 17, to, 5, COAL[0]);
    }
    slab(c, 2, 17, 28, 11, COAL);
    c.rect(4, 28, 4, 2, COAL[2]);
    c.rect(24, 28, 4, 2, COAL[2]);
    // It is not asleep.
    ellipse(c, 11, 22, 3, 3, '#ffffff');
    ellipse(c, 20, 22, 3, 3, '#ffffff');
    c.rect(11, 22, 2, 2, INK);
    c.rect(18, 22, 2, 2, INK);
    c.rect(4, 20, 2, 1, '#7be0a5');
    c.rect(4, 22, 2, 1, '#7be0a5');
    c.rect(4, 24, 2, 1, RED[1]);
    c.rect(25, 25, 3, 1, COAL[2]);
    return (top) => {
      for (const [x, y] of [[8, 6], [8, 7], [8, 8], [10, 4], [10, 5], [10, 6], [10, 7], [10, 8], [10, 9], [22, 6], [22, 7], [22, 8]]) top.dot(x, y, '#8fd0ff');
      for (let y = 4; y < 10; y += 1) top.dot(20, y, '#8fd0ff');
    };
  },
  floppy(c) {
    slab(c, 3, 3, 26, 26, BLUE);
    c.rect(27, 3, 2, 1, HOLE);
    c.dot(28, 4, HOLE);
    c.rect(9, 3, 14, 10, STEEL[1]);
    c.rect(9, 3, 14, 1, STEEL[0]);
    c.rect(9, 3, 1, 10, STEEL[0]);
    c.rect(22, 4, 1, 9, STEEL[2]);
    c.rect(17, 5, 3, 6, BLUE[2]);
    c.rect(6, 16, 20, 13, '#fffaf0');
    c.rect(6, 16, 20, 2, RED[1]);
    c.rect(25, 18, 1, 11, '#cfc2b4');
    for (const [y, w] of [[20, 14], [23, 11], [26, 13]]) c.rect(8, y, w, 1, '#8f95ab');
    // Final, final 2, final this one.
    line(c, 8, 20, 21, 20, INK);
    line(c, 8, 23, 18, 23, INK);
    c.rect(4, 26, 1, 2, INK);
  },
  plant(c) {
    const stem = (x, y, w, h) => {
      c.rect(x + 1, y, w - 2, 1, GREEN[1]);
      c.rect(x, y + 1, w, h - 1, GREEN[1]);
      c.rect(x + 1, y + 1, 1, h - 2, GREEN[0]);
      c.rect(x + w - 2, y + 1, 2, h - 1, GREEN[2]);
    };
    stem(12, 3, 8, 18);
    c.rect(7, 13, 6, 3, GREEN[1]);
    stem(5, 7, 4, 9);
    c.rect(19, 11, 6, 3, GREEN[2]);
    stem(23, 5, 4, 9);
    for (const [x, y] of [[14, 6], [17, 9], [14, 12], [16, 16], [7, 10], [25, 8], [14, 18]]) c.dot(x, y, '#fff6ea');
    c.rect(13, 2, 5, 2, '#f0709c');
    c.rect(15, 1, 1, 3, '#ffd84d');
    slab(c, 7, 19, 18, 4, ['#f0a070', '#c9683f', '#8f4329']);
    for (let y = 23; y < 30; y += 1) {
      const cut = Math.floor((y - 21) / 3);
      c.rect(8 + cut, y, 16 - cut * 2, 1, '#c9683f');
      c.rect(8 + cut, y, 1, 1, '#f0a070');
      c.rect(21 - cut, y, 3, 1, '#8f4329');
    }
    // Four, so far.
    for (const x of [11, 13, 15, 17]) c.rect(x, 24, 1, 4, '#fff6ea');
  },
  pigeon(c) {
    line(c, 9, 25, 9, 29, '#ff8a72');
    line(c, 14, 25, 14, 29, '#ff8a72');
    c.rect(6, 29, 4, 1, '#ff8a72');
    c.rect(11, 29, 4, 1, '#ff8a72');
    ball(c, 14, 20, 9, 6, ['#b9c0d6', '#8d95b0', '#646b88']);
    c.rect(21, 17, 8, 3, '#646b88');
    c.rect(23, 20, 5, 2, '#4a4f6a');
    for (let y = 9; y < 17; y += 1) c.rect(6, y, 7 + Math.floor((y - 9) / 2), 1, y < 13 ? '#7d6bb0' : '#4f9a8a');
    for (let y = 9; y < 17; y += 1) c.rect(6, y, 2, 1, y < 13 ? '#a493d6' : '#7fd0b4');
    ball(c, 9, 7, 4, 4, ['#b9c0d6', '#8d95b0', '#646b88']);
    c.rect(2, 7, 4, 2, '#ffb84d');
    c.rect(5, 6, 2, 1, '#ffffff');
    c.rect(7, 5, 3, 3, '#ffffff');
    c.rect(7, 6, 2, 2, RED[1]);
    line(c, 14, 19, 22, 19, '#4a4f6a');
    line(c, 15, 22, 21, 22, '#4a4f6a');
    // The part the ministry has no comment on.
    c.rect(17, 11, 2, 5, GOLD[2]);
    for (const x of [13, 20]) {
      c.rect(x, 7, 4, 5, GOLD[1]);
      c.rect(x + 1, 8, 2, 3, INK);
      c.rect(x, 7, 3, 1, GOLD[0]);
    }
    c.rect(17, 9, 3, 2, GOLD[1]);
    line(c, 9, 3, 11, 0, COAL[0]);
    return (top) => top.rect(11, 0, 2, 2, RED[1]);
  },
  goldfish(c) {
    ellipse(c, 16, 17, 13, 12, '#cdeef5');
    ellipse(c, 16, 17, 13, 12, (u, v) => (v < -0.42 ? '#e6f8fb' : u + v > 0.75 ? '#5fa9cf' : '#8fd0ea'));
    c.rect(4, 12, 25, 1, '#ffffff');
    c.rect(9, 4, 14, 2, '#bfe3ee');
    c.rect(8, 3, 16, 1, '#ffffff');
    ellipse(c, 16, 28, 9, 1, '#d9b36a');
    ball(c, 14, 18, 7, 5, ['#ffc27a', '#ff8a3c', '#d95f22']);
    for (let i = 0; i < 5; i += 1) c.rect(21 + i, 18 - i, 1, 1 + i * 2, i < 4 ? '#ff8a3c' : '#d95f22');
    c.rect(13, 12, 5, 2, '#d95f22');
    // A new face, provided by the state.
    for (const x of [7, 13]) {
      c.rect(x, 14, 5, 5, INK);
      c.rect(x + 1, 15, 3, 3, '#ffffff');
      c.rect(x + 1, 16, 1, 2, INK);
      c.rect(x, 12, 5, 1, INK);
    }
    c.rect(12, 16, 1, 1, INK);
    c.rect(11, 18, 3, 3, '#f2b98a');
    c.rect(9, 21, 7, 2, INK);
    return (top) => {
      top.rect(7, 8, 2, 2, '#ffffff');
      for (const [x, y] of [[23, 14], [25, 11], [22, 9]]) top.dot(x, y, '#ffffff');
    };
  },
  genie(c) {
    ball(c, 15, 21, 9, 5, GOLD);
    line(c, 6, 21, 2, 15, GOLD[1], 3);
    line(c, 6, 20, 2, 14, GOLD[0]);
    for (const [x, y, w, h] of [[23, 15, 6, 2], [27, 16, 2, 7], [22, 23, 6, 2]]) c.rect(x, y, w, h, GOLD[2]);
    c.rect(12, 26, 7, 2, GOLD[2]);
    slab(c, 8, 28, 15, 2, GOLD);
    c.rect(10, 15, 10, 2, GOLD[0]);
    c.rect(11, 14, 8, 1, GOLD[1]);
    c.rect(14, 12, 3, 2, GOLD[2]);
    c.rect(8, 21, 14, 1, '#d0912a');
    c.rect(14, 23, 2, 2, RED[1]);
    // Closed.
    slab(c, 13, 1, 13, 9, CREAM);
    write(c, 16, 3, 'NO', RED[1], { font: TINY });
    line(c, 15, 11, 16, 11, WOOD[1]);
    return (top) => {
      for (const [x, y, w] of [[3, 11, 2], [2, 9, 2], [3, 7, 2], [5, 5, 2], [4, 3, 2], [3, 1, 1]]) top.rect(x, y, w, 2, '#c3a0ff');
    };
  },
  crown(c) {
    ellipse(c, 16, 15, 10, 8, (u) => (u > 0.4 ? '#7a1f43' : '#b8325c'));
    for (let i = 0; i < 5; i += 1) {
      const x = 4 + i * 5;
      const top = [8, 11, 5, 11, 8][i];
      for (let y = top; y < 24; y += 1) {
        const half = Math.min(2, Math.floor((y - top) / 3));
        c.rect(x + 2 - half, y, half * 2 + 1, 1, i > 3 ? GOLD[2] : GOLD[1]);
        c.dot(x + 2 - half, y, GOLD[0]);
      }
      c.rect(x + 1, top - 3, 3, 3, i % 2 ? '#8fd0ff' : RED[1]);
      c.dot(x + 1, top - 3, '#ffffff');
    }
    slab(c, 4, 20, 25, 8, GOLD);
    c.rect(5, 26, 23, 1, GOLD[2]);
    c.rect(5, 22, 23, 1, GOLD[0]);
    for (const [x, color] of /** @type {[number, string][]} */ ([[7, '#5fae5a'], [15, RED[1]], [23, '#5fae5a']])) {
      c.rect(x, 23, 3, 3, color);
      c.dot(x, 23, '#ffffff');
    }
    c.rect(11, 24, 2, 1, '#ffffff');
    c.rect(20, 24, 1, 1, '#ffffff');
  },
  gravestone(c) {
    for (let y = 2; y < 28; y += 1) {
      const cut = y < 10 ? Math.round(9 - Math.sqrt(81 - (10 - y) ** 2)) : 0;
      c.rect(5 + cut, y, 22 - cut * 2, 1, STONE[1]);
      c.rect(5 + cut, y, 2, 1, STONE[0]);
      c.rect(24 - cut, y, 3, 1, STONE[2]);
    }
    c.rect(11, 3, 9, 1, STONE[0]);
    write(c, 8, 10, 'BRB', '#3a3448');
    c.rect(10, 20, 11, 1, STONE[2]);
    c.rect(12, 22, 7, 1, STONE[2]);
    line(c, 22, 4, 20, 8, STONE[2]);
    for (let x = 2; x < 30; x += 1) c.rect(x, 26 - (x * 7) % 3, 1, 4 + (x * 7) % 3, x % 3 ? GREEN[1] : GREEN[2]);
    for (let x = 3; x < 30; x += 4) c.dot(x, 27, GREEN[0]);
    // Somebody still brings flowers.
    c.rect(24, 21, 3, 3, '#f0709c');
    c.dot(25, 22, '#ffd84d');
    c.rect(6, 22, 3, 3, '#ffd84d');
    c.dot(7, 23, '#d97a2c');
  },
  parcel(c) {
    for (let i = 0; i < 7; i += 1) c.rect(5 - Math.floor(i / 2) + 1, 5 + i, 22 + Math.floor(i / 2) * 2 - 2, 1, '#e2b57c');
    slab(c, 2, 11, 28, 18, ['#dcae74', '#c08d52', '#8f6238']);
    c.rect(2, 11, 28, 1, INK);
    c.rect(13, 5, 6, 6, '#f0dcae');
    c.rect(13, 12, 6, 5, '#e3cb98');
    // It has had time to make a window.
    c.rect(4, 15, 9, 5, INK);
    for (const x of [5, 9]) {
      c.rect(x, 16, 3, 3, '#ffe07a');
      c.dot(x + 1, 17, INK);
    }
    slab(c, 18, 19, 10, 7, CREAM);
    c.rect(20, 21, 5, 1, '#8f95ab');
    c.rect(20, 23, 6, 1, '#8f95ab');
    c.rect(4, 23, 8, 4, RED[1]);
    c.rect(5, 24, 6, 1, '#ffd8d0');
    c.rect(5, 26, 4, 1, '#ffd8d0');
    c.rect(22, 13, 5, 4, BLUE[1]);
    c.rect(23, 14, 3, 2, '#fff6ea');
  },
  snowglobe(c) {
    ellipse(c, 16, 13, 12, 12, (u, v) => (u + v > 0.8 ? '#6f8fc4' : v > 0.35 ? '#8b8fa3' : '#a9c6ea'));
    c.rect(6, 20, 20, 1, '#fff6ea');
    // Level three. The car is here somewhere.
    c.rect(9, 6, 7, 8, INK);
    c.rect(9, 6, 6, 7, BLUE[1]);
    write(c, 11, 7, 'P', '#ffffff', { font: TINY });
    c.rect(11, 14, 2, 6, STEEL[2]);
    c.rect(15, 16, 11, 4, INK);
    c.rect(17, 13, 7, 4, INK);
    c.rect(18, 14, 5, 2, '#cdeef5');
    c.rect(15, 17, 11, 2, RED[1]);
    c.rect(15, 17, 11, 1, RED[0]);
    c.rect(16, 19, 2, 2, INK);
    c.rect(22, 19, 2, 2, INK);
    slab(c, 5, 24, 22, 3, WOOD);
    slab(c, 3, 27, 26, 3, WOOD);
    c.rect(12, 25, 8, 3, GOLD[1]);
    return (top) => {
      for (const [x, y] of [[8, 16], [20, 5], [23, 9], [18, 10], [15, 3], [25, 14], [6, 11], [21, 12], [7, 19], [12, 22], [20, 22], [16, 22]]) top.dot(x, y, '#ffffff');
      top.rect(8, 4, 2, 1, '#ffffff');
      top.rect(7, 5, 1, 2, '#ffffff');
    };
  },
  mug(c) {
    c.rect(23, 13, 6, 3, CREAM[1]);
    c.rect(27, 14, 3, 9, CREAM[2]);
    c.rect(23, 22, 6, 3, CREAM[2]);
    slab(c, 4, 9, 20, 21, CREAM);
    c.rect(21, 10, 3, 20, CREAM[2]);
    c.rect(5, 28, 18, 2, CREAM[2]);
    ellipse(c, 14, 9, 9, 2, '#fffdf6');
    ellipse(c, 14, 9, 8, 1, '#6b3f26');
    write(c, 7, 15, '#2', RED[1]);
    c.rect(8, 25, 10, 1, '#8f95ab');
    return (top) => {
      for (const x of [9, 14, 19]) for (let y = 1; y < 6; y += 1) top.dot(x + (Math.floor(y / 2) % 2), y, y < 3 ? '#8b84a0' : '#c9c3d6');
    };
  },
  crystal(c) {
    ball(c, 16, 13, 12, 12, ['#b9a4f2', '#7a5fc4', '#4c3a8c']);
    c.rect(6, 7, 1, 3, '#f1eaff');
    c.dot(7, 6, '#f1eaff');
    // One moment, please.
    const ring = [[15, 5], [20, 7], [22, 12], [20, 17], [15, 19], [10, 17], [8, 12], [10, 7]];
    ring.forEach(([x, y], i) => c.rect(x, y, 3, 3, mix('#7a5fc4', '#ffffff', ((i + 1) / 8) ** 1.4)));
    c.rect(10, 24, 13, 2, GOLD[1]);
    c.rect(10, 24, 10, 1, GOLD[0]);
    c.rect(8, 26, 17, 2, GOLD[2]);
    for (const x of [6, 15, 24]) c.rect(x, 28, 3, 2, GOLD[1]);
  },
  umbrella(c) {
    for (let y = 3; y < 17; y += 1) {
      const half = Math.round(Math.sqrt(Math.max(0, 1 - ((17 - y) / 14.5) ** 2)) * 14);
      for (let x = 16 - half; x <= 16 + half - 1; x += 1) {
        const panel = Math.min(4, Math.floor(((x - 16 + half) / (half * 2)) * 5));
        c.dot(x, y, [RED[0], '#fff6ea', RED[1], '#e9d6d0', RED[2]][panel]);
      }
    }
    for (let i = 0; i < 5; i += 1) c.rect(4 + i * 6, 16, 2, 1, HOLE);
    c.rect(15, 1, 2, 2, STEEL[1]);
    c.rect(15, 17, 2, 10, WOOD[1]);
    c.rect(15, 17, 1, 10, WOOD[0]);
    c.rect(15, 27, 2, 2, WOOD[1]);
    c.rect(16, 28, 5, 2, WOOD[1]);
    c.rect(20, 25, 2, 4, WOOD[2]);
    // Ventilation.
    for (const [x, y, w, h] of [[6, 9, 5, 5], [16, 5, 5, 5], [22, 11, 5, 4]]) {
      c.rect(x + 1, y, w - 2, h, HOLE);
      c.rect(x, y + 1, w, h - 2, HOLE);
    }
  },
  rock(c) {
    for (let y = 8; y < 30; y += 1) {
      const t = (y - 8) / 21;
      const left = Math.round(16 - 13 * Math.sqrt(t) * (t > 0.85 ? 0.96 : 1) - (y % 7 === 0 ? 1 : 0) + 1);
      const right = Math.round(18 + 11 * t ** 0.38 - (y % 5 === 0 ? 1 : 0));
      for (let x = left; x <= right; x += 1) {
        const u = (x - left) / (right - left) + t * 0.5;
        c.dot(x, y, u < 0.32 ? STONE[0] : u > 1.05 ? STONE[2] : STONE[1]);
      }
    }
    line(c, 21, 10, 19, 14, STONE[2]);
    for (const [x, y, w] of [[7, 25, 3], [24, 19, 3], [20, 27, 4]]) c.rect(x, y, w, 1, STONE[2]);
    for (const [x, y, dx] of [[11, 17, 1], [20, 16, 0]]) {
      ellipse(c, x, y, 4, 4, INK);
      ellipse(c, x, y, 3, 3, '#ffffff');
      c.rect(x - 1 + dx, y, 3, 3, INK);
      c.dot(x - 1 + dx, y, '#ffffff');
    }
    c.rect(13, 24, 6, 1, INK);
    c.dot(12, 23, INK);
    c.dot(19, 23, INK);
  },
  cassette(c) {
    slab(c, 2, 6, 28, 21, COAL);
    c.rect(4, 8, 24, 12, '#fff6ea');
    c.rect(4, 8, 24, 2, '#f0709c');
    c.rect(4, 10, 24, 1, '#ffd84d');
    c.rect(24, 12, 3, 5, RED[1]);
    write(c, 5, 12, 'C', RED[2], { font: TINY });
    c.rect(9, 12, 14, 7, INK);
    for (const x of [12, 20]) {
      ellipse(c, x, 15, 2, 2, '#ffffff');
      c.dot(x, 15, INK);
      c.dot(x + 1, 14, INK);
    }
    c.rect(15, 13, 2, 5, '#8a5a3c');
    c.rect(24, 12, 4, 5, '#fff6ea');
    for (let i = 0; i < 5; i += 1) c.rect(9 - Math.floor(i / 2), 22 + i, 14 + Math.floor(i / 2) * 2, 1, COAL[0]);
    c.rect(11, 24, 2, 2, INK);
    c.rect(19, 24, 2, 2, INK);
    for (const [x, y] of [[3, 7], [28, 7], [3, 25], [28, 25]]) c.dot(x, y, STEEL[1]);
    return (top) => {
      // The tape has opinions about being rewound.
      line(top, 16, 28, 20, 30, '#8a5a3c');
      line(top, 20, 30, 25, 29, '#8a5a3c');
      line(top, 25, 29, 28, 30, '#8a5a3c');
    };
  },
  clock(c) {
    for (const [x, y] of [[6, 5], [22, 5]]) ball(c, x, y, 4, 3, GOLD);
    c.rect(13, 2, 3, 5, STEEL[1]);
    c.rect(11, 1, 7, 2, STEEL[0]);
    line(c, 6, 27, 4, 29, COAL[1], 2);
    line(c, 21, 27, 23, 29, COAL[1], 2);
    ball(c, 14, 17, 12, 11, RED);
    ellipse(c, 14, 17, 9, 8, INK);
    ellipse(c, 14, 17, 8, 8, '#fffaf0');
    for (const [x, y] of [[14, 10], [14, 24], [7, 17], [21, 17]]) c.rect(x, y, 1, 1, COAL[1]);
    for (const [x, y] of [[10, 11], [18, 11], [10, 23], [18, 23]]) c.dot(x, y, '#a9a4bb');
    // Eleven, roughly.
    for (const x of [9, 16]) {
      c.dot(x, 15, INK);
      c.rect(x + 1, 16, 2, 1, INK);
      c.dot(x + 3, 15, INK);
    }
    ellipse(c, 14, 20, 1, 1, INK);
    return (top) => {
      top.sprite(27, 7, ['ZZZZ', '..Z.', '.Z..', 'ZZZZ'], { palette: { Z: '#8fd0ff' } });
      top.sprite(28, 1, ['ZZZZ', '..Z.', '.Z..', 'ZZZZ'], { palette: { Z: '#8fd0ff' } });
    };
  },
  key(c) {
    /** @type {Shades} */
    const bone = ['#ffffff', '#efe6d2', '#c2b49c'];
    ball(c, 16, 9, 8, 7, bone);
    c.rect(11, 14, 10, 4, bone[1]);
    c.rect(19, 14, 2, 4, bone[2]);
    c.rect(10, 8, 4, 4, INK);
    c.rect(17, 8, 4, 4, INK);
    c.dot(12, 10, RED[1]);
    c.dot(19, 10, RED[1]);
    c.rect(15, 12, 2, 2, INK);
    for (const x of [12, 14, 16, 18]) c.rect(x, 16, 1, 2, INK);
    c.rect(14, 18, 4, 1, GOLD[2]);
    c.rect(14, 19, 4, 11, GOLD[1]);
    c.rect(14, 19, 1, 11, GOLD[0]);
    c.rect(17, 19, 1, 11, GOLD[2]);
    c.rect(18, 23, 6, 2, GOLD[1]);
    c.rect(18, 27, 7, 3, GOLD[1]);
    c.rect(22, 25, 2, 1, GOLD[2]);
    c.rect(21, 27, 1, 2, INK);
    c.rect(12, 20, 8, 1, GOLD[2]);
  },
  stamp(c) {
    slab(c, 2, 19, 28, 11, CREAM);
    write(c, 11, 21, 'NO', RED[1]);
    c.rect(4, 22, 5, 1, '#a9a4bb');
    c.rect(4, 24, 4, 1, '#a9a4bb');
    c.rect(4, 26, 5, 1, '#a9a4bb');
    c.rect(24, 26, 4, 1, '#a9a4bb');
    c.rect(6, 17, 21, 2, INK);
    ball(c, 16, 4, 5, 3, WOOD);
    for (let y = 7; y < 12; y += 1) {
      const half = [3, 2, 2, 3, 4][y - 7];
      c.rect(16 - half, y, half * 2 + 1, 1, WOOD[1]);
      c.rect(16 - half, y, 1, 1, WOOD[0]);
      c.rect(16 + half - 1, y, 2, 1, WOOD[2]);
    }
    slab(c, 6, 11, 21, 4, WOOD);
    slab(c, 7, 15, 19, 2, RED);
  },
  captcha(c) {
    c.rect(2, 1, 28, 29, '#ffffff');
    c.rect(29, 2, 1, 28, '#cfc2b4');
    c.rect(3, 2, 26, 3, BLUE[1]);
    c.rect(4, 3, 14, 1, '#dcecff');
    for (let row = 0; row < 3; row += 1) for (let column = 0; column < 3; column += 1) {
      const x = 3 + column * 9;
      const y = 6 + row * 8;
      c.rect(x, y, 8, 7, row === 2 ? '#7d8a90' : '#a9d6ea');
      if (row === 1) c.rect(x, y + 3, 8, 4, GREEN[1]);
      if (row === 0 && column === 0) c.rect(x + 1, y + 1, 4, 2, '#ffffff');
      if (row === 2) c.rect(x + 2, y + 3, 4, 1, '#ffffff');
    }
    // Across two squares, of course.
    c.rect(17, 7, 7, 14, INK);
    c.rect(20, 21, 2, 8, INK);
    for (const [y, color] of /** @type {[number, string][]} */ ([[8, RED[1]], [12, GOLD[1]], [16, '#5fc26a']])) c.rect(19, y, 3, 3, color);
    c.rect(20, 6, 1, 23, '#ffffff');
    c.rect(12, 13, 17, 1, '#ffffff');
    c.rect(3, 6, 5, 5, BLUE[1]);
    c.dot(4, 8, '#ffffff');
    c.dot(5, 9, '#ffffff');
    c.dot(6, 8, '#ffffff');
    c.dot(7, 7, '#ffffff');
  },
  terms(c) {
    c.rect(6, 5, 20, 21, '#f3e3bd');
    c.rect(6, 5, 2, 21, '#fff6dc');
    c.rect(24, 5, 2, 21, '#cbb387');
    slab(c, 4, 2, 24, 4, ['#fff6dc', '#e8d3a2', '#a98c5c']);
    c.rect(4, 2, 2, 4, '#a98c5c');
    c.rect(26, 2, 2, 4, '#a98c5c');
    slab(c, 4, 25, 24, 4, ['#fff6dc', '#e8d3a2', '#a98c5c']);
    c.rect(4, 25, 2, 4, '#a98c5c');
    c.rect(26, 25, 2, 4, '#a98c5c');
    for (let y = 8; y < 24; y += 2) c.rect(9, y, [13, 14, 12, 14, 13, 9, 8, 6][(y - 8) / 2], 1, '#7a6a55');
    ellipse(c, 21, 21, 3, 3, RED[1]);
    ellipse(c, 20, 20, 1, 1, RED[0]);
    c.rect(19, 24, 2, 4, RED[2]);
    c.rect(22, 24, 2, 3, RED[2]);
    // He signed here.
    line(c, 9, 23, 11, 21, BLUE[2]);
    line(c, 11, 21, 13, 23, BLUE[2]);
    line(c, 13, 23, 15, 21, BLUE[2]);
  },
  bomb(c) {
    ball(c, 14, 19, 11, 11, ['#6a6f8a', '#33354a', '#1f1e30']);
    ellipse(c, 9, 13, 2, 2, '#c9cde0');
    c.rect(8, 12, 2, 1, '#ffffff');
    for (let i = 0; i < 5; i += 1) c.rect(17 + i, 9 - i + 1, 5, 1, STEEL[i > 2 ? 1 : 2]);
    c.rect(20, 5, 5, 1, STEEL[0]);
    line(c, 23, 4, 26, 3, '#d9b36a', 1);
    line(c, 26, 3, 27, 5, '#d9b36a', 1);
    // Not today. Probably.
    c.sprite(10, 17, ['W.W..W.W', '.W....W.', 'W.W..W.W', '........', '.WWWWWW.'], { palette: { W: '#fff6ea' } });
    return (top) => {
      top.rect(27, 5, 2, 2, '#ffffff');
      top.rect(27, 7, 2, 1, '#ffd84d');
      for (const [x, y] of [[30, 6], [25, 7], [30, 3], [28, 9], [30, 9], [25, 9], [28, 3]]) top.dot(x, y, '#ffb03a');
      for (const [x, y] of [[29, 8], [26, 6], [29, 4]]) top.dot(x, y, '#ffe07a');
    };
  },
  foilhat(c) {
    for (let y = 6; y < 23; y += 1) {
      const half = Math.round(2 + ((y - 6) / 17) ** 0.75 * 10);
      for (let x = 16 - half; x < 16 + half; x += 1) {
        const crease = (x * 5 + y * 3 + ((x * y) % 7)) % 11;
        const u = (x - 16) / half;
        c.dot(x, y, crease < 2 ? '#ffffff' : crease > 8 ? STEEL[2] : u > 0.45 ? '#8b90a8' : u < -0.4 ? STEEL[0] : STEEL[1]);
      }
    }
    // Ear flaps, for the ears.
    slab(c, 3, 21, 26, 4, RED);
    for (let x = 5; x < 28; x += 4) c.rect(x, 22, 2, 2, '#fff6ea');
    slab(c, 3, 25, 5, 4, STEEL);
    slab(c, 24, 25, 5, 4, STEEL);
    ball(c, 16, 4, 3, 3, ['#ffffff', '#ffb3c7', '#e0708f']);
    line(c, 21, 10, 26, 5, STEEL[1]);
    return (top) => {
      top.rect(26, 3, 2, 2, RED[1]);
      for (const [x, y] of [[29, 1], [30, 3], [29, 6]]) top.dot(x, y, '#ffd84d');
      top.rect(5, 29, 1, 2, RED[1]);
      top.rect(26, 29, 1, 2, RED[1]);
    };
  },
  fox(c) {
    for (let y = 1; y < 31; y += 1) {
      const half = y < 18 ? 14 : 14 - Math.round(((y - 18) / 13) ** 1.6 * 11);
      c.rect(16 - half, y, half * 2, 1, WOOD[2]);
      c.rect(17 - half, y, half * 2 - 2, 1, y % 5 ? WOOD[1] : '#96622f');
    }
    c.rect(3, 1, 26, 1, WOOD[0]);
    /** @type {Shades} */
    const fur = ['#ffb066', '#ef7f2e', '#b9551c'];
    for (let i = 0; i < 9; i += 1) {
      const wide = Math.min(7, 2 + i);
      c.rect(6, 2 + i, wide + 1, 1, INK);
      c.rect(25 - wide, 2 + i, wide + 1, 1, INK);
      c.rect(6, 2 + i, wide, 1, fur[1]);
      c.rect(26 - wide, 2 + i, wide, 1, fur[2]);
      if (i > 2) {
        c.rect(7, 2 + i, wide - 3, 1, '#4a2a34');
        c.rect(28 - wide, 2 + i, wide - 3, 1, '#4a2a34');
      }
    }
    for (let y = 9; y < 25; y += 1) {
      const half = y < 17 ? 9 : Math.max(2, 9 - Math.round((y - 17) * 0.95));
      c.rect(16 - half, y, half * 2, 1, fur[1]);
      c.rect(16 - half, y, 2, 1, fur[0]);
      c.rect(14 + half, y, 2, 1, fur[2]);
    }
    for (let y = 16; y < 25; y += 1) {
      const half = Math.max(2, 9 - Math.round((y - 16) * 0.9));
      c.rect(16 - half, y, Math.max(1, half - 2), 1, '#fff6ea');
      c.rect(18, y, Math.max(1, half - 2), 1, '#e3d3c9');
    }
    // Both eyes were in the box marked "owl".
    ellipse(c, 11, 13, 3, 3, '#ffffff');
    ellipse(c, 21, 12, 3, 3, '#ffffff');
    ellipse(c, 11, 13, 3, 3, (u, v) => (u * u + v * v > 0.75 ? INK : '#ffffff'));
    ellipse(c, 21, 12, 3, 3, (u, v) => (u * u + v * v > 0.75 ? INK : '#ffffff'));
    c.rect(10, 14, 2, 2, INK);
    c.rect(22, 10, 2, 2, INK);
    c.rect(14, 19, 4, 3, INK);
    c.rect(14, 19, 1, 1, '#8b84a0');
    c.rect(12, 24, 8, 1, INK);
    c.rect(13, 25, 1, 1, '#ffffff');
    c.rect(18, 25, 1, 1, '#ffffff');
    c.rect(15, 25, 3, 4, '#f2707c');
    c.rect(16, 25, 1, 3, '#c94a5c');
  },
  baguette(c) {
    for (let y = 3; y < 30; y += 1) {
      const left = 2 + (y < 6 ? 6 - y : 0) + (y % 9 === 0 ? 1 : 0) + (y > 26 ? y - 26 : 0);
      const right = 29 - (y < 5 ? 5 - y : 0) - (y % 7 === 0 ? 1 : 0) - (y > 25 ? (y - 25) * 2 : 0);
      c.rect(left, y, right - left + 1, 1, STONE[1]);
      c.rect(left, y, 2, 1, STONE[0]);
      c.rect(right - 1, y, 2, 1, STONE[2]);
    }
    for (const [x, y, w] of [[4, 7, 6], [20, 24, 6], [5, 24, 3], [22, 28, 2]]) c.rect(x, y, w, 1, STONE[2]);
    // Lying where it fell, still in one piece.
    const at = (i) => [7 + i, 24 - i];
    for (let i = 0; i < 18; i += 1) {
      const [x, y] = at(i);
      const r = i < 2 || i > 15 ? 2 : 3;
      ellipse(c, x + 1, y + 1, r + 1, r + 1, '#5f5870');
    }
    for (let i = 0; i < 18; i += 1) {
      const [x, y] = at(i);
      const r = i < 2 || i > 15 ? 2 : 3;
      ellipse(c, x, y, r, r, (u, v) => (u + v > 0.45 ? '#a8622a' : u + v < -0.5 ? '#ffd9a0' : '#d98f3f'));
    }
    for (let i = 3; i < 17; i += 4) {
      const [x, y] = at(i);
      line(c, x - 2, y - 1, x + 1, y + 1, '#ffe9b8', 1);
      line(c, x - 2, y, x + 1, y + 2, '#8a5228', 1);
    }
    // And something that tried to eat it.
    c.sprite(21, 19, ['.WWW.', 'W...W', 'W.W.W', 'W.WW.', '.W...'], { palette: { W: STONE[0] } });
    c.sprite(5, 9, ['.WW.', 'W..W', 'W.W.'], { palette: { W: STONE[0] } });
  },
  remote(c) {
    slab(c, 9, 2, 14, 28, COAL);
    for (const [x, y] of [[9, 2], [22, 2], [9, 29], [22, 29]]) c.dot(x, y, HOLE);
    c.rect(13, 2, 6, 1, RED[2]);
    c.rect(11, 4, 1, 22, COAL[0]);
    ellipse(c, 16, 13, 5, 5, INK);
    ellipse(c, 16, 13, 4, 4, RED[2]);
    ball(c, 16, 12, 4, 4, RED);
    c.rect(14, 9, 2, 1, '#ffd8d0');
    c.rect(13, 23, 7, 3, STEEL[2]);
    c.rect(13, 23, 7, 1, STEEL[1]);
    c.rect(15, 24, 3, 1, INK);
    return (top) => {
      for (const [x, y] of [[4, 12], [4, 13], [5, 9], [6, 8], [5, 16], [6, 17], [27, 12], [27, 13], [26, 9], [25, 8], [26, 16], [25, 17]]) top.rect(x, y, 1, 1, '#ff8a72');
    };
  },
  ladder(c) {
    for (const x of [5, 23]) {
      c.rect(x, 1, 4, 29, WOOD[1]);
      c.rect(x, 1, 1, 29, WOOD[0]);
      c.rect(x + 3, 1, 1, 29, WOOD[2]);
    }
    // Where the others used to be.
    for (const [y, left, right] of [[3, 3, 2], [17, 2, 3], [24, 3, 2]]) {
      for (let i = 0; i < 3; i += 1) {
        c.rect(9, y + i, left - (i === 1 ? 0 : i ? 2 : 1), 1, i ? WOOD[1] : WOOD[0]);
        const w = right - (i === 1 ? 0 : i ? 1 : 2);
        c.rect(23 - w, y + i, w, 1, i ? WOOD[1] : WOOD[0]);
      }
    }
    c.rect(9, 9, 14, 3, WOOD[1]);
    c.rect(9, 9, 14, 1, WOOD[0]);
    c.rect(9, 11, 14, 1, WOOD[2]);
    // Somebody got this far, and then took it off.
    c.rect(13, 8, 6, 5, BLUE[2]);
    c.rect(13, 8, 5, 4, BLUE[1]);
    c.rect(13, 8, 5, 1, BLUE[0]);
    for (let y = 13; y < 29; y += 1) {
      const half = y < 25 ? 2 + Math.floor((y - 12) / 5) : 29 - y;
      for (let x = 16 - half; x < 16 + half; x += 1) c.dot(x, y, (x + y) % 6 < 2 ? '#fff6ea' : x > 16 ? BLUE[2] : BLUE[1]);
    }
  },
  microwave(c) {
    slab(c, 1, 7, 30, 21, CREAM);
    c.rect(3, 9, 17, 17, INK);
    c.rect(4, 10, 15, 15, '#4a3a2c');
    c.rect(5, 11, 13, 13, '#8a6430');
    ellipse(c, 11, 22, 5, 1, '#c98f3c');
    c.rect(8, 17, 7, 4, '#e6e9f5');
    c.rect(9, 21, 5, 1, '#a9adc1');
    c.rect(8, 16, 7, 1, '#e8672a');
    c.rect(20, 10, 1, 15, STEEL[2]);
    c.rect(22, 9, 8, 7, INK);
    c.rect(23, 11, 1, 1, '#7be0a5');
    c.rect(23, 13, 1, 1, '#7be0a5');
    c.sprite(25, 10, ['GGG', '..G', '.G.', '.G.', '.G.'], { palette: { G: '#7be0a5' } });
    for (let y = 18; y < 24; y += 2) for (let x = 23; x < 29; x += 2) c.dot(x, y, COAL[1]);
    c.rect(22, 25, 7, 2, STEEL[1]);
    c.rect(4, 28, 3, 2, COAL[1]);
    c.rect(25, 28, 3, 2, COAL[1]);
    return (top) => {
      for (const [x, y] of [[9, 13], [9, 12], [12, 14], [12, 13], [15, 13], [15, 12]]) top.dot(x, y, '#d9b98a');
      line(top, 6, 11, 5, 14, '#c9a063');
    };
  },
  cat(c) {
    // This much of it can be drawn.
    c.rect(8, 16, 12, 3, RED[1]);
    c.rect(8, 16, 12, 1, RED[0]);
    c.rect(18, 17, 2, 2, RED[2]);
    ball(c, 14, 20, 2, 2, GOLD);
    c.dot(14, 21, INK);
    c.rect(22, 25, 7, 1, INK);
    c.rect(21, 26, 9, 2, BLUE[1]);
    c.rect(21, 26, 9, 1, BLUE[0]);
    c.rect(20, 28, 11, 2, BLUE[2]);
    return (top) => {
      const faint = '#d9d3e6';
      dashes(top, [[7, 13], [7, 2], [11, 6], [16, 6], [20, 2], [20, 13]], faint);
      dashes(top, [[8, 20], [5, 24], [4, 30], [20, 30]], faint);
      dashes(top, [[20, 24], [24, 21], [26, 16], [24, 12], [27, 9]], faint);
      for (const x of [10, 16]) top.rect(x, 9, 2, 2, '#7be0a5');
      top.rect(13, 12, 2, 1, '#f2928a');
    };
  },
};

/** @param {string} id @returns {Canvas} */
function lotCanvas(id) {
  const c = createCanvas(SIZE, SIZE);
  const finish = DRAW[id](c);
  c.recolor((color) => (color === HOLE ? '' : color));
  const edge = [];
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) {
    if (!c.at(x, y) && (c.at(x - 1, y) || c.at(x + 1, y) || c.at(x, y - 1) || c.at(x, y + 1))) edge.push([x, y]);
  }
  for (const [x, y] of edge) c.dot(x, y, INK);
  if (finish) finish(c);
  return c;
}

// ---- The room -----------------------------------------------------------------------------

/** Where the plinth ends and the lot begins, and how much larger the lot is than the room. */
const STAGE = { x: 120, top: 74, scale: 2 };
const SIGN = { x: 168, y: 25, width: 44, height: 42 };

/** Folds of heavy cloth, gathered at `knot` rows from the top. @param {Canvas} c */
function curtain(c, edge, side) {
  for (let y = 0; y < ROOM.height; y += 1) {
    const tied = y < 52 ? 1 - Math.sin((y / 52) * (Math.PI / 2)) ** 3 * 0.55 : 0.45 + Math.min(1, (y - 52) / 40) * 0.2;
    const wide = Math.round(edge * tied);
    for (let i = 0; i < wide; i += 1) {
      const fold = Math.sin((i / wide) * 15 + side);
      const x = side > 0 ? ROOM.width - 1 - i : i;
      c.dot(x, y, i === wide - 1 ? INK : fold > 0.45 ? '#c23a4a' : fold > -0.35 ? '#9c2a40' : '#701d36');
    }
  }
  const x = side > 0 ? ROOM.width - 14 : 0;
  c.rect(x, 50, 14, 4, INK);
  c.rect(x, 51, 14, 2, GOLD[1]);
  c.rect(x, 52, 14, 1, GOLD[2]);
}

/** Loose bread seen from behind, with the light of the stage on the crust. @param {Canvas} c */
function crowd(c) {
  /** @type {[string, number, number][]} */
  const seats = [['croissant', 2, 86], ['toast', 58, 88], ['donut', 164, 88], ['bagel', 212, 85], ['rye', 30, 82], ['cinnamon', 86, 91], ['king', 188, 81], ['toast', 134, 92]];
  // Hands first, so that heads cover the sticks.
  const paddle = (x, y, text) => {
    c.rect(x + 4, y + 9, 3, 20, INK);
    c.rect(x + 5, y + 9, 1, 20, WOOD[1]);
    c.box(x, y, 11, 10, '#fff6ea', INK);
    c.rect(x + 1, y + 8, 9, 1, '#cfc2b4');
    write(c, x + 2, y + 2, text, RED[2], { font: TINY });
  };
  paddle(19, 67, '07');
  paddle(199, 66, '92');
  for (const [id, x, y] of seats) {
    const rows = breadRows(id);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) c.sprite(x + dx, y + dy, rows, { scale: 2, tint: () => '#7a4a78' });
    c.sprite(x, y, rows, { scale: 2, tint: () => '#2a1732' });
  }
  // There is always one filming it.
  c.box(156, 80, 14, 9, '#8fd0ff', INK);
  c.rect(161, 82, 4, 5, '#ffe9a8');
  c.rect(157, 81, 1, 1, RED[1]);
}

/** @param {Canvas} c */
function auctioneer(c) {
  const rows = breadRows('toast');
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.sprite(39 + dx, 36 + dy, rows, { scale: 2, tint: () => INK });
  c.sprite(39, 36, rows, { scale: 2 });
  // A bow tie and a monocle: that is the whole licence.
  c.sprite(46, 53, ['KK...KK...', 'KRKKKRK...', 'KRRRRRK...', 'KRKKKRK...', 'KK...KK...'], { palette: { K: INK, R: RED[1] } });
  ellipse(c, 57, 46, 3, 3, (u, v) => (u * u + v * v > 0.6 ? GOLD[1] : ''));
  line(c, 60, 48, 60, 54, GOLD[2]);
  // Going once.
  line(c, 63, 50, 70, 41, INK, 3);
  line(c, 64, 50, 71, 41, WOOD[0]);
  c.box(66, 33, 14, 8, WOOD[1], INK);
  c.rect(67, 34, 12, 1, WOOD[0]);
  c.rect(69, 34, 1, 6, GOLD[1]);
  c.rect(76, 34, 1, 6, GOLD[1]);
  c.box(31, 60, 40, 5, WOOD[1], INK);
  c.rect(32, 61, 38, 1, WOOD[0]);
  c.box(34, 64, 34, 36, WOOD[2], INK);
  c.rect(35, 65, 3, 34, WOOD[1]);
  c.box(42, 69, 18, 14, WOOD[1], INK);
  c.sprite(47, 71, ['..GG..', '.GGGG.', 'GGGGGG', 'GGGGGG', '.GGGG.', '.G..G.', 'GG..GG'], { palette: { G: GOLD[1] } });
}

/** The same evening every week: only what is on the plinth and the number on the sign ever change. */
const room = (() => {
  let drawn = '';
  return () => {
    if (drawn) return drawn;
    const c = createCanvas(ROOM.width, ROOM.height);
    c.rect(0, 0, ROOM.width, 80, '#4a2c56');
    for (let x = 6; x < ROOM.width; x += 38) {
      c.rect(x, 18, 30, 54, '#3f2549');
      c.rect(x + 1, 19, 29, 53, '#543463');
      c.rect(x + 2, 20, 27, 51, '#4a2c56');
    }
    c.rect(0, 74, ROOM.width, 2, '#7a5080');
    c.rect(0, 76, ROOM.width, 4, '#38203f');
    c.rect(0, 80, ROOM.width, 20, '#6b4038');
    for (let y = 80; y < ROOM.height; y += 5) c.rect(0, y, ROOM.width, 1, '#4f2c30');
    for (let i = 0; i < 24; i += 1) c.rect((i * 41 + 9) % ROOM.width, 80 + (i % 4) * 5, 1, 5, '#4f2c30');
    // One lamp, and everything in it looks expensive.
    for (let y = 0; y < ROOM.height; y += 1) {
      const half = 12 + y * 0.46;
      for (let x = Math.ceil(STAGE.x - half); x < STAGE.x + half; x += 1) {
        const near = 1 - Math.abs(x - STAGE.x) / half;
        const step = near > 0.6 ? 0.34 : near > 0.28 ? 0.24 : 0.12;
        c.dot(x, y, mix(c.at(x, y), '#ffe9b0', step));
      }
    }
    ellipse(c, STAGE.x, 90, 58, 8, (_u, _v, x, y) => mix(c.at(x, y) || INK, '#ffe9b0', 0.22));
    c.box(80, STAGE.top, 80, 6, STONE[1], INK);
    c.rect(81, STAGE.top + 1, 78, 2, STONE[0]);
    c.box(87, STAGE.top + 5, 66, 30, STONE[1], INK);
    c.rect(88, STAGE.top + 6, 64, 1, STONE[2]);
    c.rect(88, STAGE.top + 7, 3, 28, STONE[0]);
    c.rect(145, STAGE.top + 7, 7, 28, STONE[2]);
    // The sign stands on an easel that has been to better sales.
    line(c, SIGN.x + 6, 60, SIGN.x + 1, 99, INK, 3);
    line(c, SIGN.x + 36, 60, SIGN.x + 41, 99, INK, 3);
    line(c, SIGN.x + 7, 60, SIGN.x + 2, 99, WOOD[1]);
    line(c, SIGN.x + 37, 60, SIGN.x + 42, 99, WOOD[1]);
    c.box(SIGN.x, SIGN.y, SIGN.width, SIGN.height, GOLD[1], INK);
    c.rect(SIGN.x + 1, SIGN.y + 1, SIGN.width - 2, 1, GOLD[0]);
    c.rect(SIGN.x + 1, SIGN.y + SIGN.height - 2, SIGN.width - 2, 1, GOLD[2]);
    c.box(SIGN.x + 2, SIGN.y + 3, SIGN.width - 4, SIGN.height - 6, '#fff6ea', GOLD[2]);
    write(c, SIGN.x + 13, SIGN.y + 6, 'LOT', RED[2]);
    auctioneer(c);
    curtain(c, 40, 0);
    curtain(c, 40, 1);
    for (let x = 0; x < ROOM.width; x += 1) {
      const drop = 10 + Math.round(Math.abs(Math.sin((x / 30) * Math.PI)) * 5);
      const fold = Math.sin(x / 2.4);
      c.rect(x, 0, 1, drop, fold > 0.4 ? '#c23a4a' : fold > -0.4 ? '#9c2a40' : '#701d36');
      c.rect(x, drop, 1, 2, x % 3 ? GOLD[1] : GOLD[2]);
      c.rect(x, drop + 2, 1, 1, INK);
    }
    crowd(c);
    drawn = c.svg();
    return drawn;
  };
})();

/** The whole scene as SVG, in cells of the room. @param {string} id @param {number} number */
function auctionScene(id, number) {
  const top = createCanvas(ROOM.width, ROOM.height);
  const digits = String(number);
  write(top, SIGN.x + Math.round((SIGN.width - digits.length * 18 + 3) / 2), SIGN.y + 15, digits, INK, { scale: 3 });
  const size = SIZE * STAGE.scale;
  return `${room()}${top.svg()}${lotCanvas(id).svg({ x: STAGE.x - size / 2, y: STAGE.top + 1 - size, size: STAGE.scale })}`;
}

module.exports = { auctionScene, lotCanvas, SIZE, ROOM, DRAWN: Object.keys(DRAW) };
