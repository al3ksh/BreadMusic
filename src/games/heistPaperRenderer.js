// @ts-check
// The front page of The Daily Crumb, printed after every heist and once a day about the town.
const { toPng } = require('./toPng');
const { createCanvas, breadRows, mix } = require('./pixelArt');

const WIDTH = 1200;
const HEIGHT = 900;
const PAPER = '#efe5cf';
const INK = '#241c16';
const SERIF = 'DejaVu Serif, Georgia, Times New Roman, serif';

const escapeXml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const truncate = (value, max) => {
  const chars = [...String(value)];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
};

// Measured for DejaVu Serif, the widest font this can end up in, so nothing runs over anywhere.
const widthOf = (text, size, wide = 0.6) => [...text].reduce((sum, char) => sum + (/[A-ZMW]/.test(char) ? 0.8 : /[ilI.,;:'!|]/.test(char) ? 0.38 : char === ' ' ? 0.34 : wide), 0) * size;

function wrap(text, size, width, wide) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && widthOf(longer, size, wide) > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

const line = (text, x, y, size, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${escapeXml(text)}</text>`;
const rule = (y, weight = 2, x = 40, width = WIDTH - 80) => `<rect x="${x}" y="${y}" width="${width}" height="${weight}" fill="${INK}"/>`;

const PHOTO = { x: 40, y: 0, width: 160, height: 84, cell: 4, edge: 5 };
const grey = (color) => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
  return mix('#2b2119', '#f1e4c8', (r * 0.3 + g * 0.59 + b * 0.11) / 255);
};
const LOOKS = ['toast', 'bagel', 'croissant', 'butter', 'rye', 'pretzel', 'cinnamon', 'french'];

/** Everybody in front of the height chart: the caught behind bars, the rest as the police drew them. */
function photo(members) {
  const c = createCanvas(PHOTO.width, PHOTO.height, '#d9c9a8');
  for (let y = 6, mark = 0; y < 66; y += 10, mark += 1) {
    c.rect(0, y, PHOTO.width, 1, '#b7a582');
    c.rect(0, y + 5, 5, 1, '#8d7c5e');
    c.rect(PHOTO.width - 5, y + 5, 5, 1, '#8d7c5e');
  }
  c.rect(0, 68, PHOTO.width, 16, '#8d7c5e');
  c.rect(0, 68, PHOTO.width, 1, '#5b4c39');
  // A big crew stands in two rows, like a school photo.
  const rows = members.length > 6;
  // The daily paper pictures one person, close up and face showing.
  const portrait = members.length === 1 && members[0].portrait;
  const scale = portrait ? 5 : members.length > 4 ? 2 : 3;
  const step = (PHOTO.width - PHOTO.edge * 2) / members.length;
  const size = { w: 12 * scale, h: 13 * scale };
  const places = members.map((member, index) => ({
    member, index, x: Math.round(PHOTO.edge + step * index + (step - size.w) / 2), y: (rows && index % 2 === 0 ? 50 : 74 - (rows ? 0 : (index % 2) * 2)) - size.h,
  }));
  if (rows) c.rect(0, 48, PHOTO.width, 5, '#6d5c44');
  for (const { member, index, x, y } of places.sort((one, two) => one.y - two.y)) {
    c.rect(x + scale, y + size.h - 1, size.w - scale * 2, 2, '#5b4c39');
    c.sprite(x, y, breadRows(member.bread || LOOKS[index % LOOKS.length]), { scale, tint: member.jailed || portrait ? grey : () => '#2b2119' });
    if (member.jailed) {
      for (let bar = x - 1; bar < x + size.w + 2; bar += 5) c.rect(bar, y - 5, 1, size.h + 6, '#3a2e23');
      c.rect(x - 2, y - 6, size.w + 4, 2, '#3a2e23');
      c.rect(x - 2, y + size.h, size.w + 4, 2, '#3a2e23');
    } else if (!portrait) {
      // A question mark where the face should be.
      const q = ['.QQQ.', 'Q...Q', '...Q.', '..Q..', '.....', '..Q..'];
      c.sprite(x + Math.floor((size.w - 5 * scale) / 2), y + 3 * scale - 1, q, { scale, palette: { Q: '#d9c9a8' } });
    }
  }
  if (portrait) {
    // The board people are handed to hold.
    c.rect(58, 62, 44, 13, '#3a2e23');
    c.rect(64, 66, 32, 1, '#d9c9a8');
    c.rect(70, 70, 20, 1, '#d9c9a8');
  }
  return c;
}

/**
 * Short pieces side by side, three to a row.
 * @param {{ title: string, text: string }[]} pieces
 * @param {number} from where the section starts
 */
function belowTheFold(pieces, from) {
  if (!pieces.length) return { svg: '', height: 0 };
  const gap = 32;
  const parts = [rule(from, 2), line('ALSO IN TOWN TODAY', WIDTH / 2, from + 26, 14, 'text-anchor="middle" font-weight="700" letter-spacing="4"')];
  let y = from + 44;
  // Four pieces read better as two and two than as three and a lonely one.
  const perRow = pieces.length === 4 ? 2 : 3;
  for (let start = 0; start < pieces.length; start += perRow) {
    const row = pieces.slice(start, start + perRow);
    const width = (WIDTH - 80 - gap * (row.length - 1)) / row.length;
    if (start) parts.push(rule(y - 10, 1));
    const heights = row.map(({ title, text }, index) => {
      const x = 40 + index * (width + gap);
      let at = y;
      for (const words of wrap(title, 19, width, 0.82)) parts.push(line(words, x, at += 23, 19, 'font-weight="700"'));
      at += 4;
      for (const words of wrap(text, 16, width)) parts.push(line(words, x, at += 21, 16));
      return at;
    });
    const bottom = Math.max(...heights);
    for (let index = 1; index < row.length; index += 1) {
      parts.push(`<rect x="${40 + index * (width + gap) - gap / 2}" y="${y + 6}" width="1" height="${bottom - y - 4}" fill="${INK}"/>`);
    }
    y = bottom + 28;
  }
  return { svg: parts.join(''), height: Math.round(y - 8 - from) };
}

/**
 * @param {{ paper: { headline: string, sub: string, story: string[], haul: string, advert: string, weather: string, price: string, footer: string, elsewhere: string[], more?: { title: string, text: string }[], edition?: string, caption?: string }, members: any[], now?: number }} input
 */
function buildHeistPaperSvg({ paper, members, now = Date.now() }) {
  const day = new Date(now);
  const date = day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const issue = Math.floor(now / 86_400_000) - 19_000;

  // The biggest type that still fits the headline on two lines.
  const size = [92, 84, 76, 68, 60, 52, 46].find((one) => wrap(paper.headline, one, WIDTH - 90, 0.82).length === 1)
    || [60, 52, 46, 40, 34].find((one) => wrap(paper.headline, one, WIDTH - 90, 0.82).length <= 2) || 34;
  const headline = wrap(paper.headline, size, WIDTH - 90, 0.82).slice(0, 2);
  let y = 176;
  const head = headline.map((text) => {
    y += size * 0.98;
    return line(text, WIDTH / 2, y, size, 'text-anchor="middle" font-weight="700"');
  }).join('');
  const sub = truncate(paper.sub, 92);
  const subSize = Math.min(25, (25 * (WIDTH - 100)) / widthOf(sub, 25, 0.62));
  y += 40;
  const second = line(sub, WIDTH / 2, y, subSize.toFixed(1), 'text-anchor="middle" font-style="italic"');
  y += 22;

  const top = y + 18;
  const scene = photo(members);
  const photoWidth = PHOTO.width * PHOTO.cell;
  const photoHeight = PHOTO.height * PHOTO.cell;
  const edge = PHOTO.edge * PHOTO.cell;
  const step = (photoWidth - edge * 2) / members.length;
  // Two lines of names once they would not fit next to each other.
  const crowded = members.length > 4;
  const nameSize = crowded ? 15 : 17;
  // A lone portrait has its caption, which names them, where the name would go.
  const portrait = members.length === 1 && members[0].portrait;
  const names = portrait ? '' : members.map((member, index) => line(
    truncate(member.name, Math.floor((step * (crowded ? 1.7 : 1)) / (nameSize * 0.72))), 40 + edge + step * (index + 0.5), top + photoHeight + 22 + (crowded && index % 2 ? 20 : 0), nameSize,
    'text-anchor="middle" font-weight="700"',
  )).join('');
  const caught = members.filter(({ jailed }) => jailed).length;
  const caption = paper.caption || (caught === members.length ? 'All of them, last night.' : caught ? 'The caught, and the police drawings of the rest.' : 'The suspects, as the police remember them.');

  // The article runs down the right side and stops where the advert starts.
  const column = { x: 40 + photoWidth + 30, width: WIDTH - 110 - photoWidth, bottom: HEIGHT - 176 };
  const body = [];
  let at = top + 16;
  for (const paragraph of paper.story) {
    const lines = wrap(paragraph, 18, column.width);
    if (at + lines.length * 24 > column.bottom) break;
    for (const text of lines) {
      body.push(line(text, column.x, at, 18));
      at += 24;
    }
    at += 9;
  }
  // Whatever is left of the column goes to the rest of the town.
  let titled = false;
  for (const item of paper.elsewhere) {
    const lines = wrap(item, 16, column.width);
    const gap = titled ? 0 : 40;
    if (at + gap + (lines.length - 1) * 21 > column.bottom) continue;
    if (!titled) {
      body.push(rule(at - 6, 1, column.x, column.width), line('ELSEWHERE', column.x, at + 16, 13, 'font-weight="700" letter-spacing="2"'));
      titled = true;
    }
    at += gap;
    for (const text of lines) {
      body.push(line(text, column.x, at, 16, 'font-style="italic"'));
      at += 21;
    }
    at += 8;
  }

  // A busy day gets a second half under the first, and the page grows by exactly that much.
  const more = belowTheFold(paper.more ?? [], HEIGHT - 150);
  const height = HEIGHT + more.height;
  const foot = height - 150;
  const under = (row) => {
    if (portrait) return line(caption, 40 + photoWidth / 2, top + photoHeight + 22, 16, 'text-anchor="middle" font-style="italic"');
    return row < HEIGHT - 158 ? line(caption, 40, row, 15, 'font-style="italic"') : '';
  };
  // A paid notice can be longer than the house adverts, and nobody pays to have it cut short.
  const advertSize = [18, 16].find((one) => wrap(paper.advert, one, 400).length <= 4) || 14;
  const advert = wrap(paper.advert, advertSize, 400).slice(0, 4);
  return `<svg width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <pattern id="print" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.9" fill="${INK}" opacity="0.16"/></pattern>
      <linearGradient id="fold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="0.49" stop-color="#7a6238" stop-opacity="0"/>
        <stop offset="0.5" stop-color="#7a6238" stop-opacity="0.16"/><stop offset="0.53" stop-color="#7a6238" stop-opacity="0"/>
        <stop offset="1" stop-color="#7a6238" stop-opacity="0.2"/>
      </linearGradient>
      <style>text { font-family: ${SERIF}; fill: ${INK}; }</style>
    </defs>
    <rect width="${WIDTH}" height="${height}" fill="${PAPER}"/>
    ${line('The Daily Crumb', WIDTH / 2, 96, 70, 'text-anchor="middle" font-weight="700" letter-spacing="1"')}
    <rect x="40" y="36" width="196" height="76" fill="none" stroke="${INK}" stroke-width="2"/>
    ${line('WEATHER', 138, 60, 13, 'text-anchor="middle" font-weight="700" letter-spacing="2"')}
    ${wrap(paper.weather, 15, 184).slice(0, 2).map((text, index) => line(text, 138, 81 + index * 19, 15, 'text-anchor="middle" font-style="italic"')).join('')}
    <rect x="${WIDTH - 236}" y="36" width="196" height="76" fill="none" stroke="${INK}" stroke-width="2"/>
    ${line(paper.edition || 'LATE EDITION', WIDTH - 138, 60, 13, 'text-anchor="middle" font-weight="700" letter-spacing="2"')}
    ${line(paper.price, WIDTH - 138, 89, 16, 'text-anchor="middle" font-style="italic"')}
    ${rule(126, 4)}
    ${line(`No. ${issue}`, 40, 150, 15)}
    ${line(date, WIDTH / 2, 150, 15, 'text-anchor="middle"')}
    ${line('Baked fresh every night', WIDTH - 40, 150, 15, 'text-anchor="end"')}
    ${rule(162)}
    ${head}${second}
    ${rule(y)}
    ${scene.svg({ x: PHOTO.x, y: top, size: PHOTO.cell })}
    <rect x="${PHOTO.x}" y="${top}" width="${photoWidth}" height="${photoHeight}" fill="url(#print)" stroke="${INK}" stroke-width="3"/>
    ${names}
    ${under(photoHeight + top + (crowded ? 66 : 48))}
    ${body.join('')}
    ${more.svg}
    ${rule(foot, 2)}
    <rect x="40" y="${foot + 20}" width="440" height="104" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="6 5"/>
    ${advert.map((text, index) => line(text, 260, foot + 78 - (advert.length - 1) * 12 + index * 24, advertSize, 'text-anchor="middle"')).join('')}
    ${line(paper.haul, 510, foot + 66, Math.min(38, (38 * 640) / widthOf(paper.haul, 38, 0.7)).toFixed(1), 'font-weight="700"')}
    ${line(paper.footer, 510, foot + 100, 17, 'font-style="italic"')}
    <rect width="${WIDTH}" height="${height}" fill="url(#fold)"/>
  </svg>`;
}

async function renderHeistPaper(input) {
  return toPng(buildHeistPaperSvg(input));
}

module.exports = { widthOf, wrap, buildHeistPaperSvg, renderHeistPaper };
