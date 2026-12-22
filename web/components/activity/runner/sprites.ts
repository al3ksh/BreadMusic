// Pixel art for the Activity runner. Sprites are strings of palette keys; '.' is transparent.
// Light comes from the top left: highlights sit on the upper left edges, shade on the lower right.

export const PALETTE: Record<string, string> = {
  // Toast
  O: '#4a2914', // outline
  C: '#a8622a', // crust
  c: '#d38c45', // crust highlight
  B: '#f0c27a', // crumb
  b: '#fde2a6', // crumb highlight
  d: '#d9a35e', // crumb shade
  E: '#2a160a', // eyes and mouth
  w: '#fff8e8', // eye glint
  P: '#f2928a', // cheeks
  l: '#8a5228', // legs
  r: '#e0574f', // sneakers
  j: '#c08443', // singed crumb
  J: '#a86d33', // singed crumb shade
  // Burnt toast
  X: '#140d09', // charred outline
  x: '#33231a', // char
  y: '#4f3829', // char highlight
  z: '#251912', // char shade
  g: '#b9aca2', // ash eyes
  e: '#ff7a3d', // embers
  // Kitchen steel
  K: '#262634', // outline
  S: '#a9adc1', // steel
  s: '#e6e9f5', // steel shine
  T: '#72768d', // steel shade
  h: '#7a2e14', // toaster slot
  H: '#ff9445', // toaster slot glow
  R: '#e0574f', // lever
  o: '#3d3f52', // dial
  W: '#8a5328', // wooden handle
  V: '#5e3719', // handle shade
  v: '#d9d3c7', // rivets
  // Notes and equalizer
  N: '#a29ce5', // note
  n: '#ece9ff', // note shine
  M: '#6c66b8', // note shade
  // A level meter's green, amber and red, which nothing in the scenery uses
  Q: '#35c08a', // equalizer, low
  U: '#f2c14e', // equalizer, mid
  u: '#f0604d', // equalizer, high
  q: '#fff1d6', // equalizer peak
  // Fried egg
  G: '#f7f3ea', // white
  Y: '#ffc02e', // yolk
};

export type Sprite = { rows: string[]; width: number; height: number };

export function sprite(rows: string[]): Sprite {
  return { rows, width: rows[0].length, height: rows.length };
}

/** Places sprites side by side, bottom aligned, with a gap between them. */
function joinSprites(parts: Sprite[], gap: number): Sprite {
  const height = Math.max(...parts.map((part) => part.height));
  const rows = Array.from({ length: height }, (_, rowIndex) => parts.map((part) => {
    const offset = height - part.height;
    return rowIndex < offset ? '.'.repeat(part.width) : part.rows[rowIndex - offset];
  }).join('.'.repeat(gap)));
  return sprite(rows);
}

/** Equalizer columns lit in two-row segments like a hardware meter, green up to red. */
function equalizer(heights: number[]): Sprite {
  const height = Math.max(...heights);
  const rows = Array.from({ length: height }, (_, rowIndex) => heights.map((barHeight) => {
    const fromTop = rowIndex - (height - barHeight);
    const fromBottom = height - rowIndex;
    if (fromTop < 0) return '...';
    if (fromTop === 0) return 'qqq';
    if (fromBottom % 2 === 0) return '...';
    const key = fromBottom <= 3 ? 'Q' : fromBottom <= 6 ? 'U' : 'u';
    return key.repeat(3);
  }).join('.'));
  return sprite(rows);
}

// Rows 0-10 are the slice, rows 11-12 the legs.
const TOAST_BODY = [
  '..OOOOOOOO..',
  '.OccccccCCO.',
  'OcbbbbbbBBCO',
  'OcbBBBBBBBCO',
  'OCBwBBBBwBCO',
  'OCBEBBBBEBCO',
  'OCPBBEEBBPCO',
  'OCBBBBBBBdCO',
  'OCdBBBBBddCO',
  '.OCCCCCCCCO.',
  '..OOOOOOOO..',
];

// Eyes shut for a blink: the glint row turns to crumb and the pupils stay as a closed line.
const TOAST_BLINK_BODY = TOAST_BODY.map((row, index) => (index === 4 ? row.replace(/w/g, 'B') : row));
// Mid-air the mouth opens.
const TOAST_AIR_BODY = TOAST_BODY.map((row, index) => (index === 7 ? 'OCBBBEEBBdCO' : row));

const LEGS_STAND = ['...l....l...', '...rr...rr..'];
const LEGS_RUN_A = ['..l......l..', '.rr.......rr'];
const LEGS_RUN_B = ['....l..l....', '....rr.rr...'];
const LEGS_JUMP = ['...ll..ll...', '..rr....rr..'];

export const TOAST_STAND = sprite([...TOAST_BODY, ...LEGS_STAND]);
export const TOAST_STAND_BLINK = sprite([...TOAST_BLINK_BODY, ...LEGS_STAND]);
export const TOAST_RUN_A = sprite([...TOAST_BODY, ...LEGS_RUN_A]);
export const TOAST_RUN_B = sprite([...TOAST_BODY, ...LEGS_RUN_B]);
export const TOAST_RUN_A_BLINK = sprite([...TOAST_BLINK_BODY, ...LEGS_RUN_A]);
export const TOAST_RUN_B_BLINK = sprite([...TOAST_BLINK_BODY, ...LEGS_RUN_B]);
export const TOAST_JUMP = sprite([...TOAST_AIR_BODY, ...LEGS_JUMP]);
// Two rows shorter with splayed feet: drawn for a few frames after landing.
export const TOAST_SQUASH = sprite([
  '..OOOOOOOO..',
  'OcbbbbbbbBCO',
  'OcbBBBBBBBCO',
  'OCBwBBBBwBCO',
  'OCBEBBBBEBCO',
  'OCPBBEEBBPCO',
  'OCdBBBBBddCO',
  '.OCCCCCCCCO.',
  '..OOOOOOOO..',
  '..l......l..',
  '.rr......rr.',
]);
export const TOAST_BURNT = sprite([
  '..XXXXXXXX..',
  '.XyyyxxxxzX.',
  'XyxxexxxxxzX',
  'XxxxxxxxxxzX',
  'XxgxgxxgxgzX',
  'XxxgxxxxgxzX',
  'XxgxgxxgxgzX',
  'XxxxxxxxxxzX',
  'XzxxxggxxzzX',
  '.XzzxxxezzX.',
  '..XXXXXXXX..',
  '...l....l...',
  '...rr...rr..',
]);

// Hit once: the crumb browns, the crust chars and one corner has caught. Same outline, so the
// toast is as big as it looks.
const SINGE: Record<string, string> = { C: 'V', c: 'C', B: 'j', b: 'd', d: 'J', P: 'J' };
const SINGE_SPOTS: [number, number, string][] = [[8, 2, 'x'], [9, 2, 'x'], [9, 3, 'x'], [7, 2, 'y'], [8, 3, 'y'], [2, 8, 'x'], [3, 8, 'y']];

function singed(image: Sprite): Sprite {
  const rows = image.rows.map((row) => [...row].map((key) => SINGE[key] ?? key));
  for (const [x, y, key] of SINGE_SPOTS) {
    if (rows[y][x] !== '.' && rows[y][x] !== 'O') rows[y][x] = key;
  }
  return sprite(rows.map((row) => row.join('')));
}

const SINGED = new Map([
  TOAST_STAND, TOAST_STAND_BLINK, TOAST_RUN_A, TOAST_RUN_B, TOAST_RUN_A_BLINK, TOAST_RUN_B_BLINK, TOAST_JUMP, TOAST_SQUASH,
].map((image) => [image, singed(image)]));

/** The same pose after a hit. */
export function singedToast(image: Sprite) {
  return SINGED.get(image) ?? image;
}

export const TOAST_WIDTH = TOAST_STAND.width;
export const TOAST_HEIGHT = TOAST_STAND.height;

const TOASTER = sprite([
  '..KKKKKKKKKK..',
  '.KssssssssssK.',
  'KsShHhSSShHhSK',
  'KsSSSSSSSSSRRK',
  'KssSSSSSSSSSTK',
  'KSssSSSSSSoSTK',
  'KSSssSSSSSSSTK',
  'KTTTTTTTTTTTTK',
  'KKKKKKKKKKKKKK',
  '.KK........KK.',
]);

// Toaster slot pixels, so the renderer can make them glow on the beat.
export const TOASTER_SLOTS: [number, number][] = TOASTER.rows.flatMap((row, y) => [...row].flatMap((key, x) => (key === 'H' || key === 'h' ? [[x, y] as [number, number]] : [])));

const KNIFE = sprite([
  '.s.',
  'sS.',
  'sST',
  'sST',
  'sST',
  'sST',
  'sST',
  'sST',
  'KKK',
  'WWV',
  'WvV',
  'WWV',
  'VvV',
]);

export const NOTE = sprite([
  '...nN.',
  '...NMN',
  '...N.M',
  '...N..',
  '.nNN..',
  'nNNM..',
  '.MM...',
]);

// A frying pan hanging by its handle, breakfast and all, low enough to clip a jumping toast.
const PAN = sprite([
  '.....KWK.....',
  '.....KvK.....',
  '.....KWK.....',
  '.....KWK.....',
  '.....KVK.....',
  '...KKKKKKK...',
  '.KKsssSSSSKK.',
  '.KsoooooooTK.',
  'KsooGGGooooTK',
  'KsoGGGGGGooTK',
  'KSoGGYYGGooTK',
  'KSooGYYGGooTK',
  'KSoooGGGoooTK',
  '.KSoooooooTK.',
  '.KKTTTTTTTKK.',
  '...KKKKKKK...',
]);

/** A long grill with flames licking over its bars: too long to clear with a plain jump. */
function grill(width: number): Sprite {
  const flames = (pick: (place: number) => string) => Array.from({ length: width }, (_, column) => (column < 2 || column > width - 3 ? '.' : pick(column % 6))).join('');
  return sprite([
    flames((place) => (place === 3 ? 'e' : '.')),
    flames((place) => (place === 3 ? 'H' : place === 2 || place === 4 ? 'e' : '.')),
    'K'.repeat(width),
    'K' + 'T'.repeat(width - 2) + 'K',
    '.K' + '.'.repeat(width - 4) + 'K.',
  ]);
}

export type ObstacleKind = 'knife' | 'knives' | 'toaster' | 'eq' | 'eqWide' | 'grill' | 'grillLong' | 'pan';

export const OBSTACLE_SPRITES: Record<ObstacleKind, Sprite> = {
  knife: KNIFE,
  knives: joinSprites([KNIFE, KNIFE], 2),
  toaster: TOASTER,
  eq: equalizer([5, 9, 7]),
  eqWide: equalizer([4, 7, 9, 7, 4]),
  grill: grill(72),
  grillLong: grill(96),
  pan: PAN,
};

/** Height of the topmost solid pixel in every column, used for pixel-accurate collisions. */
export function columnProfile(image: Sprite): number[] {
  return Array.from({ length: image.width }, (_, column) => {
    const top = image.rows.findIndex((row) => row[column] !== '.');
    return top < 0 ? 0 : image.height - top;
  });
}

// A 3x5 bitmap font for the few words the canvas writes.
const GLYPHS: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '#.#', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  ' ': ['...', '...', '...', '...', '...'],
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'],
  3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '##.'],
};

export function textWidth(text: string) {
  return text.length * 4 - 1;
}

export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, shadow = '#0b0a12') {
  const left = Math.round(x);
  const top = Math.round(y);
  for (const [fill, offset] of [[shadow, 1], [color, 0]] as const) {
    ctx.fillStyle = fill;
    [...text.toUpperCase()].forEach((char, index) => {
      const glyph = GLYPHS[char];
      if (!glyph) return;
      glyph.forEach((row, rowIndex) => {
        for (let column = 0; column < 3; column += 1) {
          if (row[column] === '#') ctx.fillRect(left + index * 4 + column + offset, top + rowIndex + offset, 1, 1);
        }
      });
    });
  }
}

// Each sprite is painted once into a canvas of its own and then stamped, rather than filling
// every pixel every frame.
const painted = new WeakMap<Sprite, HTMLCanvasElement>();

function paint(image: Sprite) {
  let canvas = painted.get(image);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    image.rows.forEach((row, rowIndex) => {
      for (let column = 0; column < row.length; column += 1) {
        const color = PALETTE[row[column]];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(column, rowIndex, 1, 1);
      }
    });
  }
  painted.set(image, canvas);
  return canvas;
}

const outlines = new WeakMap<Sprite, HTMLCanvasElement>();
const OUTLINE = '#0b0a12';

/** A sprite with a dark edge all round, so it stands off whatever the scenery puts behind it. */
export function drawOutlined(ctx: CanvasRenderingContext2D, image: Sprite, x: number, y: number) {
  let canvas = outlines.get(image);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = image.width + 2;
    // Nothing under the feet: what stands on the counter should still touch it.
    canvas.height = image.height + 1;
    const edge = canvas.getContext('2d');
    if (edge) {
      edge.fillStyle = OUTLINE;
      image.rows.forEach((row, rowIndex) => {
        for (let column = 0; column < row.length; column += 1) {
          if (row[column] === '.') continue;
          edge.fillRect(column, rowIndex + 1, 3, 1);
          edge.fillRect(column + 1, rowIndex, 1, 3);
        }
      });
    }
    outlines.set(image, canvas);
  }
  ctx.drawImage(canvas, Math.round(x) - 1, Math.round(y) - 1);
  drawSprite(ctx, image, x, y);
}

export function drawSprite(ctx: CanvasRenderingContext2D, image: Sprite, x: number, y: number) {
  ctx.drawImage(paint(image), Math.round(x), Math.round(y));
}
