// @ts-check

/**
 * The Discord account that owns the bot's application; for a team, the team's owner.
 * @param {any} client
 * @returns {Promise<string | null>}
 */
async function fetchApplicationOwnerId(client) {
  const application = await client.application.fetch();
  const owner = application?.owner;
  const ownerId = owner?.ownerId ?? owner?.id ?? null;
  return ownerId ? String(ownerId) : null;
}

module.exports = { fetchApplicationOwnerId };
