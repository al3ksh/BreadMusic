// @ts-check
// /privacy: what Bread keeps about somebody, and a button that deletes it.
const { ButtonStyle, ComponentType, MessageFlags } = require('discord.js');
const { card, row, text } = require('../../cards');
const { forgetUser } = require('../../state/forgetUser');

const PREFIX = 'privacy:';
const button = (action, label, style) => ({ type: ComponentType.Button, custom_id: `${PREFIX}${action}`, label, style });

const createPrivacyCommands = ({ SlashCommandBuilder, forget = forgetUser }) => {
  const contact = process.env.PRIVATE_ACCESS_CONTACT || 'aleksh8';
  const policy = `${String(process.env.WEB_URL || 'https://breadmusic.aleksh.xyz').replace(/\/$/, '')}/privacy`;

  const overview = () => card([
    text([
      '### 🔒 What I keep about you',
      '- Songs, playlists, stations and sounds you saved',
      '- Which songs you asked for, on every server we share',
      '- What you told autoplay you like and do not like',
      '- Your scores in the toast run',
    ].join('\n')),
    row(button('ask', 'Delete all of that', ButtonStyle.Danger)),
    text(`-# BREAD, debts and waiting times stay, or this button would be the best move in the game. To have those deleted too, write to **${contact}**. [The whole policy](${policy})`),
  ]);
  const question = () => card([
    text('### Delete it for good?\nYour playlists and saved songs go too, and nobody can bring them back.'),
    row(button('delete', 'Yes, delete it', ButtonStyle.Danger), button('back', 'Keep it', ButtonStyle.Secondary)),
  ]);
  const done = () => card([
    text('### 🧹 All gone\nI remember none of it. Songs you ask for from now on count again, starting from zero.'),
  ]);

  return [{
    data: new SlashCommandBuilder()
      .setName('privacy')
      .setDescription('See what Bread keeps about you, and delete it.'),
    componentPrefix: PREFIX,
    async execute(interaction) {
      const { flags, ...message } = overview();
      await interaction.reply({ ...message, flags: flags | MessageFlags.Ephemeral });
    },
    // The card is only ever shown to the person who asked for it, so nobody else can press these.
    async handleComponent(interaction) {
      const action = interaction.customId.slice(PREFIX.length);
      if (action === 'ask') return interaction.update(question());
      if (action !== 'delete') return interaction.update(overview());
      forget(interaction.user.id);
      return interaction.update(done());
    },
  }];
};

module.exports = { createPrivacyCommands };
