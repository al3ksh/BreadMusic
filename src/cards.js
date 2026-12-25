// @ts-check
const { ComponentType, MessageFlags } = require('discord.js');
const { BRAND_COLORS } = require('./theme');

const colorOf = (hex) => Number.parseInt(hex.slice(1), 16);
const text = (content) => ({ type: ComponentType.TextDisplay, content });
const divider = () => ({ type: ComponentType.Separator, divider: true, spacing: 1 });
const row = (...components) => ({
  type: ComponentType.ActionRow,
  components: components.map((component) => component.toJSON?.() ?? component),
});

/**
 * Text with a picture on its right. Without a web address for the picture it is just the text.
 * @param {string} content
 * @param {string | null} [picture]
 */
function withPicture(content, picture) {
  if (!/^https?:\/\//i.test(picture ?? '')) return text(content);
  return { type: ComponentType.Section, components: [text(content)], accessory: { type: ComponentType.Thumbnail, media: { url: picture } } };
}

/**
 * One message, one card.
 * @param {any[]} parts Empty ones are left out.
 * @param {`#${string}`} [color]
 */
function card(parts, color = BRAND_COLORS.primary) {
  return {
    components: [{ type: ComponentType.Container, accent_color: colorOf(color), components: parts.filter(Boolean) }],
    flags: /** @type {const} */ (MessageFlags.IsComponentsV2),
    // Unlike an embed, this text could ping people from a song title or a name.
    allowedMentions: { parse: [] },
  };
}

/**
 * Goes next to a card that replaces a message of the older kind: Discord refuses a card while its text or embed is still there.
 * @param {any} message
 */
const clearing = (message) => (message && !message.flags?.has?.(MessageFlags.IsComponentsV2) ? { content: null, embeds: [] } : {});

// The same card with its buttons gone, for a message whose buttons are out of date.
function withoutButtons(components = []) {
  return components
    .map((component) => component.toJSON?.() ?? component)
    .filter(({ type }) => type !== ComponentType.ActionRow)
    .map((component) => (component.components && component.type === ComponentType.Container
      ? { ...component, components: withoutButtons(component.components) }
      : component));
}

module.exports = { card, clearing, divider, row, text, withPicture, withoutButtons };
