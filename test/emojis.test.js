const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessagePayload } = require('discord.js');
const { playerEmoji, plainEmojis, installOwnEmojis, syncOwnEmojis, __testing } = require('../src/emojis');
const { card, text } = require('../src/cards');

const { drawMessage, emojiIds, pictureFiles } = __testing;
const quiet = { log: { warn() {} } };
const withEmojis = (names, run) => {
  emojiIds.clear();
  for (const name of names) emojiIds.set(name, { name: `bread_${name}`, id: '1', animated: name === 'record_spin' });
  try { return run(); } finally { emojiIds.clear(); }
};

test('missing pictures are uploaded once, and the ones Discord has work before that', async () => {
  emojiIds.clear();
  const created = [];
  const application = {
    emojis: {
      fetch: async () => [{ name: 'bread_vent', id: '100000000000000001' }],
      create: async ({ name, attachment }) => {
        assert.deepEqual(playerEmoji('vent', null), { name: 'bread_vent', id: '100000000000000001', animated: false });
        assert.ok(attachment.length > 0, `${name} has an image`);
        created.push(name);
        return { name, id: String(200000000000000000n + BigInt(created.length)) };
      },
    },
  };

  assert.equal(playerEmoji('play', 'x'), 'x', 'falls back before the sync');
  assert.equal(await syncOwnEmojis(application, quiet), pictureFiles().size - 1, 'the existing one is reused');
  assert.ok(!created.includes('bread_vent'));
  assert.equal(playerEmoji('record_spin', null).animated, true);
  assert.equal(await syncOwnEmojis(application, quiet), 0, 'nothing left to upload');
  emojiIds.clear();
});

test('a failed fetch keeps the ordinary emojis', async () => {
  emojiIds.clear();
  const application = { emojis: { fetch: async () => { throw new Error('nope'); } } };
  assert.equal(await syncOwnEmojis(application, quiet), 0);
  assert.equal(playerEmoji('skip', 'fallback'), 'fallback');
  const body = { content: 'You have 5 🍞' };
  assert.equal(drawMessage(body), body);
});

test('every picture is a file Discord accepts, and none is left over', () => {
  const files = [...pictureFiles()];
  for (const [name, file] of files) {
    const image = fs.readFileSync(file);
    assert.match(`bread_${name}`, /^\w{2,32}$/);
    assert.ok(image.length <= 256 * 1024, `${name} is under 256 KB`);
    const [width, height] = file.endsWith('.gif')
      ? [image.readUInt16LE(6), image.readUInt16LE(8)]
      : [image.readUInt32BE(16), image.readUInt32BE(20)];
    assert.deepEqual([width, height], [128, 128], name);
  }
  const used = new Set(files.map(([, file]) => file));
  const dir = `${__dirname}/../assets/bread-emojis`;
  const spare = fs.readdirSync(dir).filter((name) => ![...used].some((file) => file.endsWith(name)));
  assert.deepEqual(spare, []);
});

test('our pictures replace emojis in text, fields, buttons and menus, but not where Discord shows plain text', () => {
  withEmojis(['bread', 'cross', 'seven', 'bag'], () => {
    const embed = new EmbedBuilder().setTitle('💰 Hourly').setDescription('5 🍞').addFields({ name: 'Won', value: '7️⃣' }).setFooter({ text: '🍞' }).toJSON();
    const components = [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('x').setLabel('5 🍞').setEmoji('❌').setStyle(ButtonStyle.Danger)).toJSON()];
    const before = structuredClone({ embed, components });
    const body = drawMessage({ content: '🍞 `🍞` [🍞 song](https://x.example) 👍', embeds: [embed], components });

    assert.equal(body.content, '<:bread_bread:1> `🍞` [🍞 song](https://x.example) 👍');
    assert.equal(body.embeds[0].title, '<:bread_bag:1> Hourly');
    assert.equal(body.embeds[0].description, '5 <:bread_bread:1>');
    assert.equal(body.embeds[0].fields[0].value, '<:bread_seven:1>');
    assert.equal(body.embeds[0].footer.text, '🍞');
    assert.deepEqual(body.components[0].components[0].emoji, { id: '1', name: 'bread_cross', animated: false });
    assert.equal(body.components[0].components[0].label, '5 🍞');
    assert.deepEqual({ embed, components }, before, 'the message somebody built stays as it was');
    assert.equal(plainEmojis(`${body.embeds[0].title} ${body.embeds[0].description}`), '💰 Hourly 5 🍞');
  });
});

test('the record in a card is animated, and emojis stay ordinary when a card has no room for codes', () => {
  withEmojis(['record_spin', 'bread'], () => {
    const parts = (message) => drawMessage(message).components[0].components.map(({ content }) => content);
    assert.deepEqual(parts(card([text('### 💿 Song')])), ['### <a:bread_record_spin:1> Song']);

    const full = parts(card([text('x'.repeat(3960)), text('🍞'), text('🍞🍞')]));
    assert.equal(full[1], '<:bread_bread:1>');
    assert.equal(full[2], '🍞🍞');
    assert.ok(full.join('').length <= 4000);
  });
});

test('people with a skin tone or a job are left alone', () => {
  withEmojis(['thumb_up', 'inspector'], () => {
    assert.equal(drawMessage({ content: '👍🏽 🕵️‍♀️ 👍' }).content, '👍🏽 🕵️‍♀️ <:bread_thumb_up:1>');
  });
});

test('discord.js builds every message through it, once', () => {
  installOwnEmojis();
  withEmojis(['bread'], () => {
    const payload = new MessagePayload(/** @type {any} */ ({ client: { options: { jsonTransformer: (value) => value } } }), { content: '5 🍞' });
    assert.equal(payload.resolveBody().body.content, '5 <:bread_bread:1>');
    assert.equal(payload.resolveBody().body.content, '5 <:bread_bread:1>');
  });
});
