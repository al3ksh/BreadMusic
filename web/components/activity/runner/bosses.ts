// The bosses. Each one asks for something else: the toaster for timing, the kettle for floating over
// what it pours along the counter, the oven for all of it at once. The first three laps of the song
// meet them in that order; after that the run is endless and they come back furious, in any order,
// with more left in them.

import { sprite, type ObstacleKind, type Sprite } from './sprites';

export type BossId = 'toaster' | 'kettle' | 'oven';

export type Boss = {
  id: BossId;
  name: string;
  image: Sprite;
  furious: Sprite;
  /** Where its shots come out, from its left edge and up from the counter. */
  mouth: { x: number; lift: number };
  /** What it sends: along the counter, overhead, and the long one that has to be floated over. */
  low: ObstacleKind;
  high: ObstacleKind;
  long: ObstacleKind;
  /** Hits that finish it off, and what it can play, first time and in the endless laps. */
  hits: [number, number];
  // Four eight-beat phrases a set, written like the ones in engine.ts: 's' low shot, 'f' high shot,
  // 'v' long one. It lands during the first beats and leaves in the last ones, and every set holds
  // a few hits more than it takes to beat it.
  sets: [string[][], string[][]];
};

const TOASTER = [
  '.....KKKKKKKKKKKKKKKKKKKKKK.....',
  '...KKsssssssssssssssssssssSKK...',
  '..KssKKKKKKKKKssKKKKKKKKKsSSTK..',
  '.KssKhHHHHHHHhKKhHHHHHHHhKSSSTK.',
  '.KssKKKKKKKKKKssKKKKKKKKKKSSSTK.',
  'KssSSSSSSSSSSSSSSSSSSSSSSSSSSTTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
  'KsSKKSSSSSSSSSSSSSSSSSSSSSKKSSTK',
  'KsSSKKKSSSSSSSSSSSSSSSSSKKKSSRRK',
  'KsSSKKKKKSSSSSSSSSSSSSKKKKKSSRRK',
  'KsSSKeHHKKSSSSSSSSSSSKKHHeKSSSTK',
  'KsSSKeHwHKSSSSSSSSSSSKHwHeKSSSTK',
  'KsSSKKeeKKSSSSSSSSSSSKKeeKKSSSTK',
  'KsSSSKKKKSSSSSSSSSSSSSKKKKSSSSTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
  'KsSSSKKKKKKKKKKKKKKKKKKKKKSSSSTK',
  'KsSSSKwKeewKeewKeewKeewKwKSSSSTK',
  'KSSSSKKHHHHHHHHHHHHHHHHHKKSSSSTK',
  'KSSSSKwKeewKeewKeewKeewKwKSSSTTK',
  'KSSSSSKKKKKKKKKKKKKKKKKKKSSSSTTK',
  'KSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
  'KTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
  '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
  '...KKKKK................KKKKK...',
];

// Boiling over on its own gas ring, with the spout at the toast.
const KETTLE = [
  '...............KKKKKKKK.........',
  '.............KKWWWWWWWWKK.......',
  '............KWWKKKKKKKKWVK......',
  '............KVK..KKKK..KVK......',
  '............KK..KRRRRK..KK......',
  '..KK.........KKKKKKKKKKKK.......',
  '.KHHK......KKssssssssssSSKK.....',
  '.KHHSK....KssSSSSSSSSSSSSSTK....',
  '.KsSSTK..KssSSSSSSSSSSSSSSSTK...',
  '..KsSSTKKssSSSSSSSSSSSSSSSSSTK..',
  '..KsSSSTKsSKKSSSSSSSSSSSKKSSTK..',
  '...KsSSSKsSKKKKSSSSSSSKKKKSSTTK.',
  '...KsSSSssSKeHKKSSSSSKKHeKSSSTK.',
  '....KsSSSSSKeHwKSSSSSKwHeKSSSTK.',
  '....KTSSSSSSKKKSSSSSSSKKKSSSSTK.',
  '.....KTSSSSSSSSSSSSSSSSSSSSSSTK.',
  '......KTSSSSKKKKKKKKKKKKKSSSSTK.',
  '.......KKSSSKwKeewKeewKwKSSSSTK.',
  '........KSSSKKHHHHHHHHHKKSSSTTK.',
  '........KSSSSKKKKKKKKKKKSSSSTTK.',
  '........KSSSSSSSSSSSSSSSSSSTTTK.',
  '.........KTTTTTTTTTTTTTTTTTTTK..',
  '........KKKKKKKKKKKKKKKKKKKKKKK.',
  '.........eHeHeHeHeHeHeHeHeHeHe..',
];

// Every ring lit, and a door full of fire for a mouth.
const OVEN = [
  '......e........e........e.......',
  '.....eHe......eHe......eHe......',
  '..KKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
  '.KssssssssssssssssssssssssssSTK.',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
  'KsSKKSSSSSRRSSRRSSRRSSSSSSKKSSTK',
  'KsSKKKKSSSRRSSRRSSRRSSSSKKKKSSTK',
  'KsSKeHHKKSSSSSSSSSSSSSKKHHeKSSTK',
  'KsSKeHwHKSSSSSSSSSSSSSKHwHeKSSTK',
  'KsSKKeeKKSSSSSSSSSSSSSKKeeKKSSTK',
  'KsSSKKKKSSSSSSSSSSSSSSSKKKKSSSTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSTK',
  'KsSKKKKKKKKKKKKKKKKKKKKKKKKKSSTK',
  'KsSKwKwwKwwKwwKwwKwwKwwKwwwKSSTK',
  'KsSKzzzezzzzzezzzzzezzzzzezKSSTK',
  'KsSKzzeHezzzeHezzzeHezzzeHeKSSTK',
  'KsSKzeHHHezeHHHezeHHHezeHHHKSSTK',
  'KsSKeHHFHHeHHFHHeHHFHHeHHFHKSSTK',
  'KsSKwKwwKwwKwwKwwKwwKwwKwwwKSSTK',
  'KSSKKKKKKKKKKKKKKKKKKKKKKKKKSSTK',
  'KSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTK',
  'KTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
  '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
  '...KKKK..................KKKK...',
];

function painted(rows: string[], coat: Record<string, string>): Sprite {
  return sprite(rows.map((row) => [...row].map((key) => coat[key] ?? key).join('')));
}

/** Red hot. */
const FURIOUS = { S: 'R', s: 'H', T: 'h', R: 'F', N: 'R', n: 'H', M: 'h' };

export const BOSSES: Boss[] = [
  {
    id: 'toaster',
    name: 'TOASTER',
    image: painted(TOASTER, {}),
    furious: painted(TOASTER, FURIOUS),
    mouth: { x: 9, lift: 20 },
    low: 'slice',
    high: 'sliceHigh',
    long: 'fire',
    hits: [9, 11],
    sets: [
      [
        ['....s.s.', 's.s.s.s.', 's.f.s.f.', 's.s.s...'],
        ['....s.s.', 's..s..s.', 's.f.s.s.', 's.f.s.s.'],
      ],
      [
        ['....s.s.', 's.fs.fs.', 's.fs.fs.', 's.fs.s..'],
        ['....s.s.', 's.fs.fs.', 's.f.s.s.', 's.fs.fs.'],
      ],
    ],
  },
  {
    id: 'kettle',
    name: 'KETTLE',
    image: painted(KETTLE, { S: 'N', s: 'n', T: 'M' }),
    furious: painted(KETTLE, FURIOUS),
    mouth: { x: 2, lift: 14 },
    low: 'puff',
    high: 'puffHigh',
    long: 'steam',
    hits: [7, 10],
    sets: [
      [
        ['....s.s.', 'v....s..', 's.s.s.s.', 'v....s..'],
        ['....s.s.', 's.v.....', 'v....s..', 's.s.s...'],
      ],
      [
        ['....s.s.', 'v....fs.', 's.s.s.s.', 's.fs.fs.'],
        ['....s.s.', 's.fs.s..', 'v....fs.', 's.fs.fs.'],
      ],
    ],
  },
  {
    id: 'oven',
    name: 'OVEN',
    image: painted(OVEN, { S: 'o', s: 'T', T: 'x' }),
    furious: painted(OVEN, FURIOUS),
    mouth: { x: 5, lift: 8 },
    low: 'fireball',
    high: 'fireballHigh',
    long: 'fire',
    hits: [9, 11],
    sets: [
      [
        ['....s.s.', 'v....fs.', 's.fs.fs.', 's.v.....'],
        ['....s.s.', 's.f.s.f.', 'v....fs.', 's.fs.s..'],
      ],
      [
        ['....s.s.', 's.fs.fs.', 'v....fs.', 's.fs.fs.'],
        ['....s.s.', 'v....fs.', 's.fs.fs.', 's.fs.s..'],
      ],
    ],
  },
];
