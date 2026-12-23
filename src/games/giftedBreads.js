// @ts-check
// Breads for the Activity runner that are handed out rather than won: golden for the bot's owner,
// beta for them and the listed testers.
const GIFTED_BREADS = ['golden', 'beta'];

/** @param {(() => Promise<string | null | undefined>) | undefined} getOwnerId */
function createGiftedBreads(getOwnerId) {
  let ownerId = null;

  /** Which of them a player has. Throws while Discord cannot say who the owner is. */
  return async function giftedBreads(userId) {
    const testers = String(process.env.BETA_TESTER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean);
    // Asked of Discord once.
    ownerId ??= await getOwnerId?.();
    const owner = Boolean(userId) && userId === ownerId;
    return [...(owner ? ['golden'] : []), ...(owner || testers.includes(userId) ? ['beta'] : [])];
  };
}

module.exports = { createGiftedBreads, GIFTED_BREADS };
