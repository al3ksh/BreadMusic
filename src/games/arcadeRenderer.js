// @ts-check
const { toPng } = require('./toPng');
const { createCanvas } = require('./pixelArt');
const { CELL, CREAM, GRID, PLATE, backdrop, canSpell, escapeXml, plate, textWidth, truncate, visual, write } = require('./arcadeVisuals');

const WIDTH = 1200;
const HEIGHT = 700;

function compactNumber(value) {
  return new Intl.NumberFormat('en-US').format(Math.max(0, Number(value) || 0));
}

const STYLE = `<style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .player { font-size: 32px; font-weight: 800; fill: ${CREAM}; }
      .owner { font-size: 32px; font-weight: 800; fill: ${CREAM}; }
      .status { font-size: 40px; font-weight: 850; }
      .detail { font-weight: 650; fill: #cfc6ee; }
      .metric-label { font-size: 18px; font-weight: 700; letter-spacing: 1px; fill: #a89dd6; }
      .metric-value { font-size: 27px; font-weight: 800; fill: ${CREAM}; }
    </style>`;

/** How the round ended, in cells from `top`. A name nobody can spell in cells stays ordinary type. */
function resultPlate(c, { status, detail, accent, top, height = 18 }) {
  const label = String(status ?? '');
  const spelled = canSpell(label) && textWidth(label) <= 150;
  const width = Math.max(90, spelled ? textWidth(label) + 14 : 150);
  const left = Math.round(100 - width / 2);
  plate(c, left - 1, top - 1, width + 2, height + 2, '#120c30', '#120c30');
  plate(c, left, top, width, height, PLATE, accent);
  if (spelled) write(c, label, 100, top + 3, { align: 'middle', color: accent });
  return `${spelled ? '' : `<text x="600" y="${(top + 9) * CELL}" text-anchor="middle" class="status" fill="${accent}">${escapeXml(truncate(label, 32))}</text>`}
    <text x="600" y="${(top + height) * CELL - 14}" text-anchor="middle" class="detail" font-size="${height > 16 ? 26 : 21}">${escapeXml(truncate(detail, Math.floor(width * CELL / (height > 16 ? 13.5 : 11))))}</text>`;
}

/** The title and the player above the picture, and up to three numbers under it. */
function frame(c, { title, username, metrics }) {
  write(c, title, 7, 5, { color: CREAM, shade: '#6b3f9c' });
  plate(c, 7, 101, 186, 14, PLATE, '#4a3a8c');
  const items = metrics.slice(0, 3);
  return `<text x="1158" y="66" text-anchor="end" class="player">${escapeXml(truncate(username, 22))}</text>
    ${items.map((item, index) => {
    const x = 72 + index * 372;
    if (index) c.rect(7 + index * 62, 104, 1, 8, '#4a3a8c');
    const value = String(item.value ?? '');
    // The label keeps its size, a long answer gives way to stay in its column.
    const size = Math.min(27, Math.floor((items.length < 3 && index === items.length - 1 ? 700 : 340) / (Math.max(1, value.length) * 0.68)));
    return `<text x="${x}" y="639" class="metric-label">${escapeXml(truncate(item.label, 26))}</text><text x="${x}" y="671" class="metric-value"${size < 27 ? ` style="font-size:${Math.max(17, size)}px"` : ''}>${escapeXml(truncate(value, 34))}</text>`;
  }).join('')}`;
}

function wrap(type, c, text, scale = 1) {
  return `<svg width="${Math.round(WIDTH * scale)}" height="${Math.round(HEIGHT * scale)}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    ${STYLE}
    ${backdrop(type).svg}
    ${c.svg({ size: CELL })}
    ${text}
  </svg>`;
}

/** The card as a drawing, at any size. */
function buildArcadeSvg({ type, title, username, status, detail, accent = '#8f82eb', data = {}, metrics = [] }, scale = 1) {
  const c = createCanvas(GRID.width, GRID.height);
  const text = visual(c, type, data, accent)
    + resultPlate(c, { status, detail, accent, top: 81 })
    + frame(c, { title, username, metrics });
  return wrap(type, c, text, scale);
}

async function renderArcadeImage(input) {
  return toPng(buildArcadeSvg(input));
}

module.exports = { WIDTH, HEIGHT, compactNumber, buildArcadeSvg, frame, renderArcadeImage, resultPlate, wrap };
