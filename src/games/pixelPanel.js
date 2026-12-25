// @ts-check
/** A panel with stepped corners, the way a pixel would round them. */
function panel(x, y, w, h, fill, stroke) {
  const shape = (inset) => `M${x + 6 + inset} ${y + inset}H${x + w - 6 - inset}V${y + 6 + inset}H${x + w - inset}V${y + h - 6 - inset}H${x + w - 6 - inset}V${y + h - inset}H${x + 6 + inset}V${y + h - 6 - inset}H${x + inset}V${y + 6 + inset}H${x + 6 + inset}Z`;
  return `<path d="${shape(0)}" fill="${stroke}"/><path d="${shape(4)}" fill="${fill}"/>`;
}

module.exports = { panel };
