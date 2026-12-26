// @ts-check
// A small grid of coloured cells that turns into SVG, for scenes drawn the way the runner is.
const { BREADS, PALETTE } = require('./breadArt');

const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const hexOf = (values) => `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
const mix = (from, to, amount) => {
  const a = channels(from);
  const b = channels(to);
  return hexOf(a.map((value, index) => value + (b[index] - value) * amount));
};

// Uneven thresholds, so a soft light breaks up into a pattern of pixels and not into rings.
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((value) => (value + 0.5) / 16);

function createCanvas(width, height, fill = '') {
  const cells = new Array(width * height).fill(fill);

  function dot(x, y, color) {
    if (x >= 0 && y >= 0 && x < width && y < height && color) cells[y * width + x] = color;
  }

  function rect(x, y, w, h, color) {
    for (let row = y; row < y + h; row += 1) for (let column = x; column < x + w; column += 1) dot(column, row, color);
  }

  /** A box with a one cell outline. */
  function box(x, y, w, h, color, outline) {
    rect(x, y, w, h, outline);
    rect(x + 1, y + 1, w - 2, h - 2, color);
  }

  /**
   * Rows of characters, each looked up in the palette; dots and unknown characters stay clear.
   * @param {number} x
   * @param {number} y
   * @param {string[]} rows
   * @param {{ palette?: Record<string, string>, scale?: number, tint?: (color: string) => string }} [options]
   */
  function sprite(x, y, rows, { palette = PALETTE, scale = 1, tint = (color) => color } = {}) {
    rows.forEach((row, line) => [...row].forEach((key, column) => {
      if (key !== '.' && palette[key]) rect(x + column * scale, y + line * scale, scale, scale, tint(palette[key]));
    }));
  }

  /** Light that falls off from a point, in steps. */
  function glow(cx, cy, radius, color, strength = 0.5) {
    for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(height, cy + radius); y += 1) {
      for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(width, cx + radius); x += 1) {
        const near = 1 - Math.hypot(x - cx, y - cy) / radius;
        if (near <= 0) continue;
        const steps = near * 4;
        const level = (Math.floor(steps) + (steps % 1 > DITHER[(y % 4) * 4 + (x % 4)] ? 1 : 0)) / 4;
        if (level) cells[y * width + x] = mix(cells[y * width + x] || '#000000', color, level * strength);
      }
    }
  }

  /** A gradient from top to bottom, broken up into pixels where two colours meet. */
  function fade(x, y, w, h, colors) {
    for (let row = Math.max(0, y); row < Math.min(height, y + h); row += 1) {
      const at = ((row - y) / Math.max(1, h - 1)) * (colors.length - 1);
      for (let column = Math.max(0, x); column < Math.min(width, x + w); column += 1) {
        const step = Math.floor(at) + (at % 1 > DITHER[(row % 4) * 4 + (column % 4)] ? 1 : 0);
        cells[row * width + column] = colors[step];
      }
    }
  }

  const at = (x, y) => (x >= 0 && y >= 0 && x < width && y < height ? cells[y * width + x] : '');

  /** Changes every colour that is there, once for each colour. */
  function recolor(change) {
    const known = new Map([['', '']]);
    cells.forEach((color, index) => {
      if (!known.has(color)) known.set(color, change(color));
      cells[index] = known.get(color);
    });
  }

  /** Lays another canvas of the same size on top; its clear cells stay clear. */
  function stamp(other) {
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) dot(x, y, other.at(x, y));
  }

  /** One path for each colour, made of horizontal runs. */
  function svg({ x = 0, y = 0, size = 1 } = {}) {
    /** @type {Map<string, string[]>} */
    const runs = new Map();
    for (let row = 0; row < height; row += 1) {
      for (let start = 0; start < width;) {
        const color = cells[row * width + start];
        let end = start + 1;
        while (end < width && cells[row * width + end] === color) end += 1;
        if (color) {
          const run = `M${start} ${row}h${end - start}v1h${start - end}z`;
          const known = runs.get(color);
          if (known) known.push(run);
          else runs.set(color, [run]);
        }
        start = end;
      }
    }
    const paths = [...runs].map(([color, parts]) => `<path fill="${color}" d="${parts.join('')}"/>`).join('');
    return `<g transform="translate(${x} ${y}) scale(${size})" shape-rendering="crispEdges">${paths}</g>`;
  }

  /**
   * The cells themselves, for a picture that is nothing but cells: toPng makes it from these several times faster than
   * from SVG. Every cell needs a colour.
   */
  function pixels({ size = 1 } = {}) {
    const data = Buffer.alloc(cells.length * 3);
    /** @type {Map<string, number>} */
    const known = new Map();
    cells.forEach((color, index) => {
      let value = known.get(color);
      if (value === undefined) {
        value = Number.parseInt(color.slice(1) || '0', 16);
        known.set(color, value);
      }
      data.writeUIntBE(value, index * 3, 3);
    });
    return { width, height, size, data };
  }

  return { width, height, dot, rect, box, sprite, glow, fade, at, recolor, stamp, svg, pixels };
}

const breadRows = (id) => (BREADS.find((bread) => bread.id === id) || BREADS[0]).rows;

module.exports = { createCanvas, breadRows, mix };
