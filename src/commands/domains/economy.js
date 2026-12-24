// @ts-check
const { getCrime, helperOf } = require('../../games/crime');
const { PETS } = require('../../games/heistStories');
const { getAlley } = require('../../games/alley');

const createEconomyCommands = (context) => {
  const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    getBalance,
    claimHourly,
    getListeningEarned,
    getRunEarned,
    LISTENING_DAILY_CAP,
    RUN_DAILY_CAP,
    getSaved,
    getLeaderboard,
    BRAND_COLORS,
  } = context;
  /** What somebody has with them from /crime and /alley, and what each thing is good for. */
  function belongings(userId) {
    const things = (context.crime || getCrime()).bag(userId).map(({ id, label, left }) => {
      const helper = PETS[helperOf(id)];
      const stays = left ? ` (${left} more ${left === 1 ? 'story' : 'stories'})` : '';
      return `${helper?.emoji || '▫️'} **${label}**${stays}${helper ? `\n-# In a \`/heist\` it ${helper.does}.` : ''}`;
    });
    const bought = (context.alley || getAlley()).held(userId);
    const all = [...things, ...bought.map(({ emoji, name, does }) => `${emoji} **${name}**\n-# ${does}`)].join('\n');
    if (!all) return 'Nothing yet. Some `/crime` stories leave you with something, and it helps in a `/heist`.';
    // Discord refuses a field over 1024 characters, and a full pocket can get there: then the names have to do.
    return all.length <= 1024 ? all : [...things.map((thing) => thing.split('\n')[0]), ...bought.map(({ emoji, name }) => `${emoji} **${name}**`)].join('\n').slice(0, 1024);
  }

  return [
  {
    data: new SlashCommandBuilder()
      .setName('hourly')
      .setDescription('Claim your hourly reward.'),
    async execute(interaction) {
      const result = claimHourly(interaction.user.id);

      if (!result.success) {
        const minutes = Math.floor(result.remaining / 60000);
        const seconds = Math.floor((result.remaining % 60000) / 1000);
        await interaction.reply({
          content: `⏰ You need to wait **${minutes}m ${seconds}s** for your next reward.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('💰 Hourly reward')
        .setColor(BRAND_COLORS.primary)
        .setDescription(`You received **${result.reward}** 🍞!`)
        .addFields({ name: 'New balance', value: `${result.newBalance.toLocaleString()} 🍞` });

      await interaction.reply({ embeds: [embed] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('balance')
      .setDescription('Check your balance.')
      .addUserOption((option) =>
        option.setName('user').setDescription('User to check (optional)'),
      ),
    async execute(interaction) {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const balance = getBalance(targetUser.id);

      const embed = new EmbedBuilder()
        .setTitle(`💰 Balance - ${targetUser.username}`)
        .setColor(BRAND_COLORS.primary)
        .setDescription(`**${balance.toLocaleString()}** 🍞${balance < 0 ? '\n-# In debt. Whatever comes in next pays it off.' : ''}`)
        .addFields(
          { name: 'In the bank', value: `${getSaved(targetUser.id).toLocaleString()} 🍞` },
          { name: 'Earned by listening today', value: `${getListeningEarned(targetUser.id)} / ${LISTENING_DAILY_CAP} 🍞` },
          { name: 'Earned by playing today', value: `${getRunEarned(targetUser.id)} / ${RUN_DAILY_CAP} 🍞` },
          { name: 'Carrying', value: belongings(targetUser.id) },
        )
        .setThumbnail(targetUser.displayAvatarURL());

      await interaction.reply({ embeds: [embed] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('leaderboard')
      .setDescription('See top earners on this server.'),
    async execute(interaction) {
      await interaction.deferReply();

      try {
        let memberIds;
        try {
          const guildMembers = await interaction.guild.members.fetch();
          memberIds = new Set(guildMembers.keys());
        } catch {
          memberIds = new Set(interaction.guild.members.cache.keys());
        }

        const allUsers = getLeaderboard(1000);
        const guildTop = allUsers
          .filter((entry) => memberIds.has(entry.userId))
          .slice(0, 10);

        if (guildTop.length === 0) {
          await interaction.editReply('Nobody on this server has any BREAD yet.');
          return;
        }

        const medals = ['👑', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

        const lines = await Promise.all(
          guildTop.map(async (entry, i) => {
            try {
              const user = await interaction.client.users.fetch(entry.userId);
              const medal = medals[i] || `${i + 1}.`;
              const balanceFormatted = entry.balance.toLocaleString();
              const isRequester = entry.userId === interaction.user.id;
              const name = isRequester ? `**${user.username}** ⬅️` : `**${user.username}**`;
              return `${medal} │ ${name} │ \`${balanceFormatted}\` 🍞`;
            } catch {
              const balanceFormatted = entry.balance.toLocaleString();
              return `${medals[i] || `${i + 1}.`} │ Unknown │ \`${balanceFormatted}\` 🍞`;
            }
          }),
        );

        const allGuildUsers = allUsers.filter((entry) => memberIds.has(entry.userId));
        const requesterIndex = allGuildUsers.findIndex((e) => e.userId === interaction.user.id);
        const requesterBalance = getBalance(interaction.user.id) + getSaved(interaction.user.id);

        let yourPositionText;
        if (requesterIndex === -1 || requesterBalance === 0) {
          yourPositionText = `You're not ranked yet! Listen with Bread or use \`/hourly\` to start.`;
        } else if (requesterIndex < 10) {
          yourPositionText = `You're in the **top 10**! 🎉`;
        } else {
          yourPositionText = `#${requesterIndex + 1} │ \`${requesterBalance.toLocaleString()}\` 🍞`;
        }

        // Calculate total bread on server
        const totalBread = allGuildUsers.reduce((sum, e) => sum + e.balance, 0).toLocaleString();

        const embed = new EmbedBuilder()
          .setTitle('🏆 BREAD leaderboard')
          .setColor(BRAND_COLORS.primary)
          .setAuthor({ name: interaction.guild.name })
          .setDescription(lines.join('\n'))
          .addFields(
            { name: '📍 Your position', value: yourPositionText, inline: true },
            { name: '💰 Total server BREAD', value: `\`${totalBread}\` 🍞`, inline: true },
          )
          .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
      } catch (error) {
        console.error('Leaderboard error:', error);
        // A public deferred reply cannot turn private, so it is removed and followed up.
        await interaction.deleteReply().catch(() => {});
        await interaction.followUp({ content: 'Could not load the leaderboard. Try again in a minute.', flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    },
  },
  ];
};

module.exports = { createEconomyCommands };
