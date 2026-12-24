// @ts-check
// The /plot card: the scene, and one strip underneath with what it cost and what it is worth.
const { toPng } = require('./toPng');
const { plotScene, SCENE } = require('./plotArt');
const { ITEMS } = require('./plot');

const CELL = 5;
const WIDTH = SCENE.width * CELL;
const STRIP = 80;
const HEIGHT = SCENE.height * CELL + STRIP;

const amount = (value) => new Intl.NumberFormat('en-US').format(value);

const escapeXml = (value) => String(value ?? '')
  // Control characters are not allowed in XML at all, escaped or not.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

/** How wide a letter of bold DejaVu Sans is, in ems and rounded up: a name made of W's is twice as wide as most. */
const emOf = (letter) => {
  if (/[ilIjtfr.,:;'!| ()-]/.test(letter)) return 0.44;
  if (/[a-z0-9]/.test(letter)) return /[mw]/.test(letter) ? 1.05 : 0.72;
  return /[A-LN-VX-Z]/.test(letter) ? 0.86 : 1.15;
};

const emsOf = (letters) => [...letters].reduce((sum, letter) => sum + emOf(letter), 0);

/** Cuts a text to a width in ems, dots included. */
function fit(value, maxEm) {
  const letters = [...String(value ?? '')];
  if (emsOf(letters) <= maxEm) return letters.join('');
  while (letters.length > 1 && emsOf(letters) > maxEm - 1.2) letters.pop();
  return `${letters.join('').trimEnd()}...`;
}

/** What `plotScene` needs, out of what `createPlot().view()` gives. */
const sceneOf = (view) => ({ placed: view?.placed || {}, seizedSlot: view?.seized?.slot || null, empty: !view?.owned?.length });

/**
 * @param {{ view: any, username: string, bread?: string, pets?: string[], now?: number }} input
 */
function buildPlotSvg({ view, username, bread = 'toast', pets = [], now = Date.now() }) {
  const things = view.owned.length;
  const worth = things ? `Paid ${amount(view.spent)} BREAD. Worth 0.` : 'Worth 0. Room for improvement.';
  const count = view.seized ? `${view.seized.name}: with the bailiff` : things ? `${things} of ${ITEMS.length} things nobody needs` : 'Nothing on it yet';
  const y = SCENE.height * CELL;
  return `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <style>
      text { font-family: Inter, Arial, DejaVu Sans, sans-serif; }
      .name { font-size: 34px; font-weight: 800; fill: #fff8e8; }
      .count { font-size: 22px; font-weight: 600; fill: ${view.seized ? '#ff8a7a' : '#b9abc4'}; }
      .worth { font-size: 26px; font-weight: 800; fill: #f3bd6b; }
    </style>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#1c1220"/>
    ${plotScene({ ...sceneOf(view), bread, pets, now }, { size: CELL })}
    <rect y="${y}" width="${WIDTH}" height="5" fill="#1c1220"/>
    <rect y="${y + 5}" width="${WIDTH}" height="${STRIP - 5}" fill="#2b1f33"/>
    <rect y="${y + 5}" width="${WIDTH}" height="5" fill="#4d3a58"/>
    <text x="28" y="${y + 55}" class="name">${escapeXml(`${fit(username, 12.5)}'s plot`)}</text>
    <text x="${WIDTH - 28}" y="${y + 39}" text-anchor="end" class="worth">${worth}</text>
    <text x="${WIDTH - 28}" y="${y + 67}" text-anchor="end" class="count">${escapeXml(count)}</text>
  </svg>`;
}

/** @param {Parameters<typeof buildPlotSvg>[0]} input */
async function renderPlotImage(input) {
  return toPng(buildPlotSvg(input));
}

module.exports = { buildPlotSvg, renderPlotImage, sceneOf, escapeXml, fit, emsOf, amount };
