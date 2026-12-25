// Draws assets/lottery.png, the picture on top of /lottery. It never changes while the bot runs, so it is drawn
// here once and kept as a file. Run from the repo root: node scripts/build-lottery-art.js
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { breadRows, createCanvas, mix } = require('../src/games/pixelArt');
const { textWidth, write } = require('../src/games/pixelText');

const CELL = 6;
const WIDTH = 200;
const HEIGHT = 84;
const STAGE = 62;
const INK = '#1c1220';
const GOLD = { light: '#ffdc7a', mid: '#e0aa3e', dark: '#a87420' };

function curtain(c, from, to, tieAt) {
  for (let y = 0; y < STAGE + 2; y += 1) {
    // Gathered at the tie, loose above and below it.
    const pull = Math.round(9 * Math.exp(-(((y - tieAt) / 13) ** 2)));
    const left = from === 0 ? 0 : from + pull;
    const right = from === 0 ? to - pull : to;
    for (let x = left; x < right; x += 1) {
      const fold = (from === 0 ? x : WIDTH - 1 - x) % 6;
      c.dot(x, y, fold === 0 ? '#7a1f30' : fold < 3 ? '#b8324a' : fold === 3 ? '#d9485c' : '#9c2a3e');
    }
    c.dot(from === 0 ? right : left - 1, y, INK);
  }
  const middle = from === 0 ? 0 : from + 8;
  c.box(middle, tieAt - 1, to - from - 8, 4, GOLD.mid, INK);
}

function sign(c) {
  const words = 'The bread lottery';
  const width = textWidth(words) + 16;
  const left = Math.round(100 - width / 2);
  c.box(left, 3, width, 17, '#3a1c3e', INK);
  c.box(left + 1, 4, width - 2, 15, '#4d2450', GOLD.mid);
  // Bulbs all the way round, every other one lit.
  for (let x = left + 3; x < left + width - 2; x += 4) for (const y of [4, 18]) c.dot(x, y, ((x - left) >> 2) % 2 ? '#fff8e0' : GOLD.dark);
  for (let y = 7; y < 18; y += 4) for (const x of [left + 1, left + width - 2]) c.dot(x, y, '#fff8e0');
  write(c, words, 100, 8, { align: 'middle', color: '#ffe9b8', shade: '#1c1220' });
}

/** A glass ball full of numbered balls, one of which has already made up its mind. */
function machine(c, cx, cy, radius) {
  c.box(cx - 13, STAGE - 5, 27, 9, GOLD.mid, INK);
  c.rect(cx - 12, STAGE - 4, 25, 1, GOLD.light);
  c.rect(cx - 12, STAGE + 2, 25, 1, GOLD.dark);
  for (let y = -radius - 1; y <= radius + 1; y += 1) {
    for (let x = -radius - 1; x <= radius + 1; x += 1) {
      const far = Math.hypot(x, y);
      if (far > radius + 0.6) continue;
      if (far > radius - 0.7) c.dot(cx + x, cy + y, INK);
      else c.dot(cx + x, cy + y, mix('#2a2a5a', '#7fb4e8', Math.max(0, (radius - y - x) / (radius * 4))));
    }
  }
  const colors = ['#ff7a7a', '#ffd84d', '#7be0a5', '#8fd0ff', '#f0709c', '#a29ce5', '#ff9445'];
  const balls = [[-10, 9], [-5, 11], [0, 12], [5, 11], [10, 9], [-12, 4], [-7, 6], [-2, 7], [3, 7], [8, 5], [12, 3], [-4, 2], [5, 1], [-9, -4], [1, -7], [9, -6], [-3, -11]];
  balls.forEach(([x, y], index) => {
    const color = colors[index % colors.length];
    c.sprite(cx + x - 2, cy + y - 2, ['.###.', '#w###', '#####', '####d', '.##d.'], { palette: { '#': color, w: '#ffffff', d: mix(color, INK, 0.35) } });
  });
  // The shine on the glass, the crank, and the slide the winner comes down.
  for (const [x, y] of [[-10, -9], [-11, -8], [-12, -7], [-12, -6], [-13, -5], [-8, -11], [-7, -12]]) c.dot(cx + x, cy + y, '#dff0ff');
  c.rect(cx + radius, cy - 1, 6, 2, GOLD.dark);
  c.rect(cx + radius + 5, cy - 7, 2, 8, GOLD.mid);
  c.box(cx + radius + 3, cy - 11, 6, 5, '#e0483f', INK);
}

function ticket(c, x, y, color, dark) {
  c.box(x, y, 13, 7, color, INK);
  for (const dy of [2, 4]) c.dot(x, y + dy, color);
  c.rect(x + 3, y + 2, 1, 3, dark);
  c.rect(x + 5, y + 2, 5, 1, dark);
  c.rect(x + 5, y + 4, 3, 1, dark);
}

function draw() {
  const c = createCanvas(WIDTH, HEIGHT);
  c.fade(0, 0, WIDTH, STAGE, ['#1d1538', '#3a2458', '#5a2f62']);
  // Two spotlights that meet on the machine.
  for (let y = 0; y < STAGE; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const wide = 3 + y * 0.32;
      if (Math.abs(x - (44 + y * 0.9)) < wide || Math.abs(x - (156 - y * 0.9)) < wide) if ((x + y) % 2) c.dot(x, y, mix(c.at(x, y), '#ffe9b8', 0.2));
    }
  }
  c.glow(100, 42, 36, '#ffd98a', 0.45);
  for (let y = STAGE; y < HEIGHT; y += 1) c.rect(0, y, WIDTH, 1, (y - STAGE) % 5 === 4 ? '#5a3020' : '#8a4e30');
  c.rect(0, STAGE, WIDTH, 1, INK);
  c.rect(0, STAGE + 1, WIDTH, 1, '#c98a57');

  machine(c, 100, 41, 17);
  // The host, with a bow tie, and the prize, with a lid that gave up.
  c.sprite(49, STAGE - 25, breadRows('toast'), { scale: 2 });
  c.sprite(58, STAGE - 8, ['.K...K.', 'KRK.KRK', 'KRRKRRK', 'KRK.KRK', '.K...K.'], { palette: { K: INK, R: '#e0483f' } });
  c.box(130, STAGE - 12, 25, 14, '#8a5228', INK);
  c.rect(131, STAGE - 11, 23, 2, '#b0733c');
  c.rect(131, STAGE - 5, 23, 1, INK);
  c.box(139, STAGE - 8, 7, 6, GOLD.mid, INK);
  for (const [x, y] of [[133, 15], [139, 17], [145, 16], [149, 14], [136, 19], [142, 21], [147, 19]]) {
    c.sprite(x, STAGE - y, ['.KKKK.', 'KYYyYK', 'KYyYYK', 'KyYYyK', '.KKKK.'], { palette: { K: INK, Y: '#ffd84d', y: '#fff2a8' } });
  }
  c.rect(131, STAGE - 12, 23, 1, INK);

  for (const [x, y, color, dark] of [[36, 27, '#ffd84d', '#a87420'], [66, 24, '#ff9aa8', '#a8324a'], [125, 25, '#8fd0ff', '#3a6a9c'], [156, 30, '#7be0a5', '#2f7a5a']]) ticket(c, x, y, color, dark);
  for (const [x, y, color] of [[40, 40, '#ffd84d'], [46, 24, '#7be0a5'], [62, 34, '#8fd0ff'], [73, 38, '#ff7a7a'], [79, 25, '#ffd84d'], [120, 34, '#ffd84d'], [128, 38, '#f0709c'], [144, 27, '#ff9445'], [151, 24, '#a29ce5'], [159, 42, '#ffd84d'], [84, 58, '#ff7a7a'], [118, 57, '#7be0a5']]) c.rect(x, y, 2, 1, color);

  curtain(c, 0, 34, 38);
  curtain(c, WIDTH - 34, WIDTH, 38);
  sign(c);

  // The front row, where everybody has a ticket and a good feeling.
  const crowd = ['croissant', 'bagel', 'rye', 'butter', 'pretzel', 'donut', 'mouldy', 'french', 'bagel', 'toast', 'cinnamon', 'rye'];
  crowd.forEach((id, index) => c.sprite(3 + index * 16 + (index % 2), HEIGHT - 10 + (index % 3), breadRows(id), { tint: (color) => mix(color, '#2a1630', 0.28) }));
  return c;
}

async function build() {
  const c = draw();
  const svg = `<svg width="${WIDTH * CELL}" height="${HEIGHT * CELL}" xmlns="http://www.w3.org/2000/svg">${c.svg({ size: CELL })}</svg>`;
  return sharp(Buffer.from(svg)).png({ palette: true, compressionLevel: 9 }).toBuffer();
}

if (require.main === module) {
  const file = path.join(__dirname, '../assets/lottery.png');
  build().then((image) => {
    fs.writeFileSync(file, image);
    console.log(`assets/lottery.png ${(image.length / 1024).toFixed(1)} KB`);
  }).catch((error) => { console.error(error); process.exitCode = 1; });
}
