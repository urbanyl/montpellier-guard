// Anti-nuke + anti-raid. Watches audit logs for destructive bursts and punishes the executor.
const { AuditLogEvent, PermissionFlagsBits: P } = require('discord.js');
const { config, kv } = require('../lib/db');
const { sendLog, modCase } = require('../lib/modlog');
const { embed, C } = require('../lib/util');

const actions = new Map(); // guild:user:type -> timestamps
const joins = new Map(); // guild -> timestamps
const DANGER = [P.Administrator, P.BanMembers, P.KickMembers, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageWebhooks, P.MentionEveryone];

function trusted(guild, userId, an) {
  return userId === guild.ownerId || userId === guild.client.user.id || an.whitelist.includes(userId) || guild.client.owners.includes(userId);
}

async function executor(guild, type, targetId) {
  const logs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const e = logs?.entries.find(x => Date.now() - x.createdTimestamp < 10000 && (!targetId || x.targetId === targetId));
  return e?.executor || null;
}

async function punish(guild, user, reason, an) {
  const member = await guild.members.fetch(user.id).catch(() => null);
  let done = 'none';
  if (member) {
    if (an.punishment === 'ban') { await member.ban({ reason: `Anti-nuke: ${reason}` }).then(() => (done = 'banned')).catch(() => {}); }
    else if (an.punishment === 'kick') { await member.kick(`Anti-nuke: ${reason}`).then(() => (done = 'kicked')).catch(() => {}); }
    else {
      const roles = member.roles.cache.filter(r => r.editable && r.id !== guild.id);
      await member.roles.remove(roles, `Anti-nuke: ${reason}`).then(() => (done = 'stripped of roles')).catch(() => {});
    }
  }
  await modCase(guild, { user, mod: guild.client.user, type: 'antinuke', reason, dm: false });
  sendLog(guild, 'mod', embed(`**Anti-nuke triggered**\n<@${user.id}> (\`${user.id}\`) was **${done}**.\nReason: ${reason}`, { color: C.black, timestamp: true }));
  const owner = await guild.fetchOwner().catch(() => null);
  owner?.send({ embeds: [embed(`Anti-nuke triggered in **${guild.name}**.\n**${user.tag}** was ${done}.\nReason: ${reason}`)] }).catch(() => {});
}

async function track(guild, type, auditType, key, targetId, label) {
  const an = config.get(guild.id).antinuke;
  if (!an.enabled || !an[key]) return;
  const user = await executor(guild, auditType, targetId);
  if (!user || trusted(guild, user.id, an)) return null;
  const k = `${guild.id}:${user.id}:${type}`;
  const now = Date.now();
  const list = (actions.get(k) || []).filter(t => now - t < an.window * 1000);
  list.push(now); actions.set(k, list);
  if (list.length >= an.limit) { actions.delete(k); await punish(guild, user, `${list.length}x ${label} in ${an.window}s`, an); return user; }
  return null;
}

function init(client) {
  client.on('channelDelete', ch => ch.guild && track(ch.guild, 'chdel', AuditLogEvent.ChannelDelete, 'channels', ch.id, 'channel delete'));
  client.on('channelCreate', ch => ch.guild && track(ch.guild, 'chcreate', AuditLogEvent.ChannelCreate, 'channels', ch.id, 'channel create'));
  client.on('roleDelete', r => track(r.guild, 'rdel', AuditLogEvent.RoleDelete, 'roles', r.id, 'role delete'));
  client.on('roleCreate', r => track(r.guild, 'rcreate', AuditLogEvent.RoleCreate, 'roles', r.id, 'role create'));
  client.on('guildBanAdd', b => track(b.guild, 'ban', AuditLogEvent.MemberBanAdd, 'bans', b.user.id, 'ban'));
  client.on('guildMemberRemove', async m => {
    const an = config.get(m.guild.id).antinuke;
    if (!an.enabled || !an.kicks) return;
    const logs = await m.guild.fetchAuditLogs({ type: AuditLogEvent.MemberKick, limit: 3 }).catch(() => null);
    const e = logs?.entries.find(x => x.targetId === m.id && Date.now() - x.createdTimestamp < 5000);
    if (e) track(m.guild, 'kick', AuditLogEvent.MemberKick, 'kicks', m.id, 'kick');
  });
  client.on('webhooksUpdate', ch => track(ch.guild, 'wh', AuditLogEvent.WebhookCreate, 'webhooks', null, 'webhook create'));
  client.on('guildUpdate', (o, n) => {
    if (o.name !== n.name || o.vanityURLCode !== n.vanityURLCode || o.icon !== n.icon) track(n, 'gupd', AuditLogEvent.GuildUpdate, 'guild', null, 'server update');
  });
  // dangerous permission added to a role by an untrusted user -> revert
  client.on('roleUpdate', async (o, n) => {
    const an = config.get(n.guild.id).antinuke;
    if (!an.enabled || !an.roles) return;
    const added = DANGER.filter(p => !o.permissions.has(p) && n.permissions.has(p));
    if (!added.length) return;
    const user = await executor(n.guild, AuditLogEvent.RoleUpdate, n.id);
    if (!user || trusted(n.guild, user.id, an)) return;
    await n.setPermissions(o.permissions, 'Anti-nuke: dangerous permission revert').catch(() => {});
    await punish(n.guild, user, `Added dangerous permissions to role ${n.name}`, an);
  });
  // bot add by untrusted user
  client.on('guildMemberAdd', async m => {
    const cfg = config.get(m.guild.id);
    const an = cfg.antinuke;
    if (m.user.bot && an.enabled && an.bots) {
      const user = await executor(m.guild, AuditLogEvent.BotAdd, m.id);
      if (user && !trusted(m.guild, user.id, an)) {
        await m.kick('Anti-nuke: unauthorized bot').catch(() => {});
        await punish(m.guild, user, `Added bot ${m.user.tag}`, an);
      }
      return;
    }
    // anti-raid
    const ar = cfg.antiraid;
    if (!ar.enabled || m.user.bot) return;
    if (ar.raidmode) { await m.send({ embeds: [embed(`**${m.guild.name}** is in raid mode. Try again later.`)] }).catch(() => {}); return m.kick('Raid mode active').catch(() => {}); }
    if (ar.minAge && Date.now() - m.user.createdTimestamp < ar.minAge * 864e5) {
      await m.send({ embeds: [embed(`Your account is too new to join **${m.guild.name}**.`)] }).catch(() => {});
      if (ar.ageAction === 'ban') await m.ban({ reason: 'Account too new' }).catch(() => {}); else await m.kick('Account too new').catch(() => {});
      sendLog(m.guild, 'automod', embed(`**${m.user.tag}** removed: account younger than ${ar.minAge} days.`));
      return;
    }
    const now = Date.now();
    const list = (joins.get(m.guild.id) || []).filter(t => now - t < ar.joinWindow * 1000);
    list.push(now); joins.set(m.guild.id, list);
    if (list.length >= ar.joinLimit && !cfg.antiraid.raidmode) {
      config.update(m.guild.id, c => (c.antiraid.raidmode = true));
      sendLog(m.guild, 'mod', embed(`**Raid detected.** ${list.length} joins in ${ar.joinWindow}s. Raid mode enabled: new members are kicked. Use \`${cfg.prefix}raidmode off\` to disable.`, { color: C.black }));
      if (ar.action === 'lock') {
        await m.guild.setVerificationLevel(4, 'Anti-raid').catch(() => {});
      }
      setTimeout(() => config.update(m.guild.id, c => (c.antiraid.raidmode = false)), 10 * 60000);
    }
  });
  // @everyone / @here spam by non-whitelisted
  client.on('messageCreate', async msg => {
    if (!msg.guild || msg.author.bot || !msg.mentions.everyone) return;
    const an = config.get(msg.guild.id).antinuke;
    if (!an.enabled || !an.everyone || trusted(msg.guild, msg.author.id, an)) return;
    const k = `${msg.guild.id}:${msg.author.id}:everyone`;
    const list = (actions.get(k) || []).filter(t => Date.now() - t < an.window * 1000);
    list.push(Date.now()); actions.set(k, list);
    if (list.length >= 2) { await msg.delete().catch(() => {}); await punish(msg.guild, msg.author, 'Mass @everyone pings', an); }
  });
}

module.exports = { init };
