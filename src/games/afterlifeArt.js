// @ts-check
// The desk between the two lifts, the people in front of it and the file on it.
const { createCanvas, breadRows, mix } = require('./pixelArt');
const { write, textWidth } = require('./pixelText');

const WIDTH = 200;
const HEIGHT = 104;
const FLOOR = 74;
const INK = '#1c1220';
const HALO = { light: '#ffdc7a', dark: '#a87420' };
const SIDE = { up: '#2f8a4e', down: '#d0342c', back: '#3a62c8' };

const COLORS = {
  K: INK, W: '#fffdf6', S: '#c9cad6', G: '#7be0a5', g: '#2f7a5a', R: '#e0483f', r: '#8f2430', B: '#8fd0ff', b: '#4a7a9c', Y: '#ffd84d', y: '#a87420',
  P: '#ff9ab8', D: '#5c5678', N: '#8a5228', n: '#c98a57', V: '#a29ce5', v: '#5f56a8', M: '#5a3018',
};
const GOOSE = ['..........WWW..', '..........WKWW.', '..........WWWOO', '..........WWW..', '..........WW...', '...WW.....WW...', '.WWWWWWWWWWW...', 'SWWWWWWWWWWW...', '..SSSSSSWWWW...', '...SSWWWWWW....'];
const GOOSE_COLORS = { W: '#fffdf6', S: '#cfd0df', K: INK, O: '#ff9445' };

/** Worn on top of a bread, on its own grid of 12 cells: where it starts, and its rows. */
/** @type {Record<string, [number, number, string[]]>} */
const WORN = {
  surgeon: [0, -2, ['..GGGGGGGG..', '.GGGGGGGGGG.', '.gggggggggg.']],
  curls: [0, -2, ['..SS.SS.SS..', '.SSSSSSSSSS.', 'SSSSSSSSSSSS', 'SS........SS', 'S..........S']],
  glasses: [0, 5, ['.KKKK..KKKK.', '.KBBKKKKBBK.', '.KKKK..KKKK.']],
  sunglasses: [0, 5, ['.KKKKKKKKKK.', '.KKKK..KKKK.', '..KK....KK..']],
  hat: [0, -3, ['...VVVVVV...', '...VVVVVV...', '...PPPPPP...', 'VVVVVVVVVVVV']],
  tophat: [0, -5, ['...KKKKKK...', '...KKKKKK...', '...KKKKKK...', '...RRRRRR...', '...KKKKKK...', '.KKKKKKKKKK.']],
  chef: [0, -4, ['..WWW..WWW..', '.WWWWWWWWWW.', '.WWWWWWWWWW.', '..WSWWSWWS..', '..WWWWWWWW..']],
  cap: [0, -2, ['..bbbbbbbb..', '.bbbbYYbbbb.', '.KKKKKKKKKKK']],
  headband: [0, 2, ['.RRRRRRRRRR.']],
  party: [2, -5, ['...YY...', '...PP...', '..PVVP..', '..VPPV..', '.PPVVPP.', '.VVPPVV.']],
  nightcap: [0, -4, ['....VVVVV...', '..VVVVVVVVV.', '.VVVVVVVVVVV', '.WWWWWWWWWWW', '..........WW']],
  moustache: [2, 6, ['.MMMMMM.', 'MM....MM']],
  tie: [4, 8, ['.RR.', '.rr.', '.RR.', 'RRRR', '.RR.']],
  bow: [3, 8, ['RR..RR', 'RRrrRR', 'RR..RR']],
  headset: [-1, 0, ['..DDDDDDDDDD..', '.DD........DD.', 'DD..........DD', '..............', 'KK..........KK', 'KK..........KK', 'KK..........KK', '.D............', '.DD...........', '..DDKK........']],
  eyepatch: [1, 3, ['K........K', '.KK....KK.', '...KKKK...', '.....KKKK.', '.....KKKK.', '......KK..']],
  hood: [-1, -2, ['...DDDDDDDD...', '..DDDDDDDDDD..', '.DDDDDDDDDDDD.', '.DDD......DDD.', '.DD........DD.', '.DD........DD.', '.DD........DD.', '.DD........DD.', '.DD........DD.', '.DDD......DDD.']],
  veil: [-1, -2, ['...nnnnnnnn...', 'nnnnnnnnnnnnnn', '.S.S.S.S.S.S..', '..S.S.S.S.S.S.', '.S.S.S.S.S.S..', '..S.S.S.S.S.S.', '.S.S.S.S.S.S..', '..S.S.S.S.S.S.', '.S.S.S.S.S.S..', '..S.S.S.S.S.S.', '.S.S.S.S.S.S..']],
};

/** What is in the pockets. */
/** @type {Record<string, string[]>} */
const THINGS = {
  knife: ['......KK', '.....KSK', '....KSSK', '...KSSK.', '..KNK...', '.KNK....', 'KNK.....', 'KK......'],
  pass: ['KKKKKKKKK', 'KBBBBWWWK', 'KWWWWWDWK', 'KWKKWWDWK', 'KWWWWWDWK', 'KKKKKKKKK'],
  badge: ['..KKKK..', '.KWWWWK.', '.KWRRWK.', 'KWRRRRWK', '.KWRRWK.', '.KWWWWK.', '..KKKK..'],
  cat: ['K....K..', 'KNKKNK..', 'KGNNGK..', 'KNPPNK.K', '.KNNNKKN', '.KNNNNNK', '.KNKKNNK', '.KK..KK.'],
  envelope: ['KKKKKKKKK', 'KnWWWWWnK', 'KWnWWWnWK', 'KWWnRnWWK', 'KWWWWWWWK', 'KKKKKKKKK'],
  mug: ['.S..S....', 'KKKKKK...', 'KRRRRKKK.', 'KRWWRK.K.', 'KRWWRKKK.', 'KrrrrK...', '.KKKK....'],
  key: ['.KKKK....', 'KYYYYK...', 'KYKKYKKKK', 'KYYYYYYYK', 'KyKKyKyyK', '.KKKK.KK.'],
  phone: ['.KKKKK.', '.KBBBK.', '.KBWBK.', '.KBBBK.', '.KBBBK.', '.KDWDK.', '.KKKKK.'],
  book: ['.KKKKKKK.', 'KRRRRRRK.', 'KRYYYYRK.', 'KRRRRRRK.', 'KWWWWWWK.', 'KRRRRRRK.', '.KKKKKKK.'],
  ring: ['..KBBK..', '..KBBK..', '.KKKKKK.', 'KYK..KYK', 'KY....YK', 'KYK..KYK', '.KYYYYK.', '..KKKK..'],
  towel: ['KKKKKKKK.', 'KWWWWWWK.', 'KBBBBBBK.', 'KWWWWWWK.', 'KWWWWWWK.', 'KBBBBBBK.', 'KSWSWSWK.', '.K.K.K.K.'],
  bottle: ['...KK...', '...nn...', '..KGGK..', '..KGGK..', '.KGGGGK.', '.KWWWWK.', '.KGGGGK.', '..KKKK..'],
  spoon: ['.....KKK.', '....KSSSK', '....KSWSK', '....KSSK.', '...KSKK..', '..KSK....', '.KSK.....', '.KK......'],
  letter: ['KKKKKKK..', 'KWWWWKSK.', 'KWDDWKKK.', 'KWWWWWWK.', 'KWDDDDWK.', 'KWWWWRRK.', 'KKKKKKKK.'],
  sock: ['.KKKKK.', '.KWRWK.', '.KRWRK.', '.KWRWK.', 'KKWWWK.', 'KRWWWK.', 'KRRWK..', '.KKKK..'],
  photo: ['KKKKKKKK', 'KWWWWWWK', 'KWBBYBWK', 'KWBGGBWK', 'KWGGGGWK', 'KWWWWWWK', 'KKKKKKKK'],
  speaker: ['KKKKKK..', 'KDKKDK..', 'KDSSDK.K', 'KDSSDK.K', 'KDKKDK..', 'KDDDDK.K', 'KKKKKK..'],
  receipt: ['KKKKKK', 'KWWWWK', 'KWDDWK', 'KWWWWK', 'KWDDWK', 'KWRRWK', 'KWWWWK', 'K.KK.K'],
  paper: ['.KKKKKK.', '.KWWWWK.', '.KWKWWK.', '.KWWDWK.', '.KWDWWK.', '.KWWWWK.', '.KKKKKK.'],
  sponge: ['KKKKKKKK', 'KYYyYYYK', 'KYyYYyYK', 'KYYYyYYK', 'KGGGGGGK', 'KggggggK', 'KKKKKKKK'],
  cards: ['...KKKKK.', '.KKKRRRK.', '.KBKRWRK.', 'KBBKRRRK.', 'KBWKRRRK.', '.KBKKKKK.', '.KKKK....'],
  timer: ['...KK...', '..KRRK..', '.KRRRRK.', 'KRWWWWRK', 'KRWKWWRK', 'KRWWWWRK', '.KRRRRK.', '..KKKK..'],
};

function lift(c, x, side, open) {
  const up = side === 'up';
  const door = up ? '#e8d9a8' : '#7a3a44';
  c.box(x, 24, 28, FLOOR - 23, '#3a3654', INK);
  c.rect(x + 2, 26, 24, FLOOR - 26, INK);
  if (open) {
    c.fade(x + 3, 27, 22, FLOOR - 28, up ? ['#fffbe6', '#ffe9a8', '#ffd07a'] : ['#3a1018', '#a8322c', '#ff8a3c', '#ffd84d']);
    if (!up) for (const at of [4, 9, 14, 19]) c.sprite(x + at, FLOOR - 9, ['..Y..', '.YY..', '.YWY.', 'YWWYY', 'YWWWY', 'YWWWY', 'YWWWY', 'YWWWY'], { palette: { Y: '#ffc02e', W: '#fff2a8' } });
    for (const at of [3, 22]) c.rect(x + at, 27, 3, FLOOR - 28, mix(door, INK, 0.2));
  } else {
    c.rect(x + 3, 27, 22, FLOOR - 28, door);
    c.rect(x + 13, 27, 2, FLOOR - 28, INK);
    for (const at of [4, 15]) c.rect(x + at, 28, 1, FLOOR - 31, mix(door, '#ffffff', 0.35));
  }
  c.box(x + (up ? 4 : 2), 14, up ? 20 : 24, 10, INK, up ? '#e0aa3e' : '#c9443c');
  write(c, side, x + 14, 17, { font: 'small', align: 'middle', color: up ? '#fff2a8' : '#ff9a7a' });
}

/** @type {Map<string, any>} */
const rooms = new Map();

/** Everything that stays the same behind and in front of the people, drawn once for each lift that can be open. */
function room(open) {
  const key = open === 'up' || open === 'down' ? open : '';
  let c = rooms.get(key);
  if (c) return c;
  c = createCanvas(WIDTH, HEIGHT, INK);
  c.fade(0, 0, WIDTH, FLOOR, ['#4a4670', '#6a6690', '#8d88ac']);
  for (let x = 0; x < WIDTH; x += 16) c.rect(x, 0, 1, FLOOR, '#5a5680');
  c.rect(0, FLOOR, WIDTH, HEIGHT - FLOOR, '#57527a');
  for (let y = FLOOR; y < HEIGHT; y += 6) for (let x = (((y - FLOOR) / 6) % 2) * 8; x < WIDTH; x += 16) c.rect(x, y, 8, 6, '#4b4669');
  c.rect(0, FLOOR, WIDTH, 1, INK);
  c.box(34, 3, 36, 11, '#262634', INK);
  lift(c, 3, 'up', key === 'up');
  lift(c, 73, 'down', key === 'down');
  if (key === 'up') c.glow(52, 48, 34, '#fff2b0', 0.6);
  if (key === 'down') c.glow(87, 56, 34, '#ff7a3c', 0.5);
  rooms.set(key, c);
  return c;
}

/** The counter with its three stamps, and the goose who supervises. */
function counter(c) {
  c.box(-1, 86, WIDTH + 2, 20, '#7a4a2c', INK);
  c.rect(0, 87, WIDTH, 3, '#c98a57');
  c.rect(0, 90, WIDTH, 1, INK);
  for (let x = 14; x < WIDTH; x += 22) c.rect(x, 91, 1, 13, '#5f3820');
  for (const [x, color, dark] of /** @type {[number, string, string][]} */ ([[8, '#4caf6a', '#2f7a4a'], [21, '#e0483f', '#8f2430'], [34, '#5a86e8', '#33539c']])) {
    c.box(x + 2, 75, 5, 6, '#c98a57', INK);
    c.box(x, 80, 9, 7, color, INK);
    c.rect(x + 1, 84, 7, 2, dark);
  }
  c.sprite(76, 77, GOOSE, { palette: GOOSE_COLORS });
}

function wear(c, worn, x, y, scale) {
  const [dx, dy, rows] = WORN[worn] || [0, 0, []];
  c.sprite(x + dx * scale, y + dy * scale, rows, { palette: COLORS, scale });
}

/** Whoever is at the desk, a little see-through. */
function soul(c, { bread, worn }, verdict) {
  const x = 34;
  const y = verdict === 'up' ? 32 : FLOOR - 36;
  c.rect(x + 6, FLOOR + 3, 24, 2, '#3d3958');
  c.sprite(x, y, breadRows(bread), { scale: 3, tint: (color) => mix(color, '#cfe4ff', 0.16) });
  wear(c, worn, x, y, 3);
  if (verdict !== 'up') return;
  const top = y - 6 + Math.min(0, (WORN[worn]?.[1] ?? 0) * 3);
  c.box(x + 8, top, 20, 4, HALO.light, HALO.dark);
}

function rubberStamp(c, verdict, cx, y) {
  const words = verdict === 'back' ? 'Sent back' : verdict;
  const color = SIDE[verdict];
  const w = textWidth(words) + 12;
  const h = 14;
  const x = cx - (w >> 1);
  c.rect(x, y, w, h, '#fbf3dc');
  for (const edge of [0, 2]) {
    c.rect(x + edge, y + edge, w - 2 * edge, 1, color);
    c.rect(x + edge, y + h - 1 - edge, w - 2 * edge, 1, color);
    c.rect(x + edge, y + edge, 1, h - 2 * edge, color);
    c.rect(x + w - 1 - edge, y + edge, 1, h - 2 * edge, color);
  }
  write(c, words, cx, y + 4, { align: 'middle', color });
  // Not enough ink, as always.
  for (let at = 0; at < w * h; at += 1) {
    const px = x + (at % w);
    const py = y + Math.floor(at / w);
    if ((px * 31 + py * 17 + px * py) % 23 === 0) c.dot(px, py, '#fbf3dc');
  }
}

function file(c, { name, died, how, good, bad, had, bread, worn }, verdict) {
  const x = 106;
  const y = 3;
  const ink = '#33281c';
  const soft = '#9a835a';
  const folder = '#d9b36a';
  c.rect(x + 3, y + 4, 90, 91, '#2a2740');
  c.box(x, y + 5, 91, 87, folder, INK);
  c.box(x + 50, y, 38, 8, folder, INK);
  c.rect(x + 51, y + 6, 36, 3, folder);
  write(c, 'The dead', x + 69, y + 2, { font: 'small', align: 'middle', color: '#7a5520' });
  c.box(x + 3, y + 9, 85, 80, '#fbf3dc', INK);
  c.box(x + 6, y + 12, 22, 24, '#9fc3d8', INK);
  c.sprite(x + 11, y + 20, breadRows(bread));
  wear(c, worn, x + 11, y + 20, 1);
  name.forEach((part, index) => write(c, part, x + 32, y + 13 + index * 9, { color: ink }));
  write(c, died, x + 32, y + 32, { font: 'small', color: '#8f2430' });
  c.rect(x + 6, y + 39, 79, 1, '#d8c79c');
  write(c, 'How', x + 6, y + 43, { font: 'small', color: soft });
  how.forEach((line, index) => write(c, line, x + 22, y + 43 + index * 7, { font: 'small', color: ink }));
  c.rect(x + 6, y + 57, 79, 1, '#d8c79c');
  for (const [words, value, at, color] of /** @type {[string, string, number, string][]} */ ([['Good', good, 6, '#2f7a4a'], ['Bad', bad, 32, '#c22f38']])) {
    write(c, words, x + at, y + 60, { font: 'small', color: soft });
    write(c, value, x + at, y + 66, { color });
  }
  write(c, 'Had', x + 58, y + 60, { font: 'small', color: soft });
  c.sprite(x + 58, y + 66, THINGS[had] || THINGS.paper, { palette: COLORS });
  if (verdict) rubberStamp(c, verdict, x + 46, y + 75);
  else write(c, 'Form 27B', x + 6, y + 81, { font: 'small', color: '#cbb88a' });
}

/**
 * @param {{ soul: any, serving: number, verdict?: string }} input `good` and `bad` of the soul are the sums on the file, or question marks
 */
function drawDesk({ soul: who, serving, verdict = '' }) {
  const c = createCanvas(WIDTH, HEIGHT);
  c.stamp(room(verdict));
  write(c, String(serving), 52, 6, { font: 'small', align: 'middle', color: '#ff8a72' });
  soul(c, who, verdict);
  counter(c);
  file(c, who, verdict);
  return c;
}

module.exports = { drawDesk, WORN, THINGS, WIDTH, HEIGHT, lift, counter, wear, COLORS, GOOSE, GOOSE_COLORS, INK };
