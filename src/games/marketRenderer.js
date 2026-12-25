// @ts-check
// The /market card: the big board with five companies on it, and the pit below, where everybody shouts.
const { toPng } = require('./toPng');
const { createCanvas, breadRows, mix } = require('./pixelArt');
const { write } = require('./pixelText');
const { panel } = require('./pixelPanel');
const { emsOf, escapeXml, fit } = require('./plotRenderer');

const CELL = 6;
const HALL = { width: 200, height: 131 };
const WIDTH = HALL.width * CELL;
const TOP = HALL.height * CELL;
const HEIGHT = TOP + 174;
const BOARD = { x: 5, y: 16, width: 190, rows: 26, step: 15 };
const CHART = { x: 98, width: 48, height: 11 };
const PIT = 112;

const INK = '#1c1220';
const UP = '#7be0a5';
const DOWN = '#ff7a7a';
const FLAT = '#b9abc4';
const BRASS = { light: '#ffdc7a', mid: '#e0aa3e', dark: '#a87420' };
const SCREEN = '#171029';

const whole = (value) => new Intl.NumberFormat('en-US').format(value);
const signed = (value) => `${value > 0 ? '+' : ''}${whole(value)}`;
/** The largest size, up to `most`, at which a text fits. */
const sizeFor = (text, width, most) => Math.min(most, Math.floor(width / emsOf(text)));
const tone = (value) => (value > 0 ? UP : value < 0 ? DOWN : FLAT);
/** In tenths of a percent, so what the arrow says and what the number says are always the same thing. */
const tenths = (change) => Math.round(change * 1000);

// ---- Who is on the board ------------------------------------------------------------------

const ICONS = {
  // A sack of flour, a jar of something alive, an oven at night, a souffle and butter in a tie.
  flour: ['...KKKKKK...', '..KWWWWWWK..', '...KBBBBK...', '..KWWWWWWK..', '.KWWWWWWWSK.', '.KWWBBBBWSK.', '.KWBWWWWBSK.', '.KWWBBBBWSK.', '.KWWWWWWWSK.', '.KSWWWWWSSK.', '..KKKKKKKK..'],
  yeast: ['..G......G..', '.....G......', '..KKKKKKKK..', '..KLLLLLLK..', '.KGGgGGGGgK.', '.KGWWGGWWGK.', '.KGWKGGWKGK.', '.KGGGGGGGGK.', '.KgGGKKGGGK.', '.KGGGGGgGGK.', '..KKKKKKKK..'],
  oven: ['KKKKKKKKKKKK', 'KVVVVVVVYVVK', 'KVYVVVVYYVVK', 'KVVVVVVVYYYK', 'KKKKKKKKKKKK', 'KvKKKKKKKKvK', 'KvKRORRORKvK', 'KvKOYOOYOKvK', 'KvKYYYYYYKvK', 'KvvvvvvvvvvK', 'KKKKKKKKKKKK'],
  rise: ['...KKKKKK...', '.KKcCCcCCKK.', 'KcCCCCCCCcCK', 'KCCcCCCCCCCK', '.KKcCCCCcKK.', '.KWSWSWSWSK.', '.KWSWSWSWSK.', '.KWSWSWSWSK.', '.KWSWSWSWSK.', '..KWSWSWSK..', '...KKKKKK...'],
  butter: ['............', '.KKKKKKKKKK.', 'KFFFFFFFFFbK', 'KFKFFFFKFFbK', 'KFFFKKFFFFbK', 'KFFFFFFFFFbK', 'KFFWRRWFFFbK', 'KFFFRRFFFFbK', 'KFFFRRFFFFbK', '.KKKKKKKKKK.', '............'],
};
const ICON_COLORS = { K: INK, W: '#fffaf0', S: '#d3c6dc', B: '#c98a57', G: '#8fdc7a', g: '#5fae6a', L: '#c98a57', V: '#3d3568', v: '#6c66b8', Y: '#ffe07a', R: '#e0483f', O: '#ff9445', C: '#e2a35a', c: '#ffd38a', F: '#ffe07a', b: '#e0aa3e' };

const BUST = ['..YYYY..', '.YyYYYY.', '.YKYYKY.', '.YYYYYO.', '..YYYO..', '.WWWWWW.', '..wwww..', '..wwww..'];

function drawHall(c) {
  const { width, height } = HALL;
  c.fade(0, 0, width, PIT, ['#2c2350', '#4a3568', '#6a4468']);
  // Tall windows either side of the sign, with the evening behind them.
  for (const x of [3, 21, 165, 183]) {
    c.box(x, -1, 14, 15, '#8a5a78', INK);
    c.fade(x + 1, 0, 12, 13, ['#ff9a7a', '#ffc98a']);
    c.rect(x + 6, 0, 2, 13, '#8a5a78');
    c.rect(x + 1, 7, 12, 1, '#8a5a78');
  }
  write(c, 'The market', 100, 4, { align: 'middle', color: '#ffe9b8', shade: '#7a3f5c' });
  for (const [x, flip] of /** @type {[number, boolean][]} */ ([[54, false], [138, true]])) {
    const rows = flip ? BUST.map((row) => [...row].reverse().join('')) : BUST;
    c.sprite(x, 5, rows, { palette: { Y: BRASS.mid, y: BRASS.light, O: BRASS.dark, K: INK, W: '#e9dff0', w: '#a99bb5' } });
  }
  // The floor of the pit.
  for (let y = PIT; y < height; y += 1) c.rect(0, y, width, 1, (y - PIT) % 5 === 4 ? '#4a2f3c' : '#6b4450');
  c.rect(0, PIT, width, 1, INK);
}

function drawChart(c, history, top, color) {
  const points = history.slice(-CHART.width);
  for (let x = 3; x < CHART.width; x += 8) for (let y = 0; y < CHART.height; y += 3) c.dot(CHART.x + x, top + y, '#352a55');
  if (points.length < 2) return;
  const low = Math.min(...points);
  const high = Math.max(...points);
  const middle = (low + high) / 2;
  // Scaled to its own range, but never so tight that a ripple looks like a cliff.
  const span = Math.max(high - low, middle * 0.02);
  const rowOf = (price) => Math.round((CHART.height - 1) * (0.5 - (price - middle) / span));
  const left = CHART.x + CHART.width - points.length;
  let before = rowOf(points[0]);
  points.forEach((price, index) => {
    const row = rowOf(price);
    c.rect(left + index, top + row, 1, CHART.height - row, mix(SCREEN, color, 0.22));
    c.rect(left + index, top + Math.min(row, before), 1, Math.abs(row - before) + 1, color);
    before = row;
  });
  c.rect(left + points.length - 2, top + before - 1, 3, 3, '#ffffff');
  c.dot(left + points.length - 1, top + before, color);
}

function drawArrow(c, x, y, change) {
  const color = tone(change);
  if (!change) return c.rect(x, y + 1, 5, 1, color);
  const rows = ['..#..', '.###.', '#####'];
  return c.sprite(x, y, change > 0 ? rows : rows.reverse(), { palette: { '#': color } });
}

function drawBoard(c, companies) {
  const height = BOARD.rows - BOARD.y + companies.length * BOARD.step + 2;
  c.box(BOARD.x, BOARD.y, BOARD.width, height, BRASS.mid, INK);
  c.rect(BOARD.x + 1, BOARD.y + 1, BOARD.width - 2, 1, BRASS.light);
  c.rect(BOARD.x + 1, BOARD.y + height - 2, BOARD.width - 2, 1, BRASS.dark);
  c.box(BOARD.x + 2, BOARD.y + 2, BOARD.width - 4, height - 4, SCREEN, INK);
  for (const [text, x, align] of /** @type {[string, number, 'left' | 'right'][]} */ ([['Company', 27, 'left'], ['Two days', CHART.x, 'left'], ['Price', 168, 'right'], ['Held', 190, 'right']])) {
    write(c, text, x, BOARD.y + 3, { font: 'small', color: '#8a7cc0', align });
  }
  companies.forEach((company, index) => {
    const top = BOARD.rows + index * BOARD.step;
    if (index % 2 === 0) c.rect(BOARD.x + 3, top, BOARD.width - 6, BOARD.step, '#20173a');
    c.sprite(11, top + 2, ICONS[company.id] || ICONS.flour, { palette: ICON_COLORS });
    const change = tenths(company.change);
    drawChart(c, company.history, top + 2, tone(change));
    drawArrow(c, 148, top + 9, change);
  });
}

// ---- The pit ------------------------------------------------------------------------------

// Whoever happens to be on shift: what they are, where they stand, and how high they are holding their paper.
const CROWD = [
  { bread: 'rye', x: 8, up: 2 }, { bread: 'bagel', x: 26, up: 0 }, { bread: 'butter', x: 45, up: 3 }, { bread: 'croissant', x: 63, up: 1 },
  { bread: 'toast', x: 124, up: 2 }, { bread: 'bagel', x: 143, up: 0 }, { bread: 'rye', x: 161, up: 3 }, { bread: 'butter', x: 180, up: 1 },
];

function drawPit(c, { bread, mood }) {
  const paper = mood > 0 ? '#c8f5d6' : mood < 0 ? '#ffc9c2' : '#fffaf0';
  CROWD.forEach(({ bread: id, x, up }, index) => {
    const y = PIT + 1 + (index % 2);
    c.sprite(x, y, breadRows(id));
    if (mood < 0 && index % 3 === 0) {
      // Head in hands is hard to do without hands, so there is a cloud instead.
      c.sprite(x + 1, y - 5, ['..ccc.....', '.cccccccc.', 'cccccccccc', '.d..d..d..'], { palette: { c: '#8d84a8', d: '#8fd0ff' } });
      return;
    }
    c.rect(x + 13, y - 2 - up, 1, 8 + up, '#4a2914');
    c.box(x + 11, y - 6 - up, 5, 5, paper, INK);
    c.rect(x + 12, y - 4 - up, 3, 1, tone(mood));
  });
  // The trader's own bread has the desk in the middle, a lamp and two telephones.
  c.sprite(88, PIT - 5, breadRows(bread), { scale: 2 });
  c.box(80, PIT + 12, 40, 8, '#a56a42', INK);
  c.rect(81, PIT + 13, 38, 1, '#c98a57');
  for (const [x, color] of /** @type {[number, string][]} */ ([[82, '#e0483f'], [110, '#5fae6a']])) {
    c.sprite(x, PIT + 7, ['.KKKKKK.', 'KCCCCCCK', 'KCKCCKCK', '.KCWWCK.', '.KCCCCK.', '.KKKKKK.'], { palette: { K: INK, C: color, W: '#fffaf0' } });
  }
  // What yesterday left on the floor.
  for (const [x, y] of [[4, 17], [22, 15], [40, 17], [59, 16], [74, 17], [125, 17], [139, 16], [157, 17], [176, 16], [194, 17]]) c.rect(x, PIT + y, 3, 1, mix(paper, '#6b4450', 0.25));
}

// ---- The words ----------------------------------------------------------------------------

function row(company, index) {
  const top = (BOARD.rows + index * BOARD.step) * CELL;
  const change = tenths(company.change);
  const holding = company.shares
    ? `<text x="1146" y="${top + 42}" text-anchor="end" class="held">${whole(company.shares)}</text>
      <text x="1146" y="${top + 72}" text-anchor="end" class="small" font-size="${sizeFor(signed(company.profit), 126, 20)}" fill="${tone(company.profit)}">${signed(company.profit)}</text>`
    : `<text x="1146" y="${top + 54}" text-anchor="end" class="small" font-size="20" fill="#5d5380">none</text>`;
  return `<text x="162" y="${top + 42}" class="name">${escapeXml(fit(company.name, 16))}</text>
    <text x="162" y="${top + 71}" class="blurb">${escapeXml(company.blurb)}</text>
    <text x="1008" y="${top + 42}" text-anchor="end" class="price">${company.price.toFixed(2)}</text>
    <text x="1008" y="${top + 72}" text-anchor="end" class="small" font-size="18" fill="${tone(change)}">${change > 0 ? '+' : ''}${(change / 10).toFixed(1)}%</text>
    ${holding}`;
}

function headlines(news, x, y) {
  if (!news.length) return `<text x="${x}" y="${y + 74}" class="news" font-size="18">Nothing has happened. Nobody is complaining.</text>`;
  return news.slice(0, 3).map((item, index) => `<rect x="${x}" y="${y + 46 + index * 29}" width="12" height="12" fill="${tone(item.move)}"/>
    <text x="${x + 24}" y="${y + 59 + index * 29}" class="news" font-size="${Math.max(14, sizeFor(item.text, 734, 18))}">${escapeXml(fit(item.text, 52))}</text>`).join('');
}

/**
 * @param {{ companies: any[], news: any[], paper: number, realized: number }} board what market.view returns
 * @param {string} username
 * @param {string} [bread]
 */
function buildMarketSvg(board, username, bread = 'toast') {
  const c = createCanvas(HALL.width, HALL.height);
  drawHall(c);
  c.glow(100, PIT + 2, 26, '#ffd98a', 0.4);
  drawBoard(c, board.companies);
  drawPit(c, { bread, mood: tenths(board.companies.reduce((sum, company) => sum + company.change, 0) / Math.max(1, board.companies.length)) });
  const y = TOP + 18;
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .name { font-size: 26px; font-weight: 800; fill: #fff8e8; }
      .blurb { font-size: 16px; font-weight: 500; fill: #a99bc4; }
      .price { font-size: 30px; font-weight: 800; fill: #ffe9b8; }
      .held { font-size: 25px; font-weight: 800; fill: #fff8e8; }
      .small { font-weight: 800; }
      .sign { font-size: 22px; font-weight: 800; fill: #ffe9b8; }
      .label { font-size: 17px; font-weight: 600; fill: #b9abc4; }
      .sum { font-weight: 800; }
      .news { font-weight: 600; fill: #f0e4d8; }
    </style>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${INK}"/>
    ${c.svg({ size: CELL })}
    <rect y="${TOP}" width="${WIDTH}" height="6" fill="${INK}"/>
    ${board.companies.map(row).join('')}
    ${panel(24, y, 340, 138, '#3a2638', '#7d5a4a')}
    <text x="44" y="${y + 36}" class="sign">${escapeXml(fit(username, 13))}</text>
    <text x="44" y="${y + 70}" class="label">On paper</text>
    <text x="44" y="${y + 107}" class="sum" font-size="${sizeFor(signed(board.paper), 152, 30)}" fill="${tone(board.paper)}">${signed(board.paper)}</text>
    <text x="206" y="${y + 70}" class="label">Sold so far</text>
    <text x="206" y="${y + 107}" class="sum" font-size="${sizeFor(signed(board.realized), 144, 30)}" fill="${tone(board.realized)}">${signed(board.realized)}</text>
    ${panel(380, y, 796, 138, '#2b1f33', '#4d3a58')}
    <text x="402" y="${y + 32}" class="sign">Latest headlines</text>
    ${headlines(board.news, 402, y)}
  </svg>`;
}

async function renderMarketImage(board, username, bread) {
  return toPng(buildMarketSvg(board, username, bread));
}

module.exports = { WIDTH, HEIGHT, buildMarketSvg, renderMarketImage };
