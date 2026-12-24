// @ts-check
const sharp = require('sharp');
const { GIFEncoder, nearestColorIndex, quantize } = require('gifenc');
const { buildArcadeSvg } = require('./arcadeRenderer');
const { GRID, REEL_SYMBOLS, backdrop, visual } = require('./arcadeVisuals');
const { createCanvas } = require('./pixelArt');

const WIDTH = 800;
const HEIGHT = 467;
const MAX_BYTES = 7_500_000;

// The card is 1200x700 and the animation 800x467, so a cell of it is exactly 4 pixels.
const SCALE = 2 / 3;
const PIXELS = 4;
// The only part of the card that changes between frames, in cells. There is no type in there, so
// those frames are filled in cell by cell and only the first and the last are drawn from the SVG.
const MOVING = {
  slots: { x: 38, y: 17, width: 137, height: 63 },
  roulette: { x: 33, y: 17, width: 134, height: 63 },
  coinflip: { x: 74, y: 17, width: 52, height: 63 },
  dice: { x: 7, y: 17, width: 186, height: 63 },
};
const PALETTE_SIZE = 255;
const FLAT_COLORS = 160;

/** The whole card, with its type, as pixels. */
function drawCard(input) {
  return sharp(Buffer.from(buildArcadeSvg(input, SCALE))).ensureAlpha().raw().toBuffer();
}

/** The colours of the cells in the moving part, as 0xrrggbb. */
function drawMoving({ type, data, accent }) {
  const area = MOVING[type];
  const scene = backdrop(type).cells;
  const canvas = createCanvas(GRID.width, GRID.height);
  visual(canvas, type, data, accent);
  const cells = new Uint32Array(area.width * area.height);
  for (let y = 0; y < area.height; y += 1) {
    for (let x = 0; x < area.width; x += 1) {
      const color = canvas.at(area.x + x, area.y + y) || scene.at(area.x + x, area.y + y);
      cells[y * area.width + x] = Number.parseInt(color.slice(1), 16);
    }
  }
  return cells;
}

// One palette for the whole animation. The colours of the cells are kept exactly and only the rest
// (the edges of the letters) is reduced. Looking a colour up again costs one array read.
function createColorIndex(cards, moving) {
  const counts = new Map();
  const count = (color, times) => counts.set(color, (counts.get(color) || 0) + times);
  for (const cells of moving) for (const color of cells) count(color, 1);
  for (const rgba of cards) {
    // Every cell of a card is one colour, so one pixel of it says enough.
    for (let y = 1; y < HEIGHT; y += PIXELS) {
      for (let x = 1; x < WIDTH; x += PIXELS) {
        const at = (y * WIDTH + x) * 4;
        count((rgba[at] << 16) | (rgba[at + 1] << 8) | rgba[at + 2], 1);
      }
    }
  }
  const flat = [...counts].sort((a, b) => b[1] - a[1]).slice(0, FLAT_COLORS)
    .map(([color]) => [color >> 16, (color >> 8) & 0xff, color & 0xff]);
  const mixed = quantize(Buffer.concat(cards), PALETTE_SIZE - flat.length, { format: 'rgb565' });
  const palette = [...flat, ...mixed];
  const known = new Int16Array(65536).fill(-1);
  const keyOf = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
  // Similar colours share a slot, and there the most common one decides.
  flat.forEach(([r, g, b], index) => {
    const key = keyOf(r, g, b);
    if (known[key] < 0) known[key] = index;
  });
  return {
    palette,
    indexOf(r, g, b) {
      const key = keyOf(r, g, b);
      if (known[key] < 0) known[key] = nearestColorIndex(palette, [r, g, b]);
      return known[key];
    },
  };
}

const NOTHING = { left: 0, top: 0, width: 1, height: 1 };

/** The smallest rectangle around everything `isNew` says yes to, or nothing. */
function bounds(width, height, isNew) {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isNew(y * width + x)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

// What changed since the picture before it. Pixels that stayed the same are transparent, which keeps
// the file small.
function movingPatch(area, now, before, indexOf, transparentIndex) {
  const box = bounds(area.width, area.height, (at) => now[at] !== before[at]);
  if (!box) return { ...NOTHING, pixels: new Uint8Array([transparentIndex]) };
  const width = box.width * PIXELS;
  const pixels = new Uint8Array(width * box.height * PIXELS).fill(transparentIndex);
  for (let y = 0; y < box.height; y += 1) {
    const start = y * PIXELS * width;
    for (let x = 0; x < box.width; x += 1) {
      const at = (box.top + y) * area.width + box.left + x;
      if (now[at] !== before[at]) pixels.fill(indexOf(now[at] >> 16, (now[at] >> 8) & 0xff, now[at] & 0xff), start + x * PIXELS, start + (x + 1) * PIXELS);
    }
    for (let line = 1; line < PIXELS; line += 1) pixels.copyWithin(start + line * width, start, start + width);
  }
  return { pixels, left: (area.x + box.left) * PIXELS, top: (area.y + box.top) * PIXELS, width, height: box.height * PIXELS };
}

/** The last card on top of the first one, whose moving part now shows `cells`. */
function lastPatch(still, first, area, cells, indexOf, transparentIndex) {
  const now = new Uint32Array(still.buffer, still.byteOffset, WIDTH * HEIGHT);
  const before = new Uint32Array(first.buffer, first.byteOffset, WIDTH * HEIGHT);
  const colorAt = (at) => ((still[at * 4] << 16) | (still[at * 4 + 1] << 8) | still[at * 4 + 2]) >>> 0;
  const isNew = (at) => {
    const x = Math.floor((at % WIDTH) / PIXELS) - area.x;
    const y = Math.floor(at / WIDTH / PIXELS) - area.y;
    if (x < 0 || y < 0 || x >= area.width || y >= area.height) return now[at] !== before[at];
    return colorAt(at) !== cells[y * area.width + x];
  };
  const box = bounds(WIDTH, HEIGHT, isNew);
  if (!box) return { ...NOTHING, pixels: new Uint8Array([transparentIndex]) };
  const pixels = new Uint8Array(box.width * box.height).fill(transparentIndex);
  for (let y = 0; y < box.height; y += 1) {
    for (let x = 0; x < box.width; x += 1) {
      const at = (box.top + y) * WIDTH + box.left + x;
      if (isNew(at)) pixels[y * box.width + x] = indexOf(still[at * 4], still[at * 4 + 1], still[at * 4 + 2]);
    }
  }
  return { ...box, pixels };
}

// gifenc always places a frame in the top left corner, so the position is filled in afterwards. It
// follows the 8 bytes of the graphic control extension and the image separator.
function writePatch(gif, patch, options) {
  const start = gif.bytesView().length;
  gif.writeFrame(patch.pixels, patch.width, patch.height, { ...options, transparent: true, dispose: 1 });
  const view = gif.bytesView();
  if (view[start + 8] !== 0x2c) throw new Error('Unexpected GIF frame layout');
  view[start + 9] = patch.left & 0xff;
  view[start + 10] = patch.left >> 8;
  view[start + 11] = patch.top & 0xff;
  view[start + 12] = patch.top >> 8;
}

async function encodeFrames(frames) {
  const last = frames.length - 1;
  const area = MOVING[frames[0].input.type];
  const [first, still] = await Promise.all([drawCard(frames[0].input), drawCard(frames[last].input)]);
  const moving = frames.slice(0, last).map(({ input }) => drawMoving(input));

  const { palette, indexOf } = createColorIndex([first, still], moving);
  const transparentIndex = palette.length;
  const whole = new Uint8Array(WIDTH * HEIGHT);
  for (let at = 0; at < whole.length; at += 1) whole[at] = indexOf(first[at * 4], first[at * 4 + 1], first[at * 4 + 2]);
  const gif = GIFEncoder();
  gif.writeFrame(whole, WIDTH, HEIGHT, { palette: [...palette, [0, 0, 0]], delay: frames[0].delay, repeat: -1, dispose: 1 });
  for (let index = 1; index <= last; index += 1) {
    const patch = index < last
      ? movingPatch(area, moving[index], moving[index - 1], indexOf, transparentIndex)
      : lastPatch(still, first, area, moving[last - 1], indexOf, transparentIndex);
    writePatch(gif, patch, { delay: frames[index].delay, transparentIndex });
  }
  gif.finish();
  const output = Buffer.from(gif.bytes());
  if (output.length > MAX_BYTES) throw new Error(`Animation exceeds ${MAX_BYTES} bytes`);
  return output;
}

/**
 * Every game is the still card with something moving on it. `move` gets the time from 0 to 1 and the
 * frame, and returns what is different; the last frame is always the still card itself.
 */
function animate(input, { frameCount, delay, status, detail, move }) {
  return encodeFrames(Array.from({ length: frameCount }, (_, index) => {
    if (index === frameCount - 1) return { input, delay: 1400 };
    return {
      input: { ...input, status, detail, accent: '#8f82eb', data: { ...input.data, ...move(index / (frameCount - 1), index) } },
      delay,
    };
  }));
}

function renderSlotsAnimation(input) {
  // The frame in which each reel stops.
  const stops = [7, 10, 13];
  const lever = [0.35, 1, 0.7, 0.25];
  const targets = input.data.symbols.map((symbol) => REEL_SYMBOLS.indexOf(symbol));
  return animate(input, {
    frameCount: 15,
    delay: 90,
    status: 'SPINNING',
    detail: 'The reels are slowing down',
    move: (_, index) => ({
      reels: targets.map((target, reel) => target - stops[reel] * 0.68 * ((1 - Math.min(1, index / stops[reel])) ** 2)),
      lever: lever[index] || 0,
    }),
  });
}

function renderRouletteAnimation(input) {
  const dropAt = 0.72;
  return animate(input, {
    frameCount: 20,
    delay: 85,
    status: 'SPINNING',
    detail: 'The wheel is in motion',
    move: (time) => {
      const offset = -430 * ((1 - time) ** 2.2);
      // The ball runs against the wheel, falls into the winning pocket and rides along in it.
      const left = Math.max(0, 1 - time / dropAt);
      const fall = Math.min(1, Math.max(0, (time - dropAt + 0.16) / 0.16));
      return { offset, ball: { angle: offset + 1000 * (left ** 1.6), radius: 378 - 94 * fall * fall } };
    },
  });
}

function renderCoinflipAnimation(input) {
  const other = input.data.result === 'heads' ? 'tails' : 'heads';
  return animate(input, {
    frameCount: 16,
    delay: 80,
    status: 'FLIPPING',
    detail: 'The coin is in the air',
    move: (time) => {
      const tilt = (1 - time) * Math.PI * 6;
      return { tilt, height: Math.sin(time * Math.PI), result: Math.cos(tilt) >= 0 ? input.data.result : other };
    },
  });
}

function renderDiceAnimation(input) {
  const frameCount = 13;
  const sides = Math.max(2, Number.parseInt(String(input.data.notation || 'd6').split('d')[1], 10) || 6);
  return animate(input, {
    frameCount,
    delay: 90,
    status: 'ROLLING',
    detail: `${input.data.notation} is rolling`,
    move: (time, index) => ({
      tumble: (1 - time) ** 2,
      rolls: input.data.rolls.map((target, die) => (
        // The dice stop changing just before they lie still, and "+12" is not a die.
        typeof target !== 'number' || index > frameCount - 4 ? target : ((index * 7 + die * 11) % sides) + 1
      )),
    }),
  });
}

const renderers = {
  slots: renderSlotsAnimation,
  roulette: renderRouletteAnimation,
  coinflip: renderCoinflipAnimation,
  dice: renderDiceAnimation,
};

function renderAnimation(type, input) {
  const renderer = renderers[type];
  if (!renderer) throw new Error(`Unknown animation type: ${type}`);
  return renderer(input);
}

module.exports = { WIDTH, HEIGHT, renderAnimation };
