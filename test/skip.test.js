const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection } = require('discord.js');
const { handleSkipRequest, clearVoteSkip } = require('../src/music/skipManager');

function createMember(id, voiceChannel) {
  return {
    id,
    user: { id, bot: false },
    voice: { channel: voiceChannel },
    roles: { cache: { has: () => false } },
    permissions: { has: () => false },
  };
}

test('listener votes share one message and skip at the configured threshold', async () => {
  const guildId = 'skip-guild';
  const voiceChannel = { id: 'voice', members: new Collection() };
  const alice = createMember('alice', voiceChannel);
  const bob = createMember('bob', voiceChannel);
  const owner = createMember('owner', voiceChannel);
  voiceChannel.members.set(alice.id, alice).set(bob.id, bob).set(owner.id, owner);

  let sends = 0;
  let edits = 0;
  const cards = [];
  const message = {
    edit: async (payload) => { edits += 1; cards.push(payload.embeds[0].toJSON()); },
    delete: async () => {},
  };
  const channel = {
    isTextBased: () => true,
    send: async (payload) => { sends += 1; cards.push(payload.embeds[0].toJSON()); return message; },
  };
  const guild = { channels: { cache: new Map([['voice', voiceChannel]]) } };
  const player = {
    guildId,
    voiceChannelId: voiceChannel.id,
    textChannelId: null,
    position: 0,
    queue: {
      current: {
        info: { identifier: 'track-1', title: 'Track One', uri: 'https://youtu.be/one', artworkUrl: 'https://img.example/one.jpg' },
        requester: { id: owner.id },
      },
      tracks: [{}],
    },
    skip: async () => { player.skipped = true; },
  };
  const notices = [];
  const client = {
    channels: { cache: new Map(), fetch: async () => null },
    emit: (event, payload) => notices.push({ event, payload }),
  };
  const config = { djRoleId: 'dj', voteSkipPercent: 0.6 };

  const first = await handleSkipRequest({ member: alice, user: alice.user, guild, channel }, player, config, client);
  assert.equal(first.skipped, false);
  assert.equal(first.vote.votes, 1);
  assert.equal(first.vote.requiredVotes, 2);
  assert.equal(sends, 1);

  const duplicate = await handleSkipRequest({ member: alice, user: alice.user, guild, channel }, player, config, client);
  assert.equal(duplicate.vote.votes, 1);
  assert.match(duplicate.message, /already counted/);
  assert.equal(sends, 1);

  const second = await handleSkipRequest({ member: bob, user: bob.user, guild, channel }, player, config, client);
  assert.equal(second.skipped, true);
  assert.equal(player.skipped, true);
  assert.equal(edits >= 2, true);
  assert.equal(notices[0].event, 'breadPlayerNotice');
  assert.match(notices[0].payload.message, /Vote passed/);
  const [voting] = cards;
  const passed = cards.at(-1);
  assert.equal(voting.title, 'Vote to skip');
  assert.equal(voting.fields[0].value, '1/2');
  assert.equal(passed.title, 'Vote skip passed');
  assert.equal(passed.fields[0].value, '2/2 · track skipped');
  for (const card of [voting, passed]) {
    assert.equal(card.description, '[Track One](https://youtu.be/one)');
    assert.equal(card.thumbnail.url, 'https://img.example/one.jpg');
  }
  await clearVoteSkip(guildId);
});
