// @ts-check
const { AttachmentBuilder, escapeMarkdown } = require('discord.js');
const { renderInvoice: defaultRender } = require('../../games/invoiceRenderer');
const { getPranks, LIMITS, PRICES } = require('../../games/pranks');
const { SIGNS } = require('../../games/prankStories');
const { getTown } = require('../../games/town');
const { withNotice } = require('../../utils/notice');

const IMAGE_NAME = 'invoice.png';
const QUIET = { parse: [] };
// Discord's codes for a channel the bot cannot see or write in.
const NO_PERMISSION = new Set([50001, 50013]);

const REFUSALS = {
  server: () => 'Pranks need a server, and somebody who will be annoyed.',
  off: () => 'This server has no town channel, so there is no town to be silly in. An admin can pick one with `/config set town_channel`.',
  unknown: () => 'Nobody paints that sign.',
  bot: () => 'Bots have no shame, so there is nothing to work with.',
  gone: () => 'They are not on this server any more. That is one way to avoid a goose.',
  self: () => 'You can embarrass yourself for free.',
  'in-peace': () => 'You asked for peace here, and it works both ways. `/rob peace`, and then they can prank you back.',
  'victim-out': () => 'They asked for peace, or have not used Bread in a month. Off limits, even to geese.',
  received: () => 'Somebody got to them first today. One prank a day is all a person has to take.',
  played: () => `${LIMITS.played} pranks a day is the limit. You have been busy. Go and look innocent.`,
  invoices: () => `${LIMITS.invoices} invoices went out today and the printer is lying down. Try again tomorrow.`,
  standing: ({ kind }) => (kind === 'goose' ? 'They have a goose already. A second one would be a management problem.' : 'There is a sign there already. Let people finish reading it.'),
  funds: ({ price }) => `That costs ${price} BREAD and you do not have it. The joke is on you, but only a small one.`,
};

const bold = (name) => `**${escapeMarkdown(name, { maskedLink: true })}**`;
const stamp = (ms, style = 'R') => `<t:${Math.ceil(ms / 1000)}:${style}>`;

/**
 * One small line about what stands on a card, who put it there if they signed it, and when it goes.
 * @param {import('../../games/pranks').ActivePranks} active
 */
function prankNews({ goose, sign }) {
  const said = [];
  if (goose) said.push(`${goose.by ? `The goose is from ${bold(goose.by)}.` : 'Nobody admits to the goose.'} It leaves ${stamp(goose.until)}.`);
  if (sign) said.push(`${sign.by ? `The sign is from ${bold(sign.by)}.` : 'Nobody admits to the sign.'} It comes down ${stamp(sign.until)}.`);
  return said.length ? `-# ${said.join(' ')}` : '';
}

const createPrankCommands = (context) => {
  const { SlashCommandBuilder, MessageFlags, renderInvoice = defaultRender } = context;
  // Looked up on use, so building the command list never opens a database.
  const pranks = () => context.pranks || getPranks();
  const town = () => context.town || getTown();
  const whisper = (interaction, content) =>
    interaction.reply({ content: withNotice(content), flags: MessageFlags.Ephemeral, allowedMentions: QUIET });

  const DONE = {
    goose: ({ price, until }, name, signed) => `🪿 Paid ${price} BREAD. A goose now stands in front of the \`/balance\` card of ${name} until ${stamp(until, 'f')}. ${signed ? 'It will tell them who sent it.' : 'It has been told nothing.'}`,
    sign: ({ price, until, text }, name, signed) => `🔨 Paid ${price} BREAD. The sign on the plot of ${name} says "${text}" until ${stamp(until, 'f')}. ${signed ? 'Your name is on the back.' : 'You were never there.'}`,
  };

  /** Everything is counted and paid by now. If the page does not reach the channel, all of it is given back. */
  async function deliver(interaction, played, name, signed) {
    const channelId = town().channelOf(interaction.guildId);
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const channel = interaction.client.guilds.cache.get(interaction.guildId)?.channels.cache.get(channelId);
      if (!channel?.isTextBased?.()) throw Object.assign(new Error('The town channel is out of reach'), { code: 50001 });
      const image = await renderInvoice(played.invoice);
      const file = new AttachmentBuilder(image, { name: IMAGE_NAME, description: 'An invoice for nothing. It is a prank, and nobody has to pay it.' });
      await channel.send({ content: `🧾 Post for ${name}. It is only an invoice.`, files: [file], allowedMentions: QUIET });
    } catch (error) {
      played.undo();
      const locked = NO_PERMISSION.has(error?.code);
      if (!locked) console.warn('Prank invoice was not posted:', error?.message ?? error);
      const why = locked ? 'I am not allowed to post pictures in the town channel, so an admin has to fix that first.' : 'The invoice got lost in the post.';
      await interaction.editReply({ content: `⚠️ ${why} You have your ${played.price} BREAD back, and today it does not count.`, allowedMentions: QUIET }).catch(() => {});
      return;
    }
    const from = signed ? 'Your name is on it.' : 'Your name is not on it.';
    await interaction.editReply({ content: `🧾 Paid ${played.price} BREAD. The invoice for ${name} is in <#${channelId}>. ${from}`, allowedMentions: QUIET }).catch(() => {});
  }

  const victim = (option) => option.setName('user').setDescription('Somebody here who uses Bread.').setRequired(true);
  const signature = (option) => option.setName('signed').setDescription('Say it was you. Otherwise nobody admits to it.');

  return [{
    data: new SlashCommandBuilder()
      .setName('prank')
      .setDescription('Harmless jokes on people here. You pay, they put up with it.')
      .setDMPermission(false)
      .addSubcommand((sub) => sub
        .setName('goose')
        .setDescription(`A rude goose in front of their /balance card for a day. ${PRICES.goose} BREAD.`)
        .addUserOption(victim)
        .addBooleanOption(signature))
      .addSubcommand((sub) => sub
        .setName('sign')
        .setDescription(`A yard sign on their plot for a day. ${PRICES.sign} BREAD.`)
        .addUserOption(victim)
        .addStringOption((option) => option.setName('text').setDescription('What it says.').setRequired(true)
          .addChoices(...Object.entries(SIGNS).map(([value, name]) => ({ name, value }))))
        .addBooleanOption(signature))
      .addSubcommand((sub) => sub
        .setName('invoice')
        .setDescription(`An invoice for nothing, posted in the town channel. ${PRICES.invoice} BREAD.`)
        .addUserOption(victim)
        .addBooleanOption(signature)),
    async execute(interaction) {
      const { guildId, options, user } = interaction;
      const kind = options.getSubcommand();
      const refuse = (reason) => whisper(interaction, REFUSALS[reason]({ kind, price: PRICES[kind] }));
      if (!guildId) return refuse('server');
      const target = options.getUser('user', true);
      if (target.bot) return refuse('bot');
      // Nobody should be teased behind their back.
      const member = options.getMember('user');
      if (!member) return refuse('gone');
      const signed = options.getBoolean('signed') === true;
      const victimName = member.displayName || target.username;
      const played = pranks().play(guildId, {
        kind,
        from: { id: user.id, name: interaction.member?.displayName || user.username },
        to: { id: target.id, name: victimName },
        signed,
        sign: kind === 'sign' ? options.getString('text', true) : '',
      });
      if (!played.ok) return refuse(played.reason);
      if (played.invoice) return deliver(interaction, played, bold(played.invoice.to), signed);
      return whisper(interaction, DONE[kind](played, bold(victimName), signed));
    },
  }];
};

module.exports = { createPrankCommands, prankNews };
