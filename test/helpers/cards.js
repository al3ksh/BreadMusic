const { ComponentType } = require('discord.js');

// What a card says and shows, without its layout.
const partsOf = (message) => message.components[0].components;
const textOf = (message) => partsOf(message)
  .flatMap((part) => (part.type === ComponentType.Section ? part.components : [part]))
  .map((part) => part.content)
  .filter(Boolean)
  .join('\n');
const pictureOf = (message) => partsOf(message).find((part) => part.type === ComponentType.Section)?.accessory.media.url;
const controlsOf = (message) => partsOf(message).filter((part) => part.type === ComponentType.ActionRow).map((part) => part.components);

module.exports = { partsOf, textOf, pictureOf, controlsOf };
