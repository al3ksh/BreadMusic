// @ts-check
const sharp = require('sharp');
const { renderBrandMark } = require('./brandAssets');
const { CLIPS, escapeXml, truncate, visual } = require('./arcadeVisuals');

const WIDTH = 1200;
const HEIGHT = 700;

function compactNumber(value) {
  return new Intl.NumberFormat('en-US').format(Math.max(0, Number(value) || 0));
}

function metric(label, value, x, divider) {
  return `
    <text x="${x}" y="625" class="metric-label">${escapeXml(label)}</text>
    <text x="${x}" y="654" class="metric-value">${escapeXml(value)}</text>
    ${divider ? `<line x1="${x - 26}" y1="616" x2="${x - 26}" y2="654" stroke="#302c3f" stroke-width="2"/>` : ''}`;
}

/**
 * `view` draws only one part of the card at a given size, without the header and the metrics.
 * Animations use it so they do not have to draw the whole card for every frame.
 * @param {any} input
 * @param {{ x: number, y: number, width: number, height: number, scale: number, partial?: boolean } | null} [view]
 */
function buildArcadeSvg({ type, title, username, status, detail, accent = '#8f82eb', data = {}, metrics = [] }, view = null) {
  const normalizedMetrics = metrics.slice(0, 3);
  const partial = Boolean(view?.partial);
  const area = view || { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 };
  return `<svg width="${Math.round(area.width * area.scale)}" height="${Math.round(area.height * area.scale)}" viewBox="${area.x} ${area.y} ${area.width} ${area.height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="brandLogoClip"><circle cx="58" cy="54" r="24"/></clipPath>
      ${CLIPS.trim()}
      <linearGradient id="surface" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b1926"/><stop offset="0.55" stop-color="#111116"/><stop offset="1" stop-color="#17151f"/></linearGradient>
      <style>
        text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
        .eyebrow { font-size: 18px; font-weight: 700; letter-spacing: 2px; fill: #a9a4bb; }
        .title { font-size: 34px; font-weight: 800; fill: #f4f2f8; }
        .status { font-size: 27px; font-weight: 850; }
        .detail { font-size: 18px; font-weight: 500; fill: #aaa5b6; }
        .metric-label { font-size: 15px; font-weight: 750; letter-spacing: 1.5px; fill: #8f899e; }
        .metric-value { font-size: 24px; font-weight: 800; fill: #f4f2f8; }
        .owner { font-size: 30px; font-weight: 800; fill: #f4f2f8; }
      </style>
    </defs>
    <rect width="1200" height="700" rx="28" fill="#0c0c10"/>
    <rect x="2" y="2" width="1196" height="696" rx="26" fill="url(#surface)" stroke="#302c3f" stroke-width="2"/>
    ${partial ? '' : `${renderBrandMark()}
    <text x="96" y="47" class="eyebrow">BREAD ARCADE</text><text x="96" y="76" class="title">${escapeXml(title)}</text>
    <text x="1138" y="49" text-anchor="end" class="eyebrow">PLAYER</text><text x="1138" y="78" text-anchor="end" class="title">${escapeXml(truncate(username, 22))}</text>
    <line x1="46" y1="102" x2="1154" y2="102" stroke="#302c3f" stroke-width="2"/>`}
    ${visual(type, data, accent)}
    <rect x="330" y="490" width="540" height="83" rx="18" fill="#17151e" stroke="${accent}" stroke-width="2"/>
    <text x="600" y="524" text-anchor="middle" class="status" fill="${accent}">${escapeXml(status)}</text>
    <text x="600" y="554" text-anchor="middle" class="detail">${escapeXml(truncate(detail, 56))}</text>
    ${partial ? '' : `<rect x="46" y="596" width="1108" height="74" rx="16" fill="#111116" stroke="#292631"/>
    ${normalizedMetrics.map((item, index) => metric(item.label, item.value, 78 + index * 370, index > 0)).join('')}`}
  </svg>`;
}

async function renderArcadeImage(input) {
  return sharp(Buffer.from(buildArcadeSvg(input))).png({ compressionLevel: 9 }).toBuffer();
}

module.exports = { WIDTH, HEIGHT, compactNumber, buildArcadeSvg, renderArcadeImage };
