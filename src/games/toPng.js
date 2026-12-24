// @ts-check
// Every picture the bot draws goes through here. Drawing shares its threads with files and name lookups,
// so only a few run at once and the rest wait their turn, however many servers ask in the same second.
const { createHash } = require('node:crypto');
const sharp = require('sharp');

const AT_ONCE = 2;
const KEPT = 24;

/**
 * @param {{ draw?: (svg: string) => Promise<Buffer>, atOnce?: number, kept?: number }} [options]
 */
function createPngQueue({
  // Smaller files take five times as long, which a Raspberry Pi notices and nobody in a chat does.
  draw = (svg) => sharp(Buffer.from(svg)).png({ compressionLevel: 6 }).toBuffer(),
  atOnce = AT_ONCE,
  kept = KEPT,
} = {}) {
  /** @type {(() => void)[]} */
  const waiting = [];
  /** @type {Map<string, Promise<Buffer>>} the latest pictures, oldest first */
  const recent = new Map();
  let busy = 0;

  async function inTurn(svg) {
    if (busy >= atOnce) await new Promise((go) => { waiting.push(() => go(undefined)); });
    else busy += 1;
    try {
      return await draw(svg);
    } finally {
      // The place goes straight to the next in line, so nobody new can slip in between.
      const next = waiting.shift();
      if (next) next();
      else busy -= 1;
    }
  }

  /** @param {string} svg @returns {Promise<Buffer>} */
  return function toPng(svg) {
    const key = createHash('sha1').update(svg).digest('base64');
    const picture = recent.get(key) || inTurn(svg);
    recent.delete(key);
    recent.set(key, picture);
    picture.catch(() => { if (recent.get(key) === picture) recent.delete(key); });
    if (recent.size > kept) recent.delete(recent.keys().next().value ?? '');
    return picture;
  };
}

module.exports = { createPngQueue, toPng: createPngQueue() };
