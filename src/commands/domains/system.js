// @ts-check
const { AttachmentBuilder } = require('discord.js');
const { defaultShop } = require('../../games/shop');
const { renderPingImage: defaultRender, tierOf } = require('../../games/pingRenderer');

const createSystemCommands = (context) => {
  const { SlashCommandBuilder, renderPingImage = defaultRender, outfitOf = defaultShop.outfit } = context;
  return [
    {
      data: new SlashCommandBuilder().setName('ping').setDescription('See how fast Bread answers, and who carried it.'),
      async execute(interaction) {
        // Both clocks are kept in time over the internet, so this is good to a few milliseconds.
        const there = Math.max(0, Date.now() - interaction.createdTimestamp);
        const { resource } = await interaction.reply({ content: 'A letter is on its way...', withResponse: true });
        const latency = Math.max(0, resource.message.createdTimestamp - interaction.createdTimestamp);
        const gateway = interaction.client.ws.ping;
        const said = `Pong! ${latency} ms there and back${gateway >= 0 ? `, heartbeat ${Math.round(gateway)} ms` : ''}.`;
        try {
          const { lines } = tierOf(latency);
          const line = lines[Math.floor(Math.random() * lines.length)];
          const image = await renderPingImage({ latency, there, gateway, bread: outfitOf(interaction.user.id), line });
          await interaction.editReply({ content: '', files: [new AttachmentBuilder(image, { name: 'ping.png', description: `${said} ${line}` })] });
        } catch (error) {
          console.warn('Ping card failed:', error.message);
          await interaction.editReply(said);
        }
      },
    },
  ];
};

module.exports = { createSystemCommands };
