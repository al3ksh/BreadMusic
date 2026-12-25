const test = require('node:test');
const assert = require('node:assert/strict');
process.env.UPLOAD_SIGNING_SECRET ||= 'search-guard-test';
const { guardSearches } = require('../src/music/searchGuard');
const { isPublicAddress, isPublicUrl } = require('../src/utils/publicAddress');
const { createSignedUploadUrl, getUploadPlaybackBaseUrl } = require('../src/music/uploadUrls');

test('addresses inside a network are told apart however they are written', () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '172.18.0.4', '192.168.1.1', '100.100.1.1', '169.254.169.254', '0.0.0.0', '::1', '::',
    'fe80::1', 'fd00::1', '::ffff:10.0.0.1', '::ffff:a00:1', '64:ff9b::7f00:1', '2002:7f00:1::', 'nonsense']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['195.150.20.7', '8.8.8.8', '2606:4700::1111', '::ffff:8.8.8.8']) assert.equal(isPublicAddress(address), true, address);
  for (const url of ['http://2130706433/', 'http://0x7f.1/', 'http://127.1:2333/', 'http://localhost./', 'http://lavalink:2333/', 'file:///etc/passwd']) {
    assert.equal(isPublicUrl(url), false, url);
  }
});

test('every search with a link is checked before Lavalink sees it', async () => {
  const seen = [];
  class Node { async search(query) { seen.push(query); return { tracks: [] }; } }
  const lookup = (host, _options, callback) => (host === 'rebound.example' ? callback(new Error('private')) : callback(null, [{ address: '8.8.8.8', family: 4 }]));
  guardSearches(Node, { lookup });
  const node = new Node();

  const refused = ['http://bot:3001/api/health', 'https://127.0.0.1/', 'http://rebound.example/a.mp3', 'link:http://bot:3001/', ' HTTP://LAVALINK:2333/', 'icy://10.0.0.2/live',
    `${getUploadPlaybackBaseUrl()}/api/guilds`, `${getUploadPlaybackBaseUrl()}/api/uploads/../guilds`, `${getUploadPlaybackBaseUrl()}/api/uploads/%2E%2E/guilds`];
  for (const link of refused) {
    await assert.rejects(node.search({ query: link }), /cannot be played/, link);
    await assert.rejects(node.search(link), /cannot be played/, link);
  }
  assert.deepEqual(seen, []);

  const upload = createSignedUploadUrl({ baseUrl: getUploadPlaybackBaseUrl(), guildId: '1', uploadId: 'a'.repeat(64), fileName: 'song.mp3' });
  const allowed = ['never gonna give you up', 'ytsearch:http status codes song', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'http://radio.example/live', upload];
  for (const query of allowed) await node.search({ query });
  assert.equal(seen.length, allowed.length);
});
