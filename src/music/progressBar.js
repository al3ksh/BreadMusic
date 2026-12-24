// @ts-check
const { buildProgressBar } = require('../utils/time');
const { playerEmoji } = require('../emojis');

// Twelve emojis fill a phone. The knob has three places in each.
const BAR_CELLS = 12;
const KNOB_PLACES = 3;

// The bar is drawn from uploaded emojis. Until all of them are there, plain characters stand in.
function progressBar(position, duration) {
  const places = BAR_CELLS * KNOB_PLACES;
  const ratio = Math.max(0, Math.min(1, position / duration)) || 0;
  const knob = Math.min(places - 1, Math.floor(ratio * places));
  const knobCell = Math.floor(knob / KNOB_PLACES);
  const cells = [];
  for (let index = 0; index < BAR_CELLS; index += 1) {
    const side = index === 0 ? 'left' : index === BAR_CELLS - 1 ? 'right' : 'mid';
    const fill = index < knobCell ? 'full' : index > knobCell ? 'empty' : `knob${(knob % KNOB_PLACES) + 1}`;
    const emoji = playerEmoji(`bar_${side}_${fill}`, null);
    if (!emoji) return buildProgressBar(position, duration, 14);
    cells.push(`<:${emoji.name}:${emoji.id}>`);
  }
  return cells.join('');
}

module.exports = { progressBar, BAR_CELLS, KNOB_PLACES };
