// @ts-check
const sharp = require('sharp');
const { escapeXml, toast, truncate } = require('./arcadeVisuals');
const { renderBrandMark } = require('./brandAssets');

const WIDTH = 1200;
const HEIGHT = 700;
// About 100 by 100, around 0,0.
const SUIT_PATHS = {
  '♠': 'M0-50 C14-24 48-10 48 18 C48 40 20 46 8 28 C9 40 14 47 20 51 H-20 C-14 47-9 40-8 28 C-20 46-48 40-48 18 C-48-10-14-24 0-50Z',
  '♥': 'M0 50 C-14 26-50 10-50-18 C-50-46-12-52 0-24 C12-52 50-46 50-18 C50 10 14 26 0 50Z',
  '♦': 'M0-52 L40 0 L0 52 L-40 0Z',
  '♣': 'M0-50 C22-50 32-26 18-10 C40-16 52 2 46 18 C40 36 16 36 8 22 C9 38 14 46 20 51 H-20 C-14 46-9 38-8 22 C-16 36-40 36-46 18 C-52 2-40-16-18-10 C-32-26-22-50 0-50Z',
};
// What the toast on a picture card wears.
const HEADWEAR = {
  K: '<path d="M-48-62 L-54-112 L-26-86 L0-120 L26-86 L54-112 L48-62Z" fill="#e9b949" stroke="#a8722b" stroke-width="5" stroke-linejoin="round"/><circle cy="-78" r="7" fill="#d84a5b"/>',
  Q: '<path d="M-42-62 Q0-84 42-62 L34-92 L16-80 L0-108 L-16-80 L-34-92Z" fill="#e59ac0" stroke="#a8557f" stroke-width="5" stroke-linejoin="round"/>',
  J: '<path d="M-52-60 C-54-108 46-116 54-66Z" fill="#7769d6" stroke="#40368c" stroke-width="5"/><path d="M34-92 C50-128 70-126 66-104 C60-92 50-88 40-82Z" fill="#61d59b"/>',
};

function compactNumber(value) {
  return new Intl.NumberFormat('en-US').format(Math.max(0, Number(value) || 0));
}

function cardColor(suit) {
  return suit === '♥' || suit === '♦' ? '#dc5d6b' : '#1a1a22';
}

function renderCard(card, x, y, hidden = false) {
  if (hidden) {
    return `
      <g transform="translate(${x} ${y})" filter="url(#cardShadow)">
        <rect width="112" height="154" rx="12" fill="#6256bb"/>
        <rect x="7" y="7" width="98" height="140" rx="8" fill="none" stroke="#aaa2f5" stroke-width="3"/>
        <g transform="translate(56 78) scale(0.46)">${toast()}</g>
      </g>`;
  }

  const color = cardColor(card.suit);
  const rank = escapeXml(card.rank);
  const suit = (scale) => `<path d="${SUIT_PATHS[card.suit] || ''}" fill="${color}" transform="scale(${scale})"/>`;
  const corner = `<text x="${card.rank === '10' ? 23 : 21}" y="35" text-anchor="middle" class="card-rank" fill="${color}">${rank}</text>`;
  const picture = HEADWEAR[card.rank]
    ? `<g transform="translate(62 100) scale(0.42)">${toast()}${HEADWEAR[card.rank]}</g>`
    : `<g transform="translate(62 90)">${suit(card.rank === 'A' ? 0.68 : 0.54)}</g>`;
  return `
    <g transform="translate(${x} ${y})" filter="url(#cardShadow)">
      <rect width="112" height="154" rx="12" fill="#f7f2ea" stroke="#d8d5d2" stroke-width="2"/>
      ${picture}${corner}<g transform="translate(21 54)">${suit(0.22)}</g>
      ${HEADWEAR[card.rank] ? '' : `<g transform="translate(112 154) rotate(180)">${corner}</g>`}
    </g>`;
}

function renderHand(cards, y, hideSecondCard) {
  const count = Math.max(1, cards.length);
  const availableWidth = 770;
  const spacing = count <= 6 ? 128 : Math.max(58, (availableWidth - 112) / (count - 1));
  const totalWidth = 112 + spacing * (count - 1);
  const startX = 600 - totalWidth / 2;

  return cards
    .map((card, index) => renderCard(card, Math.round(startX + index * spacing), y, hideSecondCard && index === 1))
    .join('');
}

function outcome(game) {
  if (!game.finished) {
    return { label: 'YOUR TURN', detail: 'Hit, stand, or double down', color: '#8f82eb' };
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
  const bet = compactNumber(game.bet);
  const payout = game.finished ? `${compactNumber(game.winnings)} BREAD` : 'Not yet';
  const dealerDisplay = game.finished ? dealerValue : '?';

  return `
  <svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="brandLogoClip"><circle cx="58" cy="54" r="24"/></clipPath>
      <filter id="cardShadow" x="-30%" y="-20%" width="160%" height="170%">
        <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#000000" flood-opacity="0.35"/>
      </filter>
      <linearGradient id="tableGlow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1b1926"/>
        <stop offset="0.55" stop-color="#111116"/>
        <stop offset="1" stop-color="#17151f"/>
      </linearGradient>
      <style>
        text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
        .eyebrow { font-size: 18px; font-weight: 700; letter-spacing: 2px; fill: #a9a4bb; }
        .title { font-size: 34px; font-weight: 800; fill: #f4f2f8; }
        .hand-label { font-size: 20px; font-weight: 700; fill: #b4afc2; }
        .value { font-size: 46px; font-weight: 900; fill: #f4f2f8; }
        .card-rank { font-size: 28px; font-weight: 800; }
        .status { font-size: 26px; font-weight: 850; }
        .status-detail { font-size: 17px; font-weight: 500; fill: #aba6b8; }
        .metric-label { font-size: 15px; font-weight: 750; letter-spacing: 1.5px; fill: #8f899e; }
        .metric-value { font-size: 24px; font-weight: 800; fill: #f4f2f8; }
      </style>
    </defs>

    <rect width="1200" height="700" rx="28" fill="#0c0c10"/>
    <rect x="2" y="2" width="1196" height="696" rx="26" fill="url(#tableGlow)" stroke="#302c3f" stroke-width="2"/>
    ${renderBrandMark()}
    <text x="96" y="47" class="eyebrow">BREAD ARCADE</text>
    <text x="96" y="76" class="title">Blackjack</text>
    <text x="1138" y="49" text-anchor="end" class="eyebrow">PLAYER</text>
    <text x="1138" y="78" text-anchor="end" class="title">${escapeXml(truncate(username, 22))}</text>

    <line x1="46" y1="102" x2="1154" y2="102" stroke="#302c3f" stroke-width="2"/>

    <text x="84" y="150" class="hand-label">DEALER</text>
    <rect x="82" y="168" width="104" height="70" rx="20" fill="#24212e" stroke="#383345" stroke-width="2"/>
    <text x="134" y="219" text-anchor="middle" class="value">${dealerDisplay}</text>
    ${renderHand(game.dealer, 128, !game.finished)}

    <rect x="355" y="314" width="490" height="80" rx="18" fill="#17151e" stroke="${state.color}" stroke-width="2"/>
    <text x="600" y="347" text-anchor="middle" class="status" fill="${state.color}">${escapeXml(state.label)}</text>
    <text x="600" y="376" text-anchor="middle" class="status-detail">${escapeXml(truncate(state.detail, 58))}</text>

    <text x="84" y="446" class="hand-label">YOU</text>
    <rect x="82" y="464" width="104" height="70" rx="20" fill="#29253a" stroke="${game.finished ? state.color : '#6f63c9'}" stroke-width="3"/>
    <text x="134" y="515" text-anchor="middle" class="value">${playerValue}</text>
    ${renderHand(game.player, 424, false)}

    <rect x="46" y="612" width="1108" height="58" rx="16" fill="#111116" stroke="#292631"/>
    <text x="78" y="637" class="metric-label">BET</text>
    <text x="78" y="661" class="metric-value">${bet} BREAD</text>
    <line x1="360" y1="625" x2="360" y2="657" stroke="#302c3f" stroke-width="2"/>
    <text x="400" y="637" class="metric-label">PAYOUT</text>
    <text x="400" y="661" class="metric-value">${payout}</text>
    <line x1="760" y1="625" x2="760" y2="657" stroke="#302c3f" stroke-width="2"/>
    <text x="800" y="637" class="metric-label">BALANCE</text>
    <text x="800" y="661" class="metric-value">${compactNumber(balance)} BREAD</text>
  </svg>`;
}

async function renderBlackjackImage(input) {
  const svg = buildBlackjackSvg(input);
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

module.exports = {
  WIDTH,
  HEIGHT,
  buildBlackjackSvg,
  renderBlackjackImage,
};
