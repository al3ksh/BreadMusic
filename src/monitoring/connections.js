// @ts-check
const { Status } = require('discord.js');

/**
 * client.isReady() stays true for good after the first login, so an outage only shows on the shards.
 * @param {any} client
 */
function isDiscordConnected(client) {
  if (!client?.isReady?.()) return false;
  const shards = client.ws?.shards;
  if (!shards?.size) return true;
  return [...shards.values()].every((shard) => shard.status === Status.Ready);
}

/** @param {any} client */
function countNodes(client) {
  const nodes = [...(client?.lavalink?.nodeManager?.nodes?.values() ?? [])];
  return { total: nodes.length, connected: nodes.filter((node) => node.connected).length };
}

module.exports = { countNodes, isDiscordConnected };
