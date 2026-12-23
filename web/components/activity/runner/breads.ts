// The breads there are to run as, and the faces they pull. Every bread is an eleven-row body on the
// toast's own footprint with room for the same face, so they all collide alike; poses, blinks,
// moods, singeing and burning are worked out from that one body.

import { SHOP_BREADS, type ShopBreadId } from './shopBreads';
import { sprite, type Sprite } from './sprites';

export type BreadId = 'toast' | 'butter' | 'rye' | 'bagel' | 'croissant' | 'golden' | 'beta' | ShopBreadId;
export type BreadPose = 'stand' | 'runA' | 'runB' | 'jump' | 'squash';
export type Mood = 'calm' | 'happy' | 'worried';

/** The most of each in any one run. Flawless is bosses beaten before the first hit landed, far the last beat reached. */
export type RunnerRecord = { best: number; combo: number; bosses: number; flawless: number; far: number };

export type Bread = {
  id: BreadId;
  name: string;
  /** How to get it, for whoever has not. */
  goal: string;
  unlocked: (record: RunnerRecord) => boolean;
  /** Says neither what it is nor how to get it until it is won. */
  secret?: boolean;
  /** Only ever handed out, so nobody else gets to see there is one. */
  gift?: boolean;
  /** Catches the light. */
  shiny?: boolean;
  /** The body has its own hole where the others have a mouth. */
  hole?: boolean;
  body: string[];
};

export const BREADS: Bread[] = [
  {
    id: 'toast',
    name: 'Toast',
    goal: '',
    unlocked: () => true,
    body: [
      '..OOOOOOOO..',
      '.OccccccCCO.',
      'OcbbbbbbBBCO',
      'OcbBBBBBBBCO',
      'OCBBBBBBBBCO',
      'OCBBBBBBBBCO',
      'OCBBBBBBBBCO',
      'OCBBBBBBBdCO',
      'OCdBBBBBddCO',
      '.OCCCCCCCCO.',
      '..OOOOOOOO..',
    ],
  },
  {
    id: 'butter',
    name: 'Buttered',
    goal: 'Hit 20 in a row',
    unlocked: (record) => record.combo >= 20,
    // A pat melting off the top corner, one drip running down past the eye.
    body: [
      '..OOOOOOOO..',
      '.OcccFFFFFO.',
      'OcbbfffFFFFO',
      'OcbBBFFFFFCO',
      'OCBBBBBBBFCO',
      'OCBBBBBBBFCO',
      'OCBBBBBBBBCO',
      'OCBBBBBBBdCO',
      'OCdBBBBBddCO',
      '.OCCCCCCCCO.',
      '..OOOOOOOO..',
    ],
  },
  {
    id: 'rye',
    name: 'Rye',
    goal: 'Score 2000 in one run',
    unlocked: (record) => record.best >= 2000,
    // Darker all through, with seeds in the crust.
    body: [
      '..11111111..',
      '.1224222421.',
      '123333333321',
      '123333353321',
      '123333333321',
      '143333333321',
      '123333333341',
      '123533333521',
      '125333335521',
      '.1242222421.',
      '..11111111..',
    ],
  },
  {
    id: 'bagel',
    name: 'Bagel',
    goal: 'Beat a boss',
    unlocked: (record) => record.bosses >= 1,
    hole: true,
    // Round, with sesame on top. The hole does for a mouth.
    body: [
      '...OOOOOO...',
      '.OO777677OO.',
      '.O76777767O.',
      'O7777767777O',
      'O7777777777O',
      'O7777777778O',
      'O7778EE8778O',
      'O777EEEE788O',
      '.O778EE888O.',
      '.OO788888OO.',
      '...OOOOOO...',
    ],
  },
  {
    id: 'croissant',
    name: 'Croissant',
    goal: 'Beat 3 bosses in one run',
    unlocked: (record) => record.bosses >= 3,
    // Rolled up from the middle, with the seams fanning out and both ends curling down.
    body: [
      '....OOOO....',
      '..OO9977OO..',
      '.O98877889O.',
      'O9787777898O',
      'O9877777788O',
      'O8777777778O',
      'O9777777778O',
      'O9787777878O',
      'O977OOOO788O',
      'O788O..O888O',
      '.OOO....OOO.',
    ],
  },
  {
    id: 'golden',
    name: 'Golden',
    goal: 'Good luck',
    unlocked: (record) => record.flawless >= 3,
    secret: true,
    shiny: true,
    // The plain toast in solid gold, with a gleam across it.
    body: [
      '..tttttttt..',
      '.tmmmmmmZpt.',
      'tmZZZZmmZZpt',
      'tmZZZmmZZZpt',
      'tmZZmmZZZZpt',
      'tmZmmZZZZZpt',
      'tZmmZZZZZZpt',
      'tZmZZZZZZppt',
      'tZZZZZZZpppt',
      '.tppppppppt.',
      '..tttttttt..',
    ],
  },
  {
    id: 'beta',
    name: 'Beta tester',
    goal: '',
    unlocked: () => false,
    gift: true,
    // Bread's own lilac, still taped up from the workshop.
    body: [
      '..KKKKKKKK..',
      '.KnnnnnnNNK.',
      'KYYKKYYKKYYK',
      'KYKKYYKKYYKK',
      'KnNNNNNNNNMK',
      'KNNNNNNNNNMK',
      'KNNNNNNNNNMK',
      'KNNNNNNNNMMK',
      'KNMNNNNNMMMK',
      '.KMMMMMMMMK.',
      '..KKKKKKKK..',
    ],
  },
  ...SHOP_BREADS,
];

export const DEFAULT_BREAD = BREADS[0];

/** Won on this device, or handed to whoever is playing. */
export function owns(bread: Bread, record: RunnerRecord, gifts: string[]) {
  return bread.unlocked(record) || gifts.includes(bread.id);
}

export function breadOf(id: string | null | undefined) {
  return BREADS.find((bread) => bread.id === id) ?? DEFAULT_BREAD;
}

type Dot = [number, number, string];
const CHEEKS: Dot[] = [[2, 6, 'P'], [9, 6, 'P']];
const EYES: Dot[] = [[3, 4, 'w'], [8, 4, 'w'], [3, 5, 'E'], [8, 5, 'E']];
const SHUT: Dot[] = [[3, 5, 'E'], [8, 5, 'E']];
// Squeezed up into arches.
const GRIN_EYES: Dot[] = [[2, 5, 'E'], [3, 4, 'E'], [4, 5, 'E'], [7, 5, 'E'], [8, 4, 'E'], [9, 5, 'E']];
// Wide open under slanted brows, with a drop of sweat.
const WIDE_EYES: Dot[] = [[3, 4, 'w'], [8, 4, 'w'], [3, 5, 'E'], [8, 5, 'E'], [4, 4, 'w'], [7, 4, 'w'], [4, 5, 'w'], [7, 5, 'w'], [3, 2, 'E'], [2, 3, 'E'], [8, 2, 'E'], [9, 3, 'E'], [10, 4, 'D']];
const MOUTH: Dot[] = [[5, 6, 'E'], [6, 6, 'E']];
const OPEN_MOUTH: Dot[] = [...MOUTH, [5, 7, 'E'], [6, 7, 'E']];
const SMILE: Dot[] = [[4, 6, 'E'], [5, 6, 'E'], [6, 6, 'E'], [7, 6, 'E'], [5, 7, 'u'], [6, 7, 'u']];

const LEGS: Record<BreadPose, string[]> = {
  stand: ['...l....l...', '...rr...rr..'],
  runA: ['..l......l..', '.rr.......rr'],
  runB: ['....l..l....', '....rr.rr...'],
  jump: ['...ll..ll...', '..rr....rr..'],
  squash: ['..l......l..', '.rr......rr.'],
};

// Hit once: the crumb browns, the crust chars and one corner has caught. Same outline, so the
// bread is as big as it looks.
const SINGE: Record<string, string> = {
  C: 'V', c: 'C', B: 'j', b: 'd', d: 'J', P: 'J',
  F: 'c', f: 'j', 2: '1', 3: '2', 4: '3', 5: '1', 6: 'j', 7: 'C', 8: 'V', 9: 'c',
  t: 'O', p: 'V', Z: 'C', m: 'c', n: 'N', N: 'M', M: 'a', Y: 'C',
  G: 'v', s: 'S', D: 'I', k: 'i',
};
const SINGE_SPOTS: Dot[] = [[8, 2, 'x'], [9, 2, 'x'], [9, 3, 'x'], [7, 2, 'y'], [8, 3, 'y'], [2, 8, 'x'], [3, 8, 'y']];

// Burnt through: crosses for eyes, a flat mouth and a few live embers.
const LIT_KEYS = new Set(['b', 'c', 'f', 'F', '4', '6', '9', 'm', 'n', 'Y']);
const DARK_KEYS = new Set(['d', '5', '8', 'p', 'M']);
const EDGE_KEYS = new Set(['O', '1', 't', 'K']);
const BURNT_FACE: Dot[] = [
  ...[2, 7].flatMap((left): Dot[] => [[left, 4, 'g'], [left + 2, 4, 'g'], [left + 1, 5, 'g'], [left, 6, 'g'], [left + 2, 6, 'g']]),
  [5, 8, 'g'], [6, 8, 'g'], [5, 2, 'e'], [7, 9, 'e'],
];

function paintDots(rows: string[], dots: Dot[]) {
  const grid = rows.map((row) => [...row]);
  for (const [x, y, key] of dots) {
    // Never outside the bread, so a round one keeps its shape.
    if (grid[y][x] !== '.') grid[y][x] = key;
  }
  return grid.map((row) => row.join(''));
}

function faceFor(pose: BreadPose, mood: Mood, blink: boolean, hole: boolean): Dot[] {
  const mouth = hole ? [] : pose === 'jump' || mood === 'worried' ? OPEN_MOUTH : MOUTH;
  if (mood === 'happy') return [...CHEEKS, ...GRIN_EYES, ...(hole ? [] : SMILE)];
  if (blink) return [...CHEEKS, ...SHUT, ...mouth];
  return [...CHEEKS, ...(mood === 'worried' ? WIDE_EYES : EYES), ...mouth];
}

function make(bread: Bread, pose: BreadPose, mood: Mood, blink: boolean, singed: boolean): Sprite {
  let rows = bread.body;
  if (singed) {
    rows = rows.map((row) => [...row].map((key) => SINGE[key] ?? key).join(''));
    rows = paintDots(rows, SINGE_SPOTS.filter(([x, y]) => !EDGE_KEYS.has(bread.body[y][x])));
  }
  const cheeks = singed ? 'J' : 'P';
  rows = paintDots(rows, faceFor(pose, mood, blink, Boolean(bread.hole)).map(([x, y, key]) => [x, y, key === 'P' ? cheeks : key]));
  // Two rows shorter just after landing.
  if (pose === 'squash') rows = rows.filter((_, index) => index !== 2 && index !== 8);
  return sprite([...rows, ...LEGS[pose]]);
}

const drawn = new Map<string, Sprite>();

/** A bread in a pose. Each one is only ever built once, so the painter can keep it. */
export function breadSprite(bread: Bread, pose: BreadPose, { mood = 'calm', blink = false, singed = false }: { mood?: Mood; blink?: boolean; singed?: boolean } = {}) {
  const key = `${bread.id}:${pose}:${mood}:${blink}:${singed}`;
  let image = drawn.get(key);
  if (!image) {
    image = make(bread, pose, mood, blink, singed);
    drawn.set(key, image);
  }
  return image;
}

export function burntBread(bread: Bread) {
  const key = `${bread.id}:burnt`;
  let image = drawn.get(key);
  if (!image) {
    const char = (cell: string) => {
      if (cell === '.') return cell;
      if (EDGE_KEYS.has(cell)) return 'X';
      return LIT_KEYS.has(cell) ? 'y' : DARK_KEYS.has(cell) ? 'z' : 'x';
    };
    image = sprite([...paintDots(bread.body.map((row) => [...row].map(char).join('')), BURNT_FACE), ...LEGS.stand]);
    drawn.set(key, image);
  }
  return image;
}

/** The bread as one flat colour, for a shelf slot still to be filled. */
export function breadShadow(bread: Bread) {
  const key = `${bread.id}:shadow`;
  let image = drawn.get(key);
  if (!image) {
    image = sprite(breadSprite(bread, 'stand').rows.map((row) => row.replace(/[^.]/g, 'o')));
    drawn.set(key, image);
  }
  return image;
}
