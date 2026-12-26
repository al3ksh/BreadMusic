// @ts-check
const { drawDesk } = require('./afterlifeArt');
const { toPng } = require('./toPng');

const CELL = 6;
const sum = (deeds) => String(deeds.reduce((all, { points }) => all + points, 0));

/** @param {{ soul: any, serving: number, verdict?: string }} input */
const renderDeskImage = ({ soul, serving, verdict }) => toPng(drawDesk({
  soul: { ...soul, good: soul.shared ? '?' : sum(soul.good), bad: soul.shared ? '?' : sum(soul.bad) }, serving, verdict,
}).pixels({ size: CELL }));

module.exports = { renderDeskImage };
