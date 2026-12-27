// @ts-check
const path = require('node:path');
const { ComponentType } = require('discord.js');
const { card } = require('../cards');

/** What the ready-made pictures show, for whoever cannot see them. Drawn once by scripts/build-scene-art.js. */
const SCENES = {
  today: 'A bedroom at sunrise: a board of notes with one left to do, a croissant with coffee, a goose, and a toast still in bed',
  heist: 'Three breads in masks outside a museum at night, a fourth on a rope, and a van that says Only Jam',
  rob: 'A masked slice of bread sneaking up on somebody with a full bag on Safe Street, watched by a bush in a police hat',
  crime: 'A police line-up: four breads and a goose called Honk',
  work: 'A bakery with a hot oven, full shelves and somebody in a chef hat with a burnt tray',
  afterlife: 'The dead queueing at a desk between two lifts, one going up and one going down, with a goose in charge',
  rent1: 'An empty flat with a sofa, a calendar on the first month and one letter on the door',
  rent2: 'The same flat with a second person on the sofa and a bucket under the ceiling',
  rent3: 'The flat with three people, a crack in the wall and more letters on the door',
  rent4: 'The flat in winter with four people in it, two buckets and a door full of letters',
  rent5: 'The flat with five people, a hole in the wall and a goose who has moved in',
  rent6: 'The flat with everybody in it, and the landlord looking through the door with his hand out',
  rentout: 'A bread on the street at night with a lamp and some boxes, under a sign that says To let',
  rentpaid: 'The flat with bunting and everybody cheering, and the landlord holding a receipt that says Paid',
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
