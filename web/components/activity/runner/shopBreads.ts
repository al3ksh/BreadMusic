import type { Bread } from './breads';

export type ShopBreadId = 'mouldy' | 'pretzel' | 'french' | 'cinnamon' | 'donut' | 'pizza' | 'ghost' | 'space' | 'disco' | 'king';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';
/** A bread that is only bought with BREAD. It looks different and plays exactly the same. */
export type ShopBread = Omit<Bread, 'id'> & { id: ShopBreadId; price: number; rarity: Rarity };

function forSale(id: ShopBreadId, name: string, rarity: Rarity, price: number, body: string[], extra?: Partial<Bread>): ShopBread {
  return { ...extra, id, name, rarity, price, body, goal: 'In /shop', unlocked: () => false };
}

export const SHOP_BREADS: ShopBread[] = [
  // Green has taken three corners.
  forSale('mouldy', 'Mouldy slice', 'common', 1500, [
    '..OOOOOOOO..',
    '.O&0*&cccCO.',
    'O&0**0bbb00O',
    'O00&0bbbb&&O',
    'OC0BBBBBB0CO',
    'OCBBBBBBBBCO',
    'OCBBBBBBBBCO',
    'OCBBBBBB&&CO',
    'OCdBBBB&0*0O',
    '.OCCCCC0*&0.',
    '..OOOOOOOO..',
  ]),
  // Two loops and a knot, with coarse salt.
  forSale('pretzel', 'Pretzel', 'common', 2200, [
    '.OOOO..OOOO.',
    'OcwccOOccwcO',
    'Oc...cC...cO',
    'OcC..Cc..CcO',
    'OCwCCCCCCwCO',
    'OCCCCCCCCCCO',
    '.OCCCCCCCCO.',
    '.OwCCCCCCwO.',
    '..OCC..CCO..',
    '..OCCCCCCO..',
    '...OOOOOO...',
  ]),
  // Fried in egg, sugared, a strawberry on top.
  forSale('french', 'French toast', 'common', 3000, [
    '.....00.....',
    '.OOOrrrrOOO.',
    'O88GrwrrG88O',
    'O8YYGrrGYY8O',
    'O7YYYYYYYG8O',
    'O7YGYYYYYY8O',
    'O7YYYYYYYY8O',
    'O8YYYYYYGY8O',
    'O87YYGYY778O',
    '.O88888888O.',
    '..OOOOOOOO..',
  ]),
  // Coiled, with white icing run over the top.
  forSale('cinnamon', 'Cinnamon roll', 'uncommon', 4000, [
    '...OOOOOO...',
    '.OOGG9GGGOO.',
    '.OGG5555GGO.',
    'O9G55GG55G9O',
    'O95599999559',
    'O95999999959',
    'O95999999959',
    'O95999999959',
    'O95599999559',
    '.OO5555555O.',
    '...OOOOOO...',
  ]),
  // Pink glaze, sprinkles, and the hole for a mouth.
  forSale('donut', 'Pink donut', 'uncommon', 5500, [
    '...OOOOOO...',
    '.OOkPPkkkOO.',
    '.OkDkkkYkkO.',
    'OkkkkGkkk0kO',
    'Ok0kkkkkkkkO',
    'OkkkkkkkkkYO',
    'OYkkkEEkkDkO',
    'OkbkkEEkbkkO',
    '.ObbkbbbbbO.',
    '.OOccccccOO.',
    '...OOOOOO...',
  ], { hole: true }),
  // Point down, crust up.
  forSale('pizza', 'Pizza slice', 'uncommon', 7000, [
    '.OOOOOOOOOO.',
    'O9999999999O',
    'O7887887887O',
    'OFrrrFFFrrFO',
    'OFrRFFFFrRFO',
    '.OFFFFFFFFO.',
    '.OFFFFFFFFO.',
    '..OFFFFrrO..',
    '..OFFFrRrO..',
    '...OFFrrO...',
    '...OOOOOO...',
  ]),
  // Very pale toast. Its hem does not reach the floor.
  forSale('ghost', 'Toast ghost', 'rare', 12000, [
    '....TTTT....',
    '..TTGGGGTT..',
    '..TGGGGGGT..',
    '.TGGGGGGGsT.',
    '.TGGGGGGGsT.',
    '.TGGGGGGGsT.',
    '.TGGGGGGGsT.',
    '.TGGGGGGGsT.',
    'TGGGGGGGGssT',
    'TGsTGGGsTGsT',
    'TT...TT...TT',
  ]),
  // A slice of the night sky, with a ringed planet.
  forSale('space', 'Space bread', 'rare', 18000, [
    '..aaaaaaaa..',
    '.awaHHHaaaY.',
    'aaaHHHHHYYaa',
    'aaaHYYYHaawa',
    'aYYMMMMMMMaa',
    'aMMMMMMMMMMa',
    'aMMMMMMMMMMa',
    'aaMMMMMMMMaa',
    'aaaMMMMMMawa',
    '.awaaaaaaaa.',
    '..aaaaaaaa..',
  ]),
  // Covered in little mirrors.
  forSale('disco', 'Disco toast', 'legendary', 30000, [
    '..KKKKKKKK..',
    '.KssSSkkSSK.',
    'KssSSsskkssK',
    'KDDssSSssGSK',
    'KDDssSSsGGGK',
    'KSSsSssSsGsK',
    'KSSsssSSssSK',
    'KssNNssSSDDK',
    'KssNNsYYSDDK',
    '.KSSssYYssK.',
    '..KKKKKKKK..',
  ], { shiny: true }),
  // A slice that found a crown and kept it.
  forSale('king', 'Bread King', 'legendary', 40000, [
    '.t...tt...t.',
    'tmt.tmmt.tmt',
    'tmZtmZZmtZZt',
    'tZrZZDDZZrZt',
    'tppppppppppt',
    'OcbBBBBBBBCO',
    'OCBBBBBBBBCO',
    'OCBBBBBBBBCO',
    'OCdBBBBBddCO',
    '.OCCCCCCCCO.',
    '..OOOOOOOO..',
  ], { shiny: true }),
];
