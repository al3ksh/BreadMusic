// @ts-check
// The picture in the middle of an arcade card, one function per game. Everything stays between
// STAGE.top and STAGE.bottom, so nothing slides under the result below it.
const { logoDataUri } = require('./brandAssets');

const STAGE = { top: 110, bottom: 474, middle: 292 };
const INK = '#292533';
const CREAM = '#f7f2ea';
const AMBER = '#e9bb63';
const CLIPS = `
      <clipPath id="stageClip"><rect x="42" y="${STAGE.top - 6}" width="1116" height="${STAGE.bottom - STAGE.top + 6}"/></clipPath>
      <clipPath id="coinLogoClip"><circle r="98"/></clipPath>
      ${[0, 1, 2].map((reel) => `<clipPath id="reelClip${reel}"><rect x="${reelX(reel)}" y="140" width="204" height="304" rx="16"/></clipPath>`).join('')}`;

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
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/** A slice of toast with a face, 150 wide and 140 high, around 0,0. */
function toast() {
  return `<path d="M-66 62 V4 C-84-10-84-66-44-66 H44 C84-66 84-10 66 4 V62 C66 68 62 72 56 72 H-56 C-62 72-66 68-66 62Z" fill="#b8752f"/>
    <path d="M-52 54 V-2 C-70-12-68-52-40-52 H40 C68-52 70-12 52-2 V54 C52 57 50 59 47 59 H-47 C-50 59-52 57-52 54Z" fill="#f3cd86"/>
    <path d="M-44-40 H20" stroke="#ffe6b3" stroke-width="8" stroke-linecap="round"/>
    <circle cx="-23" cy="0" r="8" fill="#4a2c14"/><circle cx="23" cy="0" r="8" fill="#4a2c14"/>
    <path d="M-11 15 C-6 24 6 24 11 15" fill="none" stroke="#4a2c14" stroke-width="6" stroke-linecap="round"/>
    <circle cx="-39" cy="17" r="8" fill="#ee9a83"/><circle cx="39" cy="17" r="8" fill="#ee9a83"/>`;
}

/* ---------------------------------- slots ---------------------------------- */

const REEL_SYMBOLS = ['🍞', '🍒', '🔔', '💎', '7️⃣'];
const CELL = 172;

function reelX(reel) {
  return 270 + reel * 228;
}

/** Drawn around 0,0, about 140 high. */
function slotSymbol(symbol) {
  if (symbol === '🍞') return `<g transform="translate(0 -3)">${toast()}</g>`;
  if (symbol === '🍒') {
    return `<path d="M-32 26 C-26-14-4-40 26-60 M36 22 C36-14 34-38 26-60" fill="none" stroke="#3f8d5a" stroke-width="9" stroke-linecap="round"/>
      <path d="M24-58 C-2-84-36-74-50-54 C-26-38 4-38 24-58Z" fill="#4fb87f"/>
      <circle cx="-34" cy="36" r="36" fill="#d8404f"/><circle cx="38" cy="32" r="36" fill="#ee5b69"/>
      <path d="M-54 28 C-52 18-46 13-38 12 M18 24 C20 14 26 9 34 8" fill="none" stroke="#ffc9ce" stroke-width="8" stroke-linecap="round"/>`;
  }
  if (symbol === '🔔') {
    return `<circle cy="56" r="16" fill="#b0752a"/><circle cy="-62" r="10" fill="#b0752a"/>
      <path d="M-68 48 C-50 34-50 14-48-10 C-46-42-26-62 0-62 C26-62 46-42 48-10 C50 14 50 34 68 48Z" fill="#edb84e"/>
      <path d="M-68 48 H68" stroke="#b0752a" stroke-width="13" stroke-linecap="round"/>
      <path d="M-28 14 C-28-14-24-32-10-42" fill="none" stroke="#fff0c4" stroke-width="10" stroke-linecap="round"/>`;
  }
  if (symbol === '💎') {
    return `<path d="M-74-18 L-40-58 H40 L74-18 L0 66Z" fill="#58b7e6"/>
      <path d="M-74-18 L-40-58 L-28-18Z M40-58 L74-18 H28Z" fill="#8fd6f6"/><path d="M-40-58 H40 L28-18 H-28Z" fill="#c4ecfd"/>
      <path d="M-28-18 H28 L0 66Z" fill="#7ccbf1"/><path d="M28-18 H74 L0 66Z" fill="#3d97c8"/>`;
  }
  return `<path d="M-56-62 H58 V-34 C28-4 14 28 10 66 H-32 C-28 24-10-4 18-26 H-28 V-10 H-56Z" fill="#8f2434" transform="translate(6 6)"/>
    <path d="M-56-62 H58 V-34 C28-4 14 28 10 66 H-32 C-28 24-10-4 18-26 H-28 V-10 H-56Z" fill="#e8505f"/>
    <path d="M-44-50 H42" stroke="#ffb3ba" stroke-width="7" stroke-linecap="round"/>`;
}

/**
 * `data.reels` are positions on the endless strip of symbols while they spin, `data.lever` is how
 * far the lever is pulled. Without them the reels stand on `data.symbols`.
 */
function slotsVisual(data, accent) {
  const spinning = Array.isArray(data.reels);
  const middle = STAGE.middle;
  const reels = data.symbols.map((symbol, reel) => {
    const x = reelX(reel);
    const position = spinning ? data.reels[reel] : REEL_SYMBOLS.indexOf(symbol);
    const near = Math.round(position);
    const cells = [near - 1, near, near + 1].map((cell) => {
      const name = REEL_SYMBOLS[((cell % REEL_SYMBOLS.length) + REEL_SYMBOLS.length) % REEL_SYMBOLS.length];
      const y = middle + (position - cell) * CELL;
      return `<g transform="translate(${x + 102} ${y.toFixed(1)})">${slotSymbol(name)}</g>`;
    }).join('');
    const matched = !spinning && data.symbols.filter((other) => other === symbol).length > 1;
    return `<rect x="${x}" y="140" width="204" height="304" rx="16" fill="${CREAM}"/>
      <g clip-path="url(#reelClip${reel})">${cells}
        <rect x="${x}" y="140" width="204" height="44" fill="${INK}" opacity="0.5"/><rect x="${x}" y="184" width="204" height="20" fill="${INK}" opacity="0.2"/>
        <rect x="${x}" y="400" width="204" height="44" fill="${INK}" opacity="0.5"/><rect x="${x}" y="380" width="204" height="20" fill="${INK}" opacity="0.2"/></g>
      <rect x="${x}" y="140" width="204" height="304" rx="16" fill="none" stroke="${matched ? accent : '#2b2454'}" stroke-width="${matched ? 9 : 6}"/>`;
  }).join('');
  const pull = Math.max(0, Math.min(1, Number(data.lever) || 0));
  const knob = 200 + pull * 150;
  return `<rect x="962" y="262" width="46" height="66" rx="10" fill="#3d3480"/>
    <path d="M994 296 V${knob.toFixed(1)}" stroke="#c9c5d6" stroke-width="13" stroke-linecap="round"/>
    <circle cx="994" cy="${knob.toFixed(1)}" r="25" fill="#e8505f"/><circle cx="986" cy="${(knob - 8).toFixed(1)}" r="7" fill="#ffb3ba"/>
    <rect x="236" y="${STAGE.top}" width="728" height="${STAGE.bottom - STAGE.top}" rx="32" fill="#6256bb" stroke="${AMBER}" stroke-width="6"/>
    ${reels}
    <path d="M242 ${middle - 17} L268 ${middle} L242 ${middle + 17}Z M958 ${middle - 17} L932 ${middle} L958 ${middle + 17}Z" fill="${AMBER}"/>`;
}

/* --------------------------------- roulette --------------------------------- */

// The order of a European wheel. After the zero, red and black take turns.
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const POCKET = 360 / WHEEL.length;
const POCKET_COLORS = { green: '#2f9e6e', red: '#d84a5b', black: '#23212c' };

function pocketColor(index) {
  return index === 0 ? POCKET_COLORS.green : index % 2 ? POCKET_COLORS.red : POCKET_COLORS.black;
}

function onCircle(radius, degrees) {
  const angle = (degrees * Math.PI) / 180;
  return `${(Math.sin(angle) * radius).toFixed(1)} ${(-Math.cos(angle) * radius).toFixed(1)}`;
}

/**
 * The upper half of a large wheel. The winning pocket ends up on top, so its number is readable on
 * a phone too. `data.offset` is how many degrees the wheel still has to turn and `data.ball` is
 * where the ball is; without them the wheel stands still with the ball in the pocket.
 */
function rouletteVisual(data) {
  const spinning = Number.isFinite(data.offset);
  const offset = spinning ? data.offset : 0;
  const winner = Math.max(0, WHEEL.indexOf(Number(data.number)));
  const rotation = offset - winner * POCKET;
  const onTop = ((Math.round(-rotation / POCKET) % WHEEL.length) + WHEEL.length) % WHEEL.length;
  const ball = spinning && data.ball ? data.ball : { angle: 0, radius: 284 };
  const pockets = WHEEL.map((number, index) => {
    const at = (((rotation + index * POCKET) % 360) + 540) % 360 - 180;
    if (Math.abs(at) > 98) return '';
    const from = at - POCKET / 2;
    const to = at + POCKET / 2;
    return `<path d="M${onCircle(262, from)} L${onCircle(356, from)} A356 356 0 0 1 ${onCircle(356, to)} L${onCircle(262, to)}Z" fill="${pocketColor(index)}" stroke="#8d7a55" stroke-width="2"/>
      <text transform="rotate(${at.toFixed(2)}) translate(0 -314)" text-anchor="middle" font-size="31" font-weight="800" fill="#ffffff">${number}</text>`;
  }).join('');
  const studs = [-75, -45, -15, 15, 45, 75].map((at) => (
    `<path d="M0-8 L5 0 L0 8 L-5 0Z" fill="${AMBER}" transform="rotate(${at}) translate(0 -378)"/>`)).join('');
  return `<g clip-path="url(#stageClip)"><g transform="translate(600 524)">
    <circle r="398" fill="#33291f" stroke="${AMBER}" stroke-width="5"/>${studs}
    <circle r="359" fill="#15131b"/>
    ${pockets}
    ${spinning ? '' : `<path d="M${onCircle(262, -POCKET / 2)} L${onCircle(356, -POCKET / 2)} A356 356 0 0 1 ${onCircle(356, POCKET / 2)} L${onCircle(262, POCKET / 2)}Z" fill="none" stroke="#ffe1a0" stroke-width="6" stroke-linejoin="round"/>`}
    <circle r="260" fill="${spinning ? POCKET_COLORS.black : pocketColor(onTop)}" stroke="${AMBER}" stroke-width="6"/>
    <circle r="236" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.18"/>
    <text y="-92" text-anchor="middle" font-size="142" font-weight="900" fill="#ffffff">${WHEEL[onTop]}</text>
    <circle r="13" fill="#ffffff" stroke="#1b1922" stroke-width="3" transform="rotate(${ball.angle.toFixed(2)}) translate(0 ${(-ball.radius).toFixed(1)})"/>
  </g></g>
  <path d="M582 105 H618 L600 141Z" fill="#ffe1a0" stroke="#15131b" stroke-width="3" stroke-linejoin="round"/>`;
}

/* --------------------------------- coinflip --------------------------------- */

function coinSide(side, x, data, settled, accent) {
  const landed = settled && data.result === side;
  const faded = settled && !landed;
  const picked = data.choice === side;
  return `<g opacity="${faded ? 0.4 : 1}">
    <rect x="${x}" y="222" width="270" height="140" rx="24" fill="#17151e" stroke="${landed ? accent : '#393442'}" stroke-width="${landed ? 5 : 3}"/>
    <text x="${x + 135}" y="${picked ? 286 : 306}" text-anchor="middle" font-size="42" font-weight="900" fill="#f4f2f8">${side.toUpperCase()}</text>
    ${picked ? `<rect x="${x + 57}" y="306" width="156" height="36" rx="18" fill="#2d2847"/>
    <text x="${x + 135}" y="331" text-anchor="middle" font-size="18" font-weight="800" letter-spacing="1" fill="#b9b1f7">YOUR PICK</text>` : ''}</g>`;
}

/** `data.tilt` turns the coin in the air (0 = facing us) and `data.height` lifts it from 0 to 1. */
function coinVisual(data, accent) {
  const settled = !Number.isFinite(data.tilt);
  const tilt = settled ? 0 : data.tilt;
  const height = settled ? 0 : data.height || 0;
  const heads = data.result === 'heads';
  const squeeze = Math.max(0.05, Math.abs(Math.cos(tilt)));
  const thickness = 15 + 13 * Math.abs(Math.sin(tilt));
  const middle = 300 - height * 48;
  const colors = heads
    ? { edge: '#a8722b', face: '#edbd5f', ring: '#ffe3a3' }
    : { edge: '#40368c', face: '#7769d6', ring: '#b7aff8' };
  const picture = heads && logoDataUri
    ? `<image x="-98" y="-98" width="196" height="196" href="${logoDataUri}" preserveAspectRatio="xMidYMid slice" clip-path="url(#coinLogoClip)"/>`
    : `<g transform="scale(1.12)">${toast()}</g>`;
  const dots = Array.from({ length: 28 }, (_, index) => `<circle r="4" cx="0" cy="-119" fill="${colors.ring}" transform="rotate(${(index * 360) / 28})"/>`).join('');
  return `${coinSide('heads', 100, data, settled, accent)}${coinSide('tails', 830, data, settled, accent)}
    <ellipse cx="600" cy="461" rx="${(112 - height * 46).toFixed(1)}" ry="11" fill="#08080b"/>
    <g transform="translate(600 ${middle.toFixed(1)})">
      <ellipse cy="${(thickness / 2).toFixed(1)}" rx="140" ry="${(140 * squeeze).toFixed(1)}" fill="${colors.edge}"/>
      <rect x="-140" y="${(-thickness / 2).toFixed(1)}" width="280" height="${thickness.toFixed(1)}" fill="${colors.edge}"/>
      <g transform="translate(0 ${(-thickness / 2).toFixed(1)}) scale(1 ${squeeze.toFixed(3)})">
        <circle r="140" fill="${colors.ring}"/><circle r="131" fill="${colors.face}"/>${dots}
        <circle r="105" fill="${colors.ring}"/><circle r="99" fill="${heads ? colors.face : '#6256bb'}"/>${picture}
      </g>
    </g>`;
}

/* ----------------------------------- rps ----------------------------------- */

const RPS_BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

function rpsMark(choice, accent) {
  if (choice === 'rock') {
    return `<path d="M-92 34 L-70-34 L-16-74 L52-62 L92-8 L84 50 L32 78 L-54 74Z" fill="#8e8a9c"/>
      <path d="M-70-34 L-16-74 L52-62 L18-22 L-34-10Z" fill="#c3bfce"/><path d="M52-62 L92-8 L84 50 L40 26 L18-22Z" fill="#a7a3b4"/>
      <path d="M-34-10 L18-22 L40 26 L-6 48Z" fill="#b3afbf"/><path d="M-60 40 L-36 46 M52 56 L66 48" stroke="#6d697b" stroke-width="7" stroke-linecap="round"/>`;
  }
  if (choice === 'paper') {
    return `<g transform="rotate(-6)"><path d="M-62-86 H34 L68-52 V86 H-62Z" fill="${CREAM}"/><path d="M34-86 V-52 H68Z" fill="#c9c3cf"/>
      <path d="M-38-40 H16 M-38-10 H44 M-38 20 H44 M-38 50 H20" stroke="#9791a3" stroke-width="9" stroke-linecap="round"/></g>`;
  }
  if (choice === 'scissors') {
    return `<path d="M-52-88 C-40-60-12-8 20 34 L4 44 C-32 4-58-44-64-80Z" fill="#dedbe6"/><path d="M52-88 C40-60 12-8-20 34 L-4 44 C32 4 58-44 64-80Z" fill="#f4f2f8"/>
      <circle cx="-38" cy="58" r="25" fill="none" stroke="${accent}" stroke-width="15"/><circle cx="38" cy="58" r="25" fill="none" stroke="${accent}" stroke-width="15"/>
      <circle cy="16" r="8" fill="#6d697b"/>`;
  }
  return `<text y="50" text-anchor="middle" font-size="140" font-weight="900" fill="${accent}">?</text>`;
}

function rpsCard({ choice, x, owner, color, won, lost, accent }) {
  return `<g transform="translate(${x} ${STAGE.top + 4})" opacity="${lost ? 0.42 : 1}">
    <rect width="380" height="356" rx="30" fill="#17151e" stroke="${won ? accent : lost ? '#393442' : color}" stroke-width="${won ? 7 : 4}"/>
    <g transform="translate(190 146) scale(1.24)">${rpsMark(choice, color)}</g>
    <path d="M24 284 H356" stroke="#302c3f" stroke-width="2"/>
    <text x="190" y="329" text-anchor="middle" class="owner">${escapeXml(truncate(owner, 20))}</text>
  </g>`;
}

function rpsVisual(data, accent) {
  const { playerChoice, botChoice } = data;
  const known = Boolean(playerChoice && botChoice);
  const playerWon = known && RPS_BEATS[playerChoice] === botChoice;
  const botWon = known && RPS_BEATS[botChoice] === playerChoice;
  return `${rpsCard({ choice: playerChoice, x: 124, owner: data.playerName, color: '#8f82eb', won: playerWon, lost: botWon, accent })}
    <circle cx="600" cy="${STAGE.middle}" r="50" fill="#24212e" stroke="#393442" stroke-width="3"/>
    <text x="600" y="${STAGE.middle + 13}" text-anchor="middle" font-size="36" font-weight="900" fill="#c9c5d6">VS</text>
    ${rpsCard({ choice: botChoice, x: 696, owner: data.opponentName || 'Bread', color: AMBER, won: botWon, lost: playerWon, accent })}`;
}

/* ---------------------------------- 8 ball ---------------------------------- */

function wrapWords(text, maxLength) {
  const lines = [''];
  for (const word of String(text ?? '').split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length > maxLength) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

function ballVisual(data, accent) {
  const lines = wrapWords(data.answer, 12);
  const start = 296 - (lines.length - 1) * 17;
  return `<g clip-path="url(#stageClip)">
    <circle cx="600" cy="398" r="286" fill="#565167"/><circle cx="600" cy="403" r="284" fill="#0a0a0e"/>
    <path d="M388 268 C408 218 446 180 492 160" fill="none" stroke="#ffffff" stroke-width="15" stroke-linecap="round" opacity="0.32"/>
    <circle cx="600" cy="306" r="166" fill="#2d2a38"/><circle cx="600" cy="306" r="155" fill="#141230"/>
    <path d="M470 236 Q600 206 730 236 Q700 360 600 446 Q500 360 470 236Z" fill="${accent}" stroke="${accent}" stroke-width="14" stroke-linejoin="round"/>
    ${lines.map((line, index) => `<text x="600" y="${start + index * 36}" text-anchor="middle" font-size="30" font-weight="900" fill="#15131b">${escapeXml(line)}</text>`).join('')}
  </g>`;
}

/* ----------------------------------- dice ----------------------------------- */

const PIPS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

// Seen from the front: the outline, then the lighter face with the number on it.
const SOLIDS = {
  4: { outline: 'M0-56 L58 46 H-58Z', face: 'M0-40 L42 36 H-42Z', y: 22, size: 38 },
  8: { outline: 'M0-62 L52-30 V28 L0 62 L-52 28 V-30Z', face: 'M0-62 L52 28 H-52Z', y: 16, size: 38 },
  10: { outline: 'M0-62 L58-10 L52 14 L0 62 L-52 14 L-58-10Z', face: 'M0-62 L36 4 L0 28 L-36 4Z', y: 6, size: 36 },
  12: { outline: 'M0-62 L36-50 L59-19 V19 L36 50 L0 62 L-36 50 L-59 19 V-19 L-36-50Z', face: 'M0-40 L38-12 L23 33 H-23 L-38-12Z', y: 15, size: 38 },
  20: { outline: 'M0-62 L54-31 V31 L0 62 L-54 31 V-31Z', face: 'M0-40 L36 24 H-36Z', y: 17, size: 30 },
};
const DIE_COLORS = ['#8f82eb', AMBER, '#61d59b', '#ef7f8b'];

function dieVisual(value, sides, index) {
  const text = escapeXml(value);
  // "+12" stands for the dice that did not fit.
  if (typeof value !== 'number') {
    return `<rect x="-50" y="-50" width="100" height="100" rx="20" fill="#17151e" stroke="#4c4569" stroke-width="3" stroke-dasharray="9 7"/>
      <text y="13" text-anchor="middle" font-size="36" font-weight="900" fill="#b9b1f7">${text}</text>`;
  }
  if (sides === 6) {
    return `<rect x="-52" y="-46" width="104" height="104" rx="22" fill="#b9b2c0"/><rect x="-52" y="-54" width="104" height="104" rx="22" fill="${CREAM}"/>
      ${(PIPS[value] || []).map(([x, y]) => `<circle cx="${x * 27}" cy="${y * 27 - 2}" r="${value === 1 ? 14 : 10}" fill="${value === 1 ? '#d84a5b' : INK}"/>`).join('')}`;
  }
  const color = DIE_COLORS[index % DIE_COLORS.length];
  const solid = SOLIDS[sides === 100 ? 10 : sides];
  if (!solid) {
    const size = text.length > 3 ? 28 : text.length > 2 ? 40 : 50;
    return `<rect x="-52" y="-52" width="104" height="104" rx="24" fill="${color}"/><rect x="-42" y="-42" width="84" height="84" rx="17" fill="#ffffff" opacity="0.28"/>
      <text y="${size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="900" fill="#17151e">${text}</text>`;
  }
  return `<path d="${solid.outline}" fill="${color}" stroke="${color}" stroke-width="8" stroke-linejoin="round"/>
    <path d="${solid.outline}" fill="#17151e" opacity="0.24"/><path d="${solid.face}" fill="${color}" stroke="${color}" stroke-width="4" stroke-linejoin="round"/>
    <path d="${solid.face}" fill="#ffffff" opacity="0.2"/>
    <text y="${solid.y}" text-anchor="middle" font-size="${text.length > 2 ? solid.size * 0.72 : solid.size}" font-weight="900" fill="#17151e">${text}</text>`;
}

/** `data.tumble` goes from 1 (just thrown) to 0 (lying still). */
function diceVisual(data) {
  const values = data.rolls.slice(0, 8);
  const sides = Number.parseInt(String(data.notation || 'd6').split('d')[1], 10) || 6;
  const tumble = Number(data.tumble) || 0;
  const perRow = values.length > 4 ? Math.ceil(values.length / 2) : values.length;
  const rows = Math.ceil(values.length / perRow);
  const size = rows > 1 ? 156 : [0, 270, 250, 230, 214][values.length];
  const gap = rows > 1 ? 40 : 44;
  return values.map((value, index) => {
    const row = Math.floor(index / perRow);
    const inRow = row === rows - 1 ? values.length - row * perRow : perRow;
    const x = 600 + ((index % perRow) - (inRow - 1) / 2) * (size + gap);
    const y = STAGE.middle + (row - (rows - 1) / 2) * (size + 24);
    const lying = [-7, 5, -3, 8, 4, -6, 7, -4][index];
    const bounce = Math.abs(Math.sin(tumble * 9 + index * 1.7)) * tumble * (rows > 1 ? 5 : 34);
    return `<g transform="translate(${x.toFixed(1)} ${(y - bounce).toFixed(1)}) rotate(${(lying + tumble * (index % 2 ? 300 : -300)).toFixed(1)}) scale(${(size / 124).toFixed(3)})">${dieVisual(value, sides, index)}</g>`;
  }).join('');
}

/**
 * @param {string} type
 * @param {any} data
 * @param {string} accent
 */
function visual(type, data, accent) {
  if (type === 'slots') return slotsVisual(data, accent);
  if (type === 'roulette') return rouletteVisual(data);
  if (type === 'coinflip') return coinVisual(data, accent);
  if (type === 'rps') return rpsVisual(data, accent);
  if (type === '8ball') return ballVisual(data, accent);
  if (type === 'dice') return diceVisual(data);
  return '';
}

module.exports = { CLIPS, REEL_SYMBOLS, escapeXml, toast, truncate, visual };
