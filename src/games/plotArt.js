// @ts-check
// How the plot looks: the land itself, what stands on it, and what time of day it is. The sun is always top left,
// so everything is lit from there and throws its shadow down to the right.
const { createCanvas, breadRows, mix } = require('./pixelArt');

const SCENE = { width: 240, height: 128, lawn: 66 };
const INK = '#1c1220';

// ---- Small tools --------------------------------------------------------------------------

/** @typedef {ReturnType<typeof createCanvas>} Canvas */

const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  1: ['.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
};

/** @param {Canvas} c */
function write(c, x, y, text, color, scale = 1) {
  [...text].forEach((letter, index) => {
    if (FONT[letter]) c.sprite(x + index * 6 * scale, y, FONT[letter], { palette: { '#': color }, scale });
  });
}

/** @param {Canvas} c */
function line(c, x0, y0, x1, y1, color, thick = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i += 1) c.rect(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), thick, thick, color);
}

/**
 * Fills an ellipse, one colour or one decided for every cell from -1 to 1 across and down.
 * @param {Canvas} c
 * @param {string | ((u: number, v: number, x: number, y: number) => string)} color
 */
function ellipse(c, cx, cy, rx, ry, color) {
  for (let y = Math.floor(-ry); y <= ry; y += 1) for (let x = Math.floor(-rx); x <= rx; x += 1) {
    const u = x / (rx + 0.3);
    const v = y / (ry + 0.3);
    if (u * u + v * v <= 1) c.dot(cx + x, cy + y, typeof color === 'string' ? color : color(u, v, cx + x, cy + y));
  }
}

/** A round thing with light on its upper left. @param {Canvas} c */
function ball(c, cx, cy, rx, ry, [light, mid, dark], outline = INK) {
  ellipse(c, cx, cy, rx + 1, ry + 1, outline);
  ellipse(c, cx, cy, rx, ry, (u, v) => (u + v > 0.55 ? dark : u + v < -0.62 ? light : mid));
}

/** The shade a thing throws on whatever it stands on. @param {Canvas} c */
function shadow(c, cx, cy, rx, ry, strength = 0.32) {
  ellipse(c, cx, cy, rx, ry, (_u, _v, x, y) => {
    const under = c.at(x, y);
    return under && mix(under, '#1b2a3c', strength);
  });
}

/** A sprite with a dark line round it, so it stands out from the grass. @param {Canvas} c */
function cutout(c, x, y, rows, palette, { outline = INK, flip = false } = {}) {
  const drawn = flip ? rows.map((row) => [...row].reverse().join('')) : rows;
  drawn.forEach((row, line_) => [...row].forEach((key, column) => {
    if (key === '.') return;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.dot(x + column + dx, y + line_ + dy, outline);
  }));
  c.sprite(x, y, drawn, { palette });
}

/** Steps in between, so a gradient breaks up softly and not into confetti. @param {string[]} colors */
const ramp = (colors, steps) => Array.from({ length: steps }, (_, index) => {
  const at = (index / (steps - 1)) * (colors.length - 1);
  const from = Math.min(colors.length - 2, Math.floor(at));
  return mix(colors[from], colors[from + 1], at - from);
});

// ---- The time of day ----------------------------------------------------------------------

const PHASES = {
  dawn: { sky: ['#7f8fd0', '#e8a9b8', '#ffd9b0'], hills: '#9a8cb4', light: [1, 0.9, 0.93], cloud: '#ffe9e0', shade: '#e3b9c4', lamps: 0 },
  day: { sky: ['#5fb4e6', '#93d0ef', '#d8f1f4'], hills: '#8fbfca', light: [1, 1, 1], cloud: '#ffffff', shade: '#cfe6f0', lamps: 0 },
  dusk: { sky: ['#5b4a92', '#d9718a', '#ffb976'], hills: '#8a5f92', light: [0.95, 0.74, 0.76], cloud: '#ffc9a8', shade: '#c7788f', lamps: 0.6 },
  night: { sky: ['#141637', '#232a5c', '#3f4686'], hills: '#2c3163', light: [0.42, 0.47, 0.72], cloud: '#4a5290', shade: '#363d74', lamps: 1 },
};

/** The hour in UTC is close enough for land nobody has surveyed. */
function phaseOf(now) {
  const hour = new Date(now).getUTCHours();
  if (hour >= 7 && hour < 17) return 'day';
  if (hour >= 5 && hour < 7) return 'dawn';
  return hour >= 17 && hour < 20 ? 'dusk' : 'night';
}

/** @param {Canvas} c */
function cloud(c, x, y, w, color, shade) {
  c.rect(x + 2, y + 6, w - 4, 1, shade);
  c.rect(x, y + 3, w, 3, color);
  c.rect(x + 1, y + 5, w - 2, 1, shade);
  c.rect(x + Math.floor(w * 0.12), y + 1, Math.floor(w * 0.4), 3, color);
  c.rect(x + Math.floor(w * 0.4), y, Math.floor(w * 0.32), 4, color);
}

/** @param {Canvas} c */
function drawSky(c, phase) {
  const { sky, cloud: white, shade } = PHASES[phase];
  c.fade(0, 0, SCENE.width, 54, ramp(sky, 9));
  c.rect(0, 54, SCENE.width, SCENE.height, sky[sky.length - 1]);
  if (phase === 'night') {
    for (let i = 0; i < 70; i += 1) c.dot((i * 47 + 13) % SCENE.width, (i * 31 + 3) % 44, i % 5 ? '#6f78b8' : '#ffffff');
    for (const [x, y] of [[58, 9], [109, 26], [206, 14]]) {
      c.rect(x - 1, y, 3, 1, '#ffffff');
      c.rect(x, y - 1, 1, 3, '#ffffff');
    }
    c.glow(22, 15, 26, '#8f9ae0', 0.4);
    ellipse(c, 22, 15, 8, 8, (u, v) => (u + v > 0.5 ? '#c9c7c0' : '#f4f0d8'));
    for (const [x, y, r] of [[19, 12, 1], [25, 17, 2], [20, 19, 1]]) ellipse(c, x, y, r, r, '#d3cfba');
  } else {
    const [x, y] = phase === 'day' ? [22, 14] : [20, 34];
    c.glow(x, y, 34, '#fff2c0', 0.5);
    ellipse(c, x, y, 8, 8, phase === 'day' ? '#fff2a8' : '#ffe08a');
    ellipse(c, x - 1, y - 1, 5, 5, '#fffbe0');
  }
  cloud(c, 60, 10, 30, white, shade);
  cloud(c, 196, 8, 34, white, shade);
  cloud(c, 84, 25, 20, mix(white, sky[1], 0.35), mix(shade, sky[1], 0.35));
}

// ---- The land -----------------------------------------------------------------------------

// High enough to be seen over a castle wall, and flat enough on top to write on.
const hillTop = (x) => Math.round(57 - 25 * Math.exp(-(((x - 107) / 39) ** 4)) - 3 * Math.exp(-(((x - 236) / 40) ** 2)) - 4 * Math.exp(-(((x + 4) / 40) ** 2)));
const farTop = (x) => Math.round(45 - Math.sin(x / 23) * 4 - Math.sin(x / 9 + 1) * 1.5);

/** @type {[number, number, number, number][]} x, width, height and the kind of roof */
const TOWN = [[140, 7, 9, 1], [147, 6, 13, 0], [153, 8, 8, 1], [161, 5, 17, 2], [167, 8, 10, 1], [175, 6, 14, 0], [181, 9, 8, 1], [190, 7, 11, 1], [198, 6, 7, 0], [205, 8, 9, 1]];
const TOWN_FOOT = 56;
/** Lit glass. The evening darkens every colour on the land but this one. */
const LAMP = '#ffe07b';

/** The town everybody else lives in. @param {Canvas} c */
function drawTown(c, haze, lamps) {
  const wall = mix('#7d6a88', haze, 0.45);
  const roof = mix('#6a4a66', haze, 0.4);
  const lit = mix('#a390ac', haze, 0.4);
  for (const [x, w, h, kind] of TOWN) {
    const top = TOWN_FOOT - h;
    c.rect(x, top, w, h, wall);
    c.rect(x, top, 1, h, lit);
    if (kind === 1) for (let i = 0; i < Math.ceil(w / 2); i += 1) c.rect(x - 1 + i, top - i, w + 2 - i * 2, 1, roof);
    if (kind === 0) c.rect(x - 1, top - 1, w + 2, 2, roof);
    if (kind === 2) {
      for (let i = 0; i < 8; i += 1) c.rect(x + Math.floor(i / 3), top - i, w - Math.floor(i / 3) * 2, 1, roof);
      c.rect(x + 2, top - 11, 1, 4, roof);
      c.rect(x + 1, top - 10, 3, 1, roof);
    } else if (lamps) for (let y = top + 3; y < TOWN_FOOT - 2; y += 5) c.rect(x + 2 + ((x + y) % 2) * 2, y, 2, 2, LAMP);
  }
  // Somebody else's bakery, open late.
  c.rect(178, TOWN_FOOT - 19, 2, 6, roof);
  for (const [x, y, r] of [[180, 35, 1], [182, 31, 2], [186, 27, 2]]) ellipse(c, x, y, r, r, mix('#ffffff', haze, 0.45));
}

/** The neighbour, who has noticed. @param {Canvas} c */
function drawNeighbour(c) {
  c.rect(226, 40, 14, 34, '#b7a7a0');
  c.rect(226, 40, 1, 34, INK);
  c.rect(227, 40, 1, 34, '#d6c8bd');
  for (let i = 0; i < 9; i += 1) c.rect(222 + i, 40 - i, 20, 1, i % 3 === 2 ? '#5d4660' : '#745a72');
  for (let i = 0; i < 9; i += 1) c.dot(221 + i, 40 - i, INK);
  c.rect(222, 41, 18, 1, INK);
  c.box(230, 46, 9, 11, '#ffe9a8', INK);
  c.rect(231, 47, 2, 9, '#d06a6a');
  c.rect(237, 47, 1, 9, '#d06a6a');
  // Half a face, all of the attention.
  c.rect(233, 50, 4, 6, '#e2b08a');
  c.rect(233, 49, 4, 1, '#6b4a34');
  c.dot(233, 52, INK);
  c.dot(235, 52, INK);
}

const PATH = { from: [118, 131], bend: [100, 96], to: [54, 88] };

/** For each cell of the lawn: how far along the path it is, and how close to the edge. Worked out once. */
const pathCells = (() => {
  /** @type {{ x: number, y: number, t: number, edge: number }[] | undefined} */
  let cells;
  return () => {
    if (cells) return cells;
    cells = [];
    const steps = Array.from({ length: 81 }, (_, index) => {
      const t = index / 80;
      const [x, y] = [0, 1].map((axis) => (1 - t) ** 2 * PATH.from[axis] + 2 * t * (1 - t) * PATH.bend[axis] + t * t * PATH.to[axis]);
      return { t, x, y, rx: 17 - 11 * t, ry: 6 - 4.2 * t };
    });
    for (let y = 82; y < SCENE.height; y += 1) for (let x = 40; x < 150; x += 1) {
      let best = { t: 0, edge: Infinity };
      for (const step of steps) {
        const edge = Math.hypot((x - step.x) / step.rx, (y - step.y) / step.ry);
        if (edge < best.edge) best = { t: step.t, edge };
      }
      if (best.edge <= 1) cells.push({ x, y, ...best });
    }
    return cells;
  };
})();

/** @param {Canvas} c */
function drawLawn(c) {
  const { width, height, lawn } = SCENE;
  for (let x = 0; x < width; x += 1) {
    const top = hillTop(x);
    c.rect(x, top, 1, lawn + 6 - top, '#7fb870');
    c.rect(x, top, 1, 1, '#a9d88a');
    if (x > 122) c.rect(x, top + 3, 1, lawn + 6 - top, '#74ab69');
  }
  c.fade(0, lawn, width, height - lawn, ramp(['#9ad67a', '#84c66c', '#6fb562', '#5ea35a', '#4d9053'], 9));
  for (let i = 0; i < 90; i += 1) {
    const x = (i * 53 + 7) % width;
    const y = lawn + 8 + ((i * 37) % (height - lawn - 10));
    const near = (y - lawn) / (height - lawn);
    c.rect(x, y, near > 0.5 ? 2 : 1, 1, i % 2 ? '#a6de83' : '#478a4e');
    if (near > 0.45) c.dot(x + (i % 2 ? 0 : 1), y - 1, i % 2 ? '#a6de83' : '#478a4e');
  }
  for (const [x, y, color] of /** @type {[number, number, string][]} */ ([[10, 94, '#fff6ea'], [66, 97, '#ffd84d'], [148, 82, '#fff6ea'], [146, 121, '#ffd84d'], [4, 113, '#ffd84d'], [232, 88, '#f59ac0'], [134, 90, '#f59ac0'], [94, 125, '#fff6ea']])) {
    c.rect(x - 1, y, 3, 1, color);
    c.rect(x, y - 1, 1, 3, color);
    c.dot(x, y, color === '#ffd84d' ? '#d97a2c' : '#ffd84d');
  }
}

/** Long grass right in front of whoever is looking. @param {Canvas} c */
function foreground(c) {
  for (const [middle, reach, tall] of [[-1, 9, 9], [150, 9, 5], [238, 27, 11], [201, 7, 4]]) for (let i = -reach; i <= reach; i += 1) {
    const h = Math.round((tall - ((i * i * 5 + reach) % 4)) * (1 - (i / (reach + 1)) ** 2));
    for (let up = 0; up < h; up += 1) {
      const lean = Math.round((i / reach) * (up / 3));
      c.rect(middle + i + lean, SCENE.height - 1 - up, up > h - 3 ? 1 : 2, 1, i % 3 ? '#38784a' : '#4f9a55');
    }
  }
}

/** @param {Canvas} c @param {(cell: { t: number, edge: number, x: number, y: number }) => string} color */
const layPath = (c, color) => { for (const cell of pathCells()) c.dot(cell.x, cell.y, color(cell)); };

const BRICK = { light: '#c96a52', body: '#a94f3d', dark: '#7a3328' };

// ---- What stands on it --------------------------------------------------------------------

/** Two flat colours and the light side of a roof. @param {Canvas} c */
function house(c, x, foot, w, { glass = '#8fd0ff', wall = '#f2dcae', roof = '#c2553f', door = '#4f8a8b' } = {}) {
  const tall = Math.round(w * 0.56);
  const top = foot - tall;
  const rise = Math.round(w * 0.42);
  const over = Math.max(1, Math.round(w / 12));
  if (w > 12) {
    const chimney = Math.max(3, Math.round(w / 7));
    c.box(x + w - chimney * 2, top - rise - 1, chimney, rise, BRICK.body, INK);
    c.rect(x + w - chimney * 2 - 1, top - rise - 2, chimney + 2, 2, INK);
  }
  c.box(x, top, w, tall, wall, INK);
  for (let y = top + 4; y < foot - 1; y += 4) c.rect(x + 1, y, w - 2, 1, mix(wall, '#a9834e', 0.35));
  c.rect(x + w - Math.max(2, Math.round(w / 8)), top, Math.max(1, Math.round(w / 8) - 1), tall - 1, mix(wall, '#7a5a5a', 0.45));
  c.rect(x + 1, top + 1, w - 2, 1, mix(wall, '#6b4a4a', 0.5));
  for (let i = 0; i <= rise; i += 1) {
    const inset = Math.round((i / rise) * w * 0.34);
    const left = x - over + inset;
    const wide = w + over * 2 - inset * 2;
    c.rect(left, top - i, wide, 1, i % 3 === 0 ? mix(roof, INK, 0.3) : roof);
    if (i % 3 !== 0) for (let tile = left + 2 + (i % 2) * 2; tile < left + wide - 2; tile += 5) c.dot(tile, top - i, mix(roof, INK, 0.25));
    c.rect(left + Math.floor(wide * 0.78), top - i, Math.ceil(wide * 0.22), 1, mix(roof, INK, 0.28));
    c.dot(left, top - i, INK);
    c.dot(left + wide - 1, top - i, INK);
    if (i === rise) c.rect(left, top - i, wide, 1, INK);
    if (i === rise - 1) c.rect(left + 1, top - i, wide - 2, 1, mix(roof, '#ffffff', 0.35));
  }
  c.rect(x - over, top + 1, w + over * 2, 1, INK);
  const dw = Math.max(2, Math.round(w * 0.2));
  const dh = Math.max(3, Math.round(tall * 0.6));
  const dx = x + Math.round(w * 0.56);
  if (w > 12) {
    c.box(dx, foot - dh, dw, dh, door, INK);
    c.dot(dx + dw - 2, foot - Math.ceil(dh / 2), '#ffd84d');
    const size = Math.max(5, Math.round(w * 0.26));
    const wy = top + Math.max(3, Math.round(tall * 0.25));
    c.box(x + Math.round(w * 0.14), wy, size, size, glass, INK);
    if (glass !== LAMP) c.rect(x + Math.round(w * 0.14) + 1, wy + 1, size - 2, 1, '#d8f4ff');
    if (size > 7) {
      c.rect(x + Math.round(w * 0.14) + Math.floor(size / 2), wy, 1, size, '#fff6ea');
      c.rect(x + Math.round(w * 0.14), wy + Math.floor(size / 2), size, 1, '#fff6ea');
      c.box(x + Math.round(w * 0.14) - 1, wy + size - 1, size + 2, 3, '#a56a42', INK);
      for (let i = 0; i < size; i += 2) c.dot(x + Math.round(w * 0.14) + i, wy + size - 2, ['#f0709c', '#ffd84d'][(i / 2) % 2]);
    }
  } else c.rect(dx, foot - dh, dw, dh - 1, INK);
}

const FLAMINGO = ['..PPP........', '.PPKPP.......', '.LPPPP.......', 'WWK.PP.......', '.K..PP.......', '...PPP.......', '..PPP........', '..PP.........', '..PP...PPP...', '..PPPPPPPPPP.', '..LPPDDPPPPDD', '...LPPPPPPDD.', '....DDDDDD...'];
const TIRED = ['.....PPP...', '..PPPPPPPP.', '.PPLPPDPPDD', 'PPLPPPPPDD.', 'PP.DDDDDD..', 'PP.........', 'PP.........', 'PP.........', 'PPP........', 'PPPK.......', '.LPPKW.....', '..PPWW.....'];
const FLAMINGO_COLORS = { P: '#ff7fb0', L: '#ffb3d0', D: '#d94f88', W: '#fff6ea', K: '#2b1626' };

const GNOME = [
  '........RR..........', '.......RRRR.........', '......LRRRr.........', '......LRRRRr........', '.....LRRRRRr........', '.....LRRRRRRr.......', '....LRRRRRRRr.......',
  '....LRRRRRRRRr......', '...LRRRRRRRRRRr.....', '...LRRRRRRRRRRrr....', '..rrrrrrrrrrrrrrr...', '...BBBBFFFFBBBBB....', '...FFBBBFFBBBFFF....', '..FFWWKKFFWWKKFFF...',
  '..FFWWKKFFWWKKFFF...', '..FFFFFNNNFFFFFFF...', '..WWFFFNNNNFFFFWW...', '..WWWWWWNNWWWWWWW...', '..WWWWWWWWWWWWWWW...', '...WWWKKKKKWWWWS....', '...UWWWWWWWWWWSU....', '..UUUWWWWWWWWSUUU...',
  '..UUUUWWWWWWSUUUU...', '..UUUUUWWWWSUUUUV...', '..FFUUUUWWSUUUUFF...', '..FFKKKKYYYKKKKFF...', '...UUUUUYYYUUUUV....', '...UUUUUU.UUUUUV....', '...TTTTT...TTTTT....', '..TTTTTT...TTTTTT...',
];
const GNOME_COLORS = { R: '#e0483f', L: '#ff8a72', r: '#a82c34', B: '#8f8299', F: '#f2b98a', W: '#fffaf0', S: '#d3c9d8', K: '#241628', N: '#e8857a', U: '#4b74c4', V: '#35529a', Y: '#ffd84d', T: '#6b4329' };

const GOOSE = ['..WWW..........', '.WWKW..........', 'OOWWW..........', '..WWW..........', '...WW..........', '...WW.....WW...', '...WWWWWWWWWWW.', '...WWWWWWWWWWS.', '...WWWWSSSSSS..', '....WWWWWWSS...', '.....WWWSS.....', '......O..O.....', '.....OO.OO.....'];
const GOOSE_COLORS = { W: '#fffdf6', S: '#cfd0df', K: INK, O: '#ff9445' };
const RACCOON = ['.GG......GG.....', '.GDGGGGGGDG.....', '.GGGGGGGGGG.....', '.WKKKGGKKKW.....', '.KKWKGGKWKK.....', '..GKKWWKKG....DD', '..WWWKKWWW...GG.', '...GGGGGG...DD..', '..GGGGGGGG.GG...', '..GGLLLLGGGDD...', '..GGLLLLGGG.....', '..KK.KK.KK......'];
const RACCOON_COLORS = { G: '#8b8fa3', D: '#4a4c5e', K: '#262634', W: '#f4f2f8', L: '#c9cad6' };
const MAYOR = ['.K..K........', '.KKKK........', 'KGKKGK.......', 'KKKPKK.......', '.KWWK........', '.RKKKK.......', '.KRRKKK......', '.KKKRRKK...K.', '.KKKKYRK...K.', '.KKKKKKKK.KK.', '.KWKKWKKKKK..'];
const MAYOR_COLORS = { K: '#4a4362', G: '#7be0a5', P: '#f2928a', W: '#fffaf0', R: '#e0483f', Y: '#ffd84d' };
const DUCK = ['..YYY.....', '.YYKY.....', 'OOYYY.....', '..YY...Y..', '.RYYYYYYY.', '.RYYYDDY..', '..YYYYY...', '...O.O....'];
const DUCK_COLORS = { Y: '#ffd84d', K: INK, O: '#ff8a3c', D: '#e0aa3e', R: '#e0483f' };
const PIGEON = ['.GG....', 'YGG....', '.PGGGG.', '..GGGGG', '...O...'];
const PIGEON_COLORS = { G: '#7d8398', P: '#8f6fa8', Y: '#ffb84d', O: '#ff8a72' };

/** @param {Canvas} c */
function secondMoon(c) {
  ball(c, 158, 18, 15, 15, ['#fffdf0', '#f0ead0', '#c4bdb4'], '#8c8698');
  for (const [x, y, r] of [[152, 14, 3], [163, 21, 4], [153, 25, 2], [165, 10, 2], [159, 13, 1]]) {
    ellipse(c, x, y, r, Math.max(1, r - 1), '#c9c0b0');
    ellipse(c, x + 1, y + 1, Math.max(0, r - 1), Math.max(0, r - 2), '#ddd5c0');
  }
  // Somebody has been up there with a flag and a very small amount of pride.
  line(c, 168, 0, 168, 8, INK);
  c.rect(169, 0, 7, 5, '#e0483f');
  c.rect(171, 1, 3, 3, '#f3bd6b');
}

/** @type {Record<string, (c: Canvas, scene: { bread: string, lamps: number }) => void>} */
const DRAW = {
  kite(c) {
    // Flown nose first into a cloud that was here before it.
    line(c, 134, 26, 148, 69, '#fff6ea');
    for (let x = 0; x < 27; x += 1) {
      const half = x > 17 ? Math.round((27 - x) * 1.05) : Math.round(x * 0.56);
      c.rect(126 + x, 21 - half - 1, 1, half * 2 + 3, INK);
      c.rect(126 + x, 21 - half, 1, half + 1, x > 17 ? '#ffd84d' : '#ff6a5a');
      c.rect(126 + x, 22, 1, half, x > 17 ? '#d9a02e' : '#b8323a');
    }
    line(c, 126, 21, 112, 27, INK);
    for (const [x, y, color] of /** @type {[number, number, string][]} */ ([[121, 23, '#8fd0ff'], [116, 25, '#ffd84d'], [111, 28, '#ff8fb0']])) {
      c.rect(x - 1, y - 2, 3, 2, color);
      c.rect(x - 1, y + 1, 3, 2, color);
      c.dot(x, y, INK);
    }
    /** @type {[string, number][]} */
    const layers = [['#a3b4cc', 2], ['#f7fbff', 0]];
    for (const [color, dy] of layers) {
      ellipse(c, 152, 23 + dy, 9, 7, color);
      ellipse(c, 164, 18 + dy, 12, 11, color);
      ellipse(c, 178, 24 + dy, 9, 6, color);
      c.rect(149, 24 + dy, 33, 6, color);
    }
    line(c, 156, 16, 161, 18, INK, 2);
    line(c, 173, 16, 168, 18, INK, 2);
    c.rect(159, 20, 2, 3, INK);
    c.rect(169, 20, 2, 3, INK);
    c.rect(162, 26, 6, 1, INK);
    c.rect(161, 27, 1, 1, INK);
    c.rect(168, 27, 1, 1, INK);
    for (const [x, y] of [[145, 12], [142, 29], [147, 33]]) c.rect(x, y, 3, 2, '#f7fbff');
  },
  balloon(c) {
    line(c, 158, 47, 158, 74, '#e8d6b0');
    line(c, 159, 47, 159, 74, '#8a6a44');
    ellipse(c, 158, 17, 16, 16, INK);
    for (let i = 0; i < 9; i += 1) c.rect(158 - 10 + i, 30 + i, 21 - i * 2, 1, INK);
    const stripes = ['#e0483f', '#ffd84d', '#e0483f', '#fff6ea', '#e0483f', '#ffd84d', '#e0483f'];
    for (let y = -15; y <= 23; y += 1) {
      const half = y <= 11 ? Math.floor(Math.sqrt(Math.max(0, 15.2 ** 2 - y * y))) : Math.max(3, 10 - Math.floor((y - 11) * 0.75));
      if (y > 19) break;
      for (let x = -half; x <= half; x += 1) {
        const color = stripes[Math.min(6, Math.floor(((Math.asin(x / (half + 0.5)) / Math.PI) + 0.5) * 7))];
        c.dot(158 + x, 17 + y, x + y * 0.6 > half * 0.62 ? mix(color, '#5a1f48', 0.32) : x + y < -half * 0.95 ? mix(color, '#ffffff', 0.35) : color);
      }
    }
    line(c, 154, 37, 154, 41, INK);
    line(c, 162, 37, 162, 41, INK);
    c.rect(157, 36, 3, 3, '#ff9445');
    c.box(152, 41, 13, 8, '#b98a52', INK);
    c.rect(153, 42, 11, 1, '#e0b878');
    for (let x = 154; x < 164; x += 3) c.rect(x, 44, 1, 3, '#8a5f34');
  },
  moon(c) {
    for (const x of [150, 156]) line(c, x, 28, x - 4, 72, '#d9a35e');
    for (let y = 31; y < 72; y += 4) c.rect(Math.round(150 - (y - 28) / 11), y, 7, 1, '#f3bd6b');
    secondMoon(c);
  },
  circle(c) {
    for (let y = 33; y < 56; y += 1) for (let x = 82; x < 134; x += 1) {
      if (y > hillTop(x) + 1 && Math.abs(x - 108) <= 22 + (y - 33) * 0.2) c.dot(x, y, (x + y * 2) % 4 ? '#e8c65a' : '#d3a93e');
    }
    // A face from another world. It took them eleven light years.
    ellipse(c, 108, 43, 18, 8, '#8a6426');
    ellipse(c, 108, 43, 15, 6, (_u, _v, x, y) => ((x + y * 2) % 4 ? '#f3d980' : '#e0bd58'));
    c.rect(100, 39, 4, 3, '#8a6426');
    c.rect(113, 39, 4, 3, '#8a6426');
    for (const [x, y, w] of [[98, 43, 3], [100, 44, 3], [102, 45, 13], [114, 44, 3], [116, 43, 3], [104, 46, 9]]) c.rect(x, y, w, 1, '#8a6426');
  },
  letters(c) {
    [...'MINE'].forEach((letter, index) => {
      const x = 83 + index * 13;
      const y = [36, 35, 35, 37][index];
      line(c, x + 1, y + 12, x + 1, y + 18, '#6b4a34');
      line(c, x + 8, y + 12, x + 8, y + 18, '#6b4a34');
      // A solid dark edge on the right and below keeps M and N open.
      write(c, x + 1, y + 1, letter, '#2f5a48', 2);
      write(c, x, y, letter, '#ffffff', 2);
    });
  },
  picket(c) {
    for (const y of [63, 69]) {
      c.rect(0, y, SCENE.width, 2, '#dfe3ee');
      c.rect(0, y + 2, SCENE.width, 1, '#8f9ab0');
    }
    for (let x = 1; x < SCENE.width; x += 6) {
      c.dot(x + 1, 57, '#ffffff');
      c.rect(x, 58, 3, 16, '#ffffff');
      c.rect(x + 2, 59, 1, 15, '#c3cadb');
      c.rect(x + 3, 59, 1, 15, '#7f93a0');
    }
    c.rect(0, 74, SCENE.width, 2, '#5f9d5b');
  },
  wall(c) {
    c.rect(0, 56, SCENE.width, 20, '#9a94a6');
    for (let x = 0; x < SCENE.width; x += 14) {
      c.rect(x, 50, 9, 7, INK);
      c.rect(x + 1, 51, 7, 6, '#9a94a6');
      c.rect(x + 1, 51, 7, 1, '#cbc6d3');
      c.rect(x + 7, 52, 1, 5, '#746e84');
      c.rect(x + 9, 56, 5, 1, INK);
      c.rect(x + 9, 57, 5, 1, '#cbc6d3');
    }
    for (let row = 0; row < 4; row += 1) for (let x = (row % 2) * 6; x < SCENE.width; x += 12) {
      c.rect(x, 60 + row * 4, 1, 4, '#746e84');
      c.rect(x + 1, 63 + row * 4, 11, 1, '#746e84');
      if ((x * 7 + row * 5) % 11 < 3) c.rect(x + 2, 60 + row * 4, 9, 2, '#aea9b8');
    }
    c.rect(0, 75, SCENE.width, 2, '#4f8a50');
    // Arrow slits, and a banner in the colour of people who own a wall.
    for (const x of [130, 214]) c.rect(x, 61, 2, 8, INK);
    c.box(94, 57, 13, 15, '#a83a5c', INK);
    c.rect(95, 58, 11, 2, '#ffd84d');
    c.sprite(98, 62, ['.YY.', 'YYYY', 'YYYY', '.YY.'], { palette: { Y: '#ffd84d' } });
    c.rect(99, 70, 3, 2, '#9a94a6');
  },
  dish(c) {
    shadow(c, 200, 84, 22, 3);
    // Three legs, one box of electronics nobody understands.
    line(c, 188, 64, 178, 82, INK, 2);
    line(c, 189, 64, 200, 82, INK, 2);
    line(c, 188, 62, 188, 83, '#8b84a0', 2);
    c.box(179, 76, 10, 8, '#6c7590', INK);
    c.rect(181, 78, 2, 2, '#7be0a5');
    c.rect(184, 78, 3, 1, '#c9cad6');
    // Seen from the side and a little from the front, aimed over the fence.
    ellipse(c, 185, 50, 14, 19, INK);
    ellipse(c, 185, 50, 13, 18, (u, v) => (u + v < -0.7 ? '#aab2c8' : '#7d86a0'));
    ellipse(c, 189, 50, 12, 19, INK);
    ellipse(c, 189, 50, 11, 18, '#ffffff');
    ellipse(c, 188, 50, 9, 16, (u, v) => (u + v > 0.6 ? '#eef0f8' : u + v < -0.5 ? '#a9b2c9' : '#cbd2e2'));
    ellipse(c, 188, 50, 5, 9, (u, v) => (u + v > 0.3 ? '#dfe3ef' : '#b4bcd0'));
    ellipse(c, 188, 50, 1, 2, '#8790a8');
    line(c, 192, 34, 206, 49, '#4d5468');
    line(c, 192, 66, 206, 51, '#4d5468');
    c.box(204, 47, 6, 6, '#e0483f', INK);
    for (const [r, color] of /** @type {[number, string][]} */ ([[5, '#ffd84d'], [9, '#ffb84d'], [13, '#ff9445']])) {
      for (let a = -7; a <= 7; a += 1) c.rect(Math.round(209 + Math.cos(a / 9) * r), Math.round(50 + Math.sin(a / 9) * r), 1, 1, color);
    }
  },
  lighthouse(c) {
    shadow(c, 206, 84, 22, 3);
    for (let y = 36; y < 82; y += 1) {
      const half = 5 + Math.round((y - 36) / 11);
      const red = Math.floor((y - 36) / 8) % 2 === 1;
      c.rect(198 - half - 1, y, half * 2 + 3, 1, INK);
      c.rect(198 - half, y, half * 2 + 1, 1, red ? '#d9433c' : '#fffaf0');
      c.rect(198 - half, y, 2, 1, red ? '#ff8a72' : '#ffffff');
      c.rect(198 + half - 2, y, 3, 1, red ? '#a02c34' : '#cfc6d6');
    }
    c.box(189, 33, 19, 4, '#4d5468', INK);
    c.box(193, 23, 11, 11, '#ffe9a8', INK);
    c.rect(198, 24, 1, 9, '#c98a57');
    c.rect(196, 27, 5, 4, '#fffbe0');
    for (let i = 0; i < 6; i += 1) c.rect(192 + i, 22 - i, 13 - i * 2, 1, i ? '#a02c34' : INK);
    c.rect(198, 13, 1, 4, INK);
    c.box(195, 73, 7, 10, '#5a3423', INK);
    c.rect(196, 48, 4, 5, INK);
    c.rect(197, 49, 2, 3, '#8fd0ff');
    // The only rocks it has ever protected anybody from.
    ball(c, 183, 81, 5, 3, ['#b9b4c4', '#8f899c', '#6a6478']);
    ball(c, 213, 81, 6, 3, ['#b9b4c4', '#8f899c', '#6a6478']);
  },
  volcano(c) {
    shadow(c, 204, 84, 34, 4);
    for (const [x, y, r] of [[196, 27, 5], [201, 20, 7], [194, 14, 5], [206, 11, 8], [215, 5, 6]]) {
      ellipse(c, x + 1, y + 1, r, r - 1, '#4f4658');
      ellipse(c, x, y, r - 1, r - 2, '#7d7288');
      ellipse(c, x - 1, y - 1, Math.max(1, r - 3), Math.max(1, r - 4), '#a89cb0');
    }
    for (let y = 32; y < 84; y += 1) {
      const t = (y - 32) / 52;
      const left = Math.round(196 - 8 - 22 * t ** 1.35 + Math.sin(y * 1.3));
      const right = Math.round(196 + 8 + 23 * t ** 1.35 + Math.sin(y * 1.7));
      c.rect(left - 1, y, right - left + 3, 1, INK);
      c.rect(left, y, right - left + 1, 1, '#6e4a4a');
      c.rect(left, y, Math.max(2, Math.round((right - left) * 0.2)), 1, '#98695c');
      c.rect(Math.round(right - (right - left) * 0.34), y, Math.round((right - left) * 0.34) + 1, 1, '#4a3040');
    }
    for (const [x, y] of [[182, 62], [178, 74], [189, 52], [207, 70], [212, 78], [204, 55]]) c.rect(x, y, 4, 1, '#3a2434');
    ellipse(c, 196, 32, 8, 2, INK);
    ellipse(c, 196, 32, 7, 1, '#ffd84d');
    /** @type {[number, number, number, number][]} */
    const lava = [[190, 32, 26, 1], [196, 33, 44, 2], [201, 32, 18, 3]];
    for (const [x, y, length, seed] of lava) for (let i = 0; i < length; i += 1) {
      const sway = Math.round(Math.sin(i / 5 + seed) * 2 + (seed - 2) * (i / 9));
      c.rect(x + sway, y + i, 4, 1, '#e0482c');
      c.rect(x + sway + 1, y + i, 2, 1, i % 7 < 5 ? '#ff9445' : '#ffe07a');
    }
    for (const [x, y] of [[186, 24], [203, 26], [190, 19], [208, 30]]) c.rect(x, y, 2, 2, '#ffb03a');
    ellipse(c, 198, 78, 6, 2, '#ff9445');
    // Tape. That should do it.
    for (let x = 166; x < 232; x += 1) c.rect(x, 80 + Math.round(Math.sin((x - 166) / 10.5) ** 2 * 2), 1, 2, Math.floor(x / 4) % 2 ? '#ffd84d' : INK);
    for (const x of [165, 187, 209, 230]) c.box(x, 75, 3, 11, '#ff8a3c', INK);
  },
  tent(c) {
    shadow(c, 50, 86, 32, 4);
    line(c, 60, 62, 74, 86, '#e8d6b0');
    line(c, 24, 62, 8, 86, '#e8d6b0');
    for (let y = 0; y < 27; y += 1) {
      const half = Math.round(y * 0.66);
      const sag = Math.round(Math.sin((y / 27) * Math.PI) * 1);
      const left = 26 - half + sag;
      const back = 60 + Math.round(y * 0.42);
      c.rect(left - 1, 60 + y, back - left + 2, 1, INK);
      c.rect(26 + half - sag, 60 + y, back - 26 - half + sag, 1, y % 9 === 8 ? '#b9591f' : '#e27a2c');
      c.rect(left, 60 + y, half * 2 - sag * 2 + 1, 1, y + 0 < 4 ? '#ffc27a' : '#ffa552');
      if (y > 7) c.rect(26 - Math.round((y - 7) * 0.4), 60 + y, Math.round((y - 7) * 0.8) + 1, 1, '#3a2236');
    }
    c.rect(26, 59, 35, 1, INK);
    c.rect(27, 60, 33, 1, '#ffc27a');
    // One patch, one flap, one sock.
    c.box(48, 69, 9, 8, '#5fae9a', INK);
    c.rect(50, 72, 5, 1, '#fff6ea');
    line(c, 26, 67, 20, 86, '#ffc27a', 2);
    c.box(33, 83, 9, 5, '#8fd0ff', INK);
    c.rect(4, 86, 80, 0, INK);
    c.sprite(67, 74, ['WW', 'WW', 'WW', 'WWW', 'RRR'], { palette: { W: '#fffaf0', R: '#e0483f' } });
  },
  caravan(c, { lamps }) {
    shadow(c, 46, 87, 36, 4);
    line(c, 66, 82, 80, 84, INK, 2);
    c.rect(78, 80, 3, 7, INK);
    for (let y = 0; y < 32; y += 1) {
      const cut = y < 7 ? Math.round(7 - Math.sqrt(49 - (7 - y) ** 2)) : y > 28 ? y - 28 : 0;
      c.rect(10 + cut, 51 + y, 58 - cut * 2, 1, INK);
      if (y > 0 && y < 31) c.rect(11 + cut, 51 + y, 56 - cut * 2, 1, y < 3 ? '#ffffff' : y > 25 ? '#cfc2b4' : '#f7ecd8');
    }
    c.rect(11, 68, 56, 5, '#4f9fa0');
    c.rect(11, 68, 56, 1, '#8fd6cc');
    c.rect(62, 58, 5, 21, mix('#f7ecd8', '#7a5a6a', 0.4));
    c.rect(62, 68, 5, 5, '#35777c');
    c.box(16, 56, 21, 11, lamps ? LAMP : '#8fd0ff', INK);
    c.rect(17, 57, 4, 9, '#f2928a');
    c.rect(32, 57, 4, 9, '#f2928a');
    if (!lamps) c.rect(22, 57, 8, 1, '#d8f4ff');
    c.box(44, 56, 13, 26, '#e9d8b8', INK);
    c.box(47, 59, 7, 8, lamps ? LAMP : '#8fd0ff', INK);
    c.rect(46, 71, 2, 2, INK);
    c.box(43, 83, 15, 4, '#a56a42', INK);
    ellipse(c, 27, 82, 7, 7, INK);
    ellipse(c, 27, 82, 4, 4, '#c9cad6');
    ellipse(c, 27, 82, 1, 1, INK);
    // It has been standing here long enough to grow an aerial and a weed.
    line(c, 58, 40, 58, 51, INK);
    c.rect(53, 41, 11, 1, INK);
    c.rect(55, 44, 7, 1, INK);
    for (const [x, h] of [[12, 5], [14, 8], [36, 4]]) c.rect(x, 88 - h, 1, h, '#3f7f48');
  },
  house(c, { lamps }) {
    const glass = lamps ? LAMP : '#8fd0ff';
    shadow(c, 34, 87, 34, 4);
    house(c, 7, 86, 40, { glass });
    shadow(c, 64, 87, 12, 2);
    house(c, 53, 86, 18, { glass });
    shadow(c, 82, 86, 7, 1);
    house(c, 77, 85, 10);
    // The big one gets the post for all three.
    c.rect(49, 80, 1, 7, INK);
    c.box(47, 76, 6, 5, '#e0483f', INK);
  },
  carpet(c) {
    layPath(c, ({ edge, t, y }) => (edge > 0.93 ? '#7a1f33' : edge > 0.76 ? '#f3bd6b' : (Math.floor(t * 40) + y) % 9 === 0 ? '#b52a3c' : '#d23a46'));
    const posts = [[141, 113, 13], [122, 102, 11], [99, 95, 9]];
    for (const [x, y, h] of posts) {
      shadow(c, x + 2, y, 4, 1);
      c.rect(x - 1, y - h, 3, h, INK);
      c.rect(x, y - h + 1, 1, h - 1, '#ffd84d');
      c.box(x - 2, y - 1, 5, 2, '#d9a02e', INK);
      ellipse(c, x, y - h, 2, 2, INK);
      ellipse(c, x, y - h, 1, 1, '#ffe98a');
    }
    const ropes = [[141, 102, 122, 93], [122, 93, 99, 88]];
    for (const [x0, y0, x1, y1] of ropes) for (let i = 1; i < 24; i += 1) {
      const t = i / 24;
      const x = Math.round(x0 + (x1 - x0) * t);
      c.rect(x, Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 5), 1, 2, i % 3 ? '#a82c44' : '#d9506a');
    }
  },
  crossing(c) {
    layPath(c, ({ edge, t }) => (edge > 0.9 ? '#c9ccd6' : Math.floor((1 - (1 - t) ** 1.5) * 15) % 2 ? '#f7f6fa' : '#4c4e5e'));
    shadow(c, 141, 108, 6, 2);
    c.box(135, 68, 4, 40, '#5d6278', INK);
    c.box(133, 106, 8, 3, '#4d5468', INK);
    c.box(131, 58, 12, 24, '#2a2c3a', INK);
    ellipse(c, 137, 64, 4, 4, '#ff4a3f');
    ellipse(c, 136, 63, 1, 1, '#ffd0c4');
    ellipse(c, 137, 75, 4, 4, '#274a3a');
    c.box(134, 90, 6, 8, '#ffd84d', INK);
    c.rect(136, 93, 2, 2, '#e0483f');
  },
  pool(c) {
    shadow(c, 197, 106, 38, 7);
    ellipse(c, 192, 102, 36, 11, INK);
    ellipse(c, 192, 101, 35, 10, '#ff8fb0');
    ellipse(c, 192, 98, 36, 11, INK);
    ellipse(c, 192, 97, 35, 10, (u) => (Math.floor((u + 1) * 7) % 2 ? '#ffd84d' : '#fff6ea'));
    ellipse(c, 192, 95, 35, 10, INK);
    ellipse(c, 192, 94, 34, 9, (u) => (u > 0.55 ? '#3f97c4' : '#5fc0ea'));
    ellipse(c, 192, 94, 28, 6, INK);
    ellipse(c, 192, 95, 27, 6, (u, v, x, y) => (v < -0.55 ? '#2f7fae' : (x + y * 3) % 13 < 3 && y % 2 ? '#d8f6ff' : '#7ad6f4'));
    // On duty.
    cutout(c, 196, 85, DUCK.slice(0, 7), DUCK_COLORS);
    c.rect(194, 92, 14, 1, '#d8f6ff');
    line(c, 176, 84, 176, 94, '#e0483f', 2);
    c.rect(173, 83, 5, 2, '#e0483f');
  },
  soup(c) {
    shadow(c, 198, 109, 38, 5);
    const stone = ['#e6e0ec', '#bcb4c6', '#8b8399'];
    ellipse(c, 192, 103, 36, 9, INK);
    ellipse(c, 192, 102, 35, 8, (u) => (u > 0.4 ? stone[2] : u < -0.6 ? stone[0] : stone[1]));
    ellipse(c, 192, 98, 36, 8, INK);
    ellipse(c, 192, 97, 35, 7, stone[0]);
    ellipse(c, 192, 98, 31, 6, '#a8421c');
    ellipse(c, 192, 99, 30, 5, (u, _v, x, y) => ((x * 3 + y * 5) % 17 < 2 ? '#ff9f4a' : u > 0.5 ? '#cf4f20' : '#e8672a'));
    for (const [x, y] of [[168, 99], [178, 102], [207, 101], [216, 98]]) c.box(x, y - 1, 5, 3, '#ffb84d', '#c96a1c');
    for (const [x, y] of [[172, 96], [212, 103], [201, 97]]) c.rect(x, y, 3, 1, '#7ec85f');
    // Soup runs down from bowl to bowl.
    const falls = (x, y, h) => {
      c.rect(x, y, 4, h, '#e8672a');
      c.rect(x + 1, y, 1, h, '#ffb070');
    };
    c.box(188, 78, 9, 20, stone[1], INK);
    c.rect(189, 79, 2, 18, stone[0]);
    falls(174, 79, 18);
    falls(207, 79, 18);
    falls(181, 82, 17);
    falls(200, 82, 17);
    ball(c, 192, 78, 21, 5, /** @type {[string, string, string]} */ (stone));
    ellipse(c, 192, 75, 21, 3, INK);
    ellipse(c, 192, 75, 19, 2, '#e8672a');
    c.box(189, 63, 7, 13, stone[1], INK);
    falls(182, 64, 10);
    falls(199, 64, 10);
    ball(c, 192, 63, 11, 3, /** @type {[string, string, string]} */ (stone));
    ellipse(c, 192, 61, 11, 2, INK);
    ellipse(c, 192, 61, 9, 1, '#e8672a');
    c.rect(190, 53, 5, 8, '#e8672a');
    c.rect(191, 53, 2, 8, '#ffb070');
    c.rect(188, 55, 9, 2, '#e8672a');
    // The spoon that came with it.
    line(c, 226, 78, 214, 99, INK, 3);
    line(c, 226, 78, 214, 98, '#c9cad6', 2);
    ellipse(c, 227, 76, 3, 4, INK);
    ellipse(c, 227, 76, 2, 3, '#e6e9f5');
  },
  yacht(c, { lamps }) {
    shadow(c, 196, 112, 44, 4, 0.4);
    // The deck house first, then the hull in front of it.
    line(c, 176, 70, 176, 84, INK);
    line(c, 176, 71, 160, 90, '#fff6ea');
    c.rect(177, 70, 7, 4, '#e0483f');
    c.box(180, 75, 30, 9, '#ffffff', INK);
    c.rect(182, 77, 24, 4, '#2f5a7d');
    c.rect(183, 77, 6, 1, '#8fd0ff');
    c.box(170, 83, 50, 9, '#f4f6fc', INK);
    c.rect(172, 85, 45, 4, '#2f5a7d');
    if (lamps) c.rect(172, 85, 23, 4, LAMP);
    else c.rect(173, 85, 9, 1, '#8fd0ff');
    for (const x of [183, 195, 207]) c.rect(x, 84, 2, 6, '#f4f6fc');
    for (let y = 0; y < 17; y += 1) {
      const left = 152 + Math.round(y * 0.35);
      const right = 235 - Math.round(y * 1.55 + (y > 10 ? (y - 10) * 0.8 : 0));
      c.rect(left - 1, 91 + y, right - left + 3, 1, INK);
      c.rect(left, 91 + y, right - left + 1, 1, y < 2 ? '#ffffff' : y < 5 ? '#f4f6fc' : y < 7 ? '#ffd84d' : y < 13 ? '#2f4f8f' : '#a83a3c');
      if (y >= 2) c.rect(right - Math.round(12 - y * 0.4), 91 + y, Math.round(12 - y * 0.4) + 1, 1, y < 5 ? '#cdd4e6' : y < 7 ? '#d9a02e' : y < 13 ? '#223a70' : '#7d2830');
    }
    c.rect(152, 108, 60, 1, INK);
    for (const x of [172, 183]) {
      ellipse(c, x, 100, 2, 2, '#ffd84d');
      ellipse(c, x, 100, 1, 1, '#bfe8ff');
    }
    // Held up by the same bricks as everything else around here.
    for (const x of [160, 180, 198]) {
      c.box(x, 105, 11, 4, BRICK.light, INK);
      c.box(x - 1, 108, 13, 4, BRICK.body, INK);
    }
    line(c, 226, 96, 228, 108, INK);
    c.sprite(222, 106, ['K..K..K', 'K..K..K', 'KK.K.KK', '.KKKKK.'], { palette: { K: INK } });
  },
  flamingos(c) {
    const bird = (x, foot, rows, legs, flip = false) => {
      const top = foot - 6 - rows.length;
      shadow(c, x + 8, foot, 7, 1);
      for (const leg of legs) c.rect(x + leg, foot - 8, 1, 9, '#3f3448');
      cutout(c, x, top, rows, FLAMINGO_COLORS, { outline: '#8a2458', flip });
    };
    bird(72, 113, FLAMINGO, [6, 9]);
    // This one has seen what the lighthouse costs.
    bird(60, 124, TIRED, [5, 8]);
    bird(86, 123, FLAMINGO, [4, 7], true);
  },
  gnome(c) {
    shadow(c, 82, 124, 13, 3);
    cutout(c, 66, 95, GNOME, GNOME_COLORS);
  },
  chair(c) {
    shadow(c, 82, 126, 17, 2);
    const tube = (x0, y0, x1, y1) => {
      line(c, x0, y0, x1, y1, INK, 3);
      line(c, x0 + 1, y0, x1 + 1, y1, '#d5d9e6');
    };
    tube(67, 113, 88, 124);
    tube(88, 113, 67, 124);
    c.box(67, 93, 26, 19, '#d5d9e6', INK);
    for (let x = 69; x < 91; x += 1) c.rect(x, 95, 1, 16, Math.floor((x - 69) / 3) % 2 ? '#fffaf0' : '#3f97c4');
    // The seat comes towards you, the way a trap does.
    for (let y = 0; y < 7; y += 1) {
      const left = 67 - Math.round(y * 0.6);
      const wide = 26 + Math.round(y * 1.2);
      c.rect(left - 1, 111 + y, wide + 2, 1, INK);
      if (y < 6) for (let x = 0; x < wide; x += 1) c.dot(left + x, 111 + y, Math.floor((x / wide) * 9) % 2 ? '#e9e2dc' : '#2f7aa4');
    }
    for (const x of [61, 93]) c.box(x, 105, 6, 4, '#fffaf0', INK);
    for (const x of [63, 95]) c.rect(x, 108, 2, 6, INK);
    // Whoever took it left the number on, and most of the chain.
    c.box(72, 96, 16, 11, '#fffaf0', INK);
    write(c, 75, 98, '14', '#c22f38');
    for (let i = 0; i < 6; i += 1) c.rect(89 + i, 119 + (i % 2) + Math.floor(i / 2), 1, 1, '#8b84a0');
    c.box(94, 120, 6, 5, '#d9a02e', INK);
  },
  car(c) {
    shadow(c, 34, 121, 30, 4);
    c.box(5, 104, 52, 12, '#6fa3a8', INK);
    c.rect(6, 105, 50, 1, '#a9d3d0');
    c.rect(6, 112, 50, 3, '#4d7f88');
    for (let i = 0; i < 11; i += 1) {
      c.rect(17 - Math.floor(i * 0.55), 94 + i, 26 + Math.floor(i * 1.15), 1, INK);
      if (i > 0) c.rect(18 - Math.floor(i * 0.55), 94 + i, 24 + Math.floor(i * 1.15), 1, i < 2 ? '#a9d3d0' : '#6fa3a8');
    }
    for (let i = 0; i < 7; i += 1) {
      c.rect(18 - Math.floor(i * 0.5), 97 + i, 9 + Math.floor(i * 0.5), 1, '#2a3a4a');
      c.rect(30, 97 + i, 9 + Math.floor(i * 0.9), 1, '#2a3a4a');
    }
    line(c, 33, 97, 38, 103, '#a9c6d6');
    line(c, 36, 98, 34, 102, '#a9c6d6');
    // One door is from another car. So is one of the opinions about it.
    c.box(28, 103, 15, 12, '#d9a441', INK);
    c.rect(30, 106, 3, 1, INK);
    for (const [x, y, w] of [[8, 108, 5], [20, 112, 4], [48, 107, 4], [10, 110, 3]]) c.rect(x, y, w, 2, '#b0603a');
    c.box(53, 106, 4, 4, '#fff2a8', INK);
    c.box(5, 106, 3, 4, '#e0483f', INK);
    for (const x of [12, 44]) {
      ellipse(c, x + 2, 116, 6, 5, INK);
      c.box(x - 2, 114, 9, 4, BRICK.light, INK);
      c.box(x - 3, 117, 11, 4, BRICK.body, INK);
    }
    // Something has moved in under the bonnet.
    for (const [x, y] of [[48, 100], [50, 97], [52, 99], [46, 102], [54, 102], [50, 101]]) c.rect(x, y, 3, 3, '#4f9a4e');
    c.rect(50, 96, 2, 2, '#ffd84d');
    cutout(c, 21, 89, PIGEON, PIGEON_COLORS);
  },
  statue(c, { bread }) {
    shadow(c, 40, 121, 22, 4);
    c.box(13, 115, 34, 7, '#b9b2c6', INK);
    c.rect(14, 116, 32, 1, '#efeaf4');
    c.box(17, 104, 26, 12, '#cfc9da', INK);
    c.rect(18, 105, 24, 1, '#f7f4fb');
    c.rect(37, 105, 5, 10, '#948da6');
    c.box(21, 107, 15, 6, '#ffd84d', INK);
    c.rect(23, 109, 11, 1, '#a87420');
    c.rect(24, 111, 9, 1, '#a87420');
    // Marble keeps the light and the dark of whatever bread they wear, and none of its colour.
    const marble = (color) => {
      const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
      const light = (r * 0.35 + g * 0.5 + b * 0.15) / 255;
      return light < 0.3 ? '#57506e' : mix('#7d7692', '#ffffff', Math.min(1, light * 1.05));
    };
    // A cape, for wind that is also marble, and a sword nobody remembers owning.
    for (let i = 0; i < 20; i += 1) {
      const wave = Math.round(Math.sin(i / 4) * 1.5);
      const reach = Math.round(3 + i * 0.35);
      c.rect(18 - reach + wave - 1, 85 + i, reach + 2, 1, INK);
      c.rect(18 - reach + wave, 85 + i, reach, 1, i % 6 < 4 ? '#d9d3e4' : '#a39bb4');
    }
    line(c, 44, 90, 51, 73, INK, 3);
    line(c, 45, 90, 52, 74, '#f4f1f9');
    line(c, 42, 87, 49, 91, INK, 2);
    c.box(41, 90, 6, 5, '#d9d3e4', INK);
    const rows = breadRows(bread);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.sprite(18 + dx, 79 + dy, rows, { scale: 2, tint: () => INK });
    c.sprite(18, 79, rows, { scale: 2, tint: marble });
    cutout(c, 27, 74, PIGEON, PIGEON_COLORS);
  },
  tank(c) {
    // The bit it has already done.
    for (let y = 113; y < 127; y += 1) for (let x = 0; x < 58; x += 1) if ((x + y) % 2 || y % 4) c.dot(x, y, y % 4 < 2 ? '#b4e58c' : '#8fce72');
    shadow(c, 32, 122, 29, 4, 0.4);
    c.box(3, 109, 48, 13, '#343a2c', INK);
    for (let x = 5; x < 50; x += 4) {
      c.rect(x, 110, 2, 1, '#6c7458');
      c.rect(x, 120, 2, 1, '#6c7458');
    }
    for (let x = 9; x < 50; x += 9) {
      ellipse(c, x, 116, 4, 4, INK);
      ellipse(c, x, 116, 3, 3, '#7d8a5a');
      c.dot(x, 116, INK);
    }
    c.box(1, 101, 52, 9, '#6f8a4a', INK);
    c.rect(2, 102, 50, 1, '#a3bd70');
    c.rect(2, 107, 50, 2, '#536a38');
    c.box(12, 90, 27, 12, '#7d9a54', INK);
    c.rect(13, 91, 25, 1, '#b4cc80');
    c.rect(33, 92, 5, 9, '#5b7340');
    c.box(18, 86, 11, 5, '#6f8a4a', INK);
    // A white star, and a flower where the shells used to leave.
    c.sprite(19, 93, ['..W..', 'WWWWW', '.WWW.', '.W.W.'], { palette: { W: '#fffaf0' } });
    c.box(38, 93, 13, 5, '#7d9a54', INK);
    c.rect(39, 94, 11, 1, '#b4cc80');
    c.box(49, 92, 4, 7, '#536a38', INK);
    for (const [x, y] of [[56, 90], [56, 98], [53, 94], [59, 94]]) ellipse(c, x + 1, y + 1, 2, 2, INK);
    for (const [x, y] of [[56, 90], [56, 98], [53, 94], [59, 94]]) ellipse(c, x + 1, y + 1, 1, 1, '#fffaf0');
    ellipse(c, 57, 95, 2, 2, '#ffd84d');
  },
};

/** What grows by itself where nobody has put anything. @type {Record<string, (c: Canvas) => void>} */
const WILD = {
  sky() {},
  hill(c) {
    for (const [x, y] of [[94, 44], [113, 38], [124, 49]]) {
      c.rect(x + 1, y + 3, 6, 2, '#5f9d5b');
      c.rect(x, y, 7, 4, '#fffaf0');
      c.rect(x + 1, y - 1, 5, 1, '#fffaf0');
      c.rect(x - 2, y, 2, 3, '#3a3040');
      c.rect(x + 1, y + 4, 1, 1, '#3a3040');
      c.rect(x + 5, y + 4, 1, 1, '#3a3040');
    }
  },
  fence(c) {
    // It was a good fence when somebody else owned it.
    const rail = (x, y, w, drop) => {
      for (let i = 0; i < w; i += 1) c.rect(x + i, y + Math.round((i / w) * drop), 1, 2, i % 9 ? '#b39a78' : '#8a7458');
      for (let i = 0; i < w; i += 1) c.dot(x + i, y + 2 + Math.round((i / w) * drop), '#6b5a48');
    };
    for (const [x, w, a, b] of [[0, 34, 0, 0], [34, 34, 0, 0], [68, 32, 0, 7], [134, 34, 0, 0], [168, 34, 1, 0], [202, 38, 0, 0]]) {
      rail(x, 62, w, a);
      if (x !== 168) rail(x, 68, w, b);
    }
    for (const [x, lean] of [[2, 0], [34, 0], [67, 1], [98, -2], [134, 1], [168, 0], [201, 0], [234, 0]]) for (let y = 0; y < 18; y += 1) {
      const dx = Math.round((lean * (17 - y)) / 9);
      c.rect(x + dx, 58 + y, 4, 1, y ? '#9a8364' : '#d3bd96');
      c.rect(x + dx, 58 + y, 1, 1, '#d3bd96');
      c.rect(x + dx + 3, 58 + y, 1, 1, '#6b5a48');
    }
  },
  back(c) {
    // One tree. It is trying.
    shadow(c, 204, 83, 20, 3);
    for (let y = 40; y < 84; y += 1) c.rect(194 + Math.round(Math.sin(y / 11) * 2) - (y > 78 ? y - 78 : 0), y, 6 + (y > 78 ? (y - 78) * 2 : 0), 1, '#6b4a3a');
    for (let y = 40; y < 84; y += 1) c.rect(194 + Math.round(Math.sin(y / 11) * 2), y, 2, 1, '#94705a');
    line(c, 196, 56, 180, 42, '#6b4a3a', 3);
    line(c, 198, 50, 214, 34, '#6b4a3a', 3);
    line(c, 197, 44, 194, 26, '#6b4a3a', 2);
    line(c, 184, 45, 176, 46, '#6b4a3a', 2);
    line(c, 209, 39, 218, 42, '#6b4a3a', 2);
    for (const [x, y, r] of [[178, 39, 6], [172, 45, 4], [194, 25, 8], [203, 29, 5], [215, 32, 7], [221, 40, 4]]) {
      ellipse(c, x + 1, y + 1, r, r - 1, '#7d5a34');
      ellipse(c, x, y, r, r - 1, '#d08a3c');
      ellipse(c, x - 1, y - 1, Math.max(1, r - 2), Math.max(1, r - 3), '#f0b050');
    }
    for (const [x, y] of [[186, 84], [208, 86], [214, 81], [178, 80], [201, 88], [190, 68], [212, 58]]) c.rect(x, y, 2, 1, '#e8a040');
  },
  house(c) {
    // Four pegs and some string: the plans, at their actual size.
    for (let y = 77; y < 89; y += 1) for (let x = 10 + Math.round((88 - y) * 0.5); x < 66 - Math.round((88 - y) * 0.5); x += 1) {
      if ((x * 5 + y * 3) % 7) c.dot(x, y, (x + y * 2) % 5 ? '#b99a6a' : '#a5865a');
    }
    for (const [x0, y0, x1, y1] of [[16, 75, 60, 75], [10, 86, 66, 86], [16, 75, 10, 86], [60, 75, 66, 86]]) line(c, x0, y0, x1, y1, '#fff6ea');
    for (const [x, y] of [[15, 77], [59, 77], [9, 89], [65, 89]]) {
      c.rect(x - 1, y - 5, 4, 7, INK);
      c.rect(x, y - 4, 2, 5, '#c98a57');
      c.rect(x, y - 4, 2, 1, '#e0483f');
    }
    // The first shovelful. The rest is scheduled.
    for (let i = 0; i < 6; i += 1) c.rect(43 + i, 84 - i, 15 - i * 2, 1, i > 3 ? '#a07848' : i % 2 ? '#7d5a34' : '#8a653c');
    line(c, 33, 66, 36, 80, INK, 3);
    line(c, 34, 66, 37, 80, '#e0b878');
    c.rect(30, 64, 8, 3, INK);
    c.rect(31, 65, 6, 1, '#e0483f');
    c.box(33, 78, 8, 7, '#c9cad6', INK);
  },
  path(c) {
    layPath(c, ({ edge, x, y }) => (edge > 0.84 && (x * 7 + y * 5) % 3 ? '' : (x * 5 + y * 11) % 19 === 0 ? '#c9b083' : edge > 0.7 ? '#a98c60' : '#bd9f70'));
    for (const [x, y] of [[112, 119], [125, 124], [101, 104], [88, 98]]) c.rect(x, y, 3, 1, '#8f7450');
  },
  water(c) {
    // The only water feature so far.
    ellipse(c, 192, 100, 27, 6, '#8a7048');
    ellipse(c, 192, 100, 24, 5, '#6f9fb4');
    ellipse(c, 190, 99, 20, 3, '#9ccbdc');
    c.rect(178, 98, 9, 1, '#e4f6fa');
    c.rect(197, 101, 6, 1, '#e4f6fa');
    cutout(c, 203, 90, ['.RRRR...', '.LRRr...', '.LRRr...', '.LRRr...', '.LRRr...', '.LRRRRR.', '.LRRRRRr', '.rrrrrrr'], { R: '#e0483f', L: '#ff8a72', r: '#a82c34' });
  },
  pride(c) {
    shadow(c, 34, 119, 15, 3);
    c.box(20, 107, 21, 12, '#7d5338', INK);
    for (const x of [24, 29, 35]) c.rect(x, 111, 1, 7, '#5a3826');
    c.rect(17, 116, 5, 3, '#7d5338');
    c.rect(39, 116, 6, 3, '#7d5338');
    ellipse(c, 30, 107, 10, 3, INK);
    ellipse(c, 30, 107, 9, 2, '#e0b878');
    ellipse(c, 30, 107, 5, 1, '#b98a52');
    c.box(41, 111, 5, 7, '#fff6ea', INK);
    ellipse(c, 43, 110, 5, 3, INK);
    ellipse(c, 43, 110, 4, 2, '#e0483f');
    c.rect(41, 109, 2, 1, '#ffffff');
  },
  lawn(c) {
    for (const [x, y, r] of [[70, 121, 8], [86, 116, 6]]) {
      shadow(c, x + 3, y + 1, r, 2);
      for (let i = 0; i < r - 2; i += 1) c.rect(x - r + i + 1, y - i, r * 2 - i * 2 - 1, 1, i > r - 5 ? '#a07848' : i % 2 ? '#7d5a34' : '#8a653c');
    }
    // The landlord.
    c.box(66, 109, 9, 8, '#4a4058', INK);
    c.rect(68, 111, 1, 1, '#ffffff');
    c.rect(72, 111, 1, 1, '#ffffff');
    c.rect(69, 113, 3, 2, '#f2928a');
  },
};

/** Light added on top of a colour, where mixing would only turn the night sky grey. */
const brighter = (color, amount) => `#${[95, 78, 22].map((add, index) => {
  const value = Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16) + add * amount;
  return Math.min(255, Math.round(value)).toString(16).padStart(2, '0');
}).join('')}`;

/** Lamps, fires and anything else that ignores the hour. @type {Record<string, (c: Canvas, lamps: number) => void>} */
const LIGHTS = {
  lighthouse(c, lamps) {
    if (!lamps) return;
    for (let x = 0; x < 192; x += 1) {
      const half = 2 + (192 - x) * 0.085;
      for (let y = Math.round(28 - half); y <= 28 + half; y += 1) {
        const under = c.at(x, y);
        if (under && ((x + y) % 2 || Math.abs(y - 28) < half * 0.6)) c.dot(x, y, brighter(under, (0.25 + 0.75 * (x / 192)) * lamps));
      }
    }
    c.rect(194, 24, 9, 9, '#fff6c8');
    c.glow(198, 28, 20, '#ffe9a0', 0.55 * lamps);
  },
  volcano(c, lamps) {
    c.rect(190, 32, 13, 1, '#ffe07a');
    c.glow(196, 34, 26, '#ff7a2c', 0.3 + 0.25 * lamps);
    if (lamps) c.glow(198, 62, 24, '#ff7a2c', 0.25 * lamps);
  },
  moon(c, lamps) {
    if (!lamps) return;
    c.glow(158, 18, 34, '#dfe4ff', 0.35 * lamps);
    secondMoon(c);
  },
  balloon(c, lamps) { if (lamps) c.glow(158, 30, 22, '#ffb84d', 0.5 * lamps); },
  tent(c, lamps) { if (lamps) c.glow(27, 78, 24, '#ffc25a', 0.6 * lamps); },
  caravan(c, lamps) { if (lamps) c.glow(27, 62, 24, '#ffc25a', 0.4 * lamps); },
  house(c, lamps) {
    if (!lamps) return;
    c.glow(18, 74, 22, '#ffc25a', 0.4 * lamps);
    c.glow(58, 81, 11, '#ffc25a', 0.4 * lamps);
  },
  crossing(c, lamps) { c.glow(137, 64, 13, '#ff5a4a', 0.25 + 0.3 * lamps); },
  soup(c, lamps) { if (lamps) c.glow(192, 84, 34, '#ff8a3c', 0.3 * lamps); },
  yacht(c, lamps) { if (lamps) c.glow(184, 87, 24, '#ffc25a', 0.35 * lamps); },
  dish(c, lamps) { if (lamps) c.glow(207, 50, 14, '#ff6a4a', 0.4 * lamps); },
};

/**
 * Where the bailiff leaves his note: the middle of the paper, the foot of the stick and how high it reaches.
 * Each is a spot nothing in front can cover, whatever else is on the plot.
 */
const NOTES = { sky: [106, 92, 28], hill: [112, 66, 28], fence: [106, 92, 28], back: [198, 84, 50], house: [36, 88, 35], path: [106, 92, 28], water: [192, 108, 28], pride: [30, 120, 28], lawn: [80, 124, 28] };

/** @param {Canvas} c */
function note(c, slot) {
  const [x, foot, tall] = NOTES[slot];
  const top = foot - tall;
  shadow(c, x + 3, foot, 6, 1);
  c.rect(x - 1, top + 14, 4, tall - 13, INK);
  c.rect(x, top + 15, 2, tall - 15, '#c98a57');
  c.box(x - 21, top, 43, 16, '#fffaf0', INK);
  c.rect(x - 20, top + 1, 41, 2, '#e0483f');
  c.rect(x - 20, top + 14, 41, 1, '#e0483f');
  write(c, x - 17, top + 5, 'SEIZED', '#c22f38');
  c.rect(x - 1, top - 1, 3, 2, '#8b84a0');
}

/** @param {Canvas} c */
function forSale(c) {
  shadow(c, 32, 119, 18, 2);
  for (const x of [15, 42]) {
    c.rect(x - 1, 92, 5, 28, INK);
    c.rect(x, 93, 3, 27, '#a56a42');
    c.rect(x, 93, 1, 27, '#c98a57');
  }
  c.box(8, 90, 43, 22, '#fffaf0', INK);
  c.rect(9, 91, 41, 2, '#e0483f');
  write(c, 21, 95, 'FOR', '#3a2f4a');
  write(c, 18, 103, 'SALE', '#c22f38');
  // Nobody has been to look at it, apart from this one.
  cutout(c, 12, 84, PIGEON, PIGEON_COLORS);
}

/**
 * A sign somebody else put up.
 * @param {Canvas} c
 * @param {string} text capitals and spaces
 * @param {number} middle
 * @param {number} foot
 */
function yardSign(c, text, middle, foot) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (longer.length > 8 && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  const wide = Math.max(...lines.map((one) => one.length)) * 6 + 7;
  const tall = lines.length * 9 + 6;
  const x = middle - Math.floor(wide / 2);
  const y = foot - 14 - tall;
  for (const at of [x + 7, x + wide - 11]) {
    c.rect(at - 1, y + 4, 5, foot - y - 4, INK);
    c.rect(at, y + 5, 3, foot - y - 6, '#a56a42');
    c.rect(at, y + 5, 1, foot - y - 6, '#c98a57');
  }
  c.box(x, y, wide, tall, '#fff3d6', INK);
  c.rect(x + 1, y + 1, wide - 2, 1, '#ffffff');
  c.rect(x + 1, y + tall - 3, wide - 2, 2, '#e8cf9c');
  // Put up in a hurry, with four nails.
  for (const nail of [x + 2, x + wide - 3]) for (const row of [y + 2, y + tall - 4]) c.dot(nail, row, '#8b84a0');
  lines.forEach((one, row) => write(c, middle - Math.floor((one.length * 6 - 1) / 2), y + 4 + row * 9, one, row ? '#3a2f4a' : '#c22f38'));
}

/** One cloud, no larger than it has to be. @param {Canvas} c */
function privateRain(c, lamps) {
  const dark = lamps === 1 ? ['#2b3054', '#454b78', '#5b6292'] : ['#5b6480', '#8791aa', '#b4bccd'];
  for (const [shade, dy] of /** @type {[string, number][]} */ ([[dark[0], 2], [dark[1], 0], [dark[2], -2]])) {
    const small = dy < 0 ? 3 : 0;
    for (const [x, y, rx, ry] of [[102, 73, 10, 5], [114, 69, 11, 8], [127, 70, 10, 7], [136, 74, 9, 4]]) ellipse(c, x - small, y + dy, rx - small, ry - small, shade);
  }
  for (let i = 0; i < 34; i += 1) {
    const x = 96 + ((i * 17) % 46);
    const y = 82 + ((i * 23) % 38);
    c.rect(x, y, 1, 3, '#cfe9f8');
    c.dot(x - 1, y + 3, '#8fc4e0');
  }
  for (const x of [98, 108, 131, 139]) c.rect(x, 124 + (x % 3), 4, 1, '#cfe9f8');
}

/** The owner, at the gate, looking at what the money became. @param {Canvas} c */
function owner(c, bread, light) {
  // A lantern keeps the night off them, most of it.
  c.sprite(106, 98, breadRows(bread), { scale: 2, tint: under(light.map((part) => part ** 0.4)) });
  if (light[0] < 0.5) c.box(130, 111, 5, 7, LAMP, INK);
}

/** Friends from /crime. They came with the owner and they are not for sale. */
const PETS = {
  goose(c) {
    for (const [x, y, flip] of /** @type {[number, number, boolean][]} */ ([[152, 111, false], [175, 113, true]])) {
      shadow(c, x + 9, y + 13, 7, 1);
      cutout(c, x, y, GOOSE, GOOSE_COLORS, { flip });
    }
  },
  duck(c) {
    shadow(c, 200, 124, 6, 1);
    cutout(c, 194, 116, DUCK, DUCK_COLORS);
    // She has come about the money.
    c.box(204, 119, 7, 5, '#7d4b30', INK);
  },
  raccoon(c) {
    shadow(c, 224, 125, 9, 2);
    cutout(c, 216, 113, RACCOON, RACCOON_COLORS);
  },
  mayor(c) {
    shadow(c, 145, 126, 7, 1);
    cutout(c, 137, 115, MAYOR, MAYOR_COLORS);
  },
};

/** @param {number[]} light */
const under = (light) => (color) => (color === LAMP ? color : `#${[1, 3, 5].map((at, index) => Math.min(255, Math.round(Number.parseInt(color.slice(at, at + 2), 16) * light[index])).toString(16).padStart(2, '0')).join('')}`);

/**
 * The whole scene as an SVG group.
 * @param {{ placed?: Record<string, string>, seizedSlot?: string | null, empty?: boolean, bread?: string, pets?: string[], sign?: string, now?: number }} plot
 * @param {{ x?: number, y?: number, size?: number }} [at]
 */
function plotScene({ placed = {}, seizedSlot = null, empty = !Object.keys(placed).length && !seizedSlot, bread = 'toast', pets = [], sign = '', now = Date.now() }, at = {}) {
  const phase = phaseOf(now);
  const { light, hills, lamps } = PHASES[phase];
  const world = createCanvas(SCENE.width, SCENE.height);
  drawSky(world, phase);

  // Everything solid goes on a sheet of its own, so the evening can darken the ground without touching the sky.
  const land = createCanvas(SCENE.width, SCENE.height);
  // These three have no spot of their own to stand on, so their note goes in the middle, after everything behind it.
  const nowhere = ['sky', 'fence', 'path'];
  const fill = (slot) => {
    if (slot === seizedSlot) {
      if (nowhere.includes(slot)) WILD[slot](land);
      else note(land, slot);
    } else if (DRAW[placed[slot]]) DRAW[placed[slot]](land, { bread, lamps });
    else WILD[slot](land);
  };
  for (let x = 0; x < SCENE.width; x += 1) {
    land.rect(x, farTop(x), 1, 30, hills);
    land.dot(x, farTop(x), mix(hills, '#ffffff', 0.25));
  }
  drawTown(land, hills, lamps);
  drawLawn(land);
  if (seizedSlot !== 'hill') fill('hill');
  drawNeighbour(land);
  fill('sky');
  land.fade(0, SCENE.lawn + 4, SCENE.width, 4, ['#9ad67a', '#9ad67a']);
  fill('fence');
  if (seizedSlot === 'hill') note(land, seizedSlot);
  for (const slot of ['path', 'back', 'house', 'water']) fill(slot);
  if (seizedSlot && nowhere.includes(seizedSlot)) note(land, seizedSlot);
  if (empty) forSale(land);
  else fill('pride');
  fill('lawn');
  foreground(land);
  for (const pet of new Set(pets)) PETS[pet]?.(land);
  shadow(land, 121, 123, 13, 3);
  // Next to the owner. A note in the middle pushes it aside, and an empty plot has room for it on the left.
  const [signAt, signFoot] = empty ? [64, 89] : [nowhere.includes(seizedSlot) ? 155 : 143, 106];
  if (sign) shadow(land, signAt + 3, signFoot, 25, 2);

  if (phase !== 'day') land.recolor(under(light));
  world.stamp(land);
  if (lamps) world.glow(234, 51, 12, '#ffd98a', 0.4 * lamps);
  for (const slot of Object.keys(placed)) if (slot !== seizedSlot) LIGHTS[placed[slot]]?.(world, lamps);
  if (lamps === 1) world.glow(130, 114, 34, '#ffc25a', 0.42);
  if (sign) {
    // It gets less of the night than the land does, or nobody could read it.
    const board = createCanvas(SCENE.width, SCENE.height);
    yardSign(board, sign, signAt, signFoot);
    if (phase !== 'day') board.recolor(under(light.map((part) => part ** 0.3)));
    world.stamp(board);
  }
  owner(world, bread, light);
  if (empty) privateRain(world, lamps);
  return world.svg(at);
}

// ---- The goose in front of everything -----------------------------------------------------

const GOOSE_SIZE = { width: 70, height: 98 };

/** The rude one: as large as the house, not part of the plot, and holding a wallet that is not its own. */
function rudeGoose({ flip = false, debt = false } = {}, at = {}) {
  const { width, height } = GOOSE_SIZE;
  const c = createCanvas(width, height);
  const [white, soft, dim, beak, dark] = ['#fffdf6', '#dfe0ec', '#b3b5cc', '#ff9445', '#d9652c'];
  const plump = (u, v) => (u * 0.35 + v > 0.62 ? dim : u * 0.35 + v > 0.3 ? soft : white);

  // Legs, planted as if it paid for the ground.
  for (const x of [32, 45]) {
    c.rect(x, 80, 4, 15, beak);
    c.rect(x + 3, 80, 1, 15, dark);
    c.rect(x - 7, 94, 12, 3, beak);
    c.rect(x - 7, 96, 12, 1, dark);
    for (const toe of [x - 8, x - 3]) c.rect(toe, 95, 2, 2, beak);
  }
  // The tail, the body, the breast it leads with.
  for (let i = 0; i < 15; i += 1) c.rect(53 + i, 56 - Math.round(i * 0.75), 2, Math.max(2, 15 - i), i > 9 ? soft : white);
  ellipse(c, 40, 65, 24, 18, plump);
  ellipse(c, 27, 60, 14, 15, (u, v) => (v > 0.75 ? soft : white));
  // The neck comes out of it like a question nobody asked.
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40;
    ellipse(c, Math.round(27 - Math.sin(t * Math.PI) * 4 + t * 2), Math.round(55 - t * 38), Math.round(9 - t * 3), 3, (u) => (u > 0.55 ? soft : white));
  }
  ellipse(c, 27, 15, 10, 9, (u, v) => (u + v > 0.95 ? soft : white));
  // A folded wing.
  ellipse(c, 45, 63, 16, 10, (u, v) => (v > 0.5 ? dim : soft));
  ellipse(c, 44, 61, 15, 8, white);
  for (const [x, y, w] of [[36, 66, 9], [44, 69, 11], [48, 64, 9]]) c.rect(x, y, w, 1, dim);

  // One dark line around all of it.
  const edge = createCanvas(width, height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (!c.at(x, y) && (c.at(x - 1, y) || c.at(x + 1, y) || c.at(x, y - 1) || c.at(x, y + 1))) edge.dot(x, y, INK);
  }
  c.stamp(edge);

  // The face. It has already made up its mind.
  cutout(c, 5, 13, ['.......OOOOO', '....OOOOOOOO', '.OOOOOOOOOOO', 'OOOOOOOOOOOO', 'KKKKKKKKKKKK', '..DDDDDDDDDD', '....DDDDDDDD'], { O: beak, D: dark, K: INK });
  c.rect(21, 12, 4, 5, INK);
  c.rect(22, 13, 1, 1, '#ffffff');
  line(c, 18, 9, 26, 12, INK, 2);
  c.rect(28, 18, 3, 1, '#f7c3b8');

  // Somebody's wallet, by the corner.
  c.box(0, 18, 14, 11, '#8a4f34', INK);
  c.rect(1, 19, 12, 1, '#b8754e');
  c.rect(9, 22, 4, 3, '#ffd84d');
  if (debt) {
    // There was a moth in it. The moth has decided to leave.
    cutout(c, 2, 34, ['LL...LL', 'LLLKLLL', '.LLKLL.', '..LKL..'], { L: '#efe6f7', K: '#6b5a78' });
  } else {
    c.box(2, 28, 9, 6, '#7be0a5', INK);
    c.rect(5, 30, 3, 2, '#3f9a6c');
  }

  if (!flip) return c.svg(at);
  const turned = createCanvas(width, height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) turned.dot(width - 1 - x, y, c.at(x, y));
  return turned.svg(at);
}

module.exports = { plotScene, rudeGoose, GOOSE_SIZE, phaseOf, SCENE, DRAWN: Object.keys(DRAW), PETS: Object.keys(PETS) };
