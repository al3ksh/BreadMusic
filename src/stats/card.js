// @ts-check
const { toPng } = require('../games/toPng');
const { renderBrandMark } = require('../games/brandAssets');
const { emsOf, escapeXml, fit } = require('../games/plotRenderer');

// Shared frame and drawing helpers for the /stats images: glass panels over a blurred cover, like the Activity.
const WIDTH = 1200;
const HEIGHT = 700;
const LEFT = 40;
const RIGHT = 1160;
const TOP = 116;
const BOTTOM = 644;
const GAP = 16;

const COLORS = {
  text: '#fbf9ff',
  soft: '#d6d0e4',
  muted: '#aaa3bd',
  accent: '#a99cff',
  good: '#6fe0a8',
  bad: '#ff8080',
  gold: '#ffc96b',
  ground: '#0f0d17',
};

function percent(share) {
  const value = share * 100;
  if (value > 0 && value < 1) return '<1%';
  return `${Math.round(value)}%`;
}

function formatCount(value) {
  const number = Number(value) || 0;
  if (Math.abs(number) >= 1_000_000) return `${(number / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(number) >= 100_000) return `${(number / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return new Intl.NumberFormat('en-US').format(Math.round(number));
}

function formatListened(ms) {
  const minutes = Math.round((Number(ms) || 0) / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return days < 100 ? `${days}d ${hours % 24}h` : `${formatCount(days)}d`;
}

/**
 * One line of text, cut to `width` pixels in the widest font it can end up in.
 * @param {number} x
 * @param {number} y
 * @param {unknown} value
 * @param {{ size?: number, weight?: number, color?: string, align?: 'start' | 'middle' | 'end', width?: number }} [options]
 */
function words(x, y, value, { size = 20, weight = 600, color = COLORS.text, align = 'start', width = 0 } = {}) {
  const shown = width ? fit(value, width / size) : String(value ?? '');
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${align}">${escapeXml(shown)}</text>`;
}

/** The same, at the largest of the sizes down to `least` at which nothing has to be cut. */
function wordsThatFit(x, y, value, { size, least, width, ...rest }) {
  const fitting = Math.floor(width / Math.max(0.1, emsOf(String(value ?? ''))));
  return words(x, y, value, { ...rest, width, size: Math.max(least, Math.min(size, fitting)) });
}

/** Up to `most` lines, the last one cut if there is more to say. Returns the drawing and how many lines it took. */
function paragraph(x, y, value, { size, width, most = 2, step = size * 1.2, ...rest }) {
  const lines = [''];
  for (const word of String(value ?? '').split(/\s+/)) {
    const longer = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines[lines.length - 1] && lines.length < most && emsOf(longer) > width / size) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return { svg: lines.map((line, index) => words(x, y + index * step, line, { size, width, ...rest })).join(''), lines: lines.length };
}

/** A sheet of glass. What is behind it is blurred already, so a little white is all it takes. */
function glass(x, y, width, height, radius = 26) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="#1a1626" fill-opacity="0.42"/>
    <rect x="${x + 0.75}" y="${y + 0.75}" width="${width - 1.5}" height="${height - 1.5}" rx="${radius - 0.75}" fill="url(#pane)" stroke="url(#edge)" stroke-width="1.5"/>`;
}

/** A number with what it counts under it. */
function figure(x, y, label, value, { size = 40, width = 200, color = COLORS.text } = {}) {
  return `${wordsThatFit(x, y, value, { size, least: 20, width, weight: 800, color })}${words(x, y + 30, label, { size: 17, color: COLORS.muted, width })}`;
}

/** Panes side by side, one figure in each. */
function figureRow(figures, { x = LEFT, y = TOP, width = RIGHT - LEFT, height = 112 } = {}) {
  const each = (width - GAP * (figures.length - 1)) / figures.length;
  // One size for the whole row, set by whoever needs the most room.
  const size = Math.min(40, ...figures.map((entry) => Math.floor((each - 40) / Math.max(1, emsOf(entry.value)))));
  return figures.map((entry, index) => {
    const left = x + index * (each + GAP);
    return glass(left, y, each, height) + figure(left + 22, y + 56, entry.label, entry.value, { size, width: each - 36, color: entry.color });
  }).join('');
}

/** A cover with round corners, or a quiet stand-in with a note on it. */
function cover(id, x, y, size, art, radius = Math.round(size * 0.12)) {
  const clip = `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}"/></clipPath>`;
  if (art) return `${clip}<image x="${x}" y="${y}" width="${size}" height="${size}" href="${art}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;
  const unit = size / 24;
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="#ffffff" fill-opacity="0.1"/>
    <path transform="translate(${x} ${y}) scale(${unit})" d="M9.5 16.2V7.6l7-1.6v8.6" fill="none" stroke="${COLORS.soft}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x + 7.9 * unit}" cy="${y + 16.2 * unit}" r="${1.9 * unit}" fill="${COLORS.soft}"/><circle cx="${x + 14.9 * unit}" cy="${y + 14.6 * unit}" r="${1.9 * unit}" fill="${COLORS.soft}"/>`;
}

function bar({ x, y, width, share, color = COLORS.accent, height = 6 }) {
  const filled = share > 0 ? Math.max(height, Math.round(width * Math.min(1, share))) : 0;
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="#ffffff" fill-opacity="0.1"/>
    ${filled ? `<rect x="${x}" y="${y}" width="${filled}" height="${height}" rx="${height / 2}" fill="${color}"/>` : ''}`;
}

/** Round-ended columns with labels underneath; the best one is gold. */
function columnChart({ x, y, width, height, values, labels, highlight = -1, most = 34 }) {
  const max = Math.max(1, ...values);
  const slot = width / values.length;
  const wide = Math.min(most, slot * 0.6);
  const base = y + height - 32;
  return values.map((value, index) => {
    const middle = Math.round(x + slot * index + slot / 2);
    const tall = value > 0 ? Math.max(wide, Math.round((value / max) * (height - 66))) : 6;
    const best = index === highlight;
    return `<rect x="${(middle - wide / 2).toFixed(1)}" y="${base - tall}" width="${wide.toFixed(1)}" height="${tall}" rx="${Math.min(wide, tall) / 2}" fill="${best ? COLORS.gold : value > 0 ? COLORS.accent : '#ffffff'}"${value > 0 ? '' : ' fill-opacity="0.14"'}/>
      ${value > 0 ? words(middle, base - tall - 11, formatCount(value), { size: 17, weight: 700, align: 'middle', color: best ? COLORS.gold : COLORS.soft }) : ''}
      ${words(middle, base + 30, labels[index], { size: 17, align: 'middle', color: best ? COLORS.text : COLORS.muted })}`;
  }).join('');
}

/**
 * @param {{ eyebrow: string, title: string, scope: string, subject: string, body: string, footer?: string, ambient?: string | null, tint?: string }} parts
 * `ambient` is a small blurred cover to stretch over the whole card; without one there is a soft light of the `tint`.
 */
function frame({ eyebrow, title, scope, subject, body, footer = '', ambient = null, tint = '#6c5fd0' }) {
  const behind = ambient
    ? `<image width="${WIDTH}" height="${HEIGHT}" href="${ambient}" preserveAspectRatio="none"/><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#shade)"/>`
    : `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#lightA)"/><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#lightB)"/>`;
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <clipPath id="brandLogoClip"><circle cx="58" cy="54" r="24"/></clipPath>
      <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COLORS.ground}" stop-opacity="0.5"/><stop offset="1" stop-color="${COLORS.ground}" stop-opacity="0.74"/></linearGradient>
      <linearGradient id="pane" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.13"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.04"/></linearGradient>
      <linearGradient id="edge" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.3"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.08"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.16"/></linearGradient>
      <radialGradient id="lightA" cx="0.12" cy="0" r="0.95"><stop offset="0" stop-color="${tint}" stop-opacity="0.48"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient>
      <radialGradient id="lightB" cx="1" cy="1" r="0.75"><stop offset="0" stop-color="#c06a8c" stop-opacity="0.36"/><stop offset="1" stop-color="#c06a8c" stop-opacity="0"/></radialGradient>
    </defs>
    <style>text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }</style>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.ground}"/>
    ${behind}
    ${renderBrandMark()}
    ${words(98, 44, eyebrow, { size: 19, color: COLORS.soft })}
    ${words(98, 80, title, { size: 36, weight: 800, width: 620 })}
    ${words(RIGHT, 44, scope, { size: 19, color: COLORS.soft, align: 'end' })}
    ${wordsThatFit(RIGHT, 80, subject, { size: 30, least: 22, weight: 800, width: 440, align: 'end' })}
    ${body}
    ${footer ? words(WIDTH / 2, 679, footer, { size: 18, weight: 500, color: COLORS.soft, align: 'middle', width: 1100 }) : ''}
  </svg>`;
}

async function renderSvg(svg) {
  return toPng(svg);
}

module.exports = {
  BOTTOM, COLORS, GAP, HEIGHT, LEFT, RIGHT, TOP, WIDTH,
  bar, columnChart, cover, escapeXml, figure, figureRow, formatCount, formatListened, frame, glass, paragraph, percent, renderSvg, words, wordsThatFit,
};
