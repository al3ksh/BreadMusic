import { PALETTE, sprite, type Sprite } from '@/components/activity/runner/sprites';

// What the setup illustrations need on top of the runner's own sprites, in the same palette.

export const HEADPHONES = sprite([
  '...MNNNNNNM...',
  '..M........M..',
  '.N..........N.',
  '.N..........N.',
  'nNN........NNn',
  'NNM........MNN',
  'NNM........MNN',
  '.M..........M.',
]);

/** Pinned to a moderator. */
export const SHIELD = sprite([
  '*0000&',
  '*0*00&',
  '0*00&&',
  '0000&&',
  '.00&&.',
  '..&&..',
]);

const doorRow = (inside: string) => `VW${inside}WV`;
export const DOOR_SHUT = sprite([
  'VVVVVVVVVVVVVV',
  'VWWWWWWWWWWWWV',
  ...Array.from({ length: 20 }, (_, row) => {
    if (row === 0 || row === 9 || row === 19) return doorRow('VVVVVVVVVV');
    if (row === 10 || row === 11) return doorRow(`V3333333${row === 10 ? 'F' : 'U'}V`);
    const top = row === 1 || row === 12;
    return doorRow(top ? 'V4VVVVVV3V' : 'V3V2222V3V');
  }),
]);
export const DOOR_OPEN = sprite([
  'VVVVVVVVVVVVVV',
  'VWWWWWWWWWWWWV',
  ...Array.from({ length: 20 }, (_, row) => doorRow(row < 2 ? '8888888888' : row < 6 ? '7777777777' : row > 17 ? '6666666666' : '9999999999')),
]);

export const SPEAKER = sprite([
  'KKKKKKKKKKKKKKKK',
  'KsSSSSSSSSSSSSTK',
  'KSooooooooooooTK',
  'KSooooKKKKooooTK',
  'KSoooKTSSTKoooTK',
  'KSoooKSssSKoooTK',
  'KSoooKTSSTKoooTK',
  'KSooooKKKKooooTK',
  'KSooooooooooooTK',
  'KSoooKKKKKKoooTK',
  'KSooKaaaaaaKooTK',
  'KSoKaaaaaaaaKoTK',
  'KSoKaaaaaaaaKoTK',
  'KSoKaaaaaaaaKoTK',
  'KSoKaaaaaaaaKoTK',
  'KSoKaaaaaaaaKoTK',
  'KSoKaaaaaaaaKoTK',
  'KSooKaaaaaaKooTK',
  'KSoooKKKKKKoooTK',
  'KTTTTTTTTTTTTTTK',
  'KKKKKKKKKKKKKKKK',
].map((row) => row.replace(/a/g, 'K')));

/** The moving part of the speaker. */
export const CONE = sprite([
  '..TTTT..',
  '.TSSSST.',
  'TSSssSST',
  'TSsooSST',
  'TSSooSTT',
  'TSSSSSTT',
  '.TSSTTT.',
  '..TTTT..',
]);

export const NEWSPAPER = sprite([
  'KKKKKKKKKKKKKKKKKK',
  'KGGGGGGGGGGGGGGGvK',
  'KGKKKKGKKKKKKGKGvK',
  'KGKKKKGKKKKKKGKGvK',
  'KGGGGGGGGGGGGGGGvK',
  'KGGGGGGGGGGGGGGGvK',
  'KGTTTTTTTTTTTTTGvK',
  'KGGGGGGGGGGGGGGGvK',
  'KGOOOOOOOGTTTTTGvK',
  'KGOBBBBBOGGGGGGGvK',
  'KGOBEBEBOGTTTTTGvK',
  'KGOBBBBBOGGGGGGGvK',
  'KGOOOOOOOGTTTTTGvK',
  'KGGGGGGGGGGGGGGGvK',
  'KvvvvvvvvvvvvvvvvK',
  'KKKKKKKKKKKKKKKKKK',
]);

/** The monthly recap card: a cover and what was played most. */
export const RECAP = sprite([
  'KKKKKKKKKKKKKKKKKKKK',
  'KaaaaaaaaaaaaaaaaaaK',
  'KaHHHHHHaaaaaaaaaaaK',
  'KaHHYYHHaaNNNNNNNNaK',
  'KaHYYYYHaaaaaaaaaaaK',
  'KaHYYYYHaaMMMMMaaaaK',
  'KaRRRRRRaaaaaaaaaaaK',
  'KaRRRRRRaaMMMMMMMaaK',
  'KaaaaaaaaaaaaaaaaaaK',
  'KaFFFFFFFFFFFFFFFaaK',
  'KaaaaaaaaaaaaaaaaaaK',
  'KaHHHHHHHHHHHaaaaaaK',
  'KaaaaaaaaaaaaaaaaaaK',
  'KaRRRRRRaaaaaaaaaaaK',
  'KaaaaaaaaaaaaaaaaaaK',
  'KKKKKKKKKKKKKKKKKKKK',
]);

const sheet = (digits: string[]) => sprite([
  'KKKKKKKKKKKK',
  'KRRRRRRRRRRK',
  'KRwRRRRRRwRK',
  'KGGGGGGGGGGK',
  ...digits.map((row) => `KGG${row}GGK`),
  'KGGGGGGGGGvK',
  'KKKKKKKKKKKK',
]);
export const PAGE_31 = sheet(['KKGGKG', 'GKGKKG', 'KKGGKG', 'GKGGKG', 'KKGGKG']);
export const PAGE_1 = sheet(['GGKKGG', 'GGGKGG', 'GGGKGG', 'GGGKGG', 'GGKKKG']);

export const SKIP = sprite([
  'G...G..G',
  'GG..GG.G',
  'GGG.GGGG',
  'GG..GG.G',
  'G...G..G',
]);

export const CRUMB = sprite(['cB', 'Bd']);
export const ZED = sprite(['NNNN', '..N.', '.N..', 'NNNN']);

export const POST = sprite([
  '.KKKK.',
  'KRRRRK',
  'KRuRRK',
  'KRRRRK',
  '.KSTK.',
  '.KSTK.',
  '.KSTK.',
  '.KSTK.',
  '.KSTK.',
  '.KSTK.',
  '.KSTK.',
  '.KSTK.',
]);

// Record sleeves, eight pixels a side, each with its own few colours.
type Sleeve = { art: Sprite; colors: Record<string, string> };
const HILLS = sprite(['aaaaaaaa', 'aaaaccaa', 'aaaaccaa', 'abaaaaaa', 'bbbaabba', 'bbbbbbbb', 'dbbddbbd', 'dddddddd']);
const SUN = sprite(['aaaaaaaa', 'aaabbaaa', 'aabccbaa', 'aabccbaa', 'dddddddd', 'dbbbbbbd', 'dddccddd', 'dddddddd']);
const WAVES = sprite(['aaaaaaaa', 'abbaaabb', 'bccbabcc', 'ccccbccc', 'daacdaac', 'dddddddd', 'ddccddcc', 'dddddddd']);
export const SLEEVES: Sleeve[] = [
  { art: SUN, colors: { a: '#233a52', b: '#ef8f4e', c: '#ffd27a', d: '#152536' } },
  { art: HILLS, colors: { a: '#e9d8b4', b: '#4f8f78', c: '#e0574f', d: '#2f5d54' } },
  { art: WAVES, colors: { a: '#e2b04a', b: '#f7f3ea', c: '#4a7fa8', d: '#24455f' } },
];
/** More like the last one: the same waves under other skies. */
export const SIMILAR_SLEEVES: Sleeve[] = [
  { art: WAVES, colors: { a: '#e07a5f', b: '#ffe9b8', c: '#3f8f8a', d: '#1f4a4c' } },
  { art: WAVES, colors: { a: '#7fa5c4', b: '#f7f3ea', c: '#3a5a8f', d: '#1c2f52' } },
  { art: WAVES, colors: { a: '#f0b9a0', b: '#fff8e8', c: '#b3565c', d: '#5b2a35' } },
];
export type { Sleeve };
export { PALETTE };
