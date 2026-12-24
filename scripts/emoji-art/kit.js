// Shared colours and helpers for the pixel emojis. Every key means the same colour in every sprite.
const INK = '#160f2e';
const PALETTE = {
  K: INK, W: '#ffffff', w: '#e9e4f5', S: '#c9c3dc', M: '#a7a3bd', d: '#6d6886', D: '#443f5e',
  R: '#ee5b69', r: '#a92f48', P: '#ff9fb2', p: '#d9688c',
  O: '#ff9445', o: '#cf6326', Y: '#ffd05a', y: '#c98a22', H: '#fff0c4',
  G: '#5cc48a', g: '#2f7d5a', L: '#a8e07a', l: '#6ea845',
  C: '#8fd6f6', c: '#d3f1fd', B: '#4f9fe0', b: '#2f5fa8', N: '#22336b',
  A: '#a99cf5', a: '#6c5ad0', V: '#40358f',
  T: '#d38c45', t: '#a8622a', E: '#f0c27a', e: '#fde2a6', Q: '#7a4326', q: '#4a2914',
};

/** A dark line around whatever is in the rows, so a sprite reads on a light and on a dark Discord. */
function outlined(rows) {
  const width = Math.max(...rows.map((row) => row.length));
  const at = (x, y) => rows[y]?.[x] ?? '.';
  return Array.from({ length: rows.length + 2 }, (_, y) => Array.from({ length: width + 2 }, (__, x) => {
    const own = at(x - 1, y - 1);
    if (own !== '.') return own;
    return [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => at(x - 1 + dx, y - 1 + dy) !== '.') ? 'K' : '.';
  }).join(''));
}

/** 16 by 16 cells on a 128 pixel picture. Art is at most 14 by 14, the outline takes the rest. */
const GRID = 16;
function spriteSvg(rows, { palette = PALETTE, outline = true } = {}) {
  const cells = outline ? outlined(rows) : rows;
  const width = Math.max(...cells.map((row) => row.length));
  if (width > GRID || cells.length > GRID) throw new Error(`is ${width}x${cells.length} cells, the most is ${GRID}x${GRID} with the outline`);
  const left = Math.floor((GRID - width) / 2);
  const top = Math.floor((GRID - cells.length) / 2);
  const parts = cells.flatMap((row, y) => [...row].map((key, x) => {
    if (key === '.') return '';
    if (!palette[key]) throw new Error(`uses the unknown colour "${key}"`);
    return `<rect x="${left + x}" y="${top + y}" width="1" height="1" fill="${palette[key]}"/>`;
  }));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 ${GRID} ${GRID}" shape-rendering="crispEdges">${parts.join('')}</svg>`;
}

module.exports = { PALETTE, spriteSvg };
