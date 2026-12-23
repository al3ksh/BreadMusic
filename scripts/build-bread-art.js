// @ts-check
// Packs the runner's breads and the shop's prices for the bot, which cannot read TypeScript.
// Run `node scripts/build-bread-art.js` after changing a bread; `--check` only compares.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const SOURCE_DIR = path.join(__dirname, '..', 'web', 'components', 'activity', 'runner');
const OUTPUT = path.join(__dirname, '..', 'src', 'games', 'breadArt.js');
const HEADER = '// @ts-check\n// Generated from web/components/activity/runner by `node scripts/build-bread-art.js`. Do not edit.\n';

/** Loads one of the runner's TypeScript files, and whatever it imports from beside it. */
function loadRunnerModule(name, cache = new Map()) {
  const cached = cache.get(name);
  if (cached) return cached.exports;
  const source = fs.readFileSync(path.join(SOURCE_DIR, `${name}.ts`), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const loaded = { exports: {} };
  cache.set(name, loaded);
  const load = (request) => loadRunnerModule(request.replace(/^\.\//, ''), cache);
  new Function('require', 'module', 'exports', outputText)(load, loaded, loaded.exports);
  return loaded.exports;
}

function loadBreads() {
  const cache = new Map();
  const runner = loadRunnerModule('breads', cache);
  const shop = loadRunnerModule('shopBreads', cache);
  const { PALETTE } = loadRunnerModule('sprites', cache);
  // Once the site lists the shop breads with the others they arrive twice; the shop's entry wins.
  const byId = new Map([...runner.BREADS, ...shop.SHOP_BREADS].map((bread) => [bread.id, bread]));
  return { runner, breads: [...byId.values()], PALETTE };
}

function packBread(runner, bread) {
  return {
    id: bread.id,
    name: bread.name,
    ...(bread.price ? { price: bread.price, rarity: bread.rarity } : {}),
    rows: runner.breadSprite(bread, 'stand').rows,
  };
}

function buildArt() {
  const { runner, breads, PALETTE } = loadBreads();
  const packed = breads.map((bread) => packBread(runner, bread));
  const used = new Set(packed.flatMap((bread) => bread.rows.join('').split('')));
  used.delete('.');
  const missing = [...used].filter((key) => !PALETTE[key]);
  if (missing.length) throw new Error(`Keys with no colour: ${missing.join(' ')}`);
  const palette = Object.fromEntries([...used].sort().map((key) => [key, PALETTE[key]]));
  const lines = packed.map((bread) => `  ${JSON.stringify(bread)},`);
  return `${HEADER}const PALETTE = ${JSON.stringify(palette)};\n\nconst BREADS = [\n${lines.join('\n')}\n];\n\nmodule.exports = { PALETTE, BREADS };\n`;
}

function isCurrent() {
  if (!fs.existsSync(OUTPUT)) return false;
  return fs.readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n') === buildArt();
}

module.exports = { buildArt, isCurrent, loadBreads };

if (require.main === module) {
  if (!process.argv.includes('--check')) {
    fs.writeFileSync(OUTPUT, buildArt());
  } else if (!isCurrent()) {
    console.error('src/games/breadArt.js is out of date. Run `node scripts/build-bread-art.js`.');
    process.exitCode = 1;
  }
}
