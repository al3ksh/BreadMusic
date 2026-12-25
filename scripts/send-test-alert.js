// Sends the owner one sample alert, to see that the messages arrive and how they look.
require('dotenv').config();

const { incidentCard } = require('../src/monitoring/cards');

async function main() {
  const token = process.env.DISCORD_TOKEN;
  if (!token) throw new Error('DISCORD_TOKEN missing');

  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
  async function discord(path, body) {
    const response = await fetch(`https://discord.com/api/v10${path}`, {
      headers,
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    return response.json();
  }

  let recipientId = String(process.env.DISCORD_ALERT_DM_USER_ID || '').trim();
  if (!/^\d{17,20}$/.test(recipientId)) {
    const app = await discord('/oauth2/applications/@me');
    recipientId = String(app?.team ? app.team.owner_user_id : app?.owner?.id ?? '');
  }
  if (!/^\d{17,20}$/.test(recipientId)) throw new Error('could not find out who to write to');

  const now = Date.now();
  const { components, flags } = incidentCard({
    key: 'lavalink', startedAt: now - 4 * 60_000, endedAt: now, detail: 'This is a test. Nothing broke.', sent: null, times: 1,
  });
  const channel = await discord('/users/@me/channels', { recipient_id: recipientId });
  await discord(`/channels/${channel.id}/messages`, { components, flags });
  console.log('Test alert sent.');
}

main().catch((error) => {
  console.error('Test alert failed:', error.message);
  process.exit(1);
});
