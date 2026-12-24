// @ts-check
const sharp = require('sharp');
const { GIFEncoder, nearestColorIndex, quantize } = require('gifenc');
const { buildArcadeSvg } = require('./arcadeRenderer');
const { REEL_SYMBOLS } = require('./arcadeVisuals');

const WIDTH = 800;
const HEIGHT = 467;
const MAX_BYTES = 7_500_000;

// The card is 1200x700 and the animation 800x467, so the scale is exactly 2/3. Every area below
// uses multiples of 3 to land on whole pixels.
const SCALE = 2 / 3;
const CARD = { x: 0, y: 0, width: WIDTH / SCALE, height: HEIGHT / SCALE };
// The only part of the card that changes between frames, for each game.
const MOVING = {
  slots: { x: 231, y: 105, width: 795, height: 372 },
  roulette: { x: 195, y: 102, width: 810, height: 375 },
  coinflip: { x: 453, y: 102, width: 294, height: 375 },
  dice: { x: 42, y: 102, width: 1116, height: 375 },
};
// The last frame may light up anything above the metrics, and it is where the result appears.
const RESULT = { x: 42, y: 102, width: 1116, height: 477 };
const PALETTE_SIZE = 255;
const FLAT_COLORS = 64;
// Frames share their threads with every file the bot reads, so a few at once and never all twenty.
const FRAMES_AT_ONCE = 2;

async function drawArea(input, area) {
  const svg = buildArcadeSvg(input, { ...area, scale: SCALE, partial: area !== CARD });
  const rgba = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  return {
    rgba,
    left: Math.round(area.x * SCALE),
    top: Math.round(area.y * SCALE),
    width: Math.round(area.width * SCALE),
    height: Math.round(area.height * SCALE),
  };
}

// One palette for the whole animation. The card is mostly flat colours, so the most common ones are
// kept exactly and only the rest (soft edges, the logo) is reduced. Looking a colour up again costs
// one array read.
function createColorIndex(pictures) {
  const counts = new Map();
  for (const { rgba } of pictures) {
    // Every third pixel is plenty to find the flat colours.
    for (let at = 0; at < rgba.length; at += 12) {
      const color = (rgba[at] << 16) | (rgba[at + 1] << 8) | rgba[at + 2];
      counts.set(color, (counts.get(color) || 0) + 1);
    }
  }
  const flat = [...counts].sort((a, b) => b[1] - a[1]).slice(0, FLAT_COLORS)
    .map(([color]) => [color >> 16, (color >> 8) & 0xff, color & 0xff]);
  const mixed = quantize(Buffer.concat(pictures.map((picture) => picture.rgba)), PALETTE_SIZE - flat.length, { format: 'rgb565' });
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
    indexOf(rgba, offset) {
      const r = rgba[offset];
      const g = rgba[offset + 1];
      const b = rgba[offset + 2];
      const key = keyOf(r, g, b);
      if (known[key] < 0) known[key] = nearestColorIndex(palette, [r, g, b]);
      return known[key];
    },
  };
}

// Puts a picture on the canvas and returns the smallest rectangle that really changed. Pixels in it
// that stayed the same are transparent, which keeps the file small.
function paint(canvas, picture, previous, colors, transparentIndex) {
  const { rgba, left, top, width, height } = picture;
  // Most of a frame is the same as the one before it, which is quicker to see in the raw pixels.
  const now = new Uint32Array(rgba.buffer, rgba.byteOffset, width * height);
  const sameArea = previous && previous.left === left && previous.top === top && previous.width === width && previous.height === height;
  const before = sameArea ? new Uint32Array(previous.rgba.buffer, previous.rgba.byteOffset, width * height) : null;
  const changed = new Uint8Array(width * height).fill(transparentIndex);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      if (before && before[at] === now[at]) continue;
      const index = colors.indexOf(rgba, at * 4);
      const target = (top + y) * WIDTH + left + x;
      if (canvas[target] === index) continue;
      canvas[target] = index;
      changed[at] = index;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  if (x1 < 0) return { pixels: new Uint8Array([transparentIndex]), left: 0, top: 0, width: 1, height: 1 };
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const pixels = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const start = (y0 + y) * width + x0;
    pixels.set(changed.subarray(start, start + w), y * w);
  }
  return { pixels, left: left + x0, top: top + y0, width: w, height: h };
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
  const moving = MOVING[frames[0].input.type];
  const pictures = new Array(frames.length);
  let next = 0;
  await Promise.all(Array.from({ length: FRAMES_AT_ONCE }, async () => {
    while (next < frames.length) {
      const index = next;
      next += 1;
      pictures[index] = await drawArea(frames[index].input, index === 0 ? CARD : index === frames.length - 1 ? RESULT : moving);
    }
  }));

  const colors = createColorIndex([pictures[0], pictures[Math.floor(frames.length / 2)], pictures[pictures.length - 1]]);
  const transparentIndex = colors.palette.length;
  const palette = [...colors.palette, [0, 0, 0]];
  const canvas = new Uint8Array(WIDTH * HEIGHT).fill(transparentIndex);
  const gif = GIFEncoder();
  pictures.forEach((picture, index) => {
    const patch = paint(canvas, picture, pictures[index - 1], colors, transparentIndex);
    const { delay } = frames[index];
    if (index === 0) gif.writeFrame(patch.pixels, WIDTH, HEIGHT, { palette, delay, repeat: -1, dispose: 1 });
    else writePatch(gif, patch, { delay, transparentIndex });
  });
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
