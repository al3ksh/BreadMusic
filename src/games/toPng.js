// @ts-check
// Every picture the bot draws goes through here. Drawing shares its threads with files and name lookups,
// so only a few run at once and the rest wait their turn, however many servers ask in the same second.
const { createHash } = require('node:crypto');
const sharp = require('sharp');

const AT_ONCE = 2;
const KEPT = 24;

/**
 * SVG, or the plain cells of a pixel picture, which only have to be made larger.
 * @typedef {string | { width: number, height: number, size: number, data: Buffer }} Drawing
 */

// Smaller files take five times as long, which a Raspberry Pi notices and nobody in a chat does.
const PNG = { compressionLevel: 6 };

/** @param {Drawing} drawing */
function drawPng(drawing) {
  if (typeof drawing === 'string') return sharp(Buffer.from(drawing)).png(PNG).toBuffer();
  const { width, height, size, data } = drawing;
  return sharp(data, { raw: { width, height, channels: 3 } }).resize(width * size, height * size, { kernel: 'nearest' }).png(PNG).toBuffer();
}

/** @param {Drawing} drawing */
function keyOf(drawing) {
  const hash = createHash('sha1');
  if (typeof drawing === 'string') hash.update(drawing);
  else hash.update(`${drawing.width} ${drawing.height} ${drawing.size} `).update(drawing.data);
  return hash.digest('base64');
}

/**
 * @param {{ draw?: (drawing: any) => Promise<Buffer>, atOnce?: number, kept?: number }} [options]
 */
function createPngQueue({
  draw = drawPng,
  atOnce = AT_ONCE,
  kept = KEPT,
} = {}) {
  /** @type {(() => void)[]} */
  const waiting = [];
  /** @type {Map<string, Promise<Buffer>>} the latest pictures, oldest first */
  const recent = new Map();
  let busy = 0;

  async function inTurn(drawing) {
    if (busy >= atOnce) await new Promise((go) => { waiting.push(() => go(undefined)); });
    else busy += 1;
    try {
      return await draw(drawing);
    } finally {
      // The place goes straight to the next in line, so nobody new can slip in between.
      const next = waiting.shift();
      if (next) next();
      else busy -= 1;
    }
  }

  /** @param {Drawing} drawing @returns {Promise<Buffer>} */
  return function toPng(drawing) {
    const key = keyOf(drawing);
    const picture = recent.get(key) || inTurn(drawing);
    recent.delete(key);
    recent.set(key, picture);
    picture.catch(() => { if (recent.get(key) === picture) recent.delete(key); });
    if (recent.size > kept) recent.delete(recent.keys().next().value ?? '');
    return picture;
  };
}

module.exports = { createPngQueue, toPng: createPngQueue() };
