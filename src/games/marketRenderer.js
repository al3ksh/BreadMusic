// @ts-check
const sharp = require('sharp');
const { renderBrandMark } = require('./brandAssets');

const WIDTH = 1200;
const HEIGHT = 900;
const ROW_TOP = 118;
const ROW_HEIGHT = 112;
const CHART = { x: 500, width: 250, height: 62, hours: 48 };
const UP = '#61d59b';
const DOWN = '#ef6877';
const FLAT = '#aaa5b6';

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function truncate(value, maxLength) {
  const text = String(value ?? '');
  return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
}

const whole = (value) => new Intl.NumberFormat('en-US').format(value);
const signed = (value) => `${value > 0 ? '+' : ''}${whole(value)}`;
const tone = (value) => (value > 0 ? UP : value < 0 ? DOWN : FLAT);
const percent = (change) => {
  const rounded = Math.round(change * 1000) / 10;
  return { text: `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}% in a day`, color: tone(rounded) };
};

/** The last two days, scaled to their own range but never so tight that a ripple looks like a cliff. */
function sparkline(history, top, color) {
  const points = history.slice(-CHART.hours);
  if (points.length < 2) return '';
  const low = Math.min(...points);
  const high = Math.max(...points);
  const middle = (low + high) / 2;
  const span = Math.max(high - low, middle * 0.02);
  const line = points.map((price, index) => {
    const x = CHART.x + (index / (points.length - 1)) * CHART.width;
    const y = top + CHART.height / 2 - ((price - middle) / span) * CHART.height;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const [lastX, lastY] = line.at(-1).split(',');
  return `<polyline points="${line.join(' ')}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${lastX}" cy="${lastY}" r="5" fill="${color}"/>`;
}

function row(company, index) {
  const top = ROW_TOP + index * ROW_HEIGHT;
  const change = percent(company.change);
  const holding = company.shares
    ? `<text x="1140" y="${top + 46}" text-anchor="end" class="value">${company.shares} shares</text>
      <text x="1140" y="${top + 76}" text-anchor="end" class="small" fill="${tone(company.profit)}">${signed(company.profit)} BREAD</text>`
    : `<text x="1140" y="${top + 60}" text-anchor="end" class="small" fill="#6f697e">none held</text>`;
  return `<rect x="34" y="${top + 6}" width="1132" height="${ROW_HEIGHT - 12}" rx="16" fill="#15141b" stroke="#292631"/>
    <text x="58" y="${top + 48}" class="name">${escapeXml(truncate(company.name, 26))}</text>
    <text x="58" y="${top + 78}" class="blurb">${escapeXml(truncate(company.blurb, 48))}</text>
    ${sparkline(company.history, top + 25, change.color)}
    <text x="930" y="${top + 50}" text-anchor="end" class="price">${company.price.toFixed(2)}</text>
    <text x="930" y="${top + 78}" text-anchor="end" class="small" fill="${change.color}">${change.text}</text>
    ${holding}`;
}

function headlines(news) {
  const top = ROW_TOP + 5 * ROW_HEIGHT + 40;
  const lines = news.length
    ? news.map((item, index) => {
      const y = top + 34 + index * 34;
      return `<circle cx="52" cy="${y - 6}" r="6" fill="${tone(item.move)}"/>
        <text x="72" y="${y}" class="news">${escapeXml(truncate(item.text, 90))}</text>`;
    }).join('')
    : `<text x="46" y="${top + 34}" class="news">Nothing has happened. Nobody is complaining.</text>`;
  return `<text x="46" y="${top}" class="eyebrow">LATEST HEADLINES</text>
    <text x="1154" y="${top}" text-anchor="end" class="blurb">Charts show the last two days.</text>${lines}`;
}

/** @param {{ companies: any[], news: any[], paper: number, realized: number }} board what market.view returns */
function buildMarketSvg(board, username) {
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="brandLogoClip"><circle cx="58" cy="54" r="24"/></clipPath>
      <style>
        text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
        .eyebrow { font-size: 18px; font-weight: 700; letter-spacing: 2px; fill: #a9a4bb; }
        .title { font-size: 34px; font-weight: 800; fill: #f4f2f8; }
        .name { font-size: 27px; font-weight: 800; fill: #f4f2f8; }
        .blurb { font-size: 17px; font-weight: 500; fill: #8f899e; }
        .price { font-size: 34px; font-weight: 800; fill: #f4f2f8; }
        .value { font-size: 23px; font-weight: 800; fill: #f4f2f8; }
        .small { font-size: 18px; font-weight: 700; }
        .news { font-size: 21px; font-weight: 500; fill: #d5d1df; }
      </style>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" rx="28" fill="#0c0c10"/>
    <rect x="2" y="2" width="${WIDTH - 4}" height="${HEIGHT - 4}" rx="26" fill="#111116" stroke="#302c3f" stroke-width="2"/>
    ${renderBrandMark()}
    <text x="96" y="47" class="eyebrow">BREAD EXCHANGE</text><text x="96" y="80" class="title">The Market</text>
    <text x="760" y="47" text-anchor="end" class="eyebrow">ON PAPER</text><text x="760" y="80" text-anchor="end" class="title" style="fill:${tone(board.paper)}">${signed(board.paper)}</text>
    <text x="930" y="47" text-anchor="end" class="eyebrow">SOLD SO FAR</text><text x="930" y="80" text-anchor="end" class="title" style="fill:${tone(board.realized)}">${signed(board.realized)}</text>
    <text x="1154" y="47" text-anchor="end" class="eyebrow">TRADER</text><text x="1154" y="80" text-anchor="end" class="value">${escapeXml(truncate(username, 15))}</text>
    ${board.companies.map(row).join('')}
    ${headlines(board.news)}
  </svg>`;
}

async function renderMarketImage(board, username) {
  return sharp(Buffer.from(buildMarketSvg(board, username))).png({ compressionLevel: 9 }).toBuffer();
}

module.exports = { WIDTH, HEIGHT, buildMarketSvg, renderMarketImage };
