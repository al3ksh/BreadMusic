// Builds the animated README banner: docs/readme/banner.svg.
// GitHub shows SVG files as plain images, without fonts or bitmaps, so the wordmark and the toast are traced
// from docs/readme-banner.png and the taglines from Manrope. Run from web/: node preview/readme-banner.mjs
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const source = path.resolve('../docs/readme-banner.png');
const output = path.resolve('../docs/readme/banner.svg');
const W = 1280;
const H = 460;
const BEAT = 0.5;
const TAGLINES = ['One player for the whole voice channel', 'Autoplay that learns what the room likes', 'Lyrics that keep time with the song', 'An arcade for the quiet parts'];

// ---- tracing: marching squares with interpolated edges, thinned with Douglas-Peucker ----
function contours(field, w, h, level) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : field[y * w + x]);
  const next = new Map();
  const mix = (a, b) => (level - a) / (b - a);
  const key = ([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`;
  const link = (a, b) => next.set(key(a), { from: a, to: b });
  for (let y = -1; y < h; y += 1) {
    for (let x = -1; x < w; x += 1) {
      const [a, b, c, d] = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)];
      const code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const top = [x + mix(a, b), y];
      const right = [x + 1, y + mix(b, c)];
      const bottom = [x + mix(d, c), y + 1];
      const left = [x, y + mix(a, d)];
      // Inside stays on the right-hand side, so every outline closes on itself.
      if (code === 1) link(bottom, left); else if (code === 2) link(right, bottom);
      else if (code === 3) link(right, left); else if (code === 4) link(top, right);
      else if (code === 5) { link(top, left); link(bottom, right); }
      else if (code === 6) link(top, bottom); else if (code === 7) link(top, left);
      else if (code === 8) link(left, top); else if (code === 9) link(bottom, top);
      else if (code === 10) { link(left, bottom); link(right, top); }
      else if (code === 11) link(right, top); else if (code === 12) link(left, right);
      else if (code === 13) link(bottom, right); else if (code === 14) link(left, bottom);
    }
  }
  const loops = [];
  while (next.size) {
    const [first] = next.keys();
    const loop = [];
    let cursor = first;
    while (next.has(cursor)) {
      const edge = next.get(cursor);
      next.delete(cursor);
      loop.push(edge.from);
      cursor = key(edge.to);
    }
    if (loop.length > 5) loops.push(loop);
  }
  return loops;
}
const area = (loop) => loop.reduce((sum, [x, y], i) => { const [p, q] = loop[(i + 1) % loop.length]; return sum + x * q - p * y; }, 0) / 2;
function thin(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let worst = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [x, y] = points[i];
    const off = length < 1e-6 ? Math.hypot(x - a[0], y - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / length;
    if (off > worst) { worst = off; index = i; }
  }
  return worst <= tolerance ? [a, b] : [...thin(points.slice(0, index + 1), tolerance).slice(0, -1), ...thin(points.slice(index), tolerance)];
}
// Corners stay sharp, everything else becomes a smooth curve through the kept points.
function outline(loop, { scale = 1, dx = 0, dy = 0, tolerance = 0.12 } = {}) {
  const half = Math.floor(loop.length / 2);
  const kept = [...thin(loop.slice(0, half + 1), tolerance).slice(0, -1), ...thin([...loop.slice(half), loop[0]], tolerance).slice(0, -1)];
  const p = kept.map(([x, y]) => [x * scale + dx, y * scale + dy]);
  const n = p.length;
  const f = (value) => +value.toFixed(1);
  const spots = kept.map((point) => loop.indexOf(point));
  // A side is straight when the traced points between its ends never leave the line.
  const sides = kept.map((a, i) => {
    const b = kept[(i + 1) % n];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const between = loop.slice(spots[i], spots[(i + 1) % n] || loop.length);
    const off = Math.max(0, ...between.map(([x, y]) => Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / length));
    return { direction: [(b[0] - a[0]) / length, (b[1] - a[1]) / length], straight: length > 9 && off < length * 0.012 };
  });
  const tangent = (i) => {
    const [before, after] = [sides[(i + n - 1) % n], sides[i]];
    const [[ux, uy], [vx, vy]] = [before.direction, after.direction];
    if (ux * vx + uy * vy < 0.75) return null;
    if (before.straight !== after.straight) return before.straight ? before.direction : after.direction;
    const t = Math.hypot(ux + vx, uy + vy) || 1;
    return [(ux + vx) / t, (uy + vy) / t];
  };
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [p[i], p[(i + 1) % n]];
    const reach = Math.hypot(b[0] - a[0], b[1] - a[1]) / 3;
    const [s, e] = [tangent(i), tangent((i + 1) % n)];
    if (reach < 0.25 || sides[i].straight || (!s && !e)) { d += `L${f(b[0])} ${f(b[1])}`; continue; }
    const c1 = s ? [a[0] + s[0] * reach, a[1] + s[1] * reach] : a;
    const c2 = e ? [b[0] - e[0] * reach, b[1] - e[1] * reach] : b;
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(b[0])} ${f(b[1])}`;
  }
  return `${d}Z`;
}
async function region(input, box, measure, { up = 1, blur = 0 } = {}) {
  const { data, info } = await sharp(input).extract(box).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const field = Buffer.alloc(info.width * info.height);
  for (let i = 0; i < field.length; i += 1) field[i] = Math.max(0, Math.min(255, measure(data[i * 3], data[i * 3 + 1], data[i * 3 + 2])));
  let image = sharp(field, { raw: { width: info.width, height: info.height, channels: 1 } });
  if (up > 1) image = image.resize(info.width * up, info.height * up, { kernel: 'cubic' });
  if (blur) image = image.blur(blur);
  const grown = await image.toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { field: grown.data, w: grown.info.width, h: grown.info.height, up, box };
}
const place = ({ up, box }, target) => ({ scale: target.scale / up, dx: (box.left - target.x) * target.scale + target.dx, dy: (box.top - target.y) * target.scale + target.dy, tolerance: target.tolerance ?? 0.3 });

// ---- wordmark ----
const word = { x: 134, y: 365, scale: 0.76, dx: 84, dy: 128 };
const gold = await region(source, { left: 120, top: 350, width: 428, height: 145 }, (r, g, b) => (r - 50) * 1.27, { up: 2, blur: 1.2 });
const white = await region(source, { left: 558, top: 350, width: 425, height: 145 }, (r, g, b) => (r - 50) * 1.27, { up: 2, blur: 1.2 });
const joined = (part, target) => contours(part.field, part.w, part.h, 127.5).filter((loop) => Math.abs(area(loop)) > 40).map((loop) => outline(loop, place(part, target))).join('');
const bread = joined(gold, word);
const music = joined(white, word);

// ---- toast, drawn around its own middle so it can swing ----
const toastBox = { left: 1170, top: 290, width: 345, height: 360 };
const toast = { x: 1343, y: 470, scale: 0.86, dx: 0, dy: 0 };
const silhouette = await region(source, toastBox, (r, g, b) => (r - b > 45 ? 255 : 0), { blur: 8 });
const face = await region(source, toastBox, (r, g, b) => (r > 200 ? (g - 160) * 4 : 0), { up: 2, blur: 1 });
const front = await region(source, toastBox, (r, g, b) => (r - b > 45 && r > 219 ? 255 : 0), { blur: 6 });
const biggest = (part) => contours(part.field, part.w, part.h, 127.5).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
const crustPath = outline(biggest(silhouette)[0], place(silhouette, { ...toast, tolerance: 0.4 }));
const frontPath = outline(biggest(front)[0], place(front, { ...toast, tolerance: 0.4 }));
const [faceLoop, playLoop, ...spots] = biggest(face);
const facePath = outline(faceLoop, place(face, toast));
const playPath = outline(playLoop, place(face, toast));
const spotPath = spots.filter((loop) => area(loop) * area(faceLoop) < 0 && Math.abs(area(loop)) > 16).map((loop) => outline(loop, place(face, toast))).join('');

// ---- taglines ----
const browser = await chromium.launch();
const lines = [];
try {
  const page = await browser.newPage({ viewport: { width: 2000, height: 160 } });
  const font = (await fs.readFile('public/assets/landing-preview/manrope-latin.woff2')).toString('base64');
  await page.setContent(`<style>@font-face{font-family:M;src:url(data:font/woff2;base64,${font});font-weight:200 800}body{margin:0;background:#000}p{margin:20px;font:500 78px/1.4 M;letter-spacing:-.01em;color:#fff;white-space:nowrap}</style><p></p>`);
  for (const line of TAGLINES) {
    await page.evaluate(async (text) => { document.querySelector('p').textContent = text; await document.fonts.ready; await document.fonts.load('500 78px M'); }, line);
    const part = await region(await page.screenshot(), { left: 0, top: 0, width: 2000, height: 160 }, (r) => r);
    lines.push(contours(part.field, part.w, part.h, 127.5).filter((loop) => Math.abs(area(loop)) > 6).map((loop) => outline(loop, { scale: 0.36, dx: 80, dy: 236, tolerance: 0.3 })).join(''));
  }
} finally { await browser.close(); }

// ---- equaliser: each cell only changes opacity, so any browser can run it ----
let seed = 11;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const LEVELS = 6;
const STEPS = 16;
const cellWidth = 34;
const cellHeight = 14;
const column = (i) => 84 + i * 46;
const patterns = Array.from({ length: 5 }, (_, p) => Array.from({ length: STEPS }, (_, s) => {
  const beat = s % 4 === 0 ? 1 : s % 4 === 2 ? 0.62 : 0.4;
  return Math.max(1, Math.min(LEVELS, Math.round((beat * (p % 2 ? 0.75 : 1) + (random() - 0.5) * 0.5) * LEVELS * 0.85)));
}));
let css = '';
patterns.forEach((pattern, p) => {
  for (let level = 2; level <= LEVELS; level += 1) {
    if (!pattern.some((height) => height >= level)) continue;
    // Lights up with the beat and falls off softly.
    const frames = pattern.map((height, s) => `${+(s / STEPS * 100).toFixed(2)}%{opacity:${height >= level ? 1 : pattern[(s + STEPS - 1) % STEPS] >= level ? 0.35 : 0}}`);
    css += `@keyframes e${p}${level}{${frames.join('')}100%{opacity:${pattern[0] >= level ? 1 : 0}}}.e${p}${level}{animation:e${p}${level} ${BEAT * 8}s linear infinite}`;
  }
});
let base = '';
let lit = '';
const order = [0, 1, 2, 3, 4, 1, 0, 3, 2, 4, 0, 1, 3, 2, 0, 4, 1, 2, 3, 0, 4, 2, 1, 3];
order.forEach((p, i) => {
  for (let level = 1; level <= LEVELS; level += 1) {
    const rect = `x="${column(i)}" y="${H - 8 - level * (cellHeight + 5)}" width="${cellWidth}" height="${cellHeight}" rx="4"`;
    base += `<rect ${rect}/>`;
    const still = patterns[p][0] >= level;
    lit += `<rect ${rect}${level > 1 && patterns[p].some((height) => height >= level) ? ` class="e${p}${level}"` : ''}${still ? '' : ' opacity="0"'}${level >= 5 ? ' fill="#ffc460" fill-opacity=".72"' : ''}/>`;
  }
});

// ---- strings, notes and stars ----
const strings = [
  ['M470 470C660 390 780 400 900 300S1060 90 1300 40', '#f5b94f', 0.75, 7],
  ['M560 470C740 400 830 400 930 310S1080 130 1300 80', '#f5b94f', 0.4, 9.5],
  ['M640 470C800 400 900 380 1000 300S1160 170 1300 120', '#5aa2ff', 0.75, 8],
  ['M740 470C860 420 960 370 1050 300S1200 210 1300 180', '#7f8cf5', 0.55, 11],
  ['M840 470C940 420 1040 390 1120 340S1230 280 1300 262', '#5aa2ff', 0.4, 8.7],
];
const stringMarkup = strings.map(([d, colour, opacity, time], i) => `<g class="sway" style="animation-delay:${-i * 1.3}s"><path d="${d}" stroke="${colour}" stroke-opacity="${opacity * 0.55}"/><path class="light" d="${d}" pathLength="100" stroke="${i % 2 ? '#dfe6ff' : '#fff1cf'}" stroke-width="2.4" style="animation-duration:${time}s;animation-delay:${-i * 2.1}s"/></g>`).join('');
const note = 'M8.4-31.5c1.6 6.2 13.6 7.4 12.4 18-.5 3.6-2.2 5.6-3.6 6.7-1 .8-2.4-.2-1.9-1.4 2.7-6.6-1.6-10-6.9-11.3V-3c0 5-4.7 8.4-9.4 8.4-4 0-6.6-2.3-6.6-5.4 0-4 4.1-7.1 8.3-7.1 1.4 0 2.6.2 3.6.8v-24.6c0-2.3 3.4-3 4.1-.6z';
const notes = [[905, 150, 1, 0], [838, 330, 0.75, 2.2], [1212, 392, 1.05, 4.1], [1180, 120, 0.7, 5.6]].map(([x, y, s, delay]) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="note" style="animation-delay:${-delay}s" d="${note}"/></g>`).join('');
const star = 'M0-14C1.4-3.6 3.6-1.4 14 0 3.6 1.4 1.4 3.6 0 14-1.4 3.6-3.6 1.4-14 0-3.6-1.4-1.4-3.6 0-14z';
const stars = [[1130, 62, 1, 0, '#ffd27a'], [806, 218, 0.6, 1.1, '#ffd27a'], [1098, 410, 0.9, 2, '#ffd27a'], [44, 300, 0.8, 0.6, '#f3b9d3'], [700, 60, 0.5, 1.7, '#cdd4ff'], [420, 44, 0.45, 2.6, '#cdd4ff']].map(([x, y, s, delay, colour]) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="star" style="animation-delay:${-delay}s" fill="${colour}" d="${star}"/></g>`).join('');

const turn = 4;
const total = TAGLINES.length * turn;
const share = 100 / TAGLINES.length;
css += `.sway{animation:sway 6s ease-in-out infinite alternate}@keyframes sway{from{transform:translateY(-5px)}to{transform:translateY(6px)}}`
  + `.light{stroke-dasharray:9 91;stroke-dashoffset:9;stroke-linecap:round;animation:light 8s linear infinite}@keyframes light{from{stroke-dashoffset:9}to{stroke-dashoffset:-91}}`
  + `.toast{animation:toast ${BEAT * 4}s ease-in-out infinite}@keyframes toast{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}`
  + `.bob{animation:bob ${BEAT * 2}s cubic-bezier(.3,0,.4,1) infinite}@keyframes bob{0%,100%{transform:translateY(5px) scale(1.012,.985)}50%{transform:translateY(-7px) scale(.995,1.008)}}`
  + `.shade{animation:shade ${BEAT * 2}s cubic-bezier(.3,0,.4,1) infinite}@keyframes shade{0%,100%{transform:scale(1);opacity:.42}50%{transform:scale(.9);opacity:.28}}`
  + `.play{animation:play ${BEAT * 2}s ease-out infinite}@keyframes play{0%{transform:scale(1.1)}45%,100%{transform:scale(1)}}`
  + `.ring{animation:ring ${BEAT * 4}s ease-out infinite}@keyframes ring{0%{transform:scale(.72);opacity:.5}80%,100%{transform:scale(1.32);opacity:0}}`
  + `.note{animation:note 7s linear infinite}@keyframes note{0%{transform:translate(0,26px) rotate(-8deg);opacity:0}18%{opacity:1}50%{transform:translate(7px,-8px) rotate(7deg)}78%{opacity:1}100%{transform:translate(-4px,-46px) rotate(-6deg);opacity:0}}`
  + `.star{animation:star 3.2s ease-in-out infinite}@keyframes star{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.45) rotate(45deg);opacity:.25}}`
  + `.line{animation:line ${total}s infinite}@keyframes line{0%{opacity:0;transform:translateY(12px)}${(share * 0.1).toFixed(2)}%,${(share * 0.9).toFixed(2)}%{opacity:1;transform:none}${share.toFixed(2)}%,100%{opacity:0;transform:translateY(-10px)}}`
  + `@media (prefers-reduced-motion:reduce){*{animation:none!important}.light,.ring{display:none}}`;
const tagMarkup = lines.map((d, i) => `<path class="line"${i ? ' opacity="0"' : ''} style="animation-delay:${i ? i * turn - total : 0}s" d="${d}"/>`).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Bread Music"><title>Bread Music</title><style>${css}</style><defs>`
  + '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1e3576"/><stop offset=".5" stop-color="#33418f"/><stop offset="1" stop-color="#6f55b0"/></linearGradient>'
  + '<radialGradient id="glow"><stop stop-color="#ffcf7d" stop-opacity=".34"/><stop offset=".55" stop-color="#b48cff" stop-opacity=".14"/><stop offset="1" stop-color="#8f7bff" stop-opacity="0"/></radialGradient>'
  + '<linearGradient id="crust" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7b552"/><stop offset="1" stop-color="#e2933a"/></linearGradient>'
  + '<linearGradient id="face" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe9c4"/><stop offset="1" stop-color="#fbd59b"/></linearGradient>'
  + '<linearGradient id="go" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f2a647"/><stop offset="1" stop-color="#dd8533"/></linearGradient>'
  + '<linearGradient id="fall" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
  + `<mask id="edge" maskUnits="userSpaceOnUse" x="0" y="300" width="${W}" height="160"><rect y="300" width="${W}" height="160" fill="url(#fall)"/></mask>`
  + `<radialGradient id="dark"><stop stop-color="#0e1440"/><stop offset="1" stop-color="#0e1440" stop-opacity="0"/></radialGradient><clipPath id="card"><rect width="${W}" height="${H}" rx="22"/></clipPath></defs>`
  + `<g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="url(#bg)"/><circle cx="1010" cy="225" r="330" fill="url(#glow)"/>`
  + `<g mask="url(#edge)"><g fill="#8d8bd8" fill-opacity=".1">${base}</g><g fill="#a29bf0" fill-opacity=".5">${lit}</g></g>`
  + `<g fill="none" stroke-width="2">${stringMarkup}</g>${stars}<g fill="#f7b955">${notes}</g>`
  + `<g fill="#f9ba56"><path d="${bread}"/></g><path fill="#fff" d="${music}"/><g fill="#d9d8ff">${tagMarkup}</g>`
  + `<g transform="translate(1010 222)"><g transform="translate(4 178)"><ellipse class="shade" rx="120" ry="18" fill="url(#dark)"/></g><circle class="ring" r="150" fill="none" stroke="#ffd58c" stroke-width="2.5"/><g class="toast"><g class="bob"><path fill="#ca712b" d="${crustPath}"/><path fill="url(#crust)" d="${frontPath}"/><path fill="url(#face)" d="${facePath}"/><path fill="#edb060" d="${spotPath}"/><path class="play" fill="url(#go)" d="${playPath}"/></g></g></g></g></svg>`;
await fs.writeFile(output, svg);
console.log(`${(svg.length / 1024).toFixed(0)} KB`);

if (process.argv.includes('--check')) {
  const view = await chromium.launch();
  try {
    const page = await view.newPage({ viewport: { width: W, height: H * 2 + 20 } });
    await page.setContent(`<style>body{margin:0;background:#0d1117}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="display:block;width:100%">`);
    for (const [index, ms] of [300, 500, 700, 6300].entries()) {
      await page.waitForTimeout(ms);
      await page.locator('img').screenshot({ path: path.resolve(`../.tmp/readme/banner-${index}.png`) });
    }
  } finally { await view.close(); }
}
