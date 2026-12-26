// What the games and the economy say most often. See kit.js for the colours.
const disc = (light, base, dark) => [
  '...XXXXXX...', '..XxxXXXXX..', '.XxxXXXXXXX.', 'XxxXXXXXXXXz', 'XxXXXXXXXXXz', 'XXXXXXXXXXXz',
  'XXXXXXXXXXXz', 'XXXXXXXXXXzz', 'XXXXXXXXXXzz', '.XXXXXXXXzz.', '..XXXXXzzz..', '...zzzzzz...',
].map((row) => row.replaceAll('x', light).replaceAll('X', base).replaceAll('z', dark));
const square = (light, base, dark) => [
  '.LXXXXXXXXX.', 'LLXXXXXXXXXD', ...Array(8).fill('LXXXXXXXXXXD'), 'XXXXXXXXXXDD', '.DDDDDDDDDD.',
].map((row) => row.replaceAll('X', base).replaceAll('L', light).replaceAll('D', dark));

/** One side of a die, 13 cells wide, with spots big enough to count on a button. */
const SPOTS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const die = (number) => Array.from({ length: 13 }, (_, y) => Array.from({ length: 13 }, (__, x) => {
  if ((x === 0 || x === 12) && (y === 0 || y === 12)) return '.';
  const spot = x % 4 && y % 4 && SPOTS[number].includes(Math.floor(y / 4) * 3 + Math.floor(x / 4));
  if (spot) return number === 1 ? 'R' : 'K';
  return x === 12 || y === 12 ? 'S' : 'W';
}).join(''));

module.exports = {
  bread: [
    '...tttttttt...', '.ttEEEEEEEEtt.', 'tEEeeeeeeeeEEt', 'tEeeeeeeeeeeEt', 'tEEeeeeeeeeEEt', '.tEeeeeeeeeEt.', '.tEeqeeeeqeEt.',
    '.tEeqeeeeqeEt.', '.tEPeeqqeePEt.', '.tEeeeeeeeeEt.', '.tEEeeeeeeEEt.', '.tTEEEEEEEETt.', '..tttttttttt..',
  ],
  bell: [
    '.....YY.....', '....YYYY....', '...YHYYYy...', '..YHYYYYYy..', '..YHYYYYYy..', '..YHYYYYYy..', '..YYYYYYYy..',
    '.YHYYYYYYYy.', '.YYYYYYYYYy.', 'YYYYYYYYYYYy', 'yyyyyyyyyyyy', '....oYYo....', '.....oo.....',
  ],
  gem: [
    '...CCCccCCC...', '..CCCccccCCC..', '.CCCccccccCCB.', 'CCCCccccccCBBB', 'BBBCCCCCCCCbbb', '.BBBCCCCCCbbb.', '..BBCCCCCCbb..',
    '...BBCCCCbb...', '....BBCCbb....', '.....BCCb.....', '......Bb......',
  ],
  seven: [
    'RRRRRRRRRRRR', 'RPPPPPPPPRRr', 'RRRRRRRRRRRr', 'RRRRRRRRRRRr', 'Rrrrr..RRRRr', 'rr....RRRRr.', '.....RRRRr..',
    '....RRRRr...', '...RRRRr....', '...RRRRr....', '..RRRRr.....', '..RRRRr.....', '..rrrrr.....',
  ],
  bag: [
    '...yYY..YYy...', '....yYYYYy....', '.....RRRR.....', '....EEEEEE....', '..EEeEEEEETT..', '.EeeEEyyEEETT.', '.EeEEyEEEEEET.',
    'EeEEEEyyEEEETT', 'EEEEEEEEyEEETT', 'EEEEEyyyEEEETT', '.EEEEEEEEEETT.', '.TEEEEEEETTTT.', '...TTTTTTTT...',
  ],
  clock: [
    '....MMMMMM....', '..MMwWWWWwMM..', '.MwWWWWWWWWwM.', '.MWWWWKWWWWWM.', 'MWWWWWKWWWWWWd', 'MWWWWWKWWWWWWd', 'MWWWWWKKKKWWWd',
    'MWWWWWWWWWWWWd', 'MWWWWWWWWWWWSd', '.MWWWWWWWWWSd.', '.MwWWWWWWWSSd.', '..MdSWWWSSdd..', '....dddddd....',
  ],
  crown: [
    'Y.....YY.....Y', 'YY...YYYY...YY', 'YHY..YHYY..YHY', 'YHYY.YHYy.YHYy', 'YHYYYYHYYYYHYy', 'YHYYYYYYYYYYYy', 'YRRYYYCCYYYRRy',
    'YRRYYYCCYYYRRy', 'YYYYYYYYYYYYYy', 'yyyyyyyyyyyyyy', '.YYYYYYYYYYYy.',
  ],
  medal2: [
    'BBC........BBC', 'BBCC......BBCC', '.BBCC....BBCC.', '..BBCC..BBCC..', '...BBCCBBCC...', '...MSSSSSSM...', '..MWWSSSSSSd..',
    '..SWSdddSSSd..', '..SSSSSdSSSd..', '..SSSSdSSSSd..', '..SSSdddSSMd..', '...dSSSSMMd...', '....dddddd....',
  ],
  medal3: [
    'RRP........RRP', 'RRPP......RRPP', '.RRPP....RRPP.', '..RRPP..RRPP..', '...RRPPRRPP...', '...tTTTTTTt...', '..tEETTTTTTQ..',
    '..TETQQQTTTQ..', '..TTTTQQTTTQ..', '..TTTTTQTTTQ..', '..TTTQQQTtQQ..', '...QTTTTttQ...', '....QQQQQQ....',
  ],
  trophy: [
    '..YYYYYYYYYY..', 'YYYHYYYYYYYyYY', 'Y.YHYYYYYYyy.Y', 'Y.YHYYYYYYyy.Y', 'YYYHYYYYYYyyYY', '.YYHYYYYYYyyY.', '...YYYYYYyy...',
    '....YYYYyy....', '.....YYyy.....', '......Yy......', '.....YYyy.....', '...QQQQQQQQ...', '...qqqqqqqq...',
  ],
  swords: [
    'WW..........WW', 'WSW........WSW', '.WSW......WSW.', '..WSW....WSM..', '...WSW..WSM...', '....WSWWSM....', '.....WSSM.....',
    '.....WSSM.....', 'Y...WSMMSM...Y', 'YY.WSM..MSM.YY', '.YYSM....MSYY.', '..YY......YY..', '.QQYY....YYQQ.', 'QQ..Y....Y..QQ',
  ],
  party: [
    '......Y....C..', '..R......Y....', '......A.....R.', '...C...A..Y...', '..........A...', '...aA...A...C.', '...aAAA...Y...',
    '..YaAAAAA...R.', '..aYYAAAAA....', '..aAAYYAAA....', '.YaAAAAYV.....', '.aYYAAVV......', '.aAVVV........', 'aVV...........',
  ],
  hourglass: [
    'TTTTTTTTTTTT', 'tttttttttttt', '.CYYYYYYYYC.', '.CYYYYYYYYC.', '..CYYYYYYC..', '...CYYYYC...', '....CYYC....',
    '....C.YC....', '...C..Y.C...', '..C...Y..C..', '.C..YYYY..C.', '.CYYYYYYYYC.', 'TTTTTTTTTTTT', 'tttttttttttt',
  ],
  dice: [
    '.WWWWWWWWWWW..', 'WWWWWWWWWWWWS.', 'WWKKWWWWWKKWSS', 'WWKKWWWWWKKWSM', 'WWWWWWWWWWWWSM', 'WWWWWKKWWWWWSM', 'WWWWWKKWWWWWSM',
    'WWWWWWWWWWWWSM', 'WWKKWWWWWKKWSM', 'WWKKWWWWWKKWSM', 'WWWWWWWWWWWWSM', '.SSSSSSSSSSSSM', '..MMMMMMMMMMM.',
  ],
  slots: [
    '.aaaaaaaaaa...', 'aAAAAAAAAAAa.R', 'aAYAYAYAYAAa.R', 'aAAAAAAAAAAa.S', 'aWWWaWWWaWWa.S', 'aWRWaWRWaWRa.S', 'aWRWaWRWaWRaaS',
    'aWWWaWWWaWWaSS', 'aAAAAAAAAAAa..', 'aAKKKKKKKKAa..', 'aAKYYYYYYKAa..', 'aAAAAAAAAAAa..', 'VVVVVVVVVVVV..',
  ],
  roulette: [
    '....yyyyyy....', '..yyRRKKRRyy..', '.yKKRRKKRRKKy.', '.yKKKRKKRKKKy.', 'yRRKKYYYYKKRRy', 'yRRRYYHHYYRRRy', 'yKKKYHWWHYKKKy',
    'yKKKYHWWHYKKKy', 'yRRRYYHHYYRRRy', 'yRRKKYYYYKKRRy', '.yKKKRKKRKKKy.', '.yKKRRKKRRKKy.', '..yyRRKKRRyy..', '....yyyyyy....',
  ],
  cards: [
    '.BBBBBBB......', '.BcBcBcB......', '.BBcBcWWWWWWW.', '.BcBcBWWWWWWWS', '.BBcBcWRRWRRWS', '.BcBcBWRRRRRWS', '.BBcBcWRRRRRWS',
    '.BcBcBWRRRRRWS', '.BBcBcWWRRRWWS', '.BcBcBWWWRWWWS', '.BBBBBWWWWWWWS', '......WWWWWWWS', '.......SSSSSSS',
  ],
  ball8: [
    '....dDDDDD....', '..dDDDDDDDDD..', '.dDDDDDDDDDDD.', '.DDDDWWWWDDDD.', 'dDDDWWKKWWDDDD', 'DDDDWWKKWWDDDD', 'DDDDWWWWWWDDDD',
    'DDDDWWKKWWDDDD', 'DDDDWWKKWWDDDK', '.DDDDWWWWDDDK.', '.DDDDDDDDDDKK.', '..DDDDDDDKKK..', '....KKKKKK....',
  ],
  gamepad: [
    '..AAA....AAA..', '.AAAAAAAAAAAA.', 'AAAAAAAAAAAAAA', 'AAAWAAAAAAYAAa', 'AAWWWAAAARAGAa', 'AAAWAAAAAACAAa', 'AAAAAAAAAAAAAa',
    'AAAAAaaaaAAAAa', 'AAAAa....aAAAa', 'AAAa......aAAa', '.aa........aa.',
  ],
  question: [
    '...AAAAAAA...', '..AAAAAAAAA..', '.AAAa..aAAAa.', '.AAa....AAAa.', '........AAAa.', '......AAAAa..', '.....AAAaa...',
    '.....AAa.....', '.....AAa.....', '.............', '.....AAa.....', '.....AAa.....',
  ],
  cross: [
    '.RR........RR.', 'RPRR......RRRr', 'RRRRR....RRRRr', '.RRRRR..RRRRr.', '..RRRRRRRRRr..', '...RRRRRRRr...', '....RRRRRr....',
    '...RRRRRRRr...', '..RRRRRRRRRr..', '.RRRRr..RRRRr.', 'RRRRr....RRRRr', 'RRRr......RRRr', '.rr........rr.',
  ],
  check: [
    '...........GG.', '..........GLGg', '.........GLGGg', '........GLGGg.', '.GG....GLGGg..', 'GLGG..GLGGg...', 'GGGGGGLGGg....',
    '.GGGGGGGg.....', '..GGGGGg......', '...GGGg.......', '....gg........',
  ],
  sparkles: [
    '.....Y........', '.....Y.....H..', '....YHY...HHH.', '....YHY....H..', '..YYHHHYY.....', 'YYHHHWHHHYY...', '..YYHHHYY.....',
    '....YHY.......', '....YHY....Y..', '.....Y.....Y..', '.....Y...YYHYY', '...........Y..', '...........Y..',
  ],
  energy: [
    '......YYYYY...', '.....YHYYy....', '....YHYYy.....', '....YHYy......', '...YHYYYYYY...', '..YHHYYYYy....', '..YYYYYYy.....',
    '.....YYy......', '....YYy.......', '....Yy........', '...Yy.........', '...y..........',
  ],
  empty: [
    '.dddddddddd.', 'd..........d', 'd..........d', 'd..........d', 'd..........d', 'd..........d', 'd..........d', 'd..........d', 'd..........d', 'd..........d', 'd..........d', '.dddddddddd.',
  ].map((row) => row.replaceAll('.', 'D')).map((row, at) => (at === 0 || at === 11 ? `.${row.slice(1, -1)}.` : row)),
  die1: die(1), die2: die(2), die3: die(3), die4: die(4), die5: die(5), die6: die(6),
  dot_red: disc('P', 'R', 'r'), dot_green: disc('L', 'G', 'g'), dot_yellow: disc('H', 'Y', 'y'), dot_blue: disc('C', 'B', 'b'),
  dot_purple: disc('S', 'A', 'a'), dot_white: disc('W', 'w', 'M'), dot_black: disc('M', 'd', 'D'),
  block_red: square('P', 'R', 'r'), block_orange: square('Y', 'O', 'o'), block_yellow: square('H', 'Y', 'y'), block_dark: square('d', 'D', 'N'),
};
