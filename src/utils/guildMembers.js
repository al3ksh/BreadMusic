// @ts-check
const LOOKUP_TIMEOUT_MS = 15_000;
// How long somebody waits for it. A slower lookup carries on and fills the cache for the next one.
const WAIT_MS = 2_500;

/** Lookups under way, so that two people asking at once cost one. @type {WeakMap<object, Promise<any>>} */
const running = new WeakMap();

/**
 * Everyone in a guild, or null when the list cannot be had in full, as part of one would pass for people
 * who left. Discord allows few full lookups, but the cache keeps itself complete after the first.
 * @param {any} guild
 */
async function getCompleteMembers(guild) {
  if (!guild) return null;
  if (guild.members.cache?.size >= guild.memberCount) return guild.members.cache;
  let lookup = running.get(guild);
  if (!lookup) {
    lookup = guild.members.fetch({ time: LOOKUP_TIMEOUT_MS }).catch(() => null).finally(() => running.delete(guild));
    running.set(guild, lookup);
  }
  let timer;
  const patience = new Promise((resolve) => { timer = setTimeout(resolve, WAIT_MS, null); });
  return Promise.race([lookup, patience]).finally(() => clearTimeout(timer));
}

/** Everyone in a guild, or whoever is known when Discord does not hand out the whole list. */
async function getKnownMembers(guild) {
  if (!guild) return new Map();
  return await getCompleteMembers(guild) ?? guild.members.cache;
}

module.exports = { getCompleteMembers, getKnownMembers };
