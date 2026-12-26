const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createPngQueue, toPng } = require('../src/games/toPng');

const settle = () => new Promise((done) => { setImmediate(done); });

test('only two pictures are drawn at once, in the order they were asked for', async () => {
  const drawing = [];
  const queue = createPngQueue({ draw: (svg) => new Promise((done) => { drawing.push({ svg, done }); }) });
  const all = ['a', 'b', 'c', 'd'].map(queue);
  await settle();
  assert.deepEqual(drawing.map(({ svg }) => svg), ['a', 'b']);
  drawing[1].done('B');
  await settle();
  assert.deepEqual(drawing.map(({ svg }) => svg), ['a', 'b', 'c']);
  drawing[0].done('A');
  await settle();
  drawing[2].done('C');
  drawing[3].done('D');
  assert.deepEqual(await Promise.all(all), ['A', 'B', 'C', 'D']);
});

test('the same picture is drawn once, a failed one is tried again and frees its place', async () => {
  let drawn = 0;
  let broken = true;
  const queue = createPngQueue({ atOnce: 1, kept: 2, draw: async (svg) => {
    drawn += 1;
    if (svg === 'bad' && broken) throw new Error('no ink');
    return svg;
  } });
  await Promise.all([queue('a'), queue('a')]);
  await queue('a');
  assert.equal(drawn, 1);
  await assert.rejects(queue('bad'), /no ink/);
  broken = false;
  assert.equal(await queue('bad'), 'bad');
  assert.equal(drawn, 3);
  await queue('c');
  await queue('a');
  assert.equal(drawn, 5, 'only the latest are kept');
});

test('it makes a real picture', async () => {
  const image = await toPng('<svg width="4" height="4" xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4" fill="red"/></svg>');
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
});

test('the cells of a pixel picture give the same image as its SVG', async () => {
  const { toPng } = require('../src/games/toPng');
  const { createCanvas, breadRows } = require('../src/games/pixelArt');
  const sharp = require('sharp');
  const canvas = createCanvas(20, 16, '#4a4670');
  canvas.sprite(3, 2, breadRows('toast'));
  const cells = canvas.pixels({ size: 4 });
  const raw = (png) => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [one, two] = await Promise.all([toPng(cells).then(raw), toPng(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="64">${canvas.svg({ size: 4 })}</svg>`).then(raw)]);
  assert.deepEqual([one.info.width, one.info.height], [80, 64]);
  assert.ok(one.data.equals(two.data));
  // The same cells are drawn once.
  assert.equal(toPng(cells), toPng(canvas.pixels({ size: 4 })));
  assert.notEqual(toPng(cells), toPng(canvas.pixels({ size: 5 })));
});
