// @ts-check
// The shop's image cards, in the same look as the arcade ones. Breads are drawn square by square.
const sharp = require('sharp');
const { renderBrandMark } = require('./brandAssets');
const { PALETTE } = require('./breadArt');

const WIDTH = 1200;
const HEIGHT = 700;
const OUTLINE = '#0b0a12';

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

// Cuts by rough width in ems, not by letters: a name made of W's is twice as wide as most.
function fit(value, maxEm) {
  const letters = [...String(value ?? '')];
  const widthOf = (letter) => {
    if (/[ilIjtf.,:;'!| ]/.test(letter)) return 0.35;
    if (/[a-z0-9]/.test(letter) && !/[mw]/.test(letter)) return 0.58;
    return /[A-LN-VX-Z]/.test(letter) ? 0.72 : 1;
  };
  let used = 0;
  const end = letters.findIndex((letter) => (used += widthOf(letter)) > maxEm);
  return end === -1 ? letters.join('') : `${letters.slice(0, Math.max(0, end - 1)).join('')}...`;
}

const amount = (value) => new Intl.NumberFormat('en-US').format(value);

/** A bread with the dark line round it that the runner gives it. */
function breadSvg(bread, x, y, scale) {
  const solid = (column, row) => (bread.rows[row]?.[column] ?? '.') !== '.';
  let squares = '';
  for (let row = -1; row <= bread.rows.length; row += 1) {
    for (let column = -1; column <= bread.rows[0].length; column += 1) {
      let fill = null;
      if (solid(column, row)) fill = PALETTE[bread.rows[row][column]];
      else if (solid(column - 1, row) || solid(column + 1, row) || solid(column, row - 1) || solid(column, row + 1)) fill = OUTLINE;
      if (fill) squares += `<rect x="${x + column * scale}" y="${y + row * scale}" width="${scale}" height="${scale}" fill="${fill}"/>`;
    }
  }
  return `<g shape-rendering="crispEdges">${squares}</g>`;
}

function frame(title, detail, body, footer) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs>
      <clipPath id="brandLogoClip"><circle cx="58" cy="54" r="24"/></clipPath>
      <linearGradient id="surface" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1b1926"/><stop offset="0.55" stop-color="#111116"/><stop offset="1" stop-color="#17151f"/>
      </linearGradient>
    </defs>
    <style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; fill: #f4f2f8; }
      .eyebrow { font-size: 18px; font-weight: 700; letter-spacing: 2px; fill: #a9a4bb; }
      .title { font-size: 34px; font-weight: 800; }
      .detail { font-size: 20px; fill: #aaa5b6; }
      .name { font-size: 28px; font-weight: 800; }
      .price { font-size: 30px; font-weight: 800; fill: #e9bb63; }
      .was { font-size: 20px; fill: #7f7a8e; text-decoration: line-through; }
    </style>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#0c0c10"/>
    <rect x="10" y="10" width="${WIDTH - 20}" height="${HEIGHT - 20}" rx="28" fill="url(#surface)" stroke="#302c3f" stroke-width="2"/>
    ${renderBrandMark()}
    <text x="100" y="47" class="eyebrow">BREAD SHOP</text>
    <text x="100" y="82" class="title">${escapeXml(title)}</text>
    <text x="${WIDTH - 40}" y="66" text-anchor="end" class="detail">${escapeXml(detail)}</text>
    ${body}
    <text x="40" y="662" class="detail">${escapeXml(footer)}</text>
  </svg>`;
}

function toPng(svg) {
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

/** @param {{ items: Array<{ bread: any, price: number, owned: boolean }>, title?: string }} view */
function renderShelf({ items, title = "Today's shelf" }) {
  const cards = items.map(({ bread, price, owned }, index) => {
    const left = 40 + index * 380;
    const middle = left + 180;
    const tag = owned
      ? `<text x="${middle}" y="578" text-anchor="middle" class="price" style="fill:#5fc49a">Yours already</text>`
      : `<text x="${middle}" y="578" text-anchor="middle" class="price">${amount(price)} BREAD</text>
         <text x="${middle}" y="608" text-anchor="middle" class="was">${amount(bread.price)}</text>`;
    return `<rect x="${left}" y="120" width="360" height="505" rx="22" fill="#15131d" stroke="#302c3f" stroke-width="2"/>
      ${breadSvg(bread, middle - 132, 165, 22)}
      <text x="${middle}" y="500" text-anchor="middle" class="name">${escapeXml(bread.name)}</text>
      <text x="${middle}" y="532" text-anchor="middle" class="eyebrow">${escapeXml(bread.rarity.toUpperCase())}</text>
      ${tag}`;
  }).join('');
  return toPng(frame(title, '15% off until midnight UTC', cards, 'Runner breads. They change the look, not the game.'));
}

/**
 * One bread, large, beside up to four lines about it.
 * @param {{ bread: any, title: string, price?: number, lines: string[] }} view
 */
function renderBread({ bread, title, price, lines }) {
  const tag = price === undefined ? '' : `<text x="640" y="300" class="price" style="font-size:44px">${amount(price)} BREAD</text>`;
  const text = lines.map((line, index) => `<text x="640" y="${380 + index * 46}" class="detail" style="font-size:26px">${escapeXml(fit(line, 20))}</text>`).join('');
  const body = `<rect x="40" y="120" width="540" height="505" rx="22" fill="#15131d" stroke="#302c3f" stroke-width="2"/>
    ${breadSvg(bread, 130, 165, 30)}
    <text x="640" y="175" class="eyebrow">${escapeXml(bread.rarity.toUpperCase())}</text>
    <text x="640" y="230" class="name" style="font-size:44px">${escapeXml(bread.name)}</text>
    ${tag}${text}`;
  return toPng(frame(fit(title, 26), 'Looks only', body, 'Runner breads. They change the look, not the game.'));
}

module.exports = { renderShelf, renderBread, breadSvg };
