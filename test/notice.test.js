const test = require('node:test');
const assert = require('node:assert/strict');
const { withNotice } = require('../src/utils/notice');
const { describeSkip } = require('../src/music/skipManager');

test('a refusal gets the notice icon, a text with its own emoji keeps it', () => {
  assert.equal(withNotice('Nothing is playing.'), '⚠️ Nothing is playing.');
  assert.equal(withNotice('⚠️ Nothing is playing.'), '⚠️ Nothing is playing.');
  assert.equal(withNotice('❤️ Saved.'), '❤️ Saved.');
  assert.equal(withNotice('3 tracks left.'), '⚠️ 3 tracks left.');
  assert.equal(withNotice(''), '');
});

test('a skip, a vote and a refused skip have different icons', () => {
  assert.equal(describeSkip({ skipped: true, message: 'Skipped.' }), '⏭️ Skipped.');
  assert.equal(describeSkip({ skipped: false, vote: { count: 1 }, message: 'Vote 1/2.' }), '🗳️ Vote 1/2.');
  assert.equal(describeSkip({ skipped: false, message: 'Nothing to skip.' }), '⚠️ Nothing to skip.');
});
