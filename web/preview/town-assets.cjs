// Renders the town pictures used on the landing page: the heist newspaper, a bakery, a plot and a /balance card.
// Same renderers as the bot, made-up people. Run from the repo root: node web/preview/town-assets.cjs
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { buildHeistPaperSvg } = require('../../src/games/heistPaperRenderer');
const { frontPage, TARGETS } = require('../../src/games/heistStories');
const { buildBakerySvg } = require('../../src/games/bakeryRenderer');
const { UPGRADES } = require('../../src/games/bakery');
const { buildPlotSvg } = require('../../src/games/plotRenderer');
const { ITEMS } = require('../../src/games/plot');
const { buildPlayerCardSvg } = require('../../src/games/playerCardRenderer');

const assets = path.resolve(process.env.PREVIEW_ASSETS || path.join(__dirname, '../public/assets/landing-preview'));
// A fixed early afternoon, so the pictures come out the same every time.
const NOW = Date.UTC(2026, 5, 12, 13, 0);
const LIMIT = 90 * 1024;

function heistPaper() {
  const members = [
    { name: 'mika', bread: 'croissant' }, { name: 'remi', bread: 'bagel' },
    { name: 'alex', bread: 'pretzel' }, { name: 'nova', bread: 'cinnamon' },
  ];
  const events = [
    { what: 'gooseSaved', who: ['remi'] },
    { what: 'touched', who: ['nova'], did: 'ate the donut on display', headline: 'EXHIBIT A EATEN' },
    { what: 'picked', who: ['alex'] },
    { what: 'talked', who: ['mika'] },
  ];
  const paper = frontPage({ target: TARGETS[0], members, haul: 4800, events }, (list) => list[0]);
  return buildHeistPaperSvg({ paper, members, now: NOW });
}

function bakery() {
  const levels = { oven: 13, shelf: 8, radio: 8 };
  const value = (kind) => UPGRADES[kind][levels[kind] - 1].value;
  const capacity = value('oven') * value('shelf');
  const ready = Math.round(capacity * 0.86);
  const balance = 14_250;
  const next = Object.fromEntries(Object.keys(levels).map((kind) => {
    const upgrade = UPGRADES[kind][levels[kind]];
    return [kind, { price: upgrade.price, value: upgrade.value, affordable: balance >= upgrade.price }];
  }));
  const view = { levels, capacity, ready, fill: ready / capacity, full: false, fullAt: NOW + ((capacity - ready) / value('oven')) * 3_600_000, balance, next };
  return buildBakerySvg({ view, username: 'remi', bread: 'croissant', now: NOW });
}

/** One thing for every spot on the land. */
const PLACED = { sky: 'moon', hill: 'letters', fence: 'picket', back: 'lighthouse', house: 'caravan', path: 'carpet', water: 'yacht', pride: 'statue', lawn: 'flamingos' };
const PETS = ['goose', 'duck', 'raccoon', 'mayor'];

function plot() {
  const owned = ITEMS.filter((item) => Object.values(PLACED).includes(item.id));
  const view = { placed: PLACED, owned, seized: null, spent: owned.reduce((sum, item) => sum + item.price, 0) };
  return buildPlotSvg({ view, username: 'mika', bread: 'bagel', pets: PETS, now: NOW });
}

const card = () => buildPlayerCardSvg({
  name: 'nova',
  balance: 12_480,
  saved: 30_500,
  rank: 'Head Baker',
  bakery: 'Oven 9, shelf 6, radio 4',
  title: 'Friend of the Geese',
  bread: 'cinnamon',
  carrying: ['a rubber duck', 'a hairpin', 'a very small ladder'],
  pets: ['goose', 'raccoon'],
  plot: { placed: { sky: 'balloon', hill: 'circle', fence: 'wall', back: 'volcano', house: 'house', path: 'crossing', water: 'soup', pride: 'tank', lawn: 'gnome' } },
  trophy: 'duck',
  now: NOW,
});

async function main() {
  for (const [name, svg] of Object.entries({ paper: heistPaper(), bakery: bakery(), plot: plot(), card: card() })) {
    const source = sharp(Buffer.from(svg));
    let image = await source.clone().webp({ lossless: true, effort: 6 }).toBuffer();
    for (let quality = 90; image.length > LIMIT && quality >= 60; quality -= 5) {
      image = await source.clone().webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    }
    const { width, height } = await sharp(image).metadata();
    await fs.writeFile(path.join(assets, `town-${name}.webp`), image);
    console.log(`town-${name}.webp ${width}x${height} ${(image.length / 1024).toFixed(1)} KB`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
