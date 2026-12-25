const test = require('node:test');
const assert = require('node:assert/strict');
const { ComponentType, ContainerBuilder } = require('discord.js');
const { BURST_LIMIT, COMMUNITY_REPLIES, DAY_LIMIT, createDmResponder } = require('../src/utils/dmResponder');

const BOT = 'bot-1';

/** A private chat. `history` is what is already in it, from Discord's side. */
function createChat({ userId = 'user-1', history = [{ author: { id: BOT } }] } = {}) {
  const sent = [];
  const channel = {
    messages: { fetch: async () => new Map(history.map((message, index) => [String(index), message])) },
    async send(payload) { sent.push(payload); },
    async sendTyping() {},
  };
  const say = (content, extra = {}) => ({
    guildId: null, content, channel, client: { user: { id: BOT } }, author: { id: userId, username: 'baker', bot: false }, ...extra,
  });
  return { channel, sent, say };
}

function createClock(at = Date.UTC(2026, 0, 1)) {
  const clock = { at, now: () => clock.at };
  return clock;
}

const respondWith = (options = {}) => createDmResponder({
  contact: 'owner', dashboardUrl: 'https://example.test/dashboard', random: () => 0, wait: async () => {},
  getVoiceContext: () => null, mentions: async () => (name) => `<${name}:1>`, ...options,
});
const saying = (reply) => ({ calls: [], async reply(input) { this.calls.push(input); return typeof reply === 'function' ? reply(input) : reply; } });
const isCard = (payload) => payload.components?.[0]?.type === ComponentType.Container;

test('the first talk ends with the help card, and a later one does not', async () => {
  const persona = saying({ text: 'Hi.', picks: [], wantsHelp: false });
  const fresh = createChat({ history: [] });
  assert.equal(await respondWith({ persona })(fresh.say('hey')), true);
  assert.equal(fresh.sent[0].content, 'Hi.');
  assert.deepEqual(fresh.sent[0].allowedMentions, { parse: [] });
  assert.equal(fresh.sent.length, 2);
  assert.ok(isCard(fresh.sent[1]));
  const written = JSON.stringify(new ContainerBuilder(fresh.sent[1].components[0]).toJSON());
  assert.match(written, /owner/);
  assert.match(written, /<\/work:1>/);
  assert.match(written, /example\.test\/dashboard/);

  const known = createChat();
  await respondWith({ persona })(known.say('hey again'));
  assert.equal(known.sent.length, 1, 'Bread already wrote in this chat, maybe before a restart');
});

test('asking for help brings the card, once in ten minutes', async () => {
  const clock = createClock();
  const chat = createChat();
  const respond = respondWith({ now: clock.now, persona: saying({ text: 'Look below.', picks: [], wantsHelp: true }) });
  await respond(chat.say('how do I play a song?'));
  await respond(chat.say('and stop it?'));
  assert.equal(chat.sent.filter(isCard).length, 1);
  clock.at += 11 * 60_000;
  await respond(chat.say('help'));
  assert.equal(chat.sent.filter(isCard).length, 2);
});

test('Bread remembers the last four exchanges and forgets them after fifteen quiet minutes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let round = 0;
  const persona = saying(() => ({ text: `answer ${round += 1}`, picks: [] }));
  const chat = createChat();
  const respond = respondWith({ persona, now: () => Date.now() });
  for (const word of ['one', 'two', 'three', 'four', 'five']) await respond(chat.say(word));
  assert.deepEqual(persona.calls[1].history, [{ message: 'one', reply: 'answer 1' }]);

  await respond(chat.say('six'));
  assert.deepEqual(persona.calls.at(-1).history.map(({ message }) => message), ['two', 'three', 'four', 'five']);
  t.mock.timers.tick(15 * 60_000);
  await respond(chat.say('seven'));
  assert.deepEqual(persona.calls.at(-1).history, []);
});

test('messages sent while Bread is answering get one answer together', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const persona = saying(async ({ text }) => {
    if (text === 'hey') await gate;
    return { text: `to: ${text}`, picks: [] };
  });
  const chat = createChat();
  const respond = respondWith({ persona });
  const first = respond(chat.say('hey'));
  await respond(chat.say('are you'));
  await respond(chat.say('there'));
  release();
  await first;
  assert.deepEqual(chat.sent.map(({ content }) => content), ['to: hey', 'to: are you\nthere']);
});

test('somebody who overdoes it hears it once, and then nothing until there is room again', async () => {
  const clock = createClock();
  const persona = saying({ text: 'ok', picks: [] });
  const chat = createChat();
  const respond = respondWith({ persona, now: clock.now });
  for (let index = 0; index < BURST_LIMIT + 5; index += 1) await respond(chat.say('spam'));
  assert.equal(persona.calls.length, BURST_LIMIT);
  assert.equal(chat.sent.length, BURST_LIMIT + 1);
  assert.match(chat.sent.at(-1).content, /few minutes/);

  clock.at += 11 * 60_000;
  assert.equal(await respond(chat.say('hello')), true);
  assert.equal(chat.sent.at(-1).content, 'ok');

  for (let index = 0; index < DAY_LIMIT + 5; index += 1) {
    clock.at += 5 * 60_000;
    await respond(chat.say('still here'));
  }
  assert.equal(persona.calls.length, DAY_LIMIT);
  assert.match(chat.sent.at(-1).content, /tomorrow/);
  clock.at += 24 * 60 * 60_000;
  await respond(chat.say('morning'));
  assert.equal(chat.sent.at(-1).content, 'ok');
});

test('without Gemini a ready-made line answers, at most twice a minute and never the same one twice in a row', async () => {
  const clock = createClock();
  const chat = createChat();
  const respond = respondWith({ now: clock.now, persona: { async reply() { throw new Error('Gemini exploded'); } } });
  assert.equal(await respond(chat.say('hey')), true);
  assert.equal(await respond(chat.say('hey?')), false);
  clock.at += 31_000;
  assert.equal(await respond(chat.say('hey!')), true);
  const [first, second] = chat.sent.map(({ content }) => content);
  assert.ok(COMMUNITY_REPLIES.includes(first) && COMMUNITY_REPLIES.includes(second));
  assert.notEqual(first, second);
});

test('songs come as a card with a button for each, and Gemini later knows what it suggested', async () => {
  const selections = [];
  const picks = [{ title: 'Digital *Love*', artist: 'Daft Punk' }, { title: 'Aerodynamic', artist: 'Daft Punk' }];
  const persona = saying(({ history }) => ({ text: 'Try these.', picks: history.length ? [picks[0]] : picks }));
  const chat = createChat();
  const respond = respondWith({
    persona,
    random: () => 0.9,
    getTasteHints: (userId) => [`${userId} likes this`],
    createSelection: (tracks, userId) => { selections.push({ tracks, userId }); return `sel${selections.length}`; },
  });
  await respond(chat.say('recommend me something'));
  assert.deepEqual(persona.calls[0].tasteHints, ['user-1 likes this'], 'always sent along when somebody asks for music');
  assert.deepEqual(selections[0], { tracks: picks, userId: 'user-1' });

  const { components } = new ContainerBuilder(chat.sent[0].components[0]).toJSON();
  const sections = components.filter(({ type }) => type === ComponentType.Section);
  assert.deepEqual(sections.map(({ accessory }) => accessory.custom_id), ['dmrec:sel1:0', 'dmrec:sel1:1']);
  assert.match(sections[0].components[0].content, /Digital \\\*Love\\\*/);
  assert.deepEqual(components.at(-1).components.map(({ custom_id: id }) => id), ['dmrec:sel1:all', 'dmrec:sel1:save']);

  await respond(chat.say('hm, one more'));
  assert.match(persona.calls[1].history[0].reply, /suggested: .*Aerodynamic - Daft Punk/);
  assert.deepEqual(persona.calls[1].tasteHints, []);
  const [, ...rest] = JSON.stringify(chat.sent[1]).split('dmrec:sel2:');
  assert.deepEqual(rest.map((part) => part.split('"')[0]), ['0', 'save'], 'one song needs no "Queue all"');
});

test('a sticker or a picture is described, and an empty message gets no answer', async () => {
  const persona = saying({ text: 'Nice.', picks: [] });
  const chat = createChat();
  const respond = respondWith({ persona });
  await respond(chat.say('', { stickers: new Map([['1', { name: 'Bread cat' }]]) }));
  await respond(chat.say('look', { attachments: new Map([['1', { contentType: 'image/png' }]]) }));
  assert.deepEqual(persona.calls.map(({ text }) => text), ['[a sticker: Bread cat]', 'look [a picture]']);
  assert.equal(await respond(chat.say('')), false);
  assert.equal(chat.sent.length, 2);
});

test('servers, bots and Discord itself get no answer', async () => {
  const chat = createChat();
  const respond = respondWith();
  assert.equal(await respond(chat.say('hey', { guildId: 'guild-1' })), false);
  assert.equal(await respond(chat.say('hey', { author: { id: 'x', bot: true } })), false);
  assert.equal(await respond(chat.say('', { system: true })), false);
  assert.equal(chat.sent.length, 0);
});

test('a message that could not be sent does not leave the talk stuck', async () => {
  const chat = createChat();
  const respond = respondWith({ persona: saying({ text: 'ok', picks: [] }) });
  const { send } = chat.channel;
  chat.channel.send = async () => { throw new Error('Cannot send messages to this user'); };
  await assert.rejects(respond(chat.say('hey')));
  chat.channel.send = send;
  assert.equal(await respond(chat.say('hey')), true);
});
