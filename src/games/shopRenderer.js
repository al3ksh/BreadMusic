// @ts-check
// The shop's pictures: a shop front with three breads behind glass, and one bread on its own.
const { toPng } = require('./toPng');
const { createCanvas, mix } = require('./pixelArt');
const { canSpell, textWidth, write } = require('./pixelText');
const { panel } = require('./pixelPanel');
const { amount, emsOf, escapeXml, fit } = require('./plotRenderer');

const CELL = 6;
const ROOM = { width: 200, height: 117 };
const WIDTH = ROOM.width * CELL;
const HEIGHT = ROOM.height * CELL;
const INK = '#1c1220';
const WOOD = { dark: '#5a3423', mid: '#7d4b30', light: '#a56a42', edge: '#c98a57' };
const GOLD = '#ffd84d';
/** What the light in a case says about the price before anybody reads it. */
const RARITY = { common: '#c9b8a8', uncommon: '#7be0a5', rare: '#8fd0ff', legendary: '#ffd84d' };
const glowOf = (bread) => RARITY[bread.rarity] || RARITY.common;

const STYLE = `<style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .name { font-weight: 800; fill: #fff8e8; }
      .rarity { font-size: 18px; font-weight: 700; letter-spacing: 2px; }
      .price { font-weight: 800; fill: #ffd84d; }
      .was { font-size: 19px; font-weight: 600; fill: #a99bb5; text-decoration: line-through; }
      .line { font-weight: 600; fill: #f0e4d8; }
      .small { font-size: 19px; font-weight: 600; fill: #d8c4c0; }
      .sign { font-size: 34px; font-weight: 800; fill: #ffe9b8; }
    </style>`;

/** The wall, a striped awning over it, the sign, and the counter along the bottom. */
function drawShop(c, title) {
  const { width, height } = ROOM;
  c.rect(0, 0, width, height, '#4a3050');
  for (let x = 0; x < width; x += 12) c.rect(x, 0, 6, height, '#50355a');
  for (let y = 21; y < 96; y += 12) for (let x = (y % 24 === 21 ? 3 : 9); x < width; x += 12) c.rect(x, y, 1, 2, '#6b4a74');
  for (let x = 0; x < width; x += 10) {
    const [top, low] = x % 20 ? ['#fff6ea', '#e0ccc8'] : ['#e0574f', '#a83a44'];
    c.rect(x, 0, 10, 14, top);
    c.rect(x, 11, 10, 3, low);
    c.rect(x + 1, 14, 8, 2, low);
    c.rect(x + 1, 16, 8, 1, INK);
    c.rect(x, 14, 1, 2, INK);
    c.rect(x + 9, 14, 1, 2, INK);
  }
  c.rect(0, 17, width, 2, '#33203a');
  // The sign hangs in front of the awning.
  const spelled = canSpell(title) && textWidth(title) <= 150;
  const wide = Math.max(76, (spelled ? textWidth(title) : Math.ceil((emsOf(title) * 34) / CELL)) + 16);
  const left = Math.round((width - wide) / 2);
  c.box(left, 2, wide, 13, WOOD.dark, INK);
  c.rect(left + 1, 3, wide - 2, 1, WOOD.edge);
  for (const x of [left + 3, left + wide - 5]) c.rect(x, 8, 2, 2, GOLD);
  if (spelled) write(c, title, 100, 5, { align: 'middle', color: '#ffe9b8', shade: INK });
  c.rect(0, 105, width, 12, WOOD.mid);
  c.rect(0, 104, width, 1, INK);
  c.rect(0, 105, width, 1, WOOD.edge);
  return spelled ? '' : `<text x="600" y="66" text-anchor="middle" class="sign">${escapeXml(title)}</text>`;
}

/** A glass case with a light of its own. */
function drawCase(c, x, y, w, h) {
  c.box(x, y, w, h, WOOD.light, INK);
  c.rect(x + 1, y + 1, w - 2, 1, WOOD.edge);
  c.box(x + 2, y + 2, w - 4, h - 4, '#2a1b38', INK);
  c.fade(x + 3, y + 3, w - 6, h - 6, ['#3d2750', '#2a1b38']);
}

/** A bread with a dark line round it, standing on a cushion the colour of its rarity. */
function drawBread(c, bread, middle, floor, scale) {
  const wide = 12 * scale;
  const x = Math.round(middle - wide / 2);
  const y = floor - bread.rows.length * scale;
  const light = glowOf(bread);
  c.glow(middle, y + 6 * scale, 9 * scale, light, 0.5);
  c.box(x - 2, floor, wide + 4, 4, mix(light, '#5a2a55', 0.45), INK);
  c.rect(x - 1, floor + 1, wide + 2, 1, mix(light, '#ffffff', 0.25));
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) c.sprite(x + dx, y + dy, bread.rows, { scale, tint: () => INK });
  c.sprite(x, y, bread.rows, { scale });
}

/** Two streaks across the pane. */
function drawShine(c, x, y) {
  for (let step = 0; step < 9; step += 1) {
    for (const [offset, wide] of [[0, 2], [5, 1]]) {
      for (let cell = 0; cell < wide; cell += 1) {
        const at = [x + 9 - step + offset + cell, y + step];
        c.dot(at[0], at[1], mix(c.at(at[0], at[1]) || '#2a1b38', '#ffffff', 0.35));
      }
    }
  }
}

function drawBadge(c, x, y, text, fill, ink) {
  const wide = textWidth(text, { font: 'small' }) + 6;
  c.box(x - wide, y, wide, 9, fill, INK);
  write(c, text, x - wide + 3, y + 2, { font: 'small', color: ink });
}

const svgOf = (c, words) => `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    ${STYLE}
    ${c.svg({ size: CELL })}
    ${words}
    <text x="600" y="674" text-anchor="middle" class="small">Runner breads. They change the look, not the game.</text>
  </svg>`;

/** The largest size, up to `most`, at which a text fits. */
const sizeFor = (text, width, most) => Math.min(most, Math.floor(width / emsOf(text)));

/** @param {{ items: Array<{ bread: any, price: number, owned: boolean }>, title?: string, gift?: boolean }} view */
function renderShelf({ items, title = "Today's shelf", gift = false }) {
  const c = createCanvas(ROOM.width, ROOM.height);
  let words = drawShop(c, title);
  items.forEach(({ bread, price, owned }, index) => {
    const left = 7 + index * 63;
    const middle = left + 30;
    const light = glowOf(bread);
    drawCase(c, left, 21, 60, 53);
    drawBread(c, bread, middle, 67, 3);
    drawShine(c, left + 5, 26);
    if (owned) drawBadge(c, left + 61, 20, gift ? 'Taken' : 'Yours', '#5fc49a', INK);
    else if (price < bread.price) drawBadge(c, left + 61, 20, 'Sale', GOLD, INK);
    const x = middle * CELL;
    const tag = owned
      ? `<text x="${x}" y="580" text-anchor="middle" class="price" font-size="28" style="fill:#7be0a5">${gift ? 'They have it' : 'Yours already'}</text>`
      : `<text x="${x}" y="${price < bread.price ? 572 : 580}" text-anchor="middle" class="price" font-size="30">${amount(price)} BREAD</text>
        ${price < bread.price ? `<text x="${x}" y="598" text-anchor="middle" class="was">${amount(bread.price)}</text>` : ''}`;
    words += `${panel(left * CELL, 452, 360, 164, '#2b1f33', '#7d5a4a')}
      <text x="${x}" y="496" text-anchor="middle" class="name" font-size="${sizeFor(bread.name, 330, 30)}">${escapeXml(bread.name)}</text>
      <text x="${x}" y="528" text-anchor="middle" class="rarity" fill="${light}">${escapeXml(bread.rarity.toUpperCase())}</text>
      ${tag}`;
  });
  return toPng(svgOf(c, words));
}

/**
 * One bread, large, beside up to four lines about it.
 * @param {{ bread: any, title: string, price?: number, lines: string[] }} view
 */
function renderBread({ bread, title, price, lines }) {
  const c = createCanvas(ROOM.width, ROOM.height);
  const light = glowOf(bread);
  let words = drawShop(c, title === bread.name ? 'Bread shop' : fit(title, 24));
  drawCase(c, 7, 21, 82, 80);
  drawBread(c, bread, 48, 92, 5);
  drawShine(c, 13, 27);
  const x = 602;
  const first = price === undefined ? 330 : 390;
  words += `${panel(564, 126, 594, 480, '#2b1f33', '#7d5a4a')}
    <text x="${x}" y="184" class="rarity" fill="${light}">${escapeXml(bread.rarity.toUpperCase())}</text>
    <text x="${x}" y="240" class="name" font-size="${sizeFor(bread.name, 520, 48)}">${escapeXml(bread.name)}</text>
    ${price === undefined ? '' : `<text x="${x}" y="308" class="price" font-size="42">${amount(price)} BREAD</text>`}
    <rect x="${x}" y="${first - 50}" width="518" height="6" fill="#4d3a58"/>
    ${lines.map((line, index) => `<text x="${x}" y="${first + 8 + index * 46}" class="line" font-size="25">${escapeXml(fit(line, 20.5))}</text>`).join('')}`;
  return toPng(svgOf(c, words));
}

module.exports = { renderShelf, renderBread };
