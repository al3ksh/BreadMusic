// @ts-check
const { toPng } = require('./toPng');
const { createCanvas } = require('./pixelArt');
const { AMBER, COLORS, CREAM, GRID, INK, PLATE, TOAST, plate, sprite, write } = require('./arcadeVisuals');
const { WIDTH, HEIGHT, compactNumber, frame, resultPlate, wrap } = require('./arcadeRenderer');

const CARD = { width: 25, height: 31 };
const SUITS = {
  '♠': ['...#...', '..###..', '.#####.', '#######', '#######', '.#.#.#.', '..###..'],
  '♥': ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  '♦': ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
  '♣': ['..###..', '..###..', '#######', '#######', '##.#.##', '...#...', '..###..'],
};
const SMALL_SUITS = {
  '♠': ['..#..', '.###.', '#####', '#.#.#', '..#..'],
  '♥': ['.#.#.', '#####', '#####', '.###.', '..#..'],
  '♦': ['..#..', '.###.', '#####', '.###.', '..#..'],
  '♣': ['.###.', '..#..', '##.##', '##.##', '..#..'],
};
// What the toast on a picture card wears.
const HEADWEAR = {
  K: ['Y....YY....Y', 'YY..YYYY..YY', 'YYYYYRRYYYYY', 'yyyyyyyyyyyy'],
  Q: ['............', '..k...k...k.', '..kk.kkk.kk.', '..kkkkwkkkk.'],
  J: ['.......GG...', '......GGg...', '..AAAAAAAA..', '.AAAAAAAAAa.'],
};
const WEAR_COLORS = { ...COLORS, k: '#f59ac0' };

function drawCard(c, card, x, y, hidden) {
  c.rect(x + 1, y + 2, CARD.width, CARD.height, '#0e2a2c');
  if (hidden) {
    plate(c, x, y, CARD.width, CARD.height, '#6c5ad0', INK);
    plate(c, x + 2, y + 2, CARD.width - 4, CARD.height - 4, '#5546b0', '#a99cf5');
    for (let row = y + 5; row < y + CARD.height - 4; row += 4) for (let column = x + (row % 8 < 4 ? 5 : 7); column < x + CARD.width - 4; column += 4) c.dot(column, row, '#7f70dd');
    sprite(c, TOAST, x + CARD.width / 2, y + CARD.height / 2, { scale: 1 });
    return;
  }
  const color = card.suit === '♥' || card.suit === '♦' ? '#d8405a' : INK;
  const palette = { '#': color };
  plate(c, x, y, CARD.width, CARD.height, CREAM, INK);
  c.rect(x + 1, y + CARD.height - 2, CARD.width - 2, 1, '#d9c5a4');
  // The one of a ten is narrow, so its rank still shows when another card covers the rest.
  write(c, card.rank, x + 3, y + 3, { color });
  sprite(c, SMALL_SUITS[card.suit] || [''], x + 5.5, y + 14.5, { scale: 1, palette });
  if (HEADWEAR[card.rank]) {
    sprite(c, TOAST, x + 16, y + 21, { scale: 1 });
    sprite(c, HEADWEAR[card.rank], x + 16, y + 14, { scale: 1, palette: WEAR_COLORS });
  } else sprite(c, SUITS[card.suit] || [''], x + 16, y + 20, { palette });
}

function drawHand(c, cards, y, hideSecondCard) {
  const spacing = cards.length <= 4 ? 29 : Math.max(9, Math.min(29, Math.floor((120 - CARD.width) / (cards.length - 1))));
  const start = Math.round(100 - (CARD.width + spacing * (cards.length - 1)) / 2);
  cards.forEach((card, index) => drawCard(c, card, start + index * spacing, y, hideSecondCard && index === 1));
}

function drawValue(c, label, value, y, stroke) {
  write(c, label, 8, y, { font: 'small', color: '#9fd6c4' });
  plate(c, 8, y + 8, 28, 20, PLATE, stroke);
  write(c, String(value), 22, y + 11, { scale: 2, align: 'middle', color: CREAM });
}

function outcome(game) {
  if (!game.finished) {
    return { label: 'YOUR TURN', detail: 'Hit, stand, or double down', color: '#a99cf5' };
  }

  const result = String(game.result ?? '').toLowerCase();
  if (result.includes('blackjack')) {
    const paid = game.bet > 0 ? `+${compactNumber(game.winnings)} BREAD` : 'Just for fun';
    return { label: 'BLACKJACK', detail: paid, color: '#61d59b' };
  }
  if (result.includes('push')) {
    return { label: 'PUSH', detail: game.result, color: '#e9bb63' };
  }
  if (game.winnings > 0) {
    return { label: 'YOU WIN', detail: game.result, color: '#61d59b' };
  }
  if (result.includes('bust')) {
    return { label: 'BUST', detail: game.result, color: '#ef6877' };
  }
  return { label: 'DEALER WINS', detail: game.result || 'Round complete', color: '#ef6877' };
}

function buildBlackjackSvg({ username, game, balance, dealerValue, playerValue }) {
  const state = outcome(game);
  const c = createCanvas(GRID.width, GRID.height);
  drawValue(c, 'dealer', game.finished ? dealerValue : '?', 19, '#4a3a8c');
  drawValue(c, 'you', playerValue, 70, game.finished ? state.color : AMBER);
  drawHand(c, game.dealer, 18, !game.finished);
  drawHand(c, game.player, 69, false);
  const text = resultPlate(c, { status: state.label, detail: state.detail, accent: state.color, top: 51, height: 16 })
    + frame(c, {
      title: 'Blackjack',
      username,
      metrics: [
        { label: 'BET', value: game.bet > 0 ? `${compactNumber(game.bet)} BREAD` : 'JUST FOR FUN' },
        { label: 'PAYOUT', value: game.finished ? `${compactNumber(game.winnings)} BREAD` : 'Not yet' },
        { label: 'BALANCE', value: `${compactNumber(balance)} BREAD` },
      ],
    });
  return wrap('blackjack', c, text);
}

async function renderBlackjackImage(input) {
  return toPng(buildBlackjackSvg(input));
}

module.exports = {
  WIDTH,
  HEIGHT,
  buildBlackjackSvg,
  renderBlackjackImage,
};
