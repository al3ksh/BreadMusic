// Contact sheet of one art file: node scripts/emoji-art/sheet.js food .tmp/food.png
// Large on top, and below it at the size Discord shows in a line of text.
const path = require('node:path');
const sharp = require('../../web/node_modules/sharp');
const { spriteSvg } = require('./kit');

async function main([name, target]) {
  const art = Object.entries(require(path.join(__dirname, name)));
  const columns = 8;
  const cell = { w: 130, h: 160 };
  const layers = [];
  for (const [index, [id, rows]] of art.entries()) {
    const x = (index % columns) * cell.w;
    const y = Math.floor(index / columns) * cell.h;
    let png;
    try { png = await sharp(Buffer.from(spriteSvg(rows))).png().toBuffer(); } catch (error) { throw new Error(`${id} ${error.message}`, { cause: error }); }
    const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="130" height="18"><text x="65" y="13" text-anchor="middle" fill="#ddd" font-family="Arial" font-size="12">${id}</text></svg>`);
    layers.push({ input: await sharp(png).resize(96, 96, { kernel: 'nearest' }).toBuffer(), left: x + 17, top: y + 6 },
      { input: await sharp(png).resize(22, 22).toBuffer(), left: x + 54, top: y + 108 }, { input: label, left: x, top: y + 136 });
  }
  await sharp({ create: { width: columns * cell.w, height: Math.ceil(art.length / columns) * cell.h, channels: 4, background: '#1a1a1e' } }).composite(layers).png().toFile(target);
}

main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
