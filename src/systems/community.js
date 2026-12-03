const { config, kv, cases, members } = require('../lib/db');
const { embed, template, ts, fmtDuration, pick } = require('../lib/util');
const { welcomeCard } = require('../lib/cards');
const { sendLog } = require('../lib/modlog');

const invites = new Map(); // guild -> Map(code -> uses)
const arCache = new Map();
const stickyCache = new Map();
const afkCache = new Map();

function ttlGet(map, key, ttl, load) {
  const e = map.get(key);
  if (e && Date.now() - e.at < ttl) return e.value;
  const value = load();
  map.set(key, { at: Date.now(), value });
  return value;
}

function ttlSet(map, key, value) {
  map.set(key, { at: Date.now(), value });
}

function pruneTtl(map, ttl) {
  const now = Date.now();
  for (const [k, e] of map) if (now - e.at >= ttl) map.delete(k);
}

async function cacheInvites(guild) {
  const list = await guild.invites.fetch().catch(() => null);
  if (list) invites.set(guild.id, new Map(list.map(i => [i.code, i.uses])));
}

async function endGiveaway(client, id, g) {
  const guild = client.guilds.cache.get(g.guild);
  const ch = guild?.channels.cache.get(g.channel);
  const msg = await ch?.messages.fetch(id).catch(() => null);
  g.ended = true; kv.set('giveaway', id, g);
  if (!msg) return;
  const pool = [...new Set(g.entries)];
  const winners = [];
  while (winners.length < g.winners && pool.length) winners.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  await msg.edit({ embeds: [embed(`**${g.prize}**\n\nEnded ${ts(Date.now())}\nHosted by <@${g.host}>\nEntries: **${g.entries.length}**\nWinners: ${winners.map(w => `<@${w}>`).join(', ') || 'nobody'}`, { title: 'GIVEAWAY ENDED' })], components: [] }).catch(() => {});
  ch.send({ content: winners.length ? `Congratulations ${winners.map(w => `<@${w}>`).join(', ')}, you won **${g.prize}**.` : `No valid entries for **${g.prize}**.`, allowedMentions: { users: winners } });
  return winners;
}

function init(client) {
  client.endGiveaway = (id, g) => endGiveaway(client, id, g);
  client.on('botReady', () => client.guilds.cache.forEach(cacheInvites));
  client.on('inviteCreate', i => i.guild && cacheInvites(i.guild));
  client.on('inviteDelete', i => i.guild && cacheInvites(i.guild));

  client.on('guildMemberAdd', async member => {
    const cfg = config.get(member.guild.id);
    // invite tracking
    const before = invites.get(member.guild.id) || new Map();
    const now = await member.guild.invites.fetch().catch(() => null);
    let inviter = null;
    if (now) {
      const used = now.find(i => (before.get(i.code) || 0) < i.uses);
      invites.set(member.guild.id, new Map(now.map(i => [i.code, i.uses])));
      if (used?.inviterId) {
        inviter = used.inviterId;
        members.data(member.guild.id, inviter, d => { d.invites = (d.invites || 0) + 1; });
        members.data(member.guild.id, member.id, d => { d.invitedBy = inviter; });
      }
    }
    // autoroles
    const roles = member.user.bot ? cfg.botroles : cfg.autoroles;
    if (roles.length && !(cfg.verify.enabled && !member.user.bot)) member.roles.add(roles).catch(() => {});
    // restore jail on rejoin
    if (kv.get('jail', `${member.guild.id}:${member.id}`) && cfg.jailRole) member.roles.add(cfg.jailRole).catch(() => {});
    // welcome
    const w = cfg.welcome;
    const ch = w.channel && member.guild.channels.cache.get(w.channel);
    if (ch) {
      const text = template(w.message, member, { inviter: inviter ? `<@${inviter}>` : 'unknown' });
      const files = w.image ? [await welcomeCard(member)] : [];
      ch.send({ content: text, files, allowedMentions: { users: [member.id] } }).catch(() => {});
    }
    if (w.dm) member.send({ embeds: [embed(template(w.dm, member))] }).catch(() => {});
  });

  client.on('guildMemberRemove', async member => {
    const cfg = config.get(member.guild.id);
    const by = members.get(member.guild.id, member.id).data.invitedBy;
    if (by) members.data(member.guild.id, by, d => { d.invites = Math.max(0, (d.invites || 0) - 1); d.leaves = (d.leaves || 0) + 1; });
    const ch = cfg.goodbye.channel && member.guild.channels.cache.get(cfg.goodbye.channel);
    if (ch && member.user) ch.send({ content: template(cfg.goodbye.message, member), allowedMentions: { parse: [] } }).catch(() => {});
  });

  client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;
    const g = message.guild.id;
    const cfg = config.get(g);
    // AFK
    const afkKey = `${g}:${message.author.id}`;
    const afk = ttlGet(afkCache, afkKey, 3000, () => kv.get(`afk:${g}`, message.author.id));
    if (afk && !message.content.startsWith(cfg.prefix + 'afk')) {
      kv.del(`afk:${g}`, message.author.id);
      ttlSet(afkCache, afkKey, null);
      if (message.member?.manageable && message.member.displayName.startsWith('[AFK] ')) message.member.setNickname(message.member.displayName.slice(6)).catch(() => {});
      const r = await message.reply({ embeds: [embed(`Welcome back <@${message.author.id}>. You were AFK for **${fmtDuration(Date.now() - afk.at)}**.`)] }).catch(() => null);
      if (r) setTimeout(() => r.delete().catch(() => {}), 6000);
    }
    for (const u of message.mentions.users.values()) {
      const a = ttlGet(afkCache, `${g}:${u.id}`, 3000, () => kv.get(`afk:${g}`, u.id));
      if (a) message.reply({ embeds: [embed(`**${u.username}** is AFK: ${a.reason} · ${ts(a.at)}`)] }).catch(() => {});
    }
    // counting
    if (cfg.counting.channel === message.channel.id) {
      const n = parseInt(message.content);
      if (String(n) !== message.content.trim() || n !== cfg.counting.current + 1 || message.author.id === cfg.counting.last) {
        await message.react('✖️').catch(() => {});
        const was = cfg.counting.current;
        config.update(g, c => { c.counting.current = 0; c.counting.last = null; });
        message.channel.send({ embeds: [embed(`<@${message.author.id}> broke the count at **${was}**. Next number is **1**.`)] });
      } else {
        config.update(g, c => { c.counting.current = n; c.counting.last = message.author.id; });
        message.react('✅').catch(() => {});
      }
      return;
    }
    // suggestions channel: auto-convert
    if (cfg.suggestions === message.channel.id && !message.content.startsWith(cfg.prefix)) {
      await message.delete().catch(() => {});
      const num = (kv.get('suggestcount', g, 0)) + 1; kv.set('suggestcount', g, num);
      const s = await message.channel.send({ embeds: [embed(message.content.slice(0, 3000), { author: { name: `Suggestion #${num} · ${message.author.tag}`, iconURL: message.author.displayAvatarURL() }, footer: 'Pending', timestamp: true })] });
      await s.react('👍').catch(() => {}); await s.react('👎').catch(() => {});
      s.startThread({ name: `Suggestion #${num}` }).catch(() => {});
      kv.set(`suggest:${g}`, String(num), { msg: s.id, channel: s.channel.id, author: message.author.id });
      return;
    }
    // autoresponders
    const ars = ttlGet(arCache, g, 15000, () => kv.all(`ar:${g}`));
    const lc = message.content.toLowerCase();
    for (const { key, value } of ars) {
      if (value.exact ? lc === key : lc.includes(key)) { message.channel.send({ content: template(value.reply, message.member), allowedMentions: { parse: [] } }).catch(() => {}); break; }
    }
    // sticky messages
    const stickyKey = `${g}:${message.channel.id}`;
    const sticky = ttlGet(stickyCache, stickyKey, 5000, () => kv.get(`sticky:${g}`, message.channel.id));
    if (sticky) {
      if (sticky.last) message.channel.messages.delete(sticky.last).catch(() => {});
      const m = await message.channel.send({ embeds: [embed(sticky.text, { footer: 'Pinned message' })] }).catch(() => null);
      if (m) { const next = { ...sticky, last: m.id }; kv.set(`sticky:${g}`, message.channel.id, next); ttlSet(stickyCache, stickyKey, next); }
    }
  });

  // starboard
  client.on('messageReactionAdd', async (reaction, user) => {
    if (reaction.partial) await reaction.fetch().catch(() => null);
    const msg = reaction.message;
    if (!msg.guild || user.bot) return;
    const sb = config.get(msg.guild.id).starboard;
    if (!sb.channel || reaction.emoji.name !== sb.emoji || msg.channel.id === sb.channel) return;
    if (reaction.count < sb.threshold) return;
    const ch = msg.guild.channels.cache.get(sb.channel);
    if (!ch) return;
    if (msg.partial) await msg.fetch().catch(() => null);
    const existing = kv.get(`star:${msg.guild.id}`, msg.id);
    const content = `${sb.emoji} **${reaction.count}** · <#${msg.channel.id}>`;
    const e = embed(msg.content?.slice(0, 3900) || null, { author: { name: msg.author.tag, iconURL: msg.author.displayAvatarURL() }, image: msg.attachments.first()?.url, fields: [['Source', `[Jump](${msg.url})`]], timestamp: true });
    if (existing) { const sm = await ch.messages.fetch(existing).catch(() => null); sm?.edit({ content, embeds: [e] }); }
    else { const sm = await ch.send({ content, embeds: [e] }); kv.set(`star:${msg.guild.id}`, msg.id, sm.id); }
  });

  // reaction roles
  const rr = async (reaction, user, add) => {
    if (user.bot) return;
    if (reaction.partial) await reaction.fetch().catch(() => null);
    const g = reaction.message.guild;
    if (!g) return;
    const key = reaction.emoji.id || reaction.emoji.name;
    const roleId = kv.get(`rr:${g.id}`, `${reaction.message.id}:${key}`);
    if (!roleId) return;
    const m = await g.members.fetch(user.id).catch(() => null);
    if (m) (add ? m.roles.add(roleId) : m.roles.remove(roleId)).catch(() => {});
  };
  client.on('messageReactionAdd', (r, u) => rr(r, u, true));
  client.on('messageReactionRemove', (r, u) => rr(r, u, false));

  // scheduler: tempbans, jails, temproles, reminders, giveaways
  setInterval(async () => {
    pruneTtl(arCache, 15000); pruneTtl(stickyCache, 5000); pruneTtl(afkCache, 3000);
    for (const c of cases.expiring()) {
      const guild = client.guilds.cache.get(c.guild_id);
      cases.deactivate(c.guild_id, c.num);
      if (!guild) continue;
      if (c.type === 'tempban') {
        await guild.members.unban(c.user_id, 'Tempban expired').catch(() => {});
        sendLog(guild, 'mod', embed(`Tempban expired for <@${c.user_id}> (case #${c.num}).`));
      } else if (c.type === 'jail') {
        const m = await guild.members.fetch(c.user_id).catch(() => null);
        const saved = kv.get('jail', `${guild.id}:${c.user_id}`, []);
        if (m) { const jr = config.get(guild.id).jailRole; if (jr) await m.roles.remove(jr).catch(() => {}); for (const id of saved) await m.roles.add(id).catch(() => {}); }
        kv.del('jail', `${guild.id}:${c.user_id}`);
      }
    }
    for (const { key, value } of kv.all('temprole')) {
      if (value.at > Date.now()) continue;
      kv.del('temprole', key);
      const m = await client.guilds.cache.get(value.guild)?.members.fetch(value.user).catch(() => null);
      m?.roles.remove(value.role, 'Temp role expired').catch(() => {});
    }
    for (const { key, value } of kv.all('reminder')) {
      if (value.at > Date.now()) continue;
      kv.del('reminder', key);
      const ch = client.channels.cache.get(value.channel);
      const payload = { content: `<@${value.user}>`, embeds: [embed(value.text, { title: 'Reminder', footer: `Set ${new Date(value.created).toUTCString()}` })], allowedMentions: { users: [value.user] } };
      (ch ? ch.send(payload) : client.users.fetch(value.user).then(u => u.send(payload))).catch(() => {});
    }
    for (const { key, value } of kv.all('giveaway')) if (!value.ended && value.end <= Date.now()) endGiveaway(client, key, value);
  }, 30000).unref();
}

module.exports = {
  init,
  endGiveaway,
  components: {
    async gw(i, [action]) {
      const g = kv.get('giveaway', i.message.id);
      if (!g || g.ended) return i.reply({ embeds: [embed('This giveaway has ended.')], ephemeral: true });
      if (g.role && !i.member.roles.cache.has(g.role)) return i.reply({ embeds: [embed(`You need <@&${g.role}> to enter.`)], ephemeral: true });
      const has = g.entries.includes(i.user.id);
      if (has) g.entries = g.entries.filter(x => x !== i.user.id); else g.entries.push(i.user.id);
      kv.set('giveaway', i.message.id, g);
      i.reply({ embeds: [embed(has ? 'You left the giveaway.' : 'You entered the giveaway.')], ephemeral: true });
      const e = i.message.embeds[0];
      i.message.edit({ embeds: [embed(e.description.replace(/Entries: \*\*\d+\*\*/, `Entries: **${g.entries.length}**`), { title: e.title })] }).catch(() => {});
    },
    async role(i, [roleId]) {
      const role = i.guild.roles.cache.get(roleId);
      if (!role) return i.reply({ embeds: [embed('Role not found.')], ephemeral: true });
      const has = i.member.roles.cache.has(roleId);
      await (has ? i.member.roles.remove(roleId) : i.member.roles.add(roleId)).catch(() => null);
      i.reply({ embeds: [embed(`${has ? 'Removed' : 'Added'} ${role}.`)], ephemeral: true });
    },
    async rolemenu(i) {
      const all = i.component.options.map(o => o.value);
      const picked = i.values;
      await i.member.roles.remove(all.filter(r => !picked.includes(r) && i.member.roles.cache.has(r))).catch(() => {});
      await i.member.roles.add(picked).catch(() => {});
      i.reply({ embeds: [embed(picked.length ? `Your roles: ${picked.map(r => `<@&${r}>`).join(' ')}` : 'Roles cleared.')], ephemeral: true });
    },
    async verify(i) {
      const v = config.get(i.guild.id).verify;
      if (!v.role) return i.reply({ embeds: [embed('Verification is not configured.')], ephemeral: true });
      if (i.member.roles.cache.has(v.role)) return i.reply({ embeds: [embed('You are already verified.')], ephemeral: true });
      const a = Math.floor(Math.random() * 9) + 1, b = Math.floor(Math.random() * 9) + 1;
      const opts = [...new Set([a + b, a + b + 1, a + b - 1, a + b + 2])].sort(() => Math.random() - 0.5);
      const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
      i.reply({ embeds: [embed(`Solve to verify: **${a} + ${b}**`)], components: [new ActionRowBuilder().addComponents(opts.map(o => new ButtonBuilder().setCustomId(`vans:${o === a + b ? 1 : 0}:${o}`).setLabel(String(o)).setStyle(ButtonStyle.Secondary)))], ephemeral: true });
    },
    async vans(i, [right]) {
      const v = config.get(i.guild.id).verify;
      if (right !== '1') return i.update({ embeds: [embed('Wrong answer. Press Verify to try again.')], components: [] });
      await i.member.roles.add(v.role).catch(() => {});
      const cfg = config.get(i.guild.id);
      if (cfg.autoroles.length) i.member.roles.add(cfg.autoroles).catch(() => {});
      i.update({ embeds: [embed('You are verified. Welcome.')], components: [] });
    },
    async poll(i, [idx]) {
      const p = kv.get('poll', i.message.id);
      if (!p) return i.reply({ embeds: [embed('Poll not found.')], ephemeral: true });
      for (const k of Object.keys(p.votes)) p.votes[k] = p.votes[k].filter(u => u !== i.user.id);
      p.votes[idx] = [...(p.votes[idx] || []), i.user.id];
      kv.set('poll', i.message.id, p);
      const total = Object.values(p.votes).reduce((a, v) => a + v.length, 0);
      const lines = p.options.map((o, n) => { const c = (p.votes[n] || []).length; const pct = total ? Math.round((c / total) * 100) : 0; return `**${o}**\n\`${'█'.repeat(Math.round(pct / 5)).padEnd(20, '░')}\` ${pct}% · ${c}`; });
      i.update({ embeds: [embed(lines.join('\n\n'), { title: p.question, footer: `${total} votes` })] });
    },
  },
};
