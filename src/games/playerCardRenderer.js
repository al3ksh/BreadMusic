// @ts-check
// The /balance card: who somebody is, what they have, what they owe, and their plot behind it all.
const { toPng } = require('./toPng');
const { lotCanvas } = require('./auctionArt');
const { lotOf } = require('./auctionLots');
const { createCanvas, breadRows } = require('./pixelArt');
const { plotScene, rudeGoose, GOOSE_SIZE, SCENE } = require('./plotArt');
const { escapeXml, fit, emsOf, amount } = require('./plotRenderer');
const { GOOSE_CAPTIONS } = require('./prankStories');

const CELL = 5;
const WIDTH = SCENE.width * CELL;
const BOARD = { y: SCENE.height * CELL, height: 280 };
const HEIGHT = BOARD.y + BOARD.height;
/** Room for a line in the right column, in ems of its letters. */
const FACT_EMS = 17.4;

/** A panel with stepped corners, the way a pixel would round them. */
function panel(x, y, w, h, fill, stroke) {
  const shape = (inset) => `M${x + 10 + inset} ${y + inset}H${x + w - 10 - inset}V${y + 10 + inset}H${x + w - inset}V${y + h - 10 - inset}H${x + w - 10 - inset}V${y + h - inset}H${x + 10 + inset}V${y + h - 10 - inset}H${x + inset}V${y + 10 + inset}H${x + 10 + inset}Z`;
  return `<path d="${shape(0)}" fill="${stroke}"/><path d="${shape(5)}" fill="${fill}"/>`;
}

/** The largest size, up to `most`, at which a number still fits its column. */
const sizeFor = (text, width, most) => Math.min(most, Math.floor(width / ([...text].reduce((sum, letter) => sum + (letter === ',' ? 0.39 : 0.7), 0) || 1)));

/** Things to carry, as many as two lines hold. */
function listed(carrying, width) {
  if (!carrying.length) return ['Nothing'];
  const things = carrying.map((thing) => thing.replace(/^an? /, ''));
  const lines = [''];
  for (const [index, thing] of things.entries()) {
    const word = `${thing}${index < things.length - 1 ? ', ' : ''}`;
    if (lines.at(-1) && fit(lines.at(-1) + word, width) !== lines.at(-1) + word) lines.push('');
    if (lines.length > 2) {
      const rest = ` +${things.length - index}`;
      return [lines[0], fit(lines[1].replace(/, $/, ''), width - 2) + rest];
    }
    lines[lines.length - 1] += word;
  }
  return lines.map((line) => fit(line.trimEnd(), width));
}

/** A goose from /prank, standing on the edge of the board in front of the plot. It never reaches the numbers. */
function goose({ until = 0 }, { debt, seizedSlot }) {
  // The bailiff's note has to stay readable, so the goose stands on the other side of it.
  const flip = Boolean(seizedSlot) && !['house', 'pride', 'lawn'].includes(seizedSlot);
  const x = flip ? 10 : WIDTH - 10 - GOOSE_SIZE.width * CELL;
  const y = BOARD.y + 10 - GOOSE_SIZE.height * CELL;
  const caption = GOOSE_CAPTIONS[Math.floor(until / 1000) % GOOSE_CAPTIONS.length];
  const wide = Math.ceil((emsOf(caption) * 25 + 44) / 5) * 5;
  const left = flip ? 20 : WIDTH - 20 - wide;
  return `${rudeGoose({ flip, debt }, { x, y, size: CELL })}${panel(left, 20, wide, 60, '#fff8e8', '#1c1220')}<text x="${left + wide / 2}" y="59" text-anchor="middle" font-size="25" font-weight="700" fill="#1c1220">${escapeXml(caption)}</text>`;
}

/**
 * @typedef {object} PlayerCard
 * @property {string} name
 * @property {number} balance in hand, below zero when in debt
 * @property {number} saved in the bank
 * @property {string} [rank] at work
 * @property {string} [bakery] its level or name, already in words
 * @property {string} [title] something they earned the right to be called
 * @property {string} [bread]
 * @property {string[]} [carrying]
 * @property {string[]} [pets] ids of friends from /crime, for the scene
 * @property {{ placed?: Record<string, string>, seizedSlot?: string | null, empty?: boolean }} [plot]
 * @property {{ goose?: { until?: number }, sign?: { text: string } }} [prank] what others put on the card, see /prank
 * @property {string} [trophy] the lot they won last, held up in the portrait
 * @property {number} [now]
 */

/** @param {PlayerCard} input */
function buildPlayerCardSvg({ name, balance, saved, rank = '', bakery = '', title = '', bread = 'toast', carrying = [], pets = [], plot = {}, prank = {}, trophy = '', now = Date.now() }) {
  const debt = balance < 0;
  const y = BOARD.y;
  const accent = debt ? '#ff6a5a' : '#f3bd6b';

  const face = createCanvas(16, 16);
  face.rect(0, 0, 16, 16, debt ? '#5a2433' : '#6c5a9a');
  face.rect(0, 11, 16, 5, debt ? '#451a28' : '#54457d');
  face.sprite(2, 2, breadRows(bread));

  const money = (x, width, label, value, color) => {
    const text = amount(value);
    return `<text x="${x}" y="${y + 146}" class="label">${label}</text>
    <text x="${x}" y="${y + 200}" class="money" font-size="${sizeFor(text, width, 54)}" fill="${color}">${text}</text>`;
  };
  const facts = /** @type {[string, string[]][]} */ ([
    ['Work', [fit(rank || 'Between jobs', FACT_EMS)]],
    ['Bakery', [fit(bakery || 'None', FACT_EMS)]],
    ['Carrying', listed(carrying, FACT_EMS)],
  ]);
  const right = 770;

  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .player { font-size: 44px; font-weight: 800; fill: #fff8e8; }
      .title { font-size: 25px; font-weight: 700; fill: ${accent}; }
      .label { font-size: 24px; font-weight: 600; fill: #b9abc4; }
      .money { font-weight: 800; }
      .fact { font-size: 23px; font-weight: 700; fill: #fff8e8; }
    </style>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#1c1220"/>
    ${plotScene({ ...plot, bread, pets, sign: prank.sign?.text, now }, { size: CELL })}
    <rect y="${y}" width="${WIDTH}" height="${BOARD.height}" fill="#2b1f33"/>
    <rect y="${y}" width="${WIDTH}" height="5" fill="#1c1220"/>
    <rect y="${y + 5}" width="${WIDTH}" height="5" fill="${debt ? '#8a3a44' : '#4d3a58'}"/>${prank.goose ? goose(prank.goose, { debt, seizedSlot: plot.seizedSlot }) : ''}
    ${panel(28, y + 34, 212, 212, '#1c1220', accent)}
    ${face.svg({ x: 38, y: y + 44, size: 12 })}
    ${lotOf(trophy) ? lotCanvas(trophy).svg({ x: 156, y: y + 162, size: 3 }) : ''}
    <text x="268" y="${y + 68}" class="player">${escapeXml(fit(name, 11))}</text>
    <text x="268" y="${y + 103}" class="title">${escapeXml(fit(title || (debt ? 'Wanted by accounting' : 'No title yet'), 19))}</text>
    ${money(268, 236, debt ? 'In debt' : 'In hand', balance, debt ? '#ff8a7a' : '#7be0a5')}
    ${money(520, 222, 'In the bank', saved, '#fff8e8')}
    <text x="268" y="${y + 240}" class="label">${debt ? 'All income goes here first.' : `${escapeXml(amount(balance + saved))} BREAD altogether`}</text>
    <rect x="${right - 22}" y="${y + 34}" width="5" height="212" fill="#4d3a58"/>
    ${facts.map(([label, lines], index) => `<text x="${right}" y="${y + 56 + index * 67}" class="label">${label}</text>
    ${lines.map((line, row) => `<text x="${right}" y="${y + 86 + index * 67 + row * 32}" class="fact">${escapeXml(line)}</text>`).join('')}`).join('')}
  </svg>`;
}

/** @param {PlayerCard} input */
async function renderPlayerCard(input) {
  return toPng(buildPlayerCardSvg(input));
}

module.exports = { buildPlayerCardSvg, renderPlayerCard };
