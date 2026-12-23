// @ts-check
const sharp = require('sharp');
const { GIFEncoder, nearestColorIndex, quantize } = require('gifenc');
const { buildArcadeSvg } = require('./arcadeRenderer');

const WIDTH = 800;
const HEIGHT = 467;
const MAX_BYTES = 7_500_000;
const SLOT_SYMBOLS = ['🍞', '🍒', '🔔', '💎', '7️⃣'];

// The card is 1200x700 and the animation 800x467, so the scale is exactly 2/3. Every area below
// uses multiples of 3 to land on whole pixels.
const SCALE = 2 / 3;
const CARD = { x: 0, y: 0, width: WIDTH / SCALE, height: HEIGHT / SCALE };
// The only part of the card that changes between frames, for each game.
const MOVING = {
  slots: { x: 255, y: 237, width: 690, height: 201 },
  roulette: { x: 420, y: 153, width: 360, height: 360 },
  coinflip: { x: 396, y: 135, width: 408, height: 408 },
  dice: { x: 42, y: 207, width: 1116, height: 159 },
};
const STATUS = { x: 327, y: 486, width: 546, height: 90 };
const PALETTE_SIZE = 255;
const FLAT_COLORS = 64;

function union(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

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
function paint(canvas, picture, colors, transparentIndex) {
  const { rgba, left, top, width, height } = picture;
  const changed = new Uint8Array(width * height).fill(transparentIndex);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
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
  const pictures = [];
  for (let index = 0; index < frames.length; index += 1) {
    // The status line changes once, on the last frame.
    const area = index === 0 ? CARD : index === frames.length - 1 ? union(moving, STATUS) : moving;
    pictures.push(await drawArea(frames[index].input, area));
  }

  const colors = createColorIndex([pictures[0], pictures[Math.floor(frames.length / 2)], pictures[pictures.length - 1]]);
  const transparentIndex = colors.palette.length;
  const palette = [...colors.palette, [0, 0, 0]];
  const canvas = new Uint8Array(WIDTH * HEIGHT).fill(transparentIndex);
  const gif = GIFEncoder();
  pictures.forEach((picture, index) => {
    const patch = paint(canvas, picture, colors, transparentIndex);
    const { delay } = frames[index];
    if (index === 0) gif.writeFrame(patch.pixels, WIDTH, HEIGHT, { palette, delay, repeat: -1, dispose: 1 });
    else writePatch(gif, patch, { delay, transparentIndex });
  });
  gif.finish();
  const output = Buffer.from(gif.bytes());
  if (output.length > MAX_BYTES) throw new Error(`Animation exceeds ${MAX_BYTES} bytes`);
  return output;
}

function renderSlotsAnimation(input) {
  const frameCount = 15;
  const settleAt = [frameCount - 6, frameCount - 3, frameCount - 1];
  return encodeFrames(Array.from({ length: frameCount }, (_, index) => {
    const finished = index === frameCount - 1;
    const symbols = input.data.symbols.map((target, reel) => (
      index >= settleAt[reel] ? target : SLOT_SYMBOLS[(index * 2 + reel * 3) % SLOT_SYMBOLS.length]
    ));
    return {
      input: {
        ...input,
        status: finished ? input.status : 'SPINNING',
        detail: finished ? input.detail : 'The reels are slowing down',
        accent: finished ? input.accent : '#8f82eb',
        data: { ...input.data, symbols },
      },
      delay: finished ? 1400 : 90,
    };
  }));
}

function easeOutCubic(value) {
  return 1 - ((1 - value) ** 3);
}

function renderRouletteAnimation(input) {
  const frameCount = 20;
  return encodeFrames(Array.from({ length: frameCount }, (_, index) => {
    const eased = easeOutCubic(index / (frameCount - 1));
    const finished = index === frameCount - 1;
    return {
      input: {
        ...input,
        status: finished ? input.status : 'SPINNING',
        detail: finished ? input.detail : 'The wheel is in motion',
        accent: finished ? input.accent : '#8f82eb',
        data: {
          ...input.data,
          number: finished ? input.data.number : '?',
          color: finished ? input.data.color : 'black',
          ballAngle: -Math.PI / 2 + (1 - eased) * Math.PI * 8,
          rotation: -(1 - eased) * 720,
        },
      },
      delay: finished ? 1400 : 85,
    };
  }));
}

function renderCoinflipAnimation(input) {
  const frameCount = 16;
  return encodeFrames(Array.from({ length: frameCount }, (_, index) => {
    const finished = index === frameCount - 1;
    const angle = index * Math.PI * 0.72;
    return {
      input: {
        ...input,
        status: finished ? input.status : 'FLIPPING',
        detail: finished ? input.detail : 'The coin is in the air',
        accent: finished ? input.accent : '#8f82eb',
        data: {
          ...input.data,
          result: finished ? input.data.result : (Math.cos(angle) >= 0 ? 'heads' : 'tails'),
          scaleX: finished ? 1 : Math.cos(angle),
        },
      },
      delay: finished ? 1400 : 85,
    };
  }));
}

function renderDiceAnimation(input) {
  const frameCount = 13;
  const sides = Math.max(2, Number.parseInt(String(input.data.notation || 'd6').split('d')[1], 10) || 6);
  const target = input.data.rolls;
  return encodeFrames(Array.from({ length: frameCount }, (_, index) => {
    const finished = index === frameCount - 1;
    const rolls = finished ? target : target.map((_, dieIndex) => ((index * 7 + dieIndex * 11) % sides) + 1);
    return {
      input: {
        ...input,
        status: finished ? input.status : 'ROLLING',
        detail: finished ? input.detail : `${input.data.notation} is rolling`,
        accent: finished ? input.accent : '#8f82eb',
        data: { ...input.data, rolls },
      },
      delay: finished ? 1400 : 90,
    };
  }));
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
