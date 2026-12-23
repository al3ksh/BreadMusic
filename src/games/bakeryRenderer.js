// @ts-check
const sharp = require('sharp');
const { renderBrandMark } = require('./brandAssets');
const { UPGRADES } = require('./bakery');

const WIDTH = 1200;
const HEIGHT = 700;

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function truncate(value, maxLength) {
  const chars = [...String(value ?? '')];
  return chars.length > maxLength ? `${chars.slice(0, maxLength - 1).join('')}...` : chars.join('');
}

const number = (value) => new Intl.NumberFormat('en-US').format(value);

function duration(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes}m`;
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

function loaf(x, y, width) {
  const scale = width / 60;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(3)})">
    <path d="M2 34 V22 C2 8 16 2 30 2 C44 2 58 8 58 22 V34 Q58 38 54 38 H6 Q2 38 2 34Z" fill="#e9bb63" stroke="#a9742c" stroke-width="3"/>
    <path d="M18 10 q6 7 2 15 M32 7 q6 8 2 17 M45 11 q5 7 1 13" fill="none" stroke="#fff0c4" stroke-width="4" stroke-linecap="round"/>
  </g>`;
}

function room() {
  return `<g>
    <rect x="34" y="120" width="740" height="546" rx="22" fill="#3b2b35"/>
    <path d="M34 560 H774 V644 Q774 666 752 666 H56 Q34 666 34 644Z" fill="#6d4a35"/>
    <path d="M34 596 H774 M34 632 H774 M190 560 V596 M520 560 V596 M330 596 V632 M660 596 V632 M140 632 V666 M470 632 V666" stroke="#57392a" stroke-width="3"/>
    <rect x="34" y="552" width="740" height="10" fill="#8a6247"/>
    <rect x="340" y="152" width="120" height="124" rx="12" fill="#1d2547" stroke="#c79a6b" stroke-width="10"/>
    <path d="M400 156 V272 M345 214 H455" stroke="#c79a6b" stroke-width="6"/>
    <circle cx="432" cy="184" r="14" fill="#ffe6a8"/>
    <circle cx="364" cy="178" r="3" fill="#fff"/><circle cx="380" cy="244" r="2" fill="#fff"/><circle cx="436" cy="250" r="3" fill="#fff"/>
  </g>`;
}

// Grows with every level; a second door at 4, a bread rack on top at 7, gold trim at 10.
function oven(level, baking) {
  const width = 170 + level * 11;
  const height = 180 + level * 13;
  const x = 60;
  const y = 562 - height;
  const trim = level >= 10 ? '#f2c75c' : '#d9a074';
  const doors = level >= 4 ? 2 : 1;
  const doorWidth = (width - 36 - (doors - 1) * 12) / doors;
  const doorHeight = height * 0.4;
  const door = (index) => {
    const left = x + 18 + index * (doorWidth + 12);
    const top = y + height * 0.34;
    const fire = baking
      ? `<rect x="${left + 10}" y="${top + 10}" width="${doorWidth - 20}" height="${doorHeight - 20}" rx="10" fill="#f28c38"/>
        <ellipse cx="${left + doorWidth / 2}" cy="${top + doorHeight - 16}" rx="${doorWidth / 2 - 16}" ry="13" fill="#ffd36b"/>
        ${loaf(left + doorWidth / 2 - 24, top + doorHeight / 2 - 12, 48)}`
      : `<rect x="${left + 10}" y="${top + 10}" width="${doorWidth - 20}" height="${doorHeight - 20}" rx="10" fill="#2a2029"/>`;
    return `<rect x="${left}" y="${top}" width="${doorWidth}" height="${doorHeight}" rx="16" fill="#4a3038" stroke="${trim}" stroke-width="5"/>${fire}`;
  };
  const rack = level >= 7
    ? [0, 1, 2].map((i) => loaf(x + width / 2 - 78 + i * 54, y - 32, 48)).join('')
    : '';
  const knobs = Array.from({ length: Math.min(6, 1 + Math.floor(level / 2)) }, (_, i) => (
    `<circle cx="${x + 34 + i * 28}" cy="${y + height * 0.2}" r="9" fill="${trim}"/>`
  )).join('');
  return `<g>
    <rect x="${x + width - 58}" y="126" width="34" height="${y - 116}" fill="#70505a"/>
    <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="28" fill="#a4545a" stroke="#6f343d" stroke-width="6"/>
    <rect x="${x + 14}" y="${y + 12}" width="${width - 28}" height="${height * 0.16}" rx="12" fill="#874149"/>
    ${knobs}
    ${Array.from({ length: doors }, (_, i) => door(i)).join('')}
    <rect x="${x + 22}" y="${y + height - 38}" width="${width - 44}" height="14" rx="7" fill="${trim}"/>
    ${rack}
  </g>`;
}

// One more board each level, and the loaves on it follow how full the shelf is.
function shelf(level, fill, ready) {
  const boards = level + 1;
  const x = 486;
  const width = 264;
  const top = 140;
  const gap = 250 / boards;
  const slots = boards * 4;
  const loaves = ready > 0 ? Math.max(1, Math.round(fill * slots)) : 0;
  const rows = Array.from({ length: boards }, (_, row) => {
    const y = top + gap * (row + 1);
    return `<rect x="${x}" y="${y}" width="${width}" height="9" rx="4" fill="#c79a6b"/>`;
  }).join('');
  // Filled from the bottom board up.
  const bread = Array.from({ length: Math.min(slots, loaves) }, (_, i) => {
    const row = boards - 1 - Math.floor(i / 4);
    const size = Math.min(56, (gap - 6) * 1.5);
    return loaf(x + 12 + (i % 4) * 61 + (56 - size) / 2, top + gap * (row + 1) - size * 0.64, size);
  }).join('');
  return `<g>
    <rect x="${x - 8}" y="${top - 8}" width="12" height="278" rx="6" fill="#9c714f"/>
    <rect x="${x + width - 4}" y="${top - 8}" width="12" height="278" rx="6" fill="#9c714f"/>
    ${rows}${bread}
  </g>`;
}

// Bigger with each level: a second speaker at 2, an aerial at 3, notes from 4, gold at 5.
function radio(level) {
  const width = 112 + level * 14;
  const height = 64 + level * 6;
  const x = 608 - width / 2;
  const y = 556 - height;
  const body = level >= 5 ? '#e9bb63' : '#7164cf';
  const speaker = (cx) => `<circle cx="${cx}" cy="${y + height / 2}" r="${height * 0.3}" fill="#24202f" stroke="#f4f2f8" stroke-width="3"/>
    <circle cx="${cx}" cy="${y + height / 2}" r="${height * 0.09}" fill="#f4f2f8"/>`;
  const note = (nx, ny) => `<path d="M${nx} ${ny} v-24 l16 -5 v23" fill="none" stroke="#c9c2ff" stroke-width="4"/>
    <circle cx="${nx - 5}" cy="${ny}" r="6" fill="#c9c2ff"/><circle cx="${nx + 11}" cy="${ny - 6}" r="6" fill="#c9c2ff"/>`;
  return `<g>
    <rect x="506" y="556" width="204" height="12" rx="5" fill="#c79a6b"/>
    <path d="M524 568 V618 M692 568 V618" stroke="#9c714f" stroke-width="10" stroke-linecap="round"/>
    ${level >= 3 ? `<path d="M${x + width - 22} ${y} l30 -38" stroke="#d8d4de" stroke-width="4" stroke-linecap="round"/><circle cx="${x + width + 8}" cy="${y - 38}" r="5" fill="#ef6877"/>` : ''}
    <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="16" fill="${body}" stroke="#2c2640" stroke-width="5"/>
    ${speaker(x + height * 0.45)}
    ${level >= 2 ? speaker(x + width - height * 0.45) : ''}
    <rect x="${x + width / 2 - 14}" y="${y + 16}" width="28" height="10" rx="5" fill="#f4f2f8"/>
    ${level >= 4 ? note(x + 8, y - 22) : ''}${level >= 5 ? note(x + width / 2, y - 34) : ''}
  </g>`;
}

const EFFECT = {
  oven: (value) => `${value} an hour`,
  shelf: (value) => `holds ${value} hours`,
  radio: (value) => `+${Math.round(value * 100)}% while listening`,
};
const NAMES = { oven: 'Oven', shelf: 'Shelf', radio: 'Radio' };

function upgradeRow(kind, level, next, y) {
  const now = EFFECT[kind](UPGRADES[kind][level - 1].value);
  return `<rect x="798" y="${y}" width="368" height="78" rx="14" fill="#15141b" stroke="#302c3f"/>
    <text x="818" y="${y + 31}" class="name">${NAMES[kind]} ${level}</text>
    <text x="1146" y="${y + 31}" text-anchor="end" class="detail">${escapeXml(now)}</text>
    <text x="818" y="${y + 61}" class="detail">${next ? escapeXml(`Next: ${EFFECT[kind](next.value)}`) : 'As good as it gets'}</text>
    <text x="1146" y="${y + 61}" text-anchor="end" class="price" fill="${next?.affordable ? '#61d59b' : '#a9a4bb'}">${next ? `${number(next.price)} BREAD` : 'MAX'}</text>`;
}

/**
 * @param {{ view: any, username: string, now?: number }} input
 */
function buildBakerySvg({ view, username, now = Date.now() }) {
  const { levels, full, fill, ready, capacity, next } = view;
  const status = full ? 'Shelf full. The oven is resting.' : `Full in ${duration(view.fullAt - now)}`;
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="brandLogoClip"><circle cx="58" cy="54" r="24"/></clipPath>
      <style>
        text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
        .eyebrow { font-size: 18px; font-weight: 700; letter-spacing: 2px; fill: #a9a4bb; }
        .title { font-size: 34px; font-weight: 800; fill: #f4f2f8; }
        .big { font-size: 44px; font-weight: 850; fill: #f4f2f8; }
        .name { font-size: 22px; font-weight: 800; fill: #f4f2f8; }
        .detail { font-size: 17px; font-weight: 500; fill: #aaa5b6; }
        .price { font-size: 19px; font-weight: 800; }
      </style>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" rx="28" fill="#0c0c10"/>
    <rect x="2" y="2" width="1196" height="696" rx="26" fill="#14131b" stroke="#302c3f" stroke-width="2"/>
    ${renderBrandMark()}
    <text x="96" y="47" class="eyebrow">BREAD BAKERY</text><text x="96" y="80" class="title">${escapeXml(truncate(username, 22))}</text>
    <text x="1166" y="47" text-anchor="end" class="eyebrow">IN HAND</text><text x="1166" y="80" text-anchor="end" class="title">${number(view.balance)}</text>
    ${room()}
    ${oven(levels.oven, !full)}
    ${shelf(levels.shelf, fill, ready)}
    ${radio(levels.radio)}
    <rect x="798" y="120" width="368" height="260" rx="18" fill="#1d1b26" stroke="${full ? '#e9bb63' : '#302c3f'}" stroke-width="2"/>
    <text x="820" y="158" class="eyebrow">ON THE SHELF</text>
    <text x="820" y="212" class="big">${number(ready)}<tspan class="detail" dx="10">of ${number(capacity)} BREAD</tspan></text>
    <rect x="820" y="236" width="324" height="18" rx="9" fill="#302c3f"/>
    ${fill > 0 ? `<rect x="820" y="236" width="${Math.max(18, 324 * fill).toFixed(1)}" height="18" rx="9" fill="#e9bb63"/>` : ''}
    <text x="820" y="288" class="name">${escapeXml(status)}</text>
    <text x="820" y="326" class="detail">${view.rate} BREAD an hour, ${view.hours} hours of room</text>
    <text x="820" y="356" class="detail">Radio: +${Math.round(view.bonus * 100)}% while you listen with Bread</text>
    ${['oven', 'shelf', 'radio'].map((kind, i) => upgradeRow(kind, levels[kind], next[kind], 408 + i * 88)).join('')}
  </svg>`;
}

async function renderBakeryImage(input) {
  return sharp(Buffer.from(buildBakerySvg(input))).png({ compressionLevel: 9 }).toBuffer();
}

module.exports = { buildBakerySvg, renderBakeryImage, duration };
