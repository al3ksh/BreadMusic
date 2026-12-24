// @ts-check
// An invoice for nothing, from /prank. It looks like the real thing for about a second, and says three times
// that it is not.
const { createCanvas } = require('./pixelArt');
const { escapeXml, fit, emsOf, amount } = require('./plotRenderer');
const { toPng } = require('./toPng');

const WIDTH = 1000;
/** Drawn at this share of its size: the letters stay large, the file does not. */
const SCALE = 0.75;
const EDGE = 60;
const RIGHT = WIDTH - EDGE;
const INK = '#26203a';
const SOFT = '#6f6880';
const LINE = '#cfc8d8';
const RED = '#c22f38';
const ITEM = { size: 31, step: 40, gap: 26, width: 800 };

/** Whole words into lines of a width in ems, counted for bold letters: thin ones take about a sixth less. */
function wrap(text, ems) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && emsOf(longer) > ems) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

const say = (text, x, y, size, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${escapeXml(text)}</text>`;
const rule = (y, weight, color = INK) => `<rect x="${EDGE}" y="${y}" width="${WIDTH - EDGE * 2}" height="${weight}" fill="${color}"/>`;

/** What each kind of signatory leaves on the dotted line. */
const PEN = `fill="none" stroke="#2f4a9a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
const MARKS = {
  loop: `<path ${PEN} d="M10 52C18 4 48 -6 42 30S14 76 34 58S70 10 78 34S62 66 82 50S100 26 108 42S122 56 132 38S146 28 152 44S176 52 196 30M4 70C70 58 150 58 226 66"/>`,
  peaks: `<path ${PEN} d="M8 60L30 6L42 58L62 14L70 56L88 30L96 54L114 34L122 52C140 40 150 44 160 50S190 48 230 36"/>`,
  cross: `<path ${PEN} d="M84 8L132 62M134 6L80 64"/>`,
  foot: `<g fill="#2f4a9a" stroke="#2f4a9a" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
      <path d="M112 72L74 22Q92 34 108 2Q120 32 144 16Z" opacity="0.6" stroke="none"/><path d="M112 72L72 18M112 72L108 -4M112 72L148 12M112 72L114 80"/>
    </g>`,
};

/** The company's crest, in the only two colours the printer had left. */
function crest() {
  const c = createCanvas(16, 16);
  c.sprite(0, 0, [
    '.KKKKKKKKKKKKKK.', 'KRRRRRRRRRRRRRRK', 'KRRRRWWRRRRRRRRK', 'KRRRWKWRRRRRRRRK', 'KRWWWWWRRRRRRRRK', 'KRRRRWWRRRRRRRRK', 'KRRRRWWRRRRWWRRK', 'KRRRRWWWWWWWWRRK',
    'KRRRRWWWWWWWWRRK', 'KRRRRWWWWWWWRRRK', 'KRRRRRWWWWWRRRRK', '.KRRRRRWRWRRRRK.', '.KRRRRWWRWWRRRK.', '..KKRRRRRRRRKK..', '....KKRRRRKK....', '......KKKK......',
  ], { palette: { K: INK, R: RED, W: '#fffdf6' } });
  return c;
}

/** A rubber stamp, slightly crooked and in a hurry. */
function stamp(text, x, y) {
  const size = 34;
  const wide = Math.ceil(emsOf(text) * size) + 44;
  return `<g transform="translate(${x} ${y}) rotate(-7)" opacity="0.88">
      <rect x="${-wide / 2}" y="-37" width="${wide}" height="74" fill="none" stroke="${RED}" stroke-width="6"/>
      <rect x="${-wide / 2 + 9}" y="-28" width="${wide - 18}" height="56" fill="none" stroke="${RED}" stroke-width="2"/>
      <text y="12" font-size="${size}" font-weight="800" text-anchor="middle" style="fill:${RED}">${escapeXml(text)}</text>
    </g>`;
}

/** @param {import('./pranks').Invoice} invoice */
function buildInvoiceSvg({ to, from, number, issuedAt, company, items, total, finePrint, stamp: stamped, signatory }) {
  const date = new Date(issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  const nameSize = emsOf(company.name) * 44 > 510 ? 38 : 44;
  const name = wrap(company.name, 510 / nameSize);
  const head = 62 + name.length * (nameSize + 6);
  const parties = Math.max(head + 40, 180);

  let y = parties + 172;
  const rows = items.map((item, index) => {
    const lines = wrap(item.text, ITEM.width / ITEM.size);
    const top = y;
    y += lines.length * ITEM.step + ITEM.gap;
    return `${lines.map((text, row) => say(text, EDGE, top + 32 + row * ITEM.step, ITEM.size)).join('')}
    ${say(amount(item.amount), RIGHT, top + 32, ITEM.size, 'text-anchor="end" font-weight="700"')}
    ${index < items.length - 1 ? rule(y - 15, 2, LINE) : ''}`;
  });
  const sums = y + 4;
  const foot = sums + 334;
  const small = wrap(finePrint, 1020 / 24);
  const height = foot + 76 + small.length * 32;

  return `<svg width="${WIDTH * SCALE}" height="${Math.round(height * SCALE)}" viewBox="0 0 ${WIDTH} ${height}" xmlns="http://www.w3.org/2000/svg">
    <style>text { font-family: Inter, Arial, DejaVu Sans, sans-serif; fill: ${INK}; }</style>
    <rect width="${WIDTH}" height="${height}" fill="#fffdf6"/>
    <rect width="${WIDTH}" height="16" fill="${RED}"/>
    ${crest().svg({ x: EDGE, y: 48, size: 6 })}
    ${name.map((text, row) => say(text, 178, 86 + row * (nameSize + 6), nameSize, 'font-weight="800"')).join('')}
    ${say(company.trade, 178, head + 24, 24, `font-style="italic" style="fill:${SOFT}"`)}
    ${say('INVOICE', RIGHT, 86, 44, `text-anchor="end" font-weight="800" style="fill:${RED}"`)}
    ${say(`No. ${number}`, RIGHT, 124, 26, `text-anchor="end" style="fill:${SOFT}"`)}

    ${say('Billed to', EDGE, parties + 36, 24, `style="fill:${SOFT}"`)}
    ${say(fit(to, 14.5), EDGE, parties + 76, 36, 'font-weight="800"')}
    ${say('Issued', 610, parties + 36, 24, `style="fill:${SOFT}"`)}
    ${say(date, 610, parties + 74, 28, 'font-weight="700"')}

    ${rule(parties + 106, 46)}
    ${say('What you did', EDGE + 16, parties + 138, 26, 'font-weight="700" style="fill:#fffdf6"')}
    ${say('BREAD', RIGHT - 16, parties + 138, 26, 'text-anchor="end" font-weight="700" style="fill:#fffdf6"')}
    ${rows.join('')}

    ${rule(sums - 12, 5)}
    ${say('Total', EDGE, sums + 48, 42, 'font-weight="800"')}
    ${say(amount(total), RIGHT, sums + 48, 48, 'text-anchor="end" font-weight="800"')}
    ${say('Payable: never', RIGHT, sums + 92, 30, `text-anchor="end" font-weight="800" style="fill:${RED}"`)}

    <g transform="translate(${EDGE + 10} ${sums + 156})">${MARKS[signatory.mark]}</g>
    <rect x="${EDGE}" y="${sums + 240}" width="330" height="3" fill="${INK}"/>
    ${say(signatory.name, EDGE, sums + 272, 26, 'font-weight="700"')}
    ${say(signatory.role, EDGE, sums + 304, 24, `style="fill:${SOFT}"`)}
    ${stamp(stamped, 690, sums + 176)}
    ${say('Ordered by', 470, sums + 272, 24, `style="fill:${SOFT}"`)}
    ${say(from ? fit(from, 17) : 'Nobody admits to it', 470, sums + 304, 26, 'font-weight="700"')}

    ${rule(foot, 2, LINE)}
    ${small.map((text, row) => say(text, EDGE, foot + 38 + row * 32, 24, `style="fill:${SOFT}"`)).join('')}
    ${say('This is a prank. Nobody owes anybody any BREAD.', EDGE, foot + 42 + small.length * 32, 24, 'font-weight="700"')}
  </svg>`;
}

/** @param {import('./pranks').Invoice} invoice */
async function renderInvoice(invoice) {
  return toPng(buildInvoiceSvg(invoice));
}

module.exports = { buildInvoiceSvg, renderInvoice };
