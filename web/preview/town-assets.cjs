// Renders the town pictures: the heist newspaper, a bakery, a plot and a /balance card for the landing page,
// and the stock market, an auction lot, the bread shop and an invoice, which only the README shows.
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
const { COMPANIES } = require('../../src/games/market');
const { buildMarketSvg } = require('../../src/games/marketRenderer');
const { LOTS } = require('../../src/games/auctionLots');
const { buildAuctionSvg } = require('../../src/games/auctionRenderer');
const { BREADS } = require('../../src/games/breadArt');
const { renderShelf } = require('../../src/games/shopRenderer');
const { buildInvoiceSvg } = require('../../src/games/invoiceRenderer');

const readme = path.resolve(process.env.PREVIEW_ASSETS || path.join(__dirname, '../../docs/readme'));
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

/** Two days on the exchange, drawn from sines so nobody's luck changes the picture. */
function market() {
  const moods = { flour: [0.01, 0.004], yeast: [0.22, 0.09], oven: [-0.012, 0.03], rise: [0.06, 0.006], butter: [-0.09, 0.01] };
  const held = { yeast: [120, 4_310], butter: [80, 4_020] };
  const companies = COMPANIES.map(({ id, name, blurb, par }, row) => {
    const [climb, swing] = moods[id];
    const history = Array.from({ length: 49 }, (_, hour) => par * (1 + climb * (hour / 48) ** 2 + swing * (Math.sin(hour / 3.8 + row) + 0.5 * Math.sin(hour / 1.7 + row * 2))));
    const price = history.at(-1);
    const [shares = 0, cost = 0] = held[id] ?? [];
    const value = Math.floor(price * shares * 0.98);
    return { id, name, blurb, price, change: price / history.at(-25) - 1, history, shares, cost, value, profit: value - cost };
  });
  // The company of the week on a good Thursday.
  const flight = Array.from({ length: 80 }, (_, hour) => 10 + 21 * (hour / 79) ** 1.6 + 2.2 * Math.sin(hour / 4) * (hour / 79));
  const price = flight.at(-1);
  companies.push({ id: 'new', name: 'Nap Dealer', blurb: "Rents you a stranger's sofa by the minute.", price, change: price / flight.at(-25) - 1, history: flight, shares: 40, cost: 400, value: Math.floor(price * 40 * 0.98), profit: Math.floor(price * 40 * 0.98) - 400 });
  const news = [
    { text: 'Yeast Labs grows a starter that answers to its name.', move: 0.07 },
    { text: 'Mouse found in warehouse, described as "very relaxed".', move: -0.02 },
    { text: 'Intern accidentally invents a faster Tuesday.', move: 0.07 },
  ];
  return buildMarketSvg({ companies, news, paper: companies.reduce((sum, company) => sum + company.profit, 0), realized: 1_260, newcomer: { name: 'Nap Dealer', ending: null }, blackAt: null }, 'alex');
}

const auction = () => buildAuctionSvg({ lot: LOTS.find((lot) => lot.id === 'pigeon') });

const shop = () => renderShelf({
  items: ['cinnamon', 'space', 'mouldy'].map((id, index) => {
    const bread = BREADS.find((entry) => entry.id === id);
    return { bread, price: Math.round(bread.price * 0.85), owned: index === 0 };
  }),
});

function invoice() {
  const items = [
    { text: 'Standing near our van, 2 hours', amount: 340 },
    { text: 'Advice from a man called Gary, unsolicited', amount: 450 },
    { text: 'Eye contact, unscheduled', amount: 75 },
  ];
  return buildInvoiceSvg({
    to: 'remi', from: '', number: '0047-B', issuedAt: NOW,
    company: { name: 'The Department of Vibes', trade: 'Inspections without warning' },
    items, total: items.reduce((sum, item) => sum + item.amount, 0),
    finePrint: 'Our accountant is three pigeons, and they stand by every figure.',
    stamp: 'APPROVED BY A GOOSE',
    signatory: { name: 'A goose', role: 'Acting Director', mark: 'foot' },
  });
}

async function save(folder, pictures) {
  for (const [name, svg] of Object.entries(pictures)) {
    const picture = await svg;
    const source = sharp(typeof picture === 'string' ? Buffer.from(picture) : picture);
    let image = await source.clone().webp({ lossless: true, effort: 6 }).toBuffer();
    for (let quality = 90; image.length > LIMIT && quality >= 60; quality -= 5) {
      image = await source.clone().webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    }
    const { width, height } = await sharp(image).metadata();
    await fs.writeFile(path.join(folder, `town-${name}.webp`), image);
    console.log(`town-${name}.webp ${width}x${height} ${(image.length / 1024).toFixed(1)} KB`);
  }
}

async function main() {
  await save(assets, { paper: heistPaper(), bakery: bakery(), plot: plot(), card: card() });
  await save(readme, { market: market(), auction: auction(), shop: shop(), invoice: invoice() });
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
