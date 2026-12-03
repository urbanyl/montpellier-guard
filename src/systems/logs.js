const { AuditLogEvent } = require('discord.js');
const { sendLog } = require('../lib/modlog');
const { embed, ts, C } = require('../lib/util');

const snipes = new Map(); // channel -> [{...}]
const editSnipes = new Map();

function init(client) {
  client.snipes = snipes; client.editSnipes = editSnipes;

  client.on('messageDelete', m => {
    if (!m.guild || m.partial || m.author?.bot) return;
    const list = snipes.get(m.channel.id) || [];
    list.unshift({ content: m.content, author: m.author, at: Date.now(), image: m.attachments.first()?.proxyURL });
    snipes.set(m.channel.id, list.slice(0, 10));
    sendLog(m.guild, 'message', embed(m.content?.slice(0, 3900) || '*no text*', {
      author: { name: `Message deleted · ${m.author.tag}`, iconURL: m.author.displayAvatarURL() },
      fields: [['Channel', `<#${m.channel.id}>`], ['Author', `<@${m.author.id}>`], ...(m.attachments.size ? [['Files', m.attachments.map(a => a.name).join(', ')]] : [])],
      color: C.black, timestamp: true, footer: `ID ${m.id}`,
    }));
  });
  client.on('messageDeleteBulk', (msgs, ch) => {
    sendLog(ch.guild, 'message', embed(`**${msgs.size}** messages bulk deleted in <#${ch.id}>.`, { color: C.black, timestamp: true }));
  });
  client.on('messageUpdate', (o, n) => {
    if (!n.guild || n.author?.bot || o.partial || o.content === n.content) return;
    const list = editSnipes.get(n.channel.id) || [];
    list.unshift({ before: o.content, after: n.content, author: n.author, at: Date.now() });
    editSnipes.set(n.channel.id, list.slice(0, 10));
    sendLog(n.guild, 'message', embed(null, {
      author: { name: `Message edited · ${n.author.tag}`, iconURL: n.author.displayAvatarURL() },
      fields: [['Before', o.content?.slice(0, 1000) || '—', false], ['After', n.content?.slice(0, 1000) || '—', false], ['Channel', `<#${n.channel.id}> · [jump](${n.url})`]],
      timestamp: true,
    }));
  });
  client.on('guildMemberAdd', m => sendLog(m.guild, 'member', embed(`<@${m.id}> joined.`, {
    author: { name: `Member joined · ${m.user.tag}`, iconURL: m.user.displayAvatarURL() },
    fields: [['Account created', ts(m.user.createdTimestamp)], ['Members', String(m.guild.memberCount)]], timestamp: true, footer: `ID ${m.id}`,
  })));
  client.on('guildMemberRemove', m => sendLog(m.guild, 'member', embed(`<@${m.id}> left.`, {
    author: { name: `Member left · ${m.user.tag}`, iconURL: m.user.displayAvatarURL() },
    fields: [['Joined', m.joinedTimestamp ? ts(m.joinedTimestamp) : '—'], ['Roles', m.roles?.cache.filter(r => r.id !== m.guild.id).map(r => r.name).join(', ').slice(0, 1000) || 'None', false]],
    color: C.black, timestamp: true, footer: `ID ${m.id}`,
  })));
  client.on('guildMemberUpdate', async (o, n) => {
    if (o.partial) return;
    const added = n.roles.cache.filter(r => !o.roles.cache.has(r.id));
    const removed = o.roles.cache.filter(r => !n.roles.cache.has(r.id));
    if (added.size || removed.size) {
      sendLog(n.guild, 'member', embed(`<@${n.id}> roles updated.`, { fields: [...(added.size ? [['Added', added.map(r => `<@&${r.id}>`).join(' ')]] : []), ...(removed.size ? [['Removed', removed.map(r => `<@&${r.id}>`).join(' ')]] : [])], timestamp: true }));
    }
    if (o.nickname !== n.nickname) sendLog(n.guild, 'member', embed(`<@${n.id}> nickname: **${o.nickname || 'none'}** → **${n.nickname || 'none'}**`, { timestamp: true }));
    if (!o.communicationDisabledUntil && n.communicationDisabledUntil) {
      const logs = await n.guild.fetchAuditLogs({ type: AuditLogEvent.MemberUpdate, limit: 1 }).catch(() => null);
      const e = logs?.entries.first();
      if (e && e.executor?.id !== client.user.id && e.targetId === n.id) sendLog(n.guild, 'mod', embed(`<@${n.id}> timed out by <@${e.executor.id}> until ${ts(n.communicationDisabledUntilTimestamp)}.\nReason: ${e.reason || 'none'}`, { timestamp: true }));
    }
  });
  client.on('voiceStateUpdate', (o, n) => {
    const m = n.member;
    if (!m || m.user.bot) return;
    let t;
    if (!o.channelId && n.channelId) t = `<@${m.id}> joined <#${n.channelId}>`;
    else if (o.channelId && !n.channelId) t = `<@${m.id}> left <#${o.channelId}>`;
    else if (o.channelId !== n.channelId) t = `<@${m.id}> moved <#${o.channelId}> → <#${n.channelId}>`;
    if (t) sendLog(n.guild, 'voice', embed(t, { timestamp: true }));
  });
  client.on('channelCreate', c => c.guild && sendLog(c.guild, 'server', embed(`Channel created: <#${c.id}> (\`${c.name}\`)`, { timestamp: true })));
  client.on('channelDelete', c => c.guild && sendLog(c.guild, 'server', embed(`Channel deleted: \`${c.name}\``, { color: C.black, timestamp: true })));
  client.on('roleCreate', r => sendLog(r.guild, 'server', embed(`Role created: <@&${r.id}>`, { timestamp: true })));
  client.on('roleDelete', r => sendLog(r.guild, 'server', embed(`Role deleted: \`${r.name}\``, { color: C.black, timestamp: true })));
  client.on('guildBanAdd', b => sendLog(b.guild, 'member', embed(`**${b.user.tag}** was banned.`, { color: C.black, timestamp: true })));
  client.on('guildBanRemove', b => sendLog(b.guild, 'member', embed(`**${b.user.tag}** was unbanned.`, { timestamp: true })));
  client.on('emojiCreate', e => sendLog(e.guild, 'server', embed(`Emoji created: ${e} \`${e.name}\``, { timestamp: true })));
  client.on('emojiDelete', e => sendLog(e.guild, 'server', embed(`Emoji deleted: \`${e.name}\``, { timestamp: true })));
  client.on('inviteCreate', i => i.guild && sendLog(i.guild, 'server', embed(`Invite created: \`${i.code}\` by <@${i.inviterId}>`, { timestamp: true })));
}

module.exports = { init };
