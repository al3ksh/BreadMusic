// @ts-check
// Links come from users, so nothing they point at may be part of our own network.
const dns = require('node:dns');
const net = require('node:net');

/** The eight groups of an IPv6 address as numbers. */
function groupsOf(address) {
  const plain = address.toLowerCase().split('%')[0]
    .replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_all, a, b, c, d) => `${((a << 8) | Number(b)).toString(16)}:${((c << 8) | Number(d)).toString(16)}`);
  const [head, tail] = plain.split('::').map((part) => (part ? part.split(':') : []));
  const middle = tail ? Array(Math.max(0, 8 - head.length - tail.length)).fill('0') : [];
  return [...head, ...middle, ...(tail ?? [])].map((group) => parseInt(group, 16));
}

function isPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const [a, b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19)) || a >= 224);
  }
  if (version !== 6) return false;
  const groups = groupsOf(address);
  const embedded = (high, low) => isPublicAddress([high >> 8, high & 255, low >> 8, low & 255].join('.'));
  // An IPv4 address in IPv6 clothes, written either way: mapped, compatible, translated or 6to4.
  if (groups.slice(0, 5).every((group) => group === 0)) return groups[5] === 0xffff && embedded(groups[6], groups[7]);
  if (groups[0] === 0x64 && groups[1] === 0xff9b) return embedded(groups[6], groups[7]);
  if (groups[0] === 0x2002) return embedded(groups[1], groups[2]);
  // Everything handed out for the public internet starts with 2 or 3.
  return groups[0] >= 0x2000 && groups[0] <= 0x3fff;
}

/** Whether a link could lead outside at all, judged by its text alone. */
function isPublicUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host)) return false;
  if (net.isIP(host)) return isPublicAddress(host);
  // A single label name (bot, lavalink) is a container on the same network.
  return host.includes('.');
}

/** A `dns.lookup` that refuses public names pointing at private addresses. */
function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    const list = /** @type {Array<{ address: string, family: number }>} */ (/** @type {unknown} */ (addresses));
    if (!list.length || !list.every((entry) => isPublicAddress(entry.address))) {
      return callback(new Error('The link resolves to a private address'));
    }
    if (options?.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

module.exports = { isPublicAddress, isPublicUrl, publicLookup };
