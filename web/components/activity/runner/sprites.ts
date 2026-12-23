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
  // A level meter running hot from bottom to top, never green: that reads as something to pick up
  Q: '#b8323a', // equalizer, low
  U: '#f2c14e', // butter and gold notes, shaded
  u: '#f0604d', // equalizer, mid
  q: '#fff1d6', // equalizer peak
  // Fried egg
  G: '#f7f3ea', // white
  Y: '#ffc02e', // yolk
  // The other breads
  F: '#ffd84d', // butter
  f: '#fff2a8', // butter shine
  1: '#2b180c', // rye outline
  2: '#5e3a1e', // rye crust
  3: '#8e6238', // rye crumb
  4: '#b58a55', // rye highlight
  5: '#4a2c14', // seeds
  6: '#ffe9b8', // sesame
  7: '#d98f3f', // golden bake
  8: '#b06a28', // golden bake, shaded
  9: '#f3bd6b', // golden bake, lit
  D: '#8fd0ff', // sweat
  // What flies overhead: cold where everything to jump is hot
  A: '#74d4ff', // rim
  I: '#4f7fe0', // body
  a: '#22336b', // body, shaded
  L: '#e2f5ff', // shine
  // Jam
  i: '#b3245c', // jam
  k: '#f0709c', // jam shine
  // Solid gold
  t: '#6b4208', // outline
  p: '#c8860d', // shade
  Z: '#f6b61c', // gold
  m: '#ffe680', // lit
  // The spring, in the green that nothing harmful ever wears
  0: '#5fc49a', // mint
  '*': '#c4f5dd', // mint shine
  '&': '#2f7a63', // mint shade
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

/** Equalizer columns lit in two-row segments like a hardware meter, hotter towards the top. */
function equalizer(heights: number[]): Sprite {
  const height = Math.max(...heights);
  const rows = Array.from({ length: height }, (_, rowIndex) => heights.map((barHeight) => {
    const fromTop = rowIndex - (height - barHeight);
    const fromBottom = height - rowIndex;
    if (fromTop < 0) return '...';
    if (fromTop === 0) return 'qqq';
    if (fromBottom % 2 === 0) return '...';
    const key = fromBottom <= 3 ? 'Q' : fromBottom <= 6 ? 'u' : 'H';
    return key.repeat(3);
  }).join('.'));
  return sprite(rows);
}

/** The footprint every bread shares: eleven rows of bread and two of legs. See breads.ts. */
export const TOAST_WIDTH = 12;
export const TOAST_HEIGHT = 13;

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

// What the toaster throws: a slice gone black, its rim still glowing.
const SLICE = sprite([
  '.eeeeeee.',
  'eyyyyyxze',
  'eyxxexxze',
  'eyxgxgxze',
  'exxxxxxze',
  'exxgggxze',
  'exexxxeze',
  'ezzzzzzze',
  '.eeeeeee.',
]);

function quarterTurn(image: Sprite): Sprite {
  return sprite(Array.from({ length: image.width }, (_, y) => Array.from({ length: image.height }, (__, x) => image.rows[image.height - 1 - x][y]).join('')));
}

// The kettle's: a scalding puff. The oven's: a ball of fire. Whatever hurts has the same glowing rim.
const PUFF = sprite([
  '...eeee..',
  '.eewwwse.',
  'ewwwwwwse',
  'ewwKwKwse',
  'ewwKwKwse',
  'ewwwwwsse',
  'eswwKwsse',
  '.essssse.',
  '..eeeee..',
]);
const FIREBALL = sprite([
  '..eeeee..',
  '.eHHHHHe.',
  'eHHFFFHHe',
  'eHXFFFXHe',
  'eHFXFXFHe',
  'eHFFFFFHe',
  'eHFXXXFHe',
  '.eHFFFHe.',
  '..eeeee..',
]);

// The ones that stay up: the same things in cold colours, so they never look like ones to jump, and
// bigger, so there is no telling yourself there was room over them.
const SLICE_HIGH = sprite([
  '..AAAAAAAAA..',
  '.AIIIIIIIIaA.',
  'AILLIIIIIIaaA',
  'AILIIIIIIIaaA',
  'AIIIIIIIIIaaA',
  'AIILLIILLIaaA',
  'AIILaIILaIaaA',
  'AIIIIIIIIIaaA',
  'AIIILLLLIIaaA',
  'AIILaaaaLIaaA',
  'AIIIIIIIIaaaA',
  '.AaaaaaaaaaA.',
  '..AAAAAAAAA..',
]);
const PUFF_HIGH = sprite([
  '....AAAAA....',
  '..AALLLLDAA..',
  '.ALLLLLLLLDA.',
  '.ALLLLLLLLDA.',
  'ALLLaLLaLLDDA',
  'ALLLaLLaLLDDA',
  'ALLLaLLaLLDDA',
  'ALLLLLLLLLDDA',
  'ADLLLaaLLDDDA',
  '.ALLLaaLLDDA.',
  '.ADLLLLLDDDA.',
  '..AADDDDDAA..',
  '....AAAAA....',
]);
const FIREBALL_HIGH = sprite([
  '....AAAAA....',
  '..AAIIIIIAA..',
  '.AIIIIIIIIIA.',
  '.AIILLLLLIIA.',
  'AIILLLLLLLIIA',
  'AIaaLLLLLaaIA',
  'AIILaLLLaLIIA',
  'AIILLLLLLLIIA',
  'AIILaaaaaLIIA',
  '.AIIaLLLaIIA.',
  '.AIIILLLIIIA.',
  '..AAIIIIIAA..',
  '....AAAAA....',
]);

/** One of the oven's before it shows what it is: a lump of soot that could be either. */
export const SOOT = sprite([
  '...KKKKK...',
  '.KKyyyxxKK.',
  '.KyyxxxxxK.',
  'KyyxxgxxxzK',
  'KyxxgxgxxzK',
  'KyxxxxgxxzK',
  'KxxxxgxxxzK',
  'KxxxxxxxzzK',
  '.KxxxgxxzK.',
  '.KKzzzzzKK.',
  '...KKKKK...',
]);

/** A burner lit for each of them beforehand, in the colour of what is coming. */
const BURNER = [
  '...e...',
  '..eH...',
  '..eHe..',
  '.eHHHe.',
  '.eHFHHe',
  'eHFFFHe',
  'eHFwFHe',
  '.eeeee.',
];
export const BURNERS = {
  hot: sprite(BURNER),
  cold: recolored(sprite(BURNER), { e: 'A', H: 'I', F: 'D', w: 'L' }),
};

// What is left of them.
export const LOOSE_TOAST = sprite([
  '.OOOOOOO.',
  'OCcccccCO',
  'OcbBBBBdO',
  'OcBBBBBdO',
  '.OcBBBdO.',
  '.OcBBBdO.',
  '.OcBBBdO.',
  '.OCdddCO.',
  '..OOOOO..',
]);
export const LID = sprite([
  '......KKKKK......',
  '......KFRRK......',
  '..KKKKKKKKKKKKK..',
  '.KssssSSSSSSSTTK.',
  'KKKKKKKKKKKKKKKKK',
]);
export const BUN = sprite([
  '...OOOOOO...',
  '..O779777O..',
  '.O79997777O.',
  'O7999777778O',
  'O77E777E778O',
  'O87E777E788O',
  'OddBBBBBBddO',
  '.O88888888O.',
  '..OOOOOOOO..',
]);

// What a slam sends along the counter, curling over as it comes.
const WAVE = sprite([
  '...eee.....',
  '..eFFHee...',
  '.eFFeeHHe..',
  '.eFe..eHHe.',
  'eFFe...eHHe',
  'eFHHe.eHHHe',
  'eFHHHeHHHHe',
  'eHHHHHHHHHe',
]);
const WAVE_LOW = sprite([
  '...........',
  '...eeee....',
  '..eFFHHe...',
  '.eFFeeHHe..',
  'eFFe..eHHe.',
  'eFHHe.eHHHe',
  'eFHHHeHHHHe',
  'eHHHHHHHHHe',
]);

export const JAM = sprite([
  '.KKKKK.',
  'KRwRwRK',
  '.KKKKK.',
  'KkkiiiK',
  'KkwwwiK',
  'KiwwwiK',
  'KiiiiiK',
  '.KKKKK.',
]);
export const BUTTER = sprite([
  '...KKKKKKK...',
  '..KffffFFFK..',
  '..KfFFFFFFK..',
  '..KFFFFFFUK..',
  'KKKKKKKKKKKKK',
  'KsssssSSSSSTK',
  '.KKKKKKKKKKK.',
]);

const turned = new WeakMap<Sprite, Sprite[]>();
/** A sprite and its three quarter turns, made once. */
export function turns(image: Sprite) {
  let all = turned.get(image);
  if (!all) {
    all = [image];
    while (all.length < 4) all.push(quarterTurn(all[all.length - 1]));
    turned.set(image, all);
  }
  return all;
}

const flattened = new WeakMap<Sprite, Sprite>();
/** With the air let out: every third row of it. */
export function flat(image: Sprite) {
  let low = flattened.get(image);
  if (!low) {
    low = sprite(image.rows.filter((_, row) => row % 3 === 1));
    flattened.set(image, low);
  }
  return low;
}

/** Stands a row of columns on the counter: each one a height and what it is made of, tip first. */
function columns(width: number, heightAt: (x: number) => number, tall: number, keyAt: (fromTop: number, x: number) => string): Sprite {
  return sprite(Array.from({ length: tall }, (_, y) => Array.from({ length: width }, (__, x) => {
    const fromTop = y - (tall - heightAt(x));
    return fromTop < 0 ? '.' : keyAt(fromTop, x);
  }).join('')));
}

// The long ones, floated over like a grill: a bank of steam and a sheet of fire.
const LONG_WIDTH = 72;
const STEAM = columns(LONG_WIDTH, (x) => (x === 0 || x === LONG_WIDTH - 1 ? 2 : [4, 5, 6, 6, 6, 5, 4, 5, 5][x % 9]), 6, (fromTop, x) => (fromTop === 0 ? 'e' : fromTop === 1 ? 'w' : (x + fromTop) % 5 ? 's' : 'w'));
// The kettle's flood: as long as a float will clear.
const FLOOD_WIDTH = 120;
const FLOOD = columns(FLOOD_WIDTH, (x) => (x === 0 || x === FLOOD_WIDTH - 1 ? 3 : [5, 6, 7, 7, 7, 6, 5, 6, 6][x % 9]), 7, (fromTop, x) => (fromTop === 0 ? 'e' : fromTop === 1 ? 'w' : (x + fromTop) % 5 ? 's' : 'w'));
const FIRE = columns(LONG_WIDTH, (x) => (x === 0 || x === LONG_WIDTH - 1 ? 2 : [3, 4, 6, 5, 3, 2][x % 6]), 6, (fromTop) => (fromTop === 0 ? 'u' : fromTop === 1 ? 'e' : fromTop < 4 ? 'H' : 'F'));

/** What a boss lobs. Each comes along the counter or overhead. */
export type ShotKind = 'wave' | 'slice' | 'sliceHigh' | 'puff' | 'puffHigh' | 'fireball' | 'fireballHigh';
export type ObstacleKind = ShotKind | 'steam' | 'flood' | 'fire' | 'knife' | 'knives' | 'toaster' | 'eq' | 'eqWide' | 'grill' | 'grillLong' | 'pan';

export const OBSTACLE_SPRITES: Record<ObstacleKind, Sprite> = {
  knife: KNIFE,
  knives: joinSprites([KNIFE, KNIFE], 2),
  toaster: TOASTER,
  eq: equalizer([5, 9, 7]),
  eqWide: equalizer([4, 7, 9, 7, 4]),
  grill: grill(72),
  grillLong: grill(96),
  pan: PAN,
  slice: SLICE,
  sliceHigh: SLICE_HIGH,
  puff: PUFF,
  puffHigh: PUFF_HIGH,
  fireball: FIREBALL,
  fireballHigh: FIREBALL_HIGH,
  wave: WAVE,
  steam: STEAM,
  flood: FLOOD,
  fire: FIRE,
};

/** A sprite with a glowing rim. Only for show: what it is to run into stays the size it was. */
function rimmed(image: Sprite, key: string, under = false): Sprite {
  const solid = (x: number, y: number) => (image.rows[y]?.[x] ?? '.') !== '.';
  return sprite(Array.from({ length: image.height + (under ? 2 : 1) }, (_, row) => Array.from({ length: image.width + 2 }, (__, column) => {
    const x = column - 1;
    const y = row - 1;
    if (solid(x, y)) return image.rows[y][x];
    return solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1) ? key : '.';
  }).join('')));
}

/** Dark behind the gaps in a meter, so its rim goes round the lot and the segments still show. */
function backed(image: Sprite): Sprite {
  const solid = (x: number, y: number) => image.rows.slice(0, y + 1).some((row) => (row[x] ?? '.') !== '.');
  return sprite(image.rows.map((row, y) => [...row].map((key, x) => (key === '.' && (solid(x, y) || (solid(x - 1, y) && solid(x + 1, y))) ? 'K' : key)).join('')));
}

/**
 * How what stands or hangs along the road is drawn, one pixel out on each side. The rims say the same
 * as on everything a boss throws: hot is to be jumped, cold is to be stayed under. Nothing to pick up has either.
 */
export const RIMMED: Partial<Record<ObstacleKind, Sprite>> = {
  knife: rimmed(KNIFE, 'e'),
  knives: rimmed(OBSTACLE_SPRITES.knives, 'e'),
  toaster: rimmed(TOASTER, 'e'),
  eq: rimmed(backed(OBSTACLE_SPRITES.eq), 'e'),
  eqWide: rimmed(backed(OBSTACLE_SPRITES.eqWide), 'e'),
  pan: rimmed(PAN, 'A', true),
};

/** The shots tumbling, a quarter turn at a time. The puff keeps its face up. */
export const SHOT_TURNS: Record<ShotKind, Sprite[]> = {
  slice: turns(SLICE),
  sliceHigh: turns(SLICE_HIGH),
  puff: [PUFF],
  puffHigh: [PUFF_HIGH],
  fireball: turns(FIREBALL),
  fireballHigh: turns(FIREBALL_HIGH),
  wave: [WAVE, WAVE_LOW],
};

// Solid gold with a pale rim, whatever it is made of, and dark eyes so the face still shows.
const GILT: Partial<Record<ShotKind, Record<string, string>>> = {
  slice: { e: 'f', y: 'm', x: 'Z', z: 'p', g: 't' },
  puff: { e: 'f', w: 'm', s: 'Z', K: 't' },
  fireball: { e: 'f', H: 'Z', F: 'm', X: 't' },
};
const gilded = new Map<ShotKind, Sprite[]>();
/** The same shot, golden: the kind that goes back when it is jumped right on the beat. */
export function goldenTurns(kind: ShotKind) {
  let all = gilded.get(kind);
  if (!all) {
    all = SHOT_TURNS[kind].map((image) => recolored(image, GILT[kind] ?? { e: 'f', H: 'Z', F: 'm' }));
    gilded.set(kind, all);
  }
  return all;
}

export function isShot(kind: ObstacleKind | null): kind is ShotKind {
  return kind !== null && kind in SHOT_TURNS;
}

/** A sprite with some of its colours swapped. */
export function recolored(image: Sprite, swap: Record<string, string>) {
  return sprite(image.rows.map((row) => [...row].map((key) => swap[key] ?? key).join('')));
}

/** A note to hit a winded boss with. */
export const COUNTER_NOTE = recolored(NOTE, { N: 'F', n: 'f', M: 'U' });

/** Too long for a plain jump, so the button has to be held. */
export function isLong(kind: ObstacleKind | null) {
  return kind === 'grill' || kind === 'grillLong' || kind === 'steam' || kind === 'flood' || kind === 'fire';
}

const PAD = ['..**************..', '.*00000000000000&.', '*0000000000000000&', '.&&&&&&&&&&&&&&&&.'];
const COIL = ['...ssssSSSSSSTT...', '..sS..........TT..', '...TTTTTTTTTTTT...'];
export const SPRING_WIDTH = PAD[0].length;
/** How tall the spring is before it is jumped off, and how far it reaches afterwards. */
export const SPRING_LOW = 7;
export const SPRING_HIGH = 19;
/** The spring for every height between them, wound tight at the bottom. */
export const SPRINGS = Array.from({ length: SPRING_HIGH - SPRING_LOW + 1 }, (_, stretch) => {
  const coil = SPRING_LOW + stretch - PAD.length - 1;
  // Pulled out, the same few turns stand further apart.
  const wind = (row: number) => (coil < 5 ? COIL[(row % 2) * 2] : COIL[Math.floor((row * 8) / coil) % 3]);
  return sprite([...PAD, ...Array.from({ length: coil }, (__, row) => wind(row)), '.KKKKKKKKKKKKKKKK.']);
});

/** What an endless lap has changed, for the corner of the screen. */
export const TWIST_BADGES = {
  lights: sprite(['..nnn..', '.nnD...', 'nnD....', 'nnD....', 'nnD...n', '.nnnnn.', '..nnn..']),
  double: sprite(['..ee...', '.eHHe..', '.eHHee.', '..eeHHe', '...eHHe', '....ee.', '.......']),
  dry: sprite(['......R', '.fffFR.', '.fFFRF.', '.fFRFU.', '.fRFFU.', '.RUUUU.', 'R......']),
  fast: sprite(['...u..u', '..u..u.', '.u..u..', 'u..u...', '.u..u..', '..u..u.', '...u..u']),
};

/** For a boss that has been round a few times. The more often, the more stones in it. */
export const CROWNS = [0, 1, 3].map((stones) => sprite([
  'm....m....m',
  'mZ..mZp..mp',
  'mZZmZZZpmZp',
  stones === 3 ? 'mRZZZDZZZRp' : stones ? 'mZZZZRZZZZp' : 'mZZZZZZZZZp',
  'tpppppppppt',
]));

const stretchedOut = new WeakMap<Sprite, Sprite>();
/** Pulled long by going up faster than it should: a row of its face and one of its legs twice over. */
export function stretched(image: Sprite) {
  let long = stretchedOut.get(image);
  if (!long) {
    long = sprite(image.rows.flatMap((row, index) => (index === 3 || index === 8 || index === image.height - 2 ? [row, row] : [row])));
    stretchedOut.set(image, long);
  }
  return long;
}

const lit = new WeakMap<Sprite, Sprite>();
/** Only what gives off light of its own: the eyes of a boss, its mouth and whatever is burning in it. */
export function embersOf(image: Sprite) {
  let glow = lit.get(image);
  if (!glow) {
    glow = sprite(image.rows.map((row) => row.replace(/[^eHwF]/g, '.')));
    lit.set(image, glow);
  }
  return glow;
}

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
  J: ['..#', '..#', '..#', '#.#', '.#.'],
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

/** The shape of a sprite in one colour. */
export function drawSilhouette(ctx: CanvasRenderingContext2D, image: Sprite, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  image.rows.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column += 1) {
      if (row[column] !== '.') ctx.fillRect(Math.round(x) + column, Math.round(y) + rowIndex, 1, 1);
    }
  });
}
