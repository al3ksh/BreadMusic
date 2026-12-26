// @ts-check
const path = require('node:path');
const { ComponentType } = require('discord.js');
const { card } = require('../cards');

/** What the ready-made pictures show, for whoever cannot see them. Drawn once by scripts/build-scene-art.js. */
const SCENES = {
  heist: 'Three breads in masks outside a museum at night, a fourth on a rope, and a van that says Only Jam',
  rob: 'A masked slice of bread sneaking up on somebody with a full bag on Safe Street, watched by a bush in a police hat',
  crime: 'A police line-up: four breads and a goose called Honk',
  work: 'A bakery with a hot oven, full shelves and somebody in a chef hat with a burnt tray',
  afterlife: 'The dead queueing at a desk between two lifts, one going up and one going down, with a goose in charge',
  alley: 'A stall in a dark alley, a seller with his coat open and a sign that says Openish',
  bank: 'The Bread Bank: a round vault door, a teller and somebody with a piggy bank',
  lottery: 'The Bread Lottery: a stage, a glass ball full of numbers and a chest of coins',
};
const SCENE_FOLDER = path.join(__dirname, '../../assets/scenes');

/**
 * A card with one of the ready-made pictures on top.
 * @param {keyof typeof SCENES} scene
 * @param {any[]} parts
 * @param {`#${string}`} [color]
 */
function sceneCard(scene, parts, color) {
  const name = `${scene}.png`;
  const picture = { type: ComponentType.MediaGallery, items: [{ media: { url: `attachment://${name}` }, description: SCENES[scene] }] };
  return {
    ...card([picture, ...parts], color),
    files: [{ attachment: path.join(SCENE_FOLDER, name), name }],
    // An edit keeps the old files unless they are cleared, and discord.js adds to this list, so it is never shared.
    attachments: /** @type {any[]} */ ([]),
  };
}

module.exports = { SCENES, sceneCard };
