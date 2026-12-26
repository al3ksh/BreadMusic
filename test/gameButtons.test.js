const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bread-game-buttons-'));
const originalDbPath = process.env.BREAD_DB_PATH;
process.env.BREAD_DB_PATH = path.join(tempDir, 'bread.sqlite');

const { closeDatabases } = require('../src/state/sqliteStore');
const { bringBackBlackjack, showBlackjackTimeout, handleBlackjackButton, handleArcadeReplayButton, handleRPSButton } = require('../src/games/buttons');
const { startGame, getGame, hit, doubleDown, expireGame } = require('../src/games/blackjack');
const { addBalance, getBalance, checkGamblingCooldown, refundOpenStakes } = require('../src/games/economy');
const { buildReplayComponents } = require('../src/games/arcadeControls');
const { createChallenge, getChallenge, cancelChallenge, buildRPSChallengeComponents } = require('../src/games/fun');

let nextUserId = 100000000000000000n;
const newUserId = () => String(nextUserId++);

function createInteraction({ customId, userId, username = 'player', users = {}, channel } = {}) {
  const calls = [];
  const record = (name) => async (payload) => { calls.push({ name, payload }); };
  return {
    calls,
    customId,
    guildId: 'game-guild',
    user: { id: userId, username, globalName: username },
    client: {
      users: {
        fetch: async (id) => {
          if (!users[id]) throw new Error('Unknown user');
          return users[id];
        },
      },
    },
    channel,
    reply: record('reply'),
    update: record('update'),
    deferUpdate: record('deferUpdate'),
    followUp: record('followUp'),
    editReply: record('editReply'),
    deferReply: record('deferReply'),
    deleteReply: record('deleteReply'),
    last() {
      return calls.at(-1);
    },
  };
}

// A natural blackjack finishes on the deal, so redeal until the hand is still live.
function startLiveGame(userId, bet = 0) {
  for (;;) {
    const before = getBalance(userId);
    const game = startGame(userId, bet, 'game-guild');
    if (!game.finished) return game;
    addBalance(userId, before - getBalance(userId));
  }
}

function replayCustomId(components) {
  return components[0].components[0].data.custom_id;
}

test.after(() => {
  closeDatabases();
  if (originalDbPath === undefined) delete process.env.BREAD_DB_PATH;
  else process.env.BREAD_DB_PATH = originalDbPath;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('blackjack controls only answer the player who owns the game', async () => {
  const owner = newUserId();
  const interaction = createInteraction({ customId: `bj:hit:${owner}`, userId: newUserId() });
  await handleBlackjackButton(interaction);
  assert.equal(interaction.last().name, 'reply');
  assert.match(interaction.last().payload.content, /Only the player/);
});

test('blackjack controls report a finished game instead of throwing', async () => {
  const userId = newUserId();
  const interaction = createInteraction({ customId: `bj:hit:${userId}`, userId });
  await handleBlackjackButton(interaction);
  assert.match(interaction.last().payload.content, /has ended/);
});

test('blackjack hit and stand update the same message', async () => {
  const userId = newUserId();
  startLiveGame(userId);
  try {
    const hit = createInteraction({ customId: `bj:hit:${userId}`, userId });
    await handleBlackjackButton(hit);
    assert.deepEqual(hit.calls.map((call) => call.name), ['deferUpdate', 'editReply']);
    assert.ok(hit.last().payload.embeds || hit.last().payload.files || hit.last().payload.components);

    if (getGame(userId)) {
      const stand = createInteraction({ customId: `bj:stand:${userId}`, userId });
      await handleBlackjackButton(stand);
      assert.equal(stand.last().name, 'editReply');
    }
    assert.equal(getGame(userId), undefined, 'a finished game is cleared');
  } finally {
    expireGame(userId);
  }
});

test('blackjack replay refuses to start over an active game', async () => {
  const userId = newUserId();
  startLiveGame(userId);
  try {
    const interaction = createInteraction({ customId: `bj:replay:${userId}:0`, userId });
    await handleBlackjackButton(interaction);
    assert.match(interaction.last().payload.content, /already have a hand open\. `\/blackjack` brings it here/);
  } finally {
    expireGame(userId);
  }
});

test('a hand left open comes back with /blackjack, and the bread on it is taken once', async () => {
  const userId = newUserId();
  addBalance(userId, 100);
  const game = startLiveGame(userId, 100);
  const first = createInteraction({ userId });
  showBlackjackTimeout(first, game);
  const { createBlackjackCommands } = require('../src/commands/domains/games');
  const [command] = createBlackjackCommands({
    ...require('discord.js'), getBlackjackGame: getGame, bringBackBlackjack, getBalance, hasBalance: () => false,
  });
  const second = createInteraction({ userId });
  await command.execute(second);
  assert.deepEqual(second.calls.map(({ name }) => name), ['deferReply', 'editReply', 'followUp']);
  assert.match(second.last().payload.content, /with 100 🍞 on it/);
  assert.deepEqual(first.calls.map(({ name }) => name), ['deleteReply'], 'the old table goes');
  assert.equal(getGame(userId), game);
  assert.equal(getBalance(userId), 0);
  expireGame(userId);
  await new Promise((done) => { setTimeout(done, 300); });
  assert.equal(second.last().name, 'editReply', 'the end is shown at the new table');
  assert.equal(first.calls.length, 1);
});

test('blackjack replay with a bet the player cannot cover explains why', async () => {
  const userId = newUserId();
  const interaction = createInteraction({ customId: `bj:replay:${userId}:500000`, userId });
  await handleBlackjackButton(interaction);
  assert.equal(interaction.last().name, 'followUp');
  assert.match(interaction.last().payload.content, /^⚠️ That is more than you have\./);
  assert.equal(getGame(userId), undefined);
});

test('arcade replay rejects malformed buttons and other players', async () => {
  const userId = newUserId();
  const invalid = createInteraction({ customId: 'arcade:replay:poker:1:0:-:x', userId });
  await handleArcadeReplayButton(invalid);
  assert.match(invalid.last().payload.content, /invalid/);

  const customId = replayCustomId(buildReplayComponents({ game: 'coinflip', userId, bet: 0, option: 'heads' }));
  const stranger = createInteraction({ customId, userId: newUserId() });
  await handleArcadeReplayButton(stranger);
  assert.match(stranger.last().payload.content, /Only the player/);
});

test('arcade replay plays once per button and keeps the token when the game refuses', async () => {
  const userId = newUserId();
  addBalance(userId, 100);
  const customId = replayCustomId(buildReplayComponents({ game: 'coinflip', userId, bet: 10, option: 'heads' }));

  const first = createInteraction({ customId, userId });
  await handleArcadeReplayButton(first);
  assert.deepEqual(first.calls.map((call) => call.name), ['deferUpdate', 'editReply']);
  assert.equal(first.last().payload.components.length, 1, 'a fresh replay button is attached');
  assert.notEqual(getBalance(userId), 100);

  const again = createInteraction({ customId, userId });
  await handleArcadeReplayButton(again);
  assert.match(again.last().payload.content, /already used or expired/);

  // The next replay lands inside the gambling cooldown, so its token must survive for a retry.
  checkGamblingCooldown(userId); // restart the cooldown so slow renders cannot let it lapse first
  const nextId = replayCustomId(first.last().payload.components);
  const cooledDown = createInteraction({ customId: nextId, userId });
  await handleArcadeReplayButton(cooledDown);
  assert.match(cooledDown.last().payload.content, /Wait/);
  const retry = createInteraction({ customId: nextId, userId });
  await handleArcadeReplayButton(retry);
  assert.doesNotMatch(retry.last().payload.content ?? '', /already used/);
});

test('rps challenge setup rejects self, bots and missing opponents', async () => {
  const challenger = newUserId();
  const bot = newUserId();
  const channel = { send: async () => ({ channelId: 'c', id: 'm' }) };

  const self = createInteraction({ customId: `rps:choice:${challenger}:${challenger}:0:rock`, userId: challenger, channel });
  await handleRPSButton(self);
  assert.match(self.last().payload.content, /challenge yourself/);

  const vsBot = createInteraction({
    customId: `rps:choice:${challenger}:${bot}:0:rock`,
    userId: challenger,
    channel,
    users: { [bot]: { id: bot, username: 'robot', bot: true } },
  });
  await handleRPSButton(vsBot);
  assert.match(vsBot.last().payload.content, /challenge a bot/);

  const missing = createInteraction({ customId: `rps:choice:${challenger}:${newUserId()}:0:rock`, userId: challenger, channel });
  await handleRPSButton(missing);
  assert.match(missing.last().payload.content, /Could not find/);
});

test('rps duel sends the challenge, then settles the bet when the target plays', async () => {
  const challenger = newUserId();
  const target = newUserId();
  addBalance(challenger, 50);
  addBalance(target, 50);
  const sent = [];
  const channel = { send: async (payload) => { sent.push(payload); return { channelId: 'c', id: 'm' }; } };

  const setup = createInteraction({
    customId: `rps:choice:${challenger}:${target}:20:rock`,
    userId: challenger,
    username: 'alice',
    channel,
    users: { [target]: { id: target, username: 'bob', bot: false } },
  });
  await handleRPSButton(setup);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].content, `<@${target}>`);
  assert.match(setup.last().payload.content, /Challenge sent/);

  const challengeId = sent[0].components[0].components[0].data.custom_id.split(':')[2];
  assert.equal(getChallenge(challengeId).status, 'pending');

  const stranger = createInteraction({ customId: `rps:play:${challengeId}:paper`, userId: challenger });
  await handleRPSButton(stranger);
  assert.match(stranger.last().payload.content, /not for you/);

  const play = createInteraction({ customId: `rps:play:${challengeId}:scissors`, userId: target, username: 'bob' });
  await handleRPSButton(play);
  assert.deepEqual(play.calls.map((call) => call.name), ['deferUpdate', 'editReply']);
  assert.deepEqual(play.last().payload.components, []);
  assert.equal(getBalance(challenger), 70);
  assert.equal(getBalance(target), 30);

  const late = createInteraction({ customId: `rps:play:${challengeId}:scissors`, userId: target, username: 'bob' });
  await handleRPSButton(late);
  assert.deepEqual(late.calls.map((call) => call.name), ['deferUpdate'], 'the result stays on screen');
  cancelChallenge(challengeId);
});

test('two fast clicks settle an rps duel once', async () => {
  const challenger = newUserId();
  const target = newUserId();
  addBalance(challenger, 1000);
  addBalance(target, 1000);
  const challenge = createChallenge(challenger, 'alice', target, 'bob', 100, 'rock');
  try {
    const click = () => createInteraction({ customId: `rps:play:${challenge.id}:paper`, userId: target, username: 'bob' });
    await Promise.all([handleRPSButton(click()), handleRPSButton(click())]);
    assert.equal(getBalance(challenger), 900);
    assert.equal(getBalance(target), 1100);
  } finally {
    cancelChallenge(challenge.id);
  }
});

test('the challenger move never leaves the server', () => {
  const challenge = createChallenge(newUserId(), 'alice', newUserId(), 'bob', 20, 'rock');
  const ids = buildRPSChallengeComponents(challenge)[0].components.map((button) => button.data.custom_id);
  cancelChallenge(challenge.id);
  assert.deepEqual(ids, [
    `rps:play:${challenge.id}:rock`,
    `rps:play:${challenge.id}:paper`,
    `rps:play:${challenge.id}:scissors`,
    `rps:decline:${challenge.id}`,
  ]);
});

test('a second challenge to the same player waits for the first', async () => {
  const challenger = newUserId();
  const target = newUserId();
  const challenge = createChallenge(challenger, 'alice', target, 'bob', 0, 'rock');
  try {
    const again = createInteraction({
      customId: `rps:choice:${challenger}:${target}:0:paper`,
      userId: challenger,
      channel: { send: async () => assert.fail('no second message') },
      users: { [target]: { id: target, username: 'bob', bot: false } },
    });
    await handleRPSButton(again);
    assert.match(again.last().payload.content, /still waiting/);
  } finally {
    cancelChallenge(challenge.id);
  }
});

test('two fast replay clicks take one blackjack stake', async (t) => {
  // One fixed deck without a natural: a hand that ends at once would rightly let the second click deal again.
  t.mock.method(require('node:crypto'), 'randomInt', (below) => Math.floor(below * 0.7));
  const userId = newUserId();
  addBalance(userId, 1000);
  const click = () => createInteraction({ customId: `bj:replay:${userId}:100`, userId });
  await Promise.all([handleBlackjackButton(click()), handleBlackjackButton(click())]);
  assert.ok(getGame(userId), 'the fixed deck has to leave the hand open');
  assert.equal(getBalance(userId), 900);
  expireGame(userId);
  assert.equal(refundOpenStakes(), 0);
});

test('an abandoned blackjack hand is stood and paid out', async () => {
  const userId = newUserId();
  addBalance(userId, 1000);
  const game = startLiveGame(userId, 100);
  game.player = [{ rank: 'K', suit: 'S' }, { rank: 'Q', suit: 'S' }];
  game.dealer = [{ rank: 'K', suit: 'S' }, { rank: '7', suit: 'S' }];
  let shown = null;
  game.onTimeout = async () => { shown = game.result; };
  expireGame(userId);
  assert.equal(getBalance(userId), 1100);
  assert.equal(getGame(userId), undefined);
  assert.match(shown, /Time's up/);
});

test('bets left open by a restart are returned once', () => {
  const userId = newUserId();
  addBalance(userId, 1000);
  startLiveGame(userId, 100);
  assert.equal(getBalance(userId), 900);
  assert.equal(refundOpenStakes(), 1);
  assert.equal(getBalance(userId), 1000);
  assert.equal(refundOpenStakes(), 0);
});

test('doubling settles both stakes', () => {
  const userId = newUserId();
  addBalance(userId, 1000);
  const game = startLiveGame(userId, 100);
  game.player = [{ rank: '5', suit: 'S' }, { rank: '6', suit: 'S' }];
  game.dealer = [{ rank: 'K', suit: 'S' }, { rank: '7', suit: 'S' }];
  game.deck.push({ rank: 'K', suit: 'S' });
  assert.equal(doubleDown(userId).winnings, 400);
  assert.equal(getBalance(userId), 1200);
  assert.equal(hit(userId), null);
  assert.equal(refundOpenStakes(), 0);
});

test('rps decline clears a pending challenge without moving bread', async () => {
  const challenger = newUserId();
  const target = newUserId();
  const challenge = createChallenge(challenger, 'alice', target, 'bob', 0, 'paper');
  try {
    const decline = createInteraction({ customId: `rps:decline:${challenge.id}`, userId: target, username: 'bob' });
    await handleRPSButton(decline);
    assert.match(decline.last().payload.content, /declined/);
    assert.notEqual(getChallenge(challenge.id).status, 'pending');
  } finally {
    cancelChallenge(challenge.id);
  }
});

test('rps buttons on an old challenge say it expired', async () => {
  const challenger = newUserId();
  const target = newUserId();
  const staleId = `${challenger}-${target}-${Date.now() - 5 * 60_000}`;
  const play = createInteraction({ customId: `rps:play:${staleId}:paper`, userId: target });
  await handleRPSButton(play);
  assert.match(play.last().payload.content, /expired or was cancelled/);
});
