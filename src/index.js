require('dotenv').config();
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const { command } = require('./handlers/messageHandler');
const { handleInteraction } = require('./handlers/interactions');
const { db, setting, audit } = require('./database/db');
const { shutdown } = require('./services/ocrService');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belum diisi. Salin .env.example menjadi .env dan isi token bot.');
  process.exit(1);
}
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel, Partials.Message]
});

client.once('ready', () => {
  console.log(`Juarez Bot online sebagai ${client.user.tag}`);
  console.log(`Prefix: ${process.env.COMMAND_PREFIX || '!'} | Guild restriction: ${process.env.GUILD_ID ? 'enabled' : 'disabled'}`);
  const timeout = Math.max(5, Number(setting('session_timeout_minutes', process.env.SESSION_TIMEOUT_MINUTES || 30))) * 60 * 1000;
  const cutoff = new Date(Date.now() - timeout).toISOString();
  const expired = db.prepare("SELECT session_id,user_id FROM stats_sessions WHERE status NOT IN ('PUBLISHED','CLOSED') AND created_at < ?").all(cutoff);
  const closeExpired = db.prepare("UPDATE stats_sessions SET status='CLOSED',closed_at=CURRENT_TIMESTAMP WHERE session_id=?");
  for (const row of expired) {
    closeExpired.run(row.session_id);
    audit('SYSTEM', 'SESSION_EXPIRED', row.user_id, { sessionId: row.session_id });
  }
});
client.on('messageCreate', message => command(message).catch(error => {
  console.error('Command error:', error);
  if (message.channel?.isSendable()) message.channel.send('Terjadi error saat menjalankan command. Cek log bot.').catch(() => {});
}));
client.on('interactionCreate', interaction => handleInteraction(interaction).catch(async error => {
  console.error('Interaction error:', error);
  if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
    await interaction.reply({ content: 'Interaksi gagal diproses. Coba ulangi.', ephemeral: true }).catch(() => {});
  }
}));
client.on('guildMemberUpdate', (oldMember, newMember) => {
  const roleId = setting('approve_role_id', process.env.APPROVE_ROLE_ID || '');
  if (roleId && oldMember.roles.cache.has(roleId) && !newMember.roles.cache.has(roleId)) {
    db.prepare('UPDATE users SET approved_role_granted_at=NULL,approved_by=NULL WHERE discord_user_id=?').run(newMember.id);
    audit('SYSTEM', 'APPROVE_ROLE_REMOVED', newMember.id, { roleId });
  }
});
process.on('SIGINT', async () => { await shutdown().catch(() => {}); db.close(); client.destroy(); process.exit(0); });
process.on('SIGTERM', async () => { await shutdown().catch(() => {}); db.close(); client.destroy(); process.exit(0); });
client.login(process.env.DISCORD_TOKEN);
