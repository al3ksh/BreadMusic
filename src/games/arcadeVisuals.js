// @ts-check
// The picture in the middle of an arcade card, one function per game, drawn in cells like the rest of
// the town. Everything stays between the rows of STAGE, so nothing slides under the result below it.
const { createCanvas, breadRows, mix } = require('./pixelArt');
const { PALETTE } = require('./breadArt');
const { readSlots } = require('./arcadeOdds');
const { canSpell, textWidth, write } = require('./pixelText');

/** One cell, in pixels of the card. */
const CELL = 6;
const GRID = { width: 200, height: 117 };
const STAGE = { top: 17, bottom: 79, middle: 49 };
const INK = '#160f2e';
const CREAM = '#fff3d6';
const AMBER = '#ffb84f';
const PLATE = '#1d1442';

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function truncate(value, maxLength) {
  const text = String(value ?? '');
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/* ---------------------------------- shapes ---------------------------------- */

/** Calls `paint` for every cell of the stage whose middle is inside the box. */
function eachCell(left, top, right, bottom, paint) {
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(STAGE.bottom + 1, Math.ceil(bottom)); y += 1) {
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(GRID.width, Math.ceil(right)); x += 1) paint(x, y);
  }
}

function disc(c, cx, cy, radius, color, squeeze = 1) {
  eachCell(cx - radius, cy - radius * squeeze, cx + radius, cy + radius * squeeze, (x, y) => {
    if (Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) / squeeze) <= radius) c.dot(x, y, color);
  });
}

function polygon(c, points, color) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  eachCell(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    points.forEach(([ax, ay], index) => {
      const [bx, by] = points[(index + 1) % points.length];
      if ((ay > y + 0.5) !== (by > y + 0.5) && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) inside = !inside;
    });
    if (inside) c.dot(x, y, color);
  });
}

/** A box with stepped corners, the way a pixel would round them. */
function plate(c, x, y, w, h, fill, stroke, thick = 1) {
  for (const [inset, color] of /** @type {[number, string][]} */ ([[0, stroke], [thick, fill]])) {
    c.rect(x + inset + 1, y + inset, w - 2 * inset - 2, h - 2 * inset, color);
    c.rect(x + inset, y + inset + 1, w - 2 * inset, h - 2 * inset - 2, color);
  }
}

const COLORS = {
  ...PALETTE,
  R: '#ee5b69', r: '#a92f48', W: '#ffffff', w: '#ffc9ce', G: '#4fb87f', g: '#2f7d5a',
  Y: '#ffd05a', y: '#c07f22', H: '#fff0c4', C: '#58b7e6', c: '#c4ecfd', D: '#2f79ad', L: '#8fd6f6',
  M: '#a7a3bd', m: '#d3cfe2', d: '#6d6886', S: '#c9c3dc', i: '#9a93b8', A: '#8f82eb', a: '#5f51bd', O: INK,
};

/** The rows of a sprite with a dark line around whatever is in them. */
function outlined(rows) {
  const at = (x, y) => (rows[y]?.[x] ?? '.');
  return Array.from({ length: rows.length + 2 }, (_, y) => Array.from({ length: rows[0].length + 2 }, (__, x) => {
    const own = at(x - 1, y - 1);
    if (own !== '.') return own;
    return [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => at(x - 1 + dx, y - 1 + dy) !== '.') ? 'O' : '.';
  }).join(''));
}

/**
 * A sprite around its middle. `squeeze` flattens it, for a coin that turns, and nothing is drawn
 * outside of `top` and `bottom`, for a reel behind its window.
 * @param {any} c
 * @param {string[]} rows
 * @param {number} cx
 * @param {number} cy
 * @param {{ scale?: number, squeeze?: number, palette?: Record<string, string>, tint?: (color: string) => string, top?: number, bottom?: number }} [options]
 */
function sprite(c, rows, cx, cy, { scale = 2, squeeze = 1, palette = COLORS, tint = (color) => color, top = 0, bottom = GRID.height } = {}) {
  const width = rows[0].length * scale;
  const height = Math.max(1, Math.round(rows.length * scale * squeeze));
  const left = Math.round(cx - width / 2);
  const start = Math.round(cy - height / 2);
  for (let y = Math.max(top, start); y < Math.min(bottom, start + height); y += 1) {
    const row = rows[Math.floor(((y - start + 0.5) / height) * rows.length)];
    for (let x = 0; x < width; x += 1) {
      const color = palette[row[Math.floor(x / scale)]];
      if (color) c.dot(left + x, y, tint(color));
    }
  }
}

const TOAST = breadRows('toast');

/* --------------------------------- backdrops --------------------------------- */

/** The same night as on the website: a sky in a few colours, a town with its lights on, and the road. */
function night() {
  const c = createCanvas(GRID.width, GRID.height);
  c.fade(0, 0, GRID.width, 80, ['#0b1036', '#121446', '#1f1a59', '#33226d', '#4a2c80', '#5d3690']);
  for (let index = 0; index < 60; index += 1) {
    const x = (index * 67 + 11) % GRID.width;
    const y = (index * 29 + ((index * index) % 13)) % 58;
    // The title and the player's name are up there.
    if (y < 16 && (x < 112 || x > 138)) continue;
    c.dot(x, y, index % 3 ? '#8f86c9' : CREAM);
    if (index % 17 === 5) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.dot(x + dx, y + dy, '#6f66ad');
  }
  for (const [color, light, tall, wide, shift] of /** @type {[string, string, number, number, number][]} */ ([['#38276f', '#7a5fc0', 26, 17, 5], ['#251a55', AMBER, 17, 14, 0]])) {
    for (let x = -shift, index = 0; x < GRID.width; x += wide + (index % 3), index += 1) {
      const height = tall - ((index * 7) % 11);
      c.rect(x, 80 - height, wide - 1, height, color);
      if (index % 2) c.rect(x + 3, 77 - height, 4, 3, color);
      for (let window = 0; window < 3; window += 1) {
        if ((index * 5 + window * 3) % 4 < 2) c.rect(x + 2 + ((index + window * 5) % (wide - 5)), 84 - height + window * 4, 2, 2, light);
      }
    }
  }
  c.rect(0, 80, GRID.width, 1, AMBER);
  c.rect(0, 81, GRID.width, GRID.height - 81, '#1a1140');
  for (let row = 0; row < 9; row += 1) {
    for (let x = -((row * 23) % 40), index = 0; x < GRID.width; x += 30 + ((index * 11 + row * 7) % 19), index += 1) {
      c.rect(x, 83 + row * 4, 17 + ((index * 5 + row) % 12), 1, row < 3 ? '#4a3182' : '#33225f');
    }
  }
  return c;
}

/** A card table, for whatever is dealt or thrown. */
function table() {
  const c = night();
  c.rect(0, 15, GRID.width, GRID.height - 15, '#7a4326');
  c.rect(0, 15, GRID.width, 1, '#d98f3f');
  c.rect(0, 18, GRID.width, GRID.height - 18, '#143c39');
  c.rect(0, 18, GRID.width, 1, '#0e2a2c');
  for (let y = 21; y < GRID.height; y += 6) for (let x = (y % 12 === 9 ? 2 : 6); x < GRID.width; x += 8) c.dot(x, y, '#1c524a');
  return c;
}

const scenes = new Map();

/** What is behind a game. It never changes, so it is drawn once for all of them. */
function backdrop(type) {
  const draw = type === 'dice' || type === 'blackjack' ? table : night;
  if (!scenes.has(draw)) {
    const cells = draw();
    scenes.set(draw, { cells, svg: cells.svg({ size: CELL }) });
  }
  return scenes.get(draw);
}

/* ---------------------------------- slots ---------------------------------- */

const REEL_SYMBOLS = ['🍞', '🍒', '🔔', '💎', '7️⃣'];
const SYMBOL_ROWS = {
  '🍞': TOAST,
  '🍒': outlined([
    '.......gGG..', '.....ggGGGG.', '....g.gGGG..', '...g...g....', '..g....g....', '.RRR....g...',
    'RwRRR..RRR..', 'RwRRRrRwRRR.', 'RRRRRrRwRRRr', '.RRRr.RRRRRr', '..rr..RRRRrr', '.......rrr..',
  ]),
  '🔔': outlined([
    '.....YY.....', '....YYYY....', '...YHYYYy...', '..YHYYYYYy..', '..YHYYYYYy..', '..YHYYYYYy..',
    '..YYYYYYYy..', '.YHYYYYYYYy.', 'YYYYYYYYYYYy', 'yyyyyyyyyyyy', '.....yy.....',
  ]),
  '💎': outlined([
    '..LLccccLL..', '.LLccccccLL.', 'LLLcccccLLLD', 'CCCLLLLLLDDD', '.CCLLLLLLDD.', '..CCLLLLDD..',
    '..CCLLLLDD..', '...CCLLDD...', '....CLLD....', '.....CD.....',
  ]),
  '7️⃣': outlined([
    'RRRRRRRRRRR.', 'RwwwwwwwwRRr', 'RRRRRRRRRRRr', 'Rrrrr.RRRRrr', 'rr...RRRRrr.', '....RRRRrr..',
    '...RRRRrr...', '..RRRRrr....', '..RRRRr.....', '..RRRRr.....', '..RRRRr.....', '...rrrr.....',
  ]),
};
const REEL = { pitch: 30, top: 25, height: 48, width: 34 };

const shades = new Map();
/** The same few colours get darker in every frame, so each is worked out once. */
function shaded(color, amount) {
  const key = color + amount;
  if (!shades.has(key)) shades.set(key, mix(color, INK, amount));
  return shades.get(key);
}

/**
 * `data.reels` are positions on the endless strip of symbols while they spin, `data.lever` is how
 * far the lever is pulled. Without them the reels stand on `data.symbols`.
 */
function slotsVisual(c, data, accent) {
  const spinning = Array.isArray(data.reels);
  const pull = Math.max(0, Math.min(1, Number(data.lever) || 0));
  const knob = 32 + Math.round(pull * 26);
  c.box(159, 43, 8, 12, '#40358f', INK);
  c.rect(168, Math.min(knob, 48), 3, Math.abs(48 - knob) + 2, INK);
  c.rect(169, Math.min(knob, 48), 1, Math.abs(48 - knob) + 1, '#d3cfe2');
  c.rect(165, 47, 5, 3, '#d3cfe2');
  disc(c, 169.5, knob, 5, INK);
  disc(c, 169.5, knob, 4, '#ee5b69');
  c.rect(167, knob - 3, 2, 2, '#ffc9ce');

  plate(c, 38, 18, 124, 62, INK, INK);
  plate(c, 39, 19, 122, 60, '#6c5ad0', AMBER);
  c.rect(41, 20, 118, 1, '#a99cf5');
  c.rect(41, 76, 118, 2, '#40358f');
  for (let x = 44, index = 0; x < 157; x += 6, index += 1) c.rect(x, 22, 2, 1, index % 2 ? CREAM : spinning ? AMBER : accent);
  const paying = spinning ? [] : readSlots(data.symbols).reels;
  data.symbols.forEach((symbol, reel) => {
    const x = 47 + reel * 36;
    const end = REEL.top + REEL.height;
    const matched = paying.includes(reel);
    plate(c, x - 1, REEL.top - 1, REEL.width + 2, REEL.height + 2, CREAM, matched ? accent : INK, matched ? 2 : 1);
    const position = spinning ? data.reels[reel] : REEL_SYMBOLS.indexOf(symbol);
    const near = Math.round(position);
    for (const cell of [near - 1, near, near + 1]) {
      const name = REEL_SYMBOLS[((cell % REEL_SYMBOLS.length) + REEL_SYMBOLS.length) % REEL_SYMBOLS.length];
      sprite(c, SYMBOL_ROWS[name], x + 17, STAGE.middle + (position - cell) * REEL.pitch, { top: REEL.top + 1, bottom: end - 1 });
    }
    // The strip curves away at both ends of the window.
    for (let y = REEL.top + 1; y < end - 1; y += 1) {
      const deep = Math.min(y - REEL.top, end - 1 - y);
      const shade = deep < 4 ? 0.62 : deep < 8 ? 0.42 : deep < 10 ? 0.16 : 0;
      if (shade) for (let column = x + 1; column < x + REEL.width - 1; column += 1) c.dot(column, y, shaded(c.at(column, y), shade));
    }
  });
  for (let step = 0; step < 4; step += 1) {
    c.rect(41 + step, STAGE.middle - 3 + step, 1, 7 - step * 2, AMBER);
    c.rect(158 - step, STAGE.middle - 3 + step, 1, 7 - step * 2, AMBER);
  }
}

/* --------------------------------- roulette --------------------------------- */

// The order of a European wheel. After the zero, red and black take turns.
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const POCKET = 360 / WHEEL.length;
const POCKET_COLORS = { green: '#2f9e6e', red: '#d8405a', black: '#241a4d' };

const pocketColor = (index) => (index === 0 ? POCKET_COLORS.green : index % 2 ? POCKET_COLORS.red : POCKET_COLORS.black);

/**
 * The upper half of a large wheel, coming up behind the road. The winning pocket ends up on top, so
 * its number is readable on a phone too. `data.offset` is how many degrees the wheel still has to turn
 * and `data.ball` is where the ball is; without them it stands still with the ball in the pocket.
 */
function rouletteVisual(c, data) {
  const spinning = Number.isFinite(data.offset);
  const winner = Math.max(0, WHEEL.indexOf(Number(data.number)));
  const rotation = (spinning ? data.offset : 0) - winner * POCKET;
  const onTop = ((Math.round(-rotation / POCKET) % WHEEL.length) + WHEEL.length) % WHEEL.length;
  const ball = spinning && data.ball ? data.ball : { angle: 0, radius: 284 };
  const middle = { x: 100, y: 87 };
  const hub = spinning ? POCKET_COLORS.black : pocketColor(onTop);
  eachCell(33, 20, 167, STAGE.bottom + 1, (x, y) => {
    const dx = x + 0.5 - middle.x;
    const dy = y + 0.5 - middle.y;
    const out = Math.hypot(dx, dy);
    if (out > 66.5) return;
    if (out > 65.5) c.dot(x, y, INK);
    else if (out > 64) c.dot(x, y, AMBER);
    else if (out > 60) c.dot(x, y, '#5a3423');
    else if (out > 59) c.dot(x, y, INK);
    else if (out > 44) {
      const place = (Math.atan2(dx, -dy) * 180 / Math.PI - rotation) / POCKET;
      const index = Math.round(place);
      const wall = (0.5 - Math.abs(place - index)) * POCKET * Math.PI / 180 * out < 0.5;
      c.dot(x, y, wall ? '#c99a5a' : pocketColor(((index % WHEEL.length) + WHEEL.length) % WHEEL.length));
    } else if (out > 42.5) c.dot(x, y, AMBER);
    else if (out > 41.5) c.dot(x, y, INK);
    else c.dot(x, y, out > 38 && out < 39 ? mix(hub, '#ffffff', 0.25) : hub);
  });
  const place = (degrees, radius) => {
    const angle = degrees * Math.PI / 180;
    return [middle.x + Math.sin(angle) * radius, middle.y - Math.cos(angle) * radius];
  };
  for (const degrees of [-75, -45, -15, 15, 45, 75]) {
    const [x, y] = place(degrees, 62);
    c.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, AMBER);
  }
  const text = createCanvas(GRID.width, GRID.height);
  WHEEL.forEach((number, index) => {
    const at = (((rotation + index * POCKET) % 360) + 540) % 360 - 180;
    if (Math.abs(at) > 84) return;
    const [x, y] = place(at, 53.5);
    write(text, String(number), Math.round(x + 0.25), Math.round(y - 2.5), { font: 'small', align: 'middle', color: '#ffffff' });
  });
  write(text, String(WHEEL[onTop]), 101, 51, { scale: 3, align: 'middle', color: '#ffffff', shade: INK });
  for (let y = STAGE.top; y <= STAGE.bottom; y += 1) for (let x = 33; x < 167; x += 1) c.dot(x, y, text.at(x, y));
  if (!spinning) {
    for (const side of [-1, 1]) for (let out = 44; out < 59; out += 0.5) {
      const [x, y] = place(side * POCKET / 2, out);
      c.rect(Math.floor(x) - (side < 0 ? 1 : 0), Math.floor(y), 2, 1, '#ffe9b8');
    }
    c.rect(96, 28, 8, 1, '#ffe9b8');
  }
  const [x, y] = place(ball.angle, ball.radius / CELL);
  disc(c, x, y, 2.6, INK);
  disc(c, x, y, 1.8, '#ffffff');
  for (let step = 0; step < 5; step += 1) c.rect(94 + step, 17 + step, 12 - step * 2, 1, INK);
  for (let step = 0; step < 4; step += 1) c.rect(95 + step, 17 + step, 10 - step * 2, 1, '#ffe9b8');
}

/* --------------------------------- coinflip --------------------------------- */

const NOTE = outlined(['...AAAAAA', '...AAAAAA', '...A....A', '...A....A', '...A....A', '.AAA..AAA', 'AAAA.AAAA', 'AAA..AAA.']);

function coinSide(c, side, x, data, settled, accent) {
  const landed = settled && data.result === side;
  const faded = settled && !landed;
  const picked = data.choice === side;
  plate(c, x, 38, 45, 24, PLATE, landed ? accent : '#4a3a8c', landed ? 2 : 1);
  write(c, side, x + 23, picked ? 42 : 47, { align: 'middle', color: faded ? '#6f64a3' : CREAM, shade: faded ? '' : '#6b3f9c' });
  if (picked) write(c, 'your pick', x + 23, 53, { font: 'small', align: 'middle', color: faded ? '#6f64a3' : AMBER });
}

/** `data.tilt` turns the coin in the air (0 = facing us) and `data.height` lifts it from 0 to 1. */
function coinVisual(c, data, accent) {
  const settled = !Number.isFinite(data.tilt);
  const tilt = settled ? 0 : data.tilt;
  const height = settled ? 0 : data.height || 0;
  const heads = data.result === 'heads';
  const squeeze = Math.max(0.06, Math.abs(Math.cos(tilt)));
  const thickness = Math.round(2 + 3 * Math.abs(Math.sin(tilt)));
  const y = 51 - Math.round(height * 8);
  const colors = heads
    ? { edge: '#a8622b', face: '#f0a93f', ring: '#ffe3a3', inner: '#d98f3f' }
    : { edge: '#40368c', face: '#7769d6', ring: '#c3baff', inner: '#5546b0' };
  coinSide(c, 'heads', 17, data, settled, accent);
  coinSide(c, 'tails', 138, data, settled, accent);
  disc(c, 100, 78, 19 - height * 8, '#120c30', 0.09);
  disc(c, 100, y + thickness / 2, 25, INK, squeeze + 1 / 25);
  c.rect(75, Math.round(y - thickness / 2), 50, thickness, INK);
  disc(c, 100, y + thickness / 2, 24, colors.edge, squeeze);
  c.rect(76, Math.round(y - thickness / 2), 48, thickness, colors.edge);
  const top = y - thickness / 2;
  disc(c, 100, top, 24, colors.ring, squeeze);
  disc(c, 100, top, 22.5, colors.face, squeeze);
  for (let index = 0; index < 20; index += 1) {
    const angle = index * Math.PI / 10;
    c.dot(Math.floor(100 + Math.sin(angle) * 20.5), Math.floor(top - Math.cos(angle) * 20.5 * squeeze), colors.ring);
  }
  disc(c, 100, top, 18, colors.inner, squeeze);
  if (heads) sprite(c, TOAST, 100, top, { squeeze });
  else sprite(c, NOTE, 99, top, { squeeze, palette: { ...COLORS, A: '#efeaff', O: '#40368c' } });
}

/* ----------------------------------- rps ----------------------------------- */

const RPS_BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const RPS_ROWS = {
  rock: outlined([
    '....mmmm....', '..mmmmMMMM..', '.mmmmMMMMMM.', 'mmmMMMMdMMMd', 'mmMMMMMMMMMd', 'mMMMMMMMMMdd', 'MMMdMMMMMMdd', 'MMMMMMMMdddd', '.dMMMMddddd.', '..dddddddd..',
  ]),
  paper: outlined([
    '.WWWWWWWS...', '.WWWWWWWSS..', '.WiiiiWWSSS.', '.WWWWWWWWWW.', '.WiiiiiiiWW.', '.WWWWWWWWWW.', '.WiiiiiiiWW.', '.WWWWWWWWWW.', '.WiiiiiWWWW.', '.WWWWWWWWWS.', '.WWWWWWWWSS.',
  ]),
  scissors: outlined([
    '.W........W.', '.WW......WW.', '..WS....SW..', '..WWS..SWW..', '...WWSSWW...', '....WddW....', '.....WW.....', '....AWWA....', '.AAAA..AAAA.', '.A..A..A..A.', '.A..A..A..A.', '.AAA....AAA.',
  ]),
};

function rpsSide(c, { choice, x, color, won, lost, accent }) {
  plate(c, x, 18, 64, 62, INK, INK);
  plate(c, x + 1, 19, 62, 60, won ? '#2a2060' : PLATE, won ? accent : lost ? '#3a2d70' : color, won ? 2 : 1);
  if (won) for (const [sx, sy] of [[6, 25], [55, 27], [8, 58], [54, 55]]) {
    c.rect(x + sx, sy - 1, 1, 3, CREAM);
    c.rect(x + sx - 1, sy, 3, 1, CREAM);
  }
  const palette = { ...COLORS, A: color, a: mix(color, INK, 0.4) };
  if (RPS_ROWS[choice]) sprite(c, RPS_ROWS[choice], x + 32, 44, { scale: 3, palette, tint: lost ? (ink) => mix(ink, PLATE, 0.62) : undefined });
  else write(c, '?', x + 32, 30, { scale: 4, align: 'middle', color, shade: '#120c30' });
  c.rect(x + 5, 67, 54, 1, '#3a2d70');
}

function rpsVisual(c, data, accent) {
  const { playerChoice, botChoice } = data;
  const known = Boolean(playerChoice && botChoice);
  const playerWon = known && RPS_BEATS[playerChoice] === botChoice;
  const botWon = known && RPS_BEATS[botChoice] === playerChoice;
  rpsSide(c, { choice: playerChoice, x: 20, color: '#8f82eb', won: playerWon, lost: botWon, accent });
  rpsSide(c, { choice: botChoice, x: 116, color: AMBER, won: botWon, lost: playerWon, accent });
  write(c, 'vs', 100, 42, { scale: 2, align: 'middle', color: CREAM, shade: '#6b3f9c' });
  // Names can hold any letter there is, so they stay ordinary type.
  const name = (x, text, lost) => `<text x="${x * CELL}" y="451" text-anchor="middle" ${lost ? 'opacity="0.5" ' : ''}class="owner">${escapeXml(truncate(text, 20))}</text>`;
  return name(52, data.playerName, botWon) + name(148, data.opponentName || 'Bread', playerWon);
}

/* ---------------------------------- 8 ball ---------------------------------- */

function wrapWords(text, maxLength) {
  const lines = [''];
  for (const word of String(text ?? '').split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length > maxLength) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

function ballVisual(c, data, accent) {
  disc(c, 100, 76, 59, INK);
  disc(c, 100, 76, 58, '#2b2352');
  disc(c, 102, 79, 57, '#120d28');
  for (const [x, y, w] of [[62, 37, 3], [59, 40, 3], [57, 43, 3], [55, 46, 2], [66, 34, 3], [54, 49, 2]]) c.rect(x, y, w, 3, '#6a5fa8');
  disc(c, 100, 53, 34, '#4a3a8c');
  disc(c, 100, 53, 32, '#1a1a5e');
  polygon(c, [[72, 38], [128, 38], [100, 84]], mix(accent, '#1a1a5e', 0.35));
  polygon(c, [[75, 40], [125, 40], [100, 80]], mix(accent, '#1a1a5e', 0.12));
  const tall = wrapWords(data.answer, 10);
  const font = tall.length < 4 && tall.every((line) => textWidth(line) <= 58) ? 'tall' : 'small';
  const lines = font === 'tall' ? tall : wrapWords(data.answer, 13);
  const pitch = font === 'tall' ? 10 : 8;
  const start = 51 - Math.round((lines.length * pitch) / 2);
  lines.forEach((line, index) => {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) write(c, line, 100 + dx, start + dy + index * pitch, { font, align: 'middle', color: '#120d28' });
    write(c, line, 100, start + index * pitch, { font, align: 'middle', color: '#ffffff' });
  });
}

/* ----------------------------------- dice ----------------------------------- */

const PIPS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
// Seen from the front, 120 across: the outline, then the lighter face with the number on it.
const SOLIDS = {
  4: { outline: [[0, -56], [58, 46], [-58, 46]], face: [[0, -36], [40, 36], [-40, 36]], y: 14 },
  8: { outline: [[0, -62], [52, -30], [52, 28], [0, 62], [-52, 28], [-52, -30]], face: [[0, -58], [48, 28], [-48, 28]], y: 6 },
  10: { outline: [[0, -62], [58, -10], [52, 14], [0, 62], [-52, 14], [-58, -10]], face: [[0, -60], [38, 4], [0, 30], [-38, 4]], y: -6 },
  12: { outline: [[0, -62], [36, -50], [59, -19], [59, 19], [36, 50], [0, 62], [-36, 50], [-59, 19], [-59, -19], [-36, -50]], face: [[0, -40], [40, -12], [25, 34], [-25, 34], [-40, -12]], y: 2 },
  20: { outline: [[0, -62], [54, -31], [54, 31], [0, 62], [-54, 31], [-54, -31]], face: [[0, -44], [40, 26], [-40, 26]], y: 6 },
};
const SQUARE = [[-44, -54], [44, -54], [54, -44], [54, 44], [44, 54], [-44, 54], [-54, 44], [-54, -44]];
const DIE_COLORS = ['#9c8ff5', AMBER, '#61d59b', '#ef7f8b'];

function die(c, { cx, cy, size, value, sides, color, turn }) {
  const unit = size / 120;
  const spot = ([x, y], grow = 0) => {
    const long = Math.hypot(x, y) || 1;
    const [px, py] = [x * unit * (1 + grow / (long * unit)), y * unit * (1 + grow / (long * unit))];
    return [cx + px * Math.cos(turn) - py * Math.sin(turn), cy + px * Math.sin(turn) + py * Math.cos(turn)];
  };
  const shape = (points, ink, grow = 0) => polygon(c, points.map((point) => spot(point, grow)), ink);
  const scale = size > 32 ? 2 : 1;
  // "+12" stands for the dice that did not fit.
  if (typeof value !== 'number') {
    shape(SQUARE, '#0e2a2c');
    write(c, String(value), cx, cy - 3, { align: 'middle', color: CREAM });
    return;
  }
  const number = (y) => write(c, String(value), Math.round(cx), Math.round(cy + y * unit - 3.5 * scale), { scale, align: 'middle', color: INK });
  if (sides === 6) {
    shape(SQUARE, INK, 1.6);
    shape(SQUARE, '#c4b7dc');
    polygon(c, SQUARE.map(([x, y]) => spot([x * 0.9 - 2, y * 0.9 - 4])), CREAM);
    for (const pip of PIPS[value] || []) {
      const [x, y] = spot([pip[0] * 28 - 2, pip[1] * 28 - 4]);
      disc(c, x, y, (value === 1 ? 15 : 10) * unit, value === 1 ? '#d8405a' : INK);
    }
    return;
  }
  const solid = SOLIDS[sides === 100 ? 10 : sides];
  shape(solid?.outline || SQUARE, INK, 1.6);
  shape(solid?.outline || SQUARE, mix(color, INK, 0.28));
  polygon(c, (solid?.face || SQUARE.map(([x, y]) => [x * 0.84, y * 0.84])).map((point) => spot(point)), mix(color, '#ffffff', 0.3));
  number(solid?.y || 0);
}

/** `data.tumble` goes from 1 (just thrown) to 0 (lying still). */
function diceVisual(c, data) {
  const values = data.rolls.slice(0, 8);
  const sides = Number.parseInt(String(data.notation || 'd6').split('d')[1], 10) || 6;
  const tumble = Number(data.tumble) || 0;
  const perRow = values.length > 4 ? Math.ceil(values.length / 2) : values.length;
  const rows = Math.ceil(values.length / perRow);
  const size = rows > 1 ? 25 : [0, 45, 42, 40, 36][values.length];
  const gap = rows > 1 ? 9 : 8;
  values.forEach((value, index) => {
    const row = Math.floor(index / perRow);
    const inRow = row === rows - 1 ? values.length - row * perRow : perRow;
    const cx = Math.round(100 + ((index % perRow) - (inRow - 1) / 2) * (size + gap));
    const cy = Math.round(STAGE.middle + (row - (rows - 1) / 2) * (size + 6));
    const bounce = Math.round(Math.abs(Math.sin(tumble * 9 + index * 1.7)) * tumble * (rows > 1 ? 1 : 5));
    disc(c, cx, cy + size * 0.52, size * 0.42, '#0e2a2c', 0.16);
    die(c, { cx, cy: cy - bounce, size, value, sides, color: DIE_COLORS[index % DIE_COLORS.length], turn: tumble * (index % 2 ? 5.2 : -5.2) });
  });
}

const VISUALS = { slots: slotsVisual, roulette: rouletteVisual, coinflip: coinVisual, rps: rpsVisual, '8ball': ballVisual, dice: diceVisual };

/**
 * Draws a game on the canvas, and returns the little that has to be ordinary type.
 * @param {any} c
 * @param {string} type
 * @param {any} data
 * @param {string} accent
 * @returns {string}
 */
function visual(c, type, data, accent) {
  return VISUALS[type]?.(c, data, accent) || '';
}

module.exports = { AMBER, CELL, COLORS, CREAM, GRID, INK, PLATE, REEL_SYMBOLS, STAGE, TOAST, backdrop, canSpell, escapeXml, outlined, plate, sprite, textWidth, truncate, visual, write };
