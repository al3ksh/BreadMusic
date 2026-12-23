// The bosses. Each one asks for something else: the toaster for timing, the kettle for floating over
// what it pours along the counter, the oven for all of it at once. The first three laps of the song
// meet them in that order; after that the run is endless and they come back furious, in any order,
// with more left in them.

import { sprite, type ObstacleKind, type Sprite } from './sprites';

export type BossId = 'toaster' | 'kettle' | 'oven';

/** What a boss is up to. Each of these is a small change to its picture, and they mix. */
export type BossPose = {
  /** Crouched before a shot. */
  tuck?: boolean;
  /** Mouth open: firing, roaring or laughing. */
  bite?: boolean;
  blink?: boolean;
  /** Its own trick: the toaster's lever down, the kettle's lid up, the oven's rings flaring. */
  trick?: boolean;
};

/** Drawn twice: a small one that fits beside the toast on a phone, a big one for everywhere else. */
export type BossSize = 'small' | 'big';

export type BossLook = Pick<Art, 'muzzle' | 'glow'> & {
  width: number;
  height: number;
  glowFromFeet: boolean;
  pose: (pose: BossPose, furious: boolean) => Sprite;
};

export type Boss = {
  id: BossId;
  name: string;
  looks: Record<BossSize, BossLook>;
  /** What it sends: along the counter, overhead, and the long one that has to be floated over. */
  low: ObstacleKind;
  high: ObstacleKind;
  long: ObstacleKind;
  /** Seconds into its last scene at which something happens to it. The engine calls each one out. */
  fall: number[];
  // Eight-beat phrases, written like the ones in engine.ts: 's' low shot, 'f' high shot to stay under,
  // 'v' long one, 'w' a slam that sends a wave along the counter, '*' a golden low shot that goes back
  // at whoever sent it when it is jumped right on the beat. In capitals they are a volley: all
  // loaded at once, then sent one by one. The signatures have steps of their own: 'r' a slice out of a
  // rain of them, 'W' a slam from off the top of the screen, 'V' a flood, and 'm' and 'M' a low and a
  // high shot that do not show which they are until they are close.
  attacks: {
    /** What comes over from behind its door on the way in: one of each thing it does, slowly. */
    lair: string[];
    /** The first two attacks and the one before its signature: always the same, so they can be learned. */
    script: [string, string, string];
    /** What it is remembered for: once in the middle of the fight, and quicker and meaner at the end. */
    signature: { calm: [string, string]; fury: [string, string] };
    /** Once it is furious: two to follow the roar, and one into its signature. Always the same as well. */
    rage: [string, string, string];
    /**
     * What an endless fight picks from, by how much there is in them: it asks for fours at first, then
     * fives, then sixes, with a long one counting for two (see fightOf in engine.ts). At least two
     * of each size, as nothing comes twice running, and one of those without a slam for when it rides
     * on another's back.
     */
    volley: string[];
    fury: string[];
  };
};

/** It lands during the first beats, so its first shot comes late. */
export const OPENING = '......s.';
/** Out of breath at the end of each part of the fight: notes to hit back with, and once some butter. */
export const RESTS = ['..n.n...', '..b.n...', '..n.n...', '..n.n...'];
/** What becomes of the first three of them further into the endless laps: one note, and it is up again. */
export const SHORT_RESTS = ['..n..fs.', '..b..fs.', '..n..fs.'];
/** It roars, and comes down hard. */
export const TURN = '....w.*.';
/** What the endless fights pick from when shots come in pairs, whoever sends them. */
export const PAIRS = ['s.s.ff..', 'ffs.s...', '..s.s.ff', 's.ffs.s.', 's.s.ffs.', 'ffs.s.f.', 'ffs.s.ff', 'ffs.ffs.'];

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

// The same three up close, for screens with the room: big enough to be worth running from.
const BIG_TOASTER = [
  '......KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK......',
  '....KKssssssssssssssssssssssssssssssssssssKK....',
  '...KssssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTssK...',
  '..KsssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTsK..',
  '.KsssSSKKKKKKKKKKKKKKKSSKKKKKKKKKKKKKKKSSSSTTsK.',
  '.KssSSSKKhhhhhhhhhhhKKSSKKhhhhhhhhhhhKKSSSSTTTK.',
  'KssSSSSKKHHHHHHHHHHHKKSSKKHHHHHHHHHHHKKSSSSSTTTK',
  'KssSSSSKKeeeeeeeeeeeKKSSKKeeeeeeeeeeeKKSSSSSTTTK',
  'KsSSSSSKKKKKKKKKKKKKKKSSKKKKKKKKKKKKKKKSSSSSTTTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
  'KsSSSKKSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKKSSSSSTTTK',
  'KsSSSKKKKSSSSSSSSSSSSSSSSSSSSSSSSSSKKKKSSSSSTTTK',
  'KsSSSKKKKKKSSSSSSSSSSSSSSSSSSSSSSKKKKKKSSSSSTTTK',
  'KsSSSKeKKKKKKSSSSSSSSSSSSSSSSSSKKKKKKeKSSSSKKTTK',
  'KsSSSKeHHKKKKKSSSSSSSSSSSSSSSSKKKKKHHeKSSSFFFFTK',
  'KsSSSKeHHwwKKKSSSSSSSSSSSSSSSSKKKwwHHeKSSSRRRRTK',
  'KsSSSKeeewKeeKSSSSSSSSSSSSSSSSKeeKweeeKSSSRRRRTK',
  'KsSSSKKeeeeeKKSSSSSSSSSSSSSSSSKKeeeeeKKSSSSKKTTK',
  'KsSSSSSKKKKKSSSSSSSSSSSSSSSSSSSSKKKKKSSSSSSKKTTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKKTTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSKKTTK',
  'KsSSSSSKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKSSSSSSKKTTK',
  'KsSSSSSKwwwKwwwKwwwKwwwKwwwKwwwKwwwKKSSSSSSKKTTK',
  'KsSSSSSKHwwHHwwHHwwHHwwHHwwHHwwHHwwHKSSSSSSKKTTK',
  'KsSSSSSKHwwHHwwHHwwHHwwHHwwHHwwHHwwHKSSSSSSKKTTK',
  'KsSSSSSKHHHHHHHHHHHHHHHHHHHHHHHHHHHHKSSSSSSKKTTK',
  'KsSSSSSKHHHHHHHHHHHHHHHHHHHHHHHHHHHHKSSSSSSKKTTK',
  'KsSSSSSKHHHHHHHHHHHHHHHHHHHHHHHHHHHHKSSSSSSSTTTK',
  'KsSSSSSKwHHwwHHwwHHwwHHwwHHwwHHwwHHwKSSSSSSSTTTK',
  'KsSSSSSKwHHwwHHwwHHwwHHwwHHwwHHwwHHwKSSSSSSSTTTK',
  'KsSTSSSKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKSSSTSSTTTTK',
  'KsTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
  '.KsTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK.',
  '..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
  '.....KKKKKKK.......................KKKKKKK......',
  '.....KKKKKKK.......................KKKKKKK......',
];

const BIG_KETTLE = [
  '................................................',
  '..........................KKKKKKKKK.............',
  '.......................KKWWWWWWVVVVVKK..........',
  '......................KWWWWKKKKKKKVVVVK.........',
  '....................KKWWWK.........KVVVKK.......',
  '....................KWWK.............KVVK.......',
  '...................KWWK...............KVVK......',
  'KKKKKKKKK.........KWWK....KKKKKKK......KVVK.....',
  'KKHHHHHHK.........KWWK....KFFFRRK......KVVK.....',
  'KKHHHHHH..........KWW.....KRRRRRK.......VVK.....',
  '.KsSSTTTK.........KWK.....KKKKKKK.......KVK.....',
  '..KsSTTTK.........KKTTTTTTTTTTTTTTTTTTTKK.......',
  '..KsSSTTTK........KKKKKKKKKKKKKKKKKKKKKKK.......',
  '..KsSSTTTK....KK..KsssssssssssssssssssssK..KK...',
  '...KsSSTTTK...KKKKsssSSSSSSSSSSSSSSSSSTTsKKKK...',
  '...KsSSSTTsK..KKKKKKSSSSSSSSSSSSSSSSSSSKKKKKK...',
  '....KsSSSTTsK.KeKKKKKKSSSSSSSSSSSSSSSKKKKKKeK...',
  '....KsTSSSTTsKKeHHKKKKKSSSSSSSSSSSSSKKKKKHHeK...',
  '.....KsTSSSTTsKeHHwwKKKSSSSSSSSSSSSSKKKwwHHeK...',
  '......KsTSSSTKKeeewKeeKSSSSSSSSSSSSSKeeKweeeKK..',
  '.......KsTSSKsKKeeeeeKKSSSSSSSSSSSSSKKeeeeeKKsK.',
  '........KsTSKssSKKKKKSSSSSSSSSSSSSSSSSKKKKKTTTK.',
  '.........KsKssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
  '..........KKssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
  '..........KssSSSSSSKKKKKKKKKKKKKKKKKKKKKKSSSTTTK',
  '..........KssSSSSSSKwwwKwwwKwwwKwwwKwwwKKSSSTTTK',
  '..........KsSSSSSSSKHwwHHwwHHwwHHwwHHwwHKSSSTTTK',
  '..........KsSSSSSSSKHwwHHwwHHwwHHwwHHwwHKSSSTTTK',
  '..........KsSSSSSSSKHHHHHHHHHHHHHHHHHHHHKSSSTTTK',
  '..........KsSSSSSSSKwHHwwHHwwHHwwHHwwHHwKSSSTTTK',
  '...........KsTTTTTTKwHHwwHHwwHHwwHHwwHHwKTTTTTTK',
  '...........KsTTTTTTKKKKKKKKKKKKKKKKKKKKKKTTTTTTK',
  '............KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
  '.........KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
  '.........KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
  '..........HHeeHHeeHHeeHHeeHHeeHHeeHHeeHHeeHHeeH.',
];

const BIG_OVEN = [
  '.........e.............e.............e..........',
  '........eHe...........eHe...........eHe.........',
  '.......eHHHe.........eHHHe.........eHHHe........',
  '......eeFFFee.......eeFFFee.......eeFFFee.......',
  '..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK..',
  '.KssssssssssssssssssssssssssssssssssssssssssssK.',
  '.KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSK.',
  '.KSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSK.',
  '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
  'KsssKKsssssssssssssssssssssssssssssssssssKKssssK',
  'KssSKKKKSSSSSSSSSFRKSFRKSFRKSFRKSSSSSSSKKKKSTTTK',
  'KsSSKKKKKKSSSSSSSRRKSRRKSRRKSRRKSSSSSKKKKKKSTTTK',
  'KsSSKeKKKKKKSSSSSKKKSKKKSKKKSKKKSSSKKKKKKeKSTTTK',
  'KsSSKeHHKKKKKSSSSSSSSSSSSSSSSSSSSSKKKKKHHeKSTTTK',
  'KsSSKeHHwwKKKSSSSSSSSSSSSSSSSSSSSSKKKwwHHeKSTTTK',
  'KsSSKeeewKeeKSSSSSSSSSSSSSSSSSSSSSKeeKweeeKSTTTK',
  'KsSSKKeeeeeKKSSSSSSSSSSSSSSSSSSSSSKKeeeeeKKSTTTK',
  'KsSSSSKKKKKSSSSSSSSSSSSSSSSSSSSSSSSSKKKKKSSSTTTK',
  'KsSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSTTTK',
  'KsSSKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKSTTTK',
  'KsSSKKwwwKwwwKwwwKwwwKwwwKwwwKwwwKwwwKwwwKKSTTTK',
  'KsSSKzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzKSTTTK',
  'KsSSKzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzwwzzKSTTTK',
  'KsSSKzzzzzzzzezzzzzzzzzzzezzzzzzzzzzzezzzzKSTTTK',
  'KsSSKzzezzzzzHzzzzzezzzzzHzzzzzezzzzzHzzzzKSTTTK',
  'KsSSKzzHzzzzzHezzzzHzzzzzHezzzzHzzzzzHezzzKSTTTK',
  'KsSSKzzHezzzeHHzzzzHezzzeHHzzzzHezzzeHHzzzKSTTTK',
  'KsSSKzeHHzzzHHHezzeHHzzzHHHezzeHHzzzHHHezzKSTTTK',
  'KsSSKzHHHezeHHHHzzHHHezeHHHHzzHHHezeHHHHzzKSTTTK',
  'KsSSKwHFwwzHwwFHwwHFwwzHwwFHwwHFwwzHwwFHwwKSTTTK',
  'KsSSKwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwKSTTTK',
  'KsTTKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKTTTTK',
  'KsTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTK',
  '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
  '....KKKKKKK..........................KKKKKKK....',
  '....KKKKKKK..........................KKKKKKK....',
];

type Art = {
  rows: string[];
  /** First and last row of the eyes, a plain row under them to crouch by, and one of the mouth to open it by. */
  eyes: [number, number];
  belly: number;
  mouth: number;
  trick: (rows: string[]) => string[];
  /** Where its shots come out, from its left edge and up from the counter. */
  muzzle: { x: number; lift: number };
  /** What glows as it heats up, as rectangles, and whether they are kept in place from the feet. */
  glow: [number, number, number, number][];
  glowFromFeet?: boolean;
};

/** The toaster's red knob slides down its side: the rows it is on trade places with ones further down. */
function lever(from: number, tall: number, down: number, column: number) {
  return (rows: string[]) => rows.map((row, index) => {
    const other = index >= from && index < from + tall ? index + down : index >= from + down && index < from + down + tall ? index - down : index;
    return row.slice(0, column) + rows[other].slice(column);
  });
}

/** The kettle's lid jumps, and the spout stays in one piece. */
function lid(at: number, spout: number) {
  return (rows: string[]) => [...rows.slice(0, at), rows[at].slice(0, spout).padEnd(rows[at].length, '.'), ...rows.slice(at)];
}

/** The oven's rings flare. */
const flare = (rows: string[]) => [rows[0], rows[1], ...rows.slice(1)];

const COATS: Record<BossId, Record<string, string>> = {
  toaster: {},
  kettle: { S: 'N', s: 'n', T: 'M' },
  oven: { S: 'o', s: 'T', T: 'x' },
};

const ART: Record<BossId, { small: Art; big: Art }> = {
  toaster: {
    small: { rows: TOASTER, eyes: [10, 12], belly: 14, mouth: 17, trick: lever(8, 2, 4, 27), muzzle: { x: 9, lift: 20 }, glow: [[6, 3, 7, 1], [17, 3, 7, 1]] },
    big: { rows: BIG_TOASTER, eyes: [13, 17], belly: 19, mouth: 26, trick: lever(14, 3, 8, 42), muzzle: { x: 14, lift: 30 }, glow: [[9, 6, 11, 1], [26, 6, 11, 1]] },
  },
  kettle: {
    small: { rows: KETTLE, eyes: [12, 13], belly: 15, mouth: 18, trick: lid(5, 8), muzzle: { x: 2, lift: 14 }, glow: [[2, 6, 2, 2]] },
    big: { rows: BIG_KETTLE, eyes: [16, 20], belly: 22, mouth: 28, trick: lid(12, 13), muzzle: { x: 4, lift: 24 }, glow: [[2, 8, 5, 2]] },
  },
  oven: {
    small: { rows: OVEN, eyes: [7, 9], belly: 11, mouth: 14, trick: flare, muzzle: { x: 5, lift: 8 }, glow: [0, 1, 2, 3].map((flame) => [6 + flame * 6, 16, 1, 2]), glowFromFeet: true },
    big: { rows: BIG_OVEN, eyes: [12, 16], belly: 17, mouth: 23, trick: flare, muzzle: { x: 8, lift: 11 }, glow: [0, 1, 2, 3, 4, 5].map((flame) => [7 + flame * 6, 27, 2, 2]), glowFromFeet: true },
  },
};

const poses = new Map<string, Sprite>();

function posed(id: BossId, size: BossSize, { tuck, bite, blink, trick }: BossPose, furious: boolean): Sprite {
  const key = [id, size, tuck, bite, blink, trick, furious].join();
  let image = poses.get(key);
  if (!image) {
    const art = ART[id][size];
    let rows = [...art.rows];
    if (blink) for (let row = art.eyes[0]; row <= art.eyes[1]; row += 1) rows[row] = rows[row].replace(/[eHw]/g, 'K');
    // From the feet up, so the rows above keep their numbers.
    if (bite) rows.splice(art.mouth, 0, ...Array.from({ length: size === 'big' ? 2 : 1 }, () => rows[art.mouth]));
    if (tuck) rows.splice(art.belly, 1);
    if (trick) rows = art.trick(rows);
    image = painted(rows, furious ? FURIOUS : COATS[id]);
    poses.set(key, image);
  }
  return image;
}

function painted(rows: string[], coat: Record<string, string>): Sprite {
  return sprite(rows.map((row) => [...row].map((key) => coat[key] ?? key).join('')));
}

/** Red hot. */
const FURIOUS = { S: 'R', s: 'H', T: 'h', R: 'F', N: 'R', n: 'H', M: 'h' };

function look(id: BossId, size: BossSize): BossLook {
  const { rows, muzzle, glow, glowFromFeet = false } = ART[id][size];
  return { width: rows[0].length, height: rows.length, muzzle, glow, glowFromFeet, pose: (pose, furious) => posed(id, size, pose, furious) };
}

function looks(id: BossId): Boss['looks'] {
  return { small: look(id, 'small'), big: look(id, 'big') };
}

export const BOSSES: Boss[] = [
  {
    id: 'toaster',
    name: 'TOASTER',
    looks: looks('toaster'),
    low: 'slice',
    high: 'sliceHigh',
    long: 'fire',
    // Jams, rattles, rattles harder, goes up, through the ceiling, loses a slice, and is heard coming back.
    fall: [0.28, 0.75, 1.15, 1.6, 1.78, 2.2, 2.7],
    attacks: {
      lair: ['s...s...', 'f.s.f.s.', 's.s.f.s.'],
      script: ['s.s.s.*.', 's.f.s.s.', 'S.S.S.S.'],
      // Fires the lot into the air, and comes down after them.
      signature: { calm: ['....r.r.', 'r.r...W.'], fury: ['r.r.r.r.', 'r.fr..W.'] },
      rage: ['s.fs.fs.', 's..s..*.', 'S.FS.FS.'],
      volley: ['S.S.S.S.', 'S.S.F.S.', 'S.FS.FS.', 'FS.S.FS.', 'S.FFS.FF', 'FFS.FFS.'],
      fury: ['s.s.s.s.', 'w.fs.s..', 'w.s.w.s.', 's.f.s.s.', 's.fs.fs.', 'fs.s.fs.', 'w.s.ffs.', 'fs.fs.s.', 's.ffs.ff', 'fs.fs.ff', 'ffs.ffs.'],
    },
  },
  {
    id: 'kettle',
    name: 'KETTLE',
    looks: looks('kettle'),
    low: 'puff',
    high: 'puffHigh',
    long: 'steam',
    // Hisses, blows its lid, is off, turns, turns again, and runs out of puff.
    fall: [0.28, 0.65, 0.75, 1.6, 2.3, 3.1],
    attacks: {
      lair: ['s...f...', 'v....s..', 'v....fs.'],
      script: ['v....f*.', 's.v.....', 'S.F.S.S.'],
      // Boils over: one float, a breath, and another.
      signature: { calm: ['.....V..', '..V.....'], fury: ['..V....V', '....V...'] },
      rage: ['s.fs.f*.', 'v....fs.', 'S.FS.FS.'],
      volley: ['S.S.S.S.', 'S.F.S.S.', 'S.FS.FS.', 'S.FFS.S.', 'S.FFS.FF', 'FS.FFFS.'],
      fury: ['v....fs.', 's.v....f', 's.s.s.s.', 'fv....ff', 's.fs.fs.', 's.ffs.s.', 'ffs.ffs.', 's.ffs.ff', 'fs.fs.ff'],
    },
  },
  {
    id: 'oven',
    name: 'OVEN',
    looks: looks('oven'),
    low: 'fireball',
    high: 'fireballHigh',
    long: 'fire',
    // One burner out, two, three, and after a silence something inside starts to swell.
    fall: [0.6, 1, 1.4, 2.5],
    attacks: {
      lair: ['s.f.s.f.', 'w...s.f.', 'v....fs.'],
      script: ['s.fs.*..', 'v....fs.', 'S.F.S.F.'],
      // Shows the order on its burners, then plays it.
      signature: { calm: ['........', 'm.M.m.m.'], fury: ['......m.', 'm.Mm.Mm.'] },
      rage: ['w.fs.f*.', 'fv....ff', 'S.FS.FS.'],
      volley: ['S.F.S.F.', 'S.FF.S..', 'S.FS.FS.', 'FS.FFS..', 'FS.FFFS.', 'FFS.FFS.'],
      fury: ['v....fs.', 's.ff.s..', 'w.f.s.f.', 's.fs.fs.', 'w.fs.fs.', 'fv....ff', 's.ff.fs.', 'fs.fffs.', 's.ffs.ff', 'fs.fs.ff'],
    },
  },
];
