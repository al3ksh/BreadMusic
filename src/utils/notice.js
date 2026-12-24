// @ts-check
const STARTS_WITH_EMOJI = /^\p{Extended_Pictographic}/u;

/**
 * A short private answer. Without an emoji of its own it is a refusal or a warning, and gets the icon for those.
 * @param {string} content
 */
function withNotice(content) {
  return !content || STARTS_WITH_EMOJI.test(content) ? content : `⚠️ ${content}`;
}

module.exports = { withNotice };
