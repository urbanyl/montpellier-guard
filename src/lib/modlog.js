const { cases, config } = require('./db');
const { embed, ts, C } = require('./util');

async function sendLog(guild, type, payload) {
  const id = config.get(guild.id).logs[type];
  if (!id) return;
  const ch = guild.channels.cache.get(id);
  if (!ch?.isTextBased()) return;
  if (payload?.data || payload?.toJSON) payload = { embeds: [payload] };
  return ch.send(payload).catch(() => null);
}

/** Record a moderation case, DM the user and post to the mod log. */
async function modCase(guild, { user, mod, type, reason, duration, dm = true }) {
  const expires = duration ? Date.now() + duration : null;
  const num = cases.add(guild.id, user.id, mod.id, type, reason, expires);
  if (dm && !user.bot && ['ban', 'tempban', 'softban', 'kick', 'timeout', 'warn', 'jail'].includes(type)) {
    const verb = { ban: 'as été banni de', tempban: 'as été banni temporairement de', softban: 'as été softban de', kick: 'as été expulsé de', timeout: 'as été réduit au silence sur', warn: 'as reçu un avertissement sur', jail: 'as été mis en prison sur' }[type];
    await user.send({ embeds: [embed(`Tu ${verb} **${guild.name}**.`, { fields: [['Raison', reason || 'Aucune raison', false], ...(expires ? [['Expire', ts(expires), false]] : [])] })] }).catch(() => null);
  }
  await sendLog(guild, 'mod', embed(null, {
    author: { name: `Sanction #${num} · ${type.toUpperCase()}`, iconURL: user.displayAvatarURL?.() },
    fields: [['Membre', `${user.tag ?? user.username} (\`${user.id}\`)`], ['Modérateur', `<@${mod.id}>`], ['Raison', reason || 'Aucune raison', false], ...(expires ? [['Expire', ts(expires)]] : [])],
    color: ['ban', 'tempban', 'softban', 'kick'].includes(type) ? C.black : C.white, timestamp: true,
  }));
  return num;
}

module.exports = { sendLog, modCase };
