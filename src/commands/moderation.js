const { ChannelType, PermissionFlagsBits: P, OverwriteType } = require('discord.js');
const { cases, config, kv } = require('../lib/db');
const { modCase, sendLog } = require('../lib/modlog');
const { embed, parseDuration, fmtDuration, canModerate, ts, chunk, E } = require('../lib/util');

const reasonOf = ctx => ctx.rest() || 'Aucune raison';
function takeDuration(ctx) {
  const d = parseDuration(ctx.args[0]);
  if (d) ctx.args.shift();
  return d;
}
async function check(ctx, target) {
  const err = canModerate(ctx.member, target);
  if (err) { await ctx.fail(err); return false; }
  return true;
}
async function bulkFilter(ctx, filter, label) {
  const amount = Math.min(parseInt(ctx.args.find(a => /^\d+$/.test(a))) || 50, 500);
  await ctx.message.delete().catch(() => {});
  let deleted = 0, before;
  while (deleted < amount) {
    const batch = await ctx.channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch?.size) break;
    before = batch.last().id;
    const pick = [...batch.values()].filter(m => Date.now() - m.createdTimestamp < 13.9 * 864e5 && filter(m)).slice(0, amount - deleted);
    if (!pick.length && batch.size < 100) break;
    if (pick.length) deleted += (await ctx.channel.bulkDelete(pick, true).catch(() => ({ size: 0 }))).size;
    if (batch.size < 100) break;
  }
  const m = await ctx.channel.send({ embeds: [embed(`${E.ok} **${deleted}** ${label} supprimé(s).`)] });
  setTimeout(() => m.delete().catch(() => {}), 4000);
}

async function setLock(channel, role, lock) {
  await channel.permissionOverwrites.edit(role, { SendMessages: lock ? false : null, SendMessagesInThreads: lock ? false : null, AddReactions: lock ? false : null, Connect: channel.isVoiceBased() && lock ? false : null });
}

async function ensureRole(guild, key, name, deny) {
  const cfg = config.get(guild.id);
  let role = cfg[key] && guild.roles.cache.get(cfg[key]);
  if (role) return role;
  role = await guild.roles.create({ name, color: 0x2c2c2e, permissions: [], reason: 'Configuration MONTPELLIER GUARD' });
  config.update(guild.id, c => (c[key] = role.id));
  for (const ch of guild.channels.cache.values()) {
    if (ch.permissionOverwrites) await ch.permissionOverwrites.edit(role, deny, { type: OverwriteType.Role }).catch(() => {});
  }
  return role;
}

module.exports = [
  {
    name: 'ban', aliases: ['b', 'banish'], usage: '<membre|réponse> [durée] [raison]', perms: ['BanMembers'], botPerms: ['BanMembers'],
    description: 'Bannir un membre. Réponds à un message pour viser son auteur. Ajoute une durée pour un ban temporaire.',
    async run(ctx) {
      const user = await ctx.targetUser();
      if (!user) return ctx.usage();
      const member = await ctx.guild.members.fetch(user.id).catch(() => null);
      if (member && !(await check(ctx, member))) return;
      const dur = takeDuration(ctx);
      const reason = reasonOf(ctx);
      const type = dur ? 'tempban' : 'ban';
      const num = await modCase(ctx.guild, { user, mod: ctx.author, type, reason, duration: dur });
      await ctx.guild.members.ban(user.id, { reason: `${ctx.author.tag} : ${reason}`, deleteMessageSeconds: 86400 });
      ctx.ok(`**${user.tag}** a été banni${dur ? ` pour **${fmtDuration(dur)}**` : ''}. Sanction #${num}`);
    },
  },
  {
    name: 'tempban', aliases: ['tb'], usage: '<membre|réponse> <durée> [raison]', perms: ['BanMembers'], botPerms: ['BanMembers'],
    description: 'Bannir un membre pour une durée donnée.',
    async run(ctx) {
      const user = await ctx.targetUser();
      const dur = takeDuration(ctx);
      if (!user || !dur) return ctx.usage();
      const member = await ctx.guild.members.fetch(user.id).catch(() => null);
      if (member && !(await check(ctx, member))) return;
      const reason = reasonOf(ctx);
      const num = await modCase(ctx.guild, { user, mod: ctx.author, type: 'tempban', reason, duration: dur });
      await ctx.guild.members.ban(user.id, { reason: `${ctx.author.tag} : ${reason}` });
      ctx.ok(`**${user.tag}** a été banni pour **${fmtDuration(dur)}**. Sanction #${num}`);
    },
  },
  {
    name: 'hackban', aliases: ['forceban', 'idban'], usage: '<id> [raison]', perms: ['BanMembers'], botPerms: ['BanMembers'],
    description: 'Bannir quelqu\'un par ID, même s\'il n\'est pas sur le serveur.',
    async run(ctx) {
      const id = ctx.args.shift()?.replace(/\D/g, '');
      if (!id) return ctx.usage();
      const user = await ctx.client.users.fetch(id).catch(() => null);
      if (!user) return ctx.fail('Utilisateur introuvable.');
      const reason = reasonOf(ctx);
      await ctx.guild.members.ban(id, { reason: `${ctx.author.tag} : ${reason}` });
      const num = await modCase(ctx.guild, { user, mod: ctx.author, type: 'ban', reason, dm: false });
      ctx.ok(`**${user.tag}** a été banni. Sanction #${num}`);
    },
  },
  {
    name: 'massban', aliases: ['mban'], usage: '<id> <id> ... [| raison]', perms: ['Administrator'], botPerms: ['BanMembers'],
    description: 'Bannir jusqu\'à 200 utilisateurs par ID d\'un coup.',
    async run(ctx) {
      const [ids, reason = 'Ban de masse'] = ctx.rest().split('|').map(s => s.trim());
      const list = [...new Set((ids.match(/\d{17,20}/g) || []))].slice(0, 200);
      if (!list.length) return ctx.usage();
      const res = await ctx.guild.members.bulkBan(list, { reason: `${ctx.author.tag} : ${reason}` }).catch(e => ({ error: e }));
      if (res.error) return ctx.fail(res.error.message);
      ctx.ok(`**${res.bannedUsers.length}** utilisateurs bannis. Échecs : **${res.failedUsers.length}**.`);
    },
  },
  {
    name: 'softban', aliases: ['sb'], usage: '<membre|réponse> [raison]', perms: ['BanMembers'], botPerms: ['BanMembers'],
    description: 'Ban puis déban pour effacer ses messages des 7 derniers jours.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || !(await check(ctx, m))) return m ? null : ctx.usage();
      const reason = reasonOf(ctx);
      const num = await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'softban', reason });
      await m.ban({ reason, deleteMessageSeconds: 604800 });
      await ctx.guild.members.unban(m.id, 'Softban');
      ctx.ok(`**${m.user.tag}** a été softban. Sanction #${num}`);
    },
  },
  {
    name: 'unban', aliases: ['ub', 'pardon'], usage: '<id> [raison]', perms: ['BanMembers'], botPerms: ['BanMembers'],
    description: 'Débannir quelqu\'un par ID.',
    async run(ctx) {
      const id = ctx.args.shift()?.replace(/\D/g, '');
      if (!id) return ctx.usage();
      const ban = await ctx.guild.bans.fetch(id).catch(() => null);
      if (!ban) return ctx.fail('Cette personne n\'est pas bannie.');
      const reason = reasonOf(ctx);
      await ctx.guild.members.unban(id, `${ctx.author.tag} : ${reason}`);
      for (const c of cases.user(ctx.guild.id, id, 'tempban')) cases.deactivate(ctx.guild.id, c.num);
      const num = await modCase(ctx.guild, { user: ban.user, mod: ctx.author, type: 'unban', reason });
      ctx.ok(`**${ban.user.tag}** a été débanni. Sanction #${num}`);
    },
  },
  {
    name: 'unbanall', usage: '', perms: ['Administrator'], botPerms: ['BanMembers'], owner: true,
    description: 'Débannir tout le monde.',
    async run(ctx) {
      const bans = await ctx.guild.bans.fetch();
      let n = 0;
      for (const b of bans.values()) { await ctx.guild.members.unban(b.user.id, 'Déban général').then(() => n++).catch(() => {}); }
      ctx.ok(`**${n}** utilisateurs débannis.`);
    },
  },
  {
    name: 'banlist', aliases: ['bans'], perms: ['BanMembers'], description: 'Liste des bannis.',
    async run(ctx) {
      const bans = [...(await ctx.guild.bans.fetch()).values()];
      if (!bans.length) return ctx.embed('Aucun banni.');
      ctx.embed(bans.slice(0, 30).map(b => `\`${b.user.id}\` ${b.user.tag} ${E.dot} ${b.reason?.slice(0, 50) || 'Aucune raison'}`).join('\n'), { title: `Bans · ${bans.length}` });
    },
  },
  {
    name: 'kick', aliases: ['k', 'boot'], usage: '<membre|réponse> [raison]', perms: ['KickMembers'], botPerms: ['KickMembers'],
    description: 'Expulser un membre.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      if (!(await check(ctx, m))) return;
      const reason = reasonOf(ctx);
      const num = await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'kick', reason });
      await m.kick(`${ctx.author.tag} : ${reason}`);
      ctx.ok(`**${m.user.tag}** a été expulsé. Sanction #${num}`);
    },
  },
  {
    name: 'mute', aliases: ['timeout', 'to', 'm', 'shh'], usage: '<membre|réponse> [durée] [raison]', perms: ['ModerateMembers'], botPerms: ['ModerateMembers'],
    description: 'Rendre muet un membre (timeout). 10 minutes par défaut, 28 jours max.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      if (!(await check(ctx, m))) return;
      const dur = Math.min(takeDuration(ctx) || 600000, 28 * 864e5);
      const reason = reasonOf(ctx);
      await m.timeout(dur, `${ctx.author.tag} : ${reason}`);
      const num = await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'timeout', reason, duration: dur });
      ctx.ok(`**${m.user.tag}** est réduit au silence pour **${fmtDuration(dur)}**. Sanction #${num}`);
    },
  },
  {
    name: 'unmute', aliases: ['untimeout', 'um'], usage: '<membre|réponse> [raison]', perms: ['ModerateMembers'], botPerms: ['ModerateMembers'],
    description: 'Retirer un timeout.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      if (!m.isCommunicationDisabled()) return ctx.fail('Ce membre n\'est pas en timeout.');
      await m.timeout(null, reasonOf(ctx));
      await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'untimeout', reason: reasonOf(ctx) });
      ctx.ok(`**${m.user.tag}** peut de nouveau parler.`);
    },
  },
  {
    name: 'muted', aliases: ['timeouts'], perms: ['ModerateMembers'], description: 'Liste des membres en timeout.',
    async run(ctx) {
      const list = (await ctx.guild.members.fetch()).filter(m => m.isCommunicationDisabled());
      if (!list.size) return ctx.embed('Personne n\'est en timeout.');
      ctx.embed(list.map(m => `<@${m.id}> ${E.dot} fin ${ts(m.communicationDisabledUntilTimestamp)}`).slice(0, 30).join('\n'), { title: `En timeout · ${list.size}` });
    },
  },
  {
    name: 'warn', aliases: ['w', 'strike'], usage: '<membre|réponse> <raison>', perms: ['ModerateMembers'],
    description: 'Avertir un membre. Les paliers d\'avertissements déclenchent des sanctions automatiques.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      if (!(await check(ctx, m))) return;
      const reason = reasonOf(ctx);
      const num = await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'warn', reason });
      const count = cases.user(ctx.guild.id, m.id, 'warn').length;
      ctx.ok(`**${m.user.tag}** a reçu un avertissement. Il en est à **${count}** avertissement${count > 1 ? 's' : ''}. Sanction #${num}`);
      const punish = kv.get(`warnpunish:${ctx.guild.id}`, String(count));
      if (punish) {
        const dur = punish.duration || null;
        if (punish.action === 'timeout') await m.timeout(dur || 3600000, `${count} avertissements atteints`).catch(() => {});
        if (punish.action === 'kick') await m.kick(`${count} avertissements atteints`).catch(() => {});
        if (punish.action === 'ban') await m.ban({ reason: `${count} avertissements atteints` }).catch(() => {});
        await modCase(ctx.guild, { user: m.user, mod: ctx.client.user, type: punish.action === 'timeout' ? 'timeout' : punish.action, reason: `Automatique : ${count} avertissements`, duration: dur });
        ctx.embed(`${E.arrow} Sanction automatique **${punish.action}** appliquée (${count} avertissements atteints).`);
      }
    },
  },
  {
    name: 'warnpunish', aliases: ['warnaction'], usage: '<nombre> <timeout|kick|ban|off> [durée]', perms: ['Administrator'],
    description: 'Définir une sanction automatique quand un membre atteint un certain nombre d\'avertissements.',
    async run(ctx) {
      const [count, action, d] = ctx.args;
      if (!count) {
        const all = kv.all(`warnpunish:${ctx.guild.id}`);
        return ctx.embed(all.length ? all.map(x => `**${x.key}** avertissements ${E.arrow} ${x.value.action}${x.value.duration ? ` (${fmtDuration(x.value.duration)})` : ''}`).join('\n') : 'Aucune sanction automatique définie.', { title: 'Sanctions automatiques' });
      }
      if (!/^\d+$/.test(count) || !['timeout', 'kick', 'ban', 'off'].includes(action)) return ctx.usage();
      if (action === 'off') { kv.del(`warnpunish:${ctx.guild.id}`, count); return ctx.ok(`Sanction à ${count} avertissements supprimée.`); }
      kv.set(`warnpunish:${ctx.guild.id}`, count, { action, duration: parseDuration(d) });
      ctx.ok(`À **${count}** avertissements : **${action}**${d ? ` pour ${d}` : ''}.`);
    },
  },
  {
    name: 'warnings', aliases: ['warns', 'infractions'], usage: '[membre|réponse]', perms: ['ModerateMembers'],
    description: 'Voir les avertissements actifs d\'un membre.',
    async run(ctx) {
      const u = await ctx.targetUser({ self: true });
      const list = cases.user(ctx.guild.id, u.id, 'warn');
      if (!list.length) return ctx.embed(`**${u.tag}** n'a aucun avertissement.`);
      ctx.embed(list.slice(0, 20).map(c => `\`#${c.num}\` ${c.reason} ${E.dot} <@${c.mod_id}> ${E.dot} ${ts(c.created)}`).join('\n'), { title: `Avertissements · ${u.tag} · ${list.length}` });
    },
  },
  {
    name: 'delwarn', aliases: ['unwarn', 'rmwarn'], usage: '<numéro de sanction>', perms: ['ModerateMembers'],
    description: 'Retirer un avertissement via son numéro.',
    async run(ctx) {
      const n = parseInt(ctx.args[0]);
      const c = n && cases.get(ctx.guild.id, n);
      if (!c || c.type !== 'warn') return ctx.fail('Avertissement introuvable.');
      cases.deactivate(ctx.guild.id, n);
      ctx.ok(`Avertissement #${n} retiré.`);
    },
  },
  {
    name: 'clearwarns', aliases: ['clearwarnings', 'resetwarns'], usage: '<membre|réponse>', perms: ['Administrator'],
    description: 'Retirer tous les avertissements d\'un membre.',
    async run(ctx) {
      const u = await ctx.targetUser();
      if (!u) return ctx.usage();
      ctx.ok(`**${cases.clear(ctx.guild.id, u.id, 'warn')}** avertissements retirés à **${u.tag}**.`);
    },
  },
  {
    name: 'case', usage: '<numéro>', perms: ['ModerateMembers'], description: 'Voir une sanction.',
    async run(ctx) {
      const c = cases.get(ctx.guild.id, parseInt(ctx.args[0]));
      if (!c) return ctx.fail('Sanction introuvable.');
      ctx.embed(null, { title: `Sanction #${c.num} · ${c.type.toUpperCase()}`, fields: [['Membre', `<@${c.user_id}> \`${c.user_id}\``], ['Modérateur', `<@${c.mod_id}>`], ['Date', ts(c.created, 'f')], ['Raison', c.reason, false], ...(c.expires ? [['Expire', ts(c.expires)]] : []), ['Active', c.active ? 'Oui' : 'Non']] });
    },
  },
  {
    name: 'modlogs', aliases: ['history', 'cases', 'mlogs'], usage: '[membre|réponse]', perms: ['ModerateMembers'],
    description: 'Voir tout l\'historique de modération d\'un membre.',
    async run(ctx) {
      const u = await ctx.targetUser();
      const list = u ? cases.user(ctx.guild.id, u.id) : cases.recent(ctx.guild.id, 20);
      if (!list.length) return ctx.embed('Aucune sanction trouvée.');
      ctx.embed(list.slice(0, 25).map(c => `\`#${c.num}\` **${c.type}** ${u ? '' : `<@${c.user_id}> `}${E.dot} ${c.reason.slice(0, 60)} ${E.dot} ${ts(c.created)}`).join('\n'), { title: u ? `Historique · ${u.tag} · ${list.length}` : 'Sanctions récentes' });
    },
  },
  {
    name: 'reason', usage: '<sanction> <nouvelle raison>', perms: ['ModerateMembers'], description: 'Modifier la raison d\'une sanction.',
    async run(ctx) {
      const n = parseInt(ctx.args.shift());
      const r = ctx.rest();
      if (!n || !r) return ctx.usage();
      if (!cases.setReason(ctx.guild.id, n, r)) return ctx.fail('Sanction introuvable.');
      ctx.ok(`Sanction #${n} mise à jour.`);
    },
  },
  {
    name: 'modstats', aliases: ['ms'], usage: '[modérateur]', perms: ['ModerateMembers'], description: 'Actions effectuées par un modérateur.',
    async run(ctx) {
      const u = await ctx.targetUser({ self: true });
      const rows = cases.byMod(ctx.guild.id, u.id);
      const total = rows.reduce((a, r) => a + r.c, 0);
      ctx.embed(rows.length ? rows.map(r => `**${r.type}** ${E.dot} ${r.c}`).join('\n') : 'Aucune action.', { title: `Stats modo · ${u.tag} · ${total}` });
    },
  },
  {
    name: 'note', usage: '<membre|réponse> <texte>', perms: ['ModerateMembers'], description: 'Ajouter une note staff privée sur un membre.',
    async run(ctx) {
      const u = await ctx.targetUser();
      const t = ctx.rest();
      if (!u || !t) return ctx.usage();
      const num = cases.add(ctx.guild.id, u.id, ctx.author.id, 'note', t);
      ctx.ok(`Note ajoutée sur **${u.tag}**. Sanction #${num}`);
    },
  },
  {
    name: 'notes', usage: '<membre|réponse>', perms: ['ModerateMembers'], description: 'Voir les notes staff d\'un membre.',
    async run(ctx) {
      const u = await ctx.targetUser();
      if (!u) return ctx.usage();
      const list = cases.user(ctx.guild.id, u.id, 'note');
      ctx.embed(list.length ? list.map(c => `\`#${c.num}\` ${c.reason} ${E.dot} <@${c.mod_id}>`).join('\n') : 'Aucune note.', { title: `Notes · ${u.tag}` });
    },
  },
  {
    name: 'purge', aliases: ['clear', 'prune', 'c'], usage: '<nombre> [membre|bots|humans|links|images|embeds|contains <texte>]', perms: ['ManageMessages'], botPerms: ['ManageMessages'],
    description: 'Supprimer des messages en masse avec filtres optionnels. Réponds à un message pour purger cette personne.',
    async run(ctx) {
      const amount = parseInt(ctx.args[0]);
      if (!amount) return ctx.usage();
      const type = ctx.args[1]?.toLowerCase();
      let filter = () => true, label = 'messages';
      const target = ctx.replied?.author || (ctx.args[1] && (await ctx.findMember(ctx.args[1]))?.user);
      if (target && !['bots', 'humans', 'links', 'images', 'embeds', 'contains', 'files', 'mentions', 'invites'].includes(type)) { filter = m => m.author.id === target.id; label = `messages de ${target.tag}`; }
      else if (type === 'bots') { filter = m => m.author.bot; label = 'messages de bots'; }
      else if (type === 'humans') { filter = m => !m.author.bot; label = 'messages d\'humains'; }
      else if (type === 'links') { filter = m => /https?:\/\//i.test(m.content); label = 'messages avec liens'; }
      else if (type === 'invites') { filter = m => /discord(?:\.gg|(?:app)?\.com\/invite)\//i.test(m.content); label = 'invitations'; }
      else if (type === 'images' || type === 'files') { filter = m => m.attachments.size > 0; label = 'messages avec fichiers'; }
      else if (type === 'embeds') { filter = m => m.embeds.length > 0; label = 'messages avec embeds'; }
      else if (type === 'mentions') { filter = m => m.mentions.users.size > 0; label = 'messages avec mentions'; }
      else if (type === 'contains') { const q = ctx.rest(2).toLowerCase(); if (!q) return ctx.usage(); filter = m => m.content.toLowerCase().includes(q); label = `messages contenant "${q}"`; }
      ctx.args = [String(amount)];
      await bulkFilter(ctx, m => m.id !== ctx.message.id && filter(m), label);
    },
  },
  {
    name: 'botclear', aliases: ['bc', 'cleanbots'], usage: '[nombre]', perms: ['ManageMessages'], botPerms: ['ManageMessages'],
    description: 'Supprimer les messages des bots et les appels de commandes.',
    async run(ctx) { await bulkFilter(ctx, m => m.author.bot || m.content.startsWith(ctx.prefix), 'messages de bots'); },
  },
  {
    name: 'nuke', aliases: ['clonechannel'], perms: ['ManageChannels'], botPerms: ['ManageChannels'],
    description: 'Cloner le salon et supprimer l\'ancien pour effacer tous les messages.',
    async run(ctx) {
      const ch = ctx.channel;
      const clone = await ch.clone({ reason: `Nuke par ${ctx.author.tag}` });
      await clone.setPosition(ch.position);
      await ch.delete();
      clone.send({ embeds: [embed(`Salon nuké par <@${ctx.author.id}>.`)] });
    },
  },
  {
    name: 'lock', aliases: ['lockchannel'], usage: '[#salon] [raison]', perms: ['ManageChannels'], botPerms: ['ManageChannels'],
    description: 'Empêcher @everyone d\'écrire.',
    async run(ctx) {
      const ch = ctx.findChannel(ctx.args[0]) || ctx.channel;
      if (ch !== ctx.channel) ctx.args.shift();
      await setLock(ch, ctx.guild.roles.everyone, true);
      ctx.ok(`${ch} est verrouillé.`);
      if (ch !== ctx.channel) ch.send({ embeds: [embed(`Ce salon est verrouillé. ${ctx.rest() ? `Raison : ${ctx.rest()}` : ''}`)] }).catch(() => {});
    },
  },
  {
    name: 'unlock', aliases: ['unlockchannel'], usage: '[#salon]', perms: ['ManageChannels'], botPerms: ['ManageChannels'],
    description: 'Permettre de nouveau à @everyone d\'écrire.',
    async run(ctx) {
      const ch = ctx.findChannel(ctx.args[0]) || ctx.channel;
      await setLock(ch, ctx.guild.roles.everyone, false);
      ctx.ok(`${ch} est déverrouillé.`);
    },
  },
  {
    name: 'lockdown', aliases: ['lockall'], usage: '[raison]', perms: ['Administrator'], botPerms: ['ManageChannels'],
    description: 'Verrouiller tous les salons textuels du serveur.',
    async run(ctx) {
      const list = ctx.guild.channels.cache.filter(c => [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum].includes(c.type) && c.permissionsFor(ctx.guild.roles.everyone).has(P.SendMessages));
      kv.set('lockdown', ctx.guild.id, list.map(c => c.id));
      for (const c of list.values()) await setLock(c, ctx.guild.roles.everyone, true).catch(() => {});
      ctx.ok(`Serveur en lockdown. **${list.size}** salons verrouillés.`);
    },
  },
  {
    name: 'unlockdown', aliases: ['unlockall'], perms: ['Administrator'], botPerms: ['ManageChannels'],
    description: 'Déverrouiller tous les salons verrouillés par le lockdown.',
    async run(ctx) {
      const ids = kv.get('lockdown', ctx.guild.id, []);
      for (const id of ids) { const c = ctx.guild.channels.cache.get(id); if (c) await setLock(c, ctx.guild.roles.everyone, false).catch(() => {}); }
      kv.del('lockdown', ctx.guild.id);
      ctx.ok(`Lockdown levé. **${ids.length}** salons déverrouillés.`);
    },
  },
  {
    name: 'hide', usage: '[#salon]', perms: ['ManageChannels'], botPerms: ['ManageChannels'], description: 'Cacher un salon à @everyone.',
    async run(ctx) {
      const ch = ctx.findChannel(ctx.args[0]) || ctx.channel;
      await ch.permissionOverwrites.edit(ctx.guild.roles.everyone, { ViewChannel: false });
      ctx.ok(`${ch} est caché.`);
    },
  },
  {
    name: 'unhide', aliases: ['show'], usage: '[#salon]', perms: ['ManageChannels'], botPerms: ['ManageChannels'], description: 'Rendre visible un salon caché.',
    async run(ctx) {
      const ch = ctx.findChannel(ctx.args[0]) || ctx.channel;
      await ch.permissionOverwrites.edit(ctx.guild.roles.everyone, { ViewChannel: null });
      ctx.ok(`${ch} est visible.`);
    },
  },
  {
    name: 'slowmode', aliases: ['sm', 'slow'], usage: '<durée|off> [#salon]', perms: ['ManageChannels'], botPerms: ['ManageChannels'],
    description: 'Régler le mode lent du salon (6h max).',
    async run(ctx) {
      const v = ctx.args[0];
      if (!v) return ctx.usage();
      const ch = ctx.findChannel(ctx.args[1]) || ctx.channel;
      const sec = ['off', '0', 'none', 'non'].includes(v) ? 0 : Math.floor((parseDuration(v) || parseInt(v) * 1000) / 1000);
      if (isNaN(sec) || sec < 0 || sec > 21600) return ctx.fail('Mets une valeur entre 0 et 6h.');
      await ch.setRateLimitPerUser(sec);
      ctx.ok(sec ? `Mode lent dans ${ch} réglé sur **${fmtDuration(sec * 1000)}**.` : `Mode lent désactivé dans ${ch}.`);
    },
  },
  {
    name: 'nick', aliases: ['setnick', 'nickname'], usage: '<membre|réponse> <pseudo|reset>', perms: ['ManageNicknames'], botPerms: ['ManageNicknames'],
    description: 'Changer ou réinitialiser le pseudo d\'un membre.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      if (m.id !== ctx.author.id && !(await check(ctx, m))) return;
      const n = ctx.rest();
      await m.setNickname(!n || n === 'reset' ? null : n.slice(0, 32));
      ctx.ok(`Pseudo de **${m.user.tag}** ${!n || n === 'reset' ? 'réinitialisé' : `changé en **${n.slice(0, 32)}**`}.`);
    },
  },
  {
    name: 'dehoist', aliases: ['dh'], perms: ['ManageNicknames'], botPerms: ['ManageNicknames'],
    description: 'Retirer les symboles en début de pseudo utilisés pour passer en haut de la liste.',
    async run(ctx) {
      const all = await ctx.guild.members.fetch();
      let n = 0;
      for (const m of all.values()) {
        if (/^[^a-z0-9]/i.test(m.displayName) && m.manageable) { await m.setNickname(m.displayName.replace(/^[^a-z0-9]+/i, '') || 'dehoisted').then(() => n++).catch(() => {}); }
      }
      ctx.ok(`**${n}** membres dehoistés.`);
    },
  },
  {
    name: 'role', aliases: ['r', 'giverole'], usage: '<membre|réponse> <rôle>', perms: ['ManageRoles'], botPerms: ['ManageRoles'],
    description: 'Ajouter ou retirer un rôle à un membre.',
    async run(ctx) {
      const m = await ctx.target();
      const role = ctx.findRole(ctx.rest());
      if (!m || !role) return ctx.usage();
      if (role.position >= ctx.guild.members.me.roles.highest.position) return ctx.fail('Ce rôle est au-dessus du mien.');
      if (ctx.author.id !== ctx.guild.ownerId && role.position >= ctx.member.roles.highest.position) return ctx.fail('Ce rôle est au-dessus du tien.');
      const has = m.roles.cache.has(role.id);
      await (has ? m.roles.remove(role) : m.roles.add(role));
      ctx.ok(`**${role.name}** ${has ? 'retiré à' : 'ajouté à'} **${m.user.tag}**.`);
    },
  },
  {
    name: 'roleall', aliases: ['massrole'], usage: '<rôle> [humans|bots]', perms: ['Administrator'], botPerms: ['ManageRoles'],
    description: 'Donner un rôle à tous les membres.',
    async run(ctx) {
      const filter = ['humans', 'bots'].includes(ctx.args.at(-1)) ? ctx.args.pop() : null;
      const role = ctx.findRole(ctx.rest());
      if (!role) return ctx.usage();
      const all = (await ctx.guild.members.fetch()).filter(m => !m.roles.cache.has(role.id) && (!filter || (filter === 'bots') === m.user.bot));
      const msg = await ctx.embed(`Ajout de **${role.name}** à **${all.size}** membres...`);
      let n = 0;
      for (const m of all.values()) await m.roles.add(role).then(() => n++).catch(() => {});
      msg?.edit({ embeds: [embed(`${E.ok} **${role.name}** ajouté à **${n}** membres.`)] });
    },
  },
  {
    name: 'removeroleall', aliases: ['rroleall'], usage: '<rôle>', perms: ['Administrator'], botPerms: ['ManageRoles'],
    description: 'Retirer un rôle à tous les membres.',
    async run(ctx) {
      const role = ctx.findRole(ctx.rest());
      if (!role) return ctx.usage();
      let n = 0;
      await ctx.guild.members.fetch();
      for (const m of role.members.values()) await m.roles.remove(role).then(() => n++).catch(() => {});
      ctx.ok(`**${role.name}** retiré à **${n}** membres.`);
    },
  },
  {
    name: 'temprole', usage: '<membre|réponse> <durée> <rôle>', perms: ['ManageRoles'], botPerms: ['ManageRoles'],
    description: 'Donner un rôle retiré automatiquement après une durée.',
    async run(ctx) {
      const m = await ctx.target();
      const d = takeDuration(ctx);
      const role = ctx.findRole(ctx.rest());
      if (!m || !d || !role) return ctx.usage();
      if (role.position >= ctx.guild.members.me.roles.highest.position) return ctx.fail('Ce rôle est au-dessus du mien.');
      await m.roles.add(role);
      kv.set('temprole', `${ctx.guild.id}:${m.id}:${role.id}`, { guild: ctx.guild.id, user: m.id, role: role.id, at: Date.now() + d });
      ctx.ok(`**${role.name}** donné à **${m.user.tag}** pour **${fmtDuration(d)}**.`);
    },
  },
  {
    name: 'jail', usage: '<membre|réponse> [durée] [raison]', perms: ['ModerateMembers'], botPerms: ['ManageRoles', 'ManageChannels'],
    description: 'Retirer les rôles d\'un membre et l\'enfermer avec un rôle prison.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      if (!(await check(ctx, m))) return;
      const dur = takeDuration(ctx);
      const role = await ensureRole(ctx.guild, 'jailRole', 'Prison', { ViewChannel: false, SendMessages: false });
      const saved = m.roles.cache.filter(r => r.id !== ctx.guild.id && !r.managed && r.editable).map(r => r.id);
      kv.set('jail', `${ctx.guild.id}:${m.id}`, saved);
      await m.roles.set([role, ...m.roles.cache.filter(r => r.managed).values()]).catch(() => m.roles.add(role));
      const reason = reasonOf(ctx);
      const num = await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'jail', reason, duration: dur });
      ctx.ok(`**${m.user.tag}** est en prison${dur ? ` pour **${fmtDuration(dur)}**` : ''}. Sanction #${num}`);
    },
  },
  {
    name: 'unjail', usage: '<membre|réponse>', perms: ['ModerateMembers'], botPerms: ['ManageRoles'],
    description: 'Libérer un membre de prison et lui rendre ses rôles.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) return ctx.usage();
      const saved = kv.get('jail', `${ctx.guild.id}:${m.id}`, []);
      const jr = ctx.cfg.jailRole;
      if (jr) await m.roles.remove(jr).catch(() => {});
      for (const id of saved) await m.roles.add(id).catch(() => {});
      kv.del('jail', `${ctx.guild.id}:${m.id}`);
      for (const c of cases.user(ctx.guild.id, m.id, 'jail')) cases.deactivate(ctx.guild.id, c.num);
      await modCase(ctx.guild, { user: m.user, mod: ctx.author, type: 'unjail', reason: reasonOf(ctx) });
      ctx.ok(`**${m.user.tag}** est sorti de prison.`);
    },
  },
  {
    name: 'vckick', aliases: ['voicekick', 'vkick', 'disconnect', 'dc'], usage: '<membre|réponse>', perms: ['MoveMembers'], botPerms: ['MoveMembers'],
    description: 'Déconnecter un membre du vocal.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m?.voice.channel) return ctx.fail('Ce membre n\'est pas en vocal.');
      await m.voice.disconnect();
      ctx.ok(`**${m.user.tag}** déconnecté.`);
    },
  },
  {
    name: 'vcmute', aliases: ['voicemute', 'vmute'], usage: '<membre|réponse>', perms: ['MuteMembers'], botPerms: ['MuteMembers'],
    description: 'Activer/désactiver le mute serveur en vocal.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m?.voice.channel) return ctx.fail('Ce membre n\'est pas en vocal.');
      await m.voice.setMute(!m.voice.serverMute);
      ctx.ok(`**${m.user.tag}** est ${m.voice.serverMute ? 'démute' : 'mute'} en vocal.`);
    },
  },
  {
    name: 'vcdeafen', aliases: ['deafen', 'deaf'], usage: '<membre|réponse>', perms: ['DeafenMembers'], botPerms: ['DeafenMembers'],
    description: 'Activer/désactiver la sourdine serveur en vocal.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m?.voice.channel) return ctx.fail('Ce membre n\'est pas en vocal.');
      await m.voice.setDeaf(!m.voice.serverDeaf);
      ctx.ok(`**${m.user.tag}** ${m.voice.serverDeaf ? 'n\'est plus en sourdine' : 'est en sourdine'}.`);
    },
  },
  {
    name: 'move', aliases: ['vcmove'], usage: '<membre|réponse> <salon vocal>', perms: ['MoveMembers'], botPerms: ['MoveMembers'],
    description: 'Déplacer un membre dans un autre salon vocal.',
    async run(ctx) {
      const m = await ctx.target();
      const ch = ctx.findChannel(ctx.rest());
      if (!m?.voice.channel || !ch?.isVoiceBased()) return ctx.usage();
      await m.voice.setChannel(ch);
      ctx.ok(`**${m.user.tag}** déplacé dans ${ch}.`);
    },
  },
  {
    name: 'moveall', aliases: ['massmove'], usage: '<salon vocal>', perms: ['MoveMembers'], botPerms: ['MoveMembers'],
    description: 'Déplacer tout le monde de ton salon vocal vers un autre.',
    async run(ctx) {
      const from = ctx.member.voice.channel;
      const to = ctx.findChannel(ctx.rest());
      if (!from || !to?.isVoiceBased()) return ctx.usage();
      for (const m of from.members.values()) await m.voice.setChannel(to).catch(() => {});
      ctx.ok(`Tout le monde a été déplacé dans ${to}.`);
    },
  },
  {
    name: 'setmodrole', aliases: ['modrole'], usage: '<rôle>', perms: ['Administrator'],
    description: 'Ajouter/retirer un rôle modérateur (accès à ban, kick, mute, warn, purge).',
    async run(ctx) {
      const role = ctx.findRole(ctx.rest());
      if (!role) return ctx.embed(ctx.cfg.modRoles.map(r => `<@&${r}>`).join(' ') || 'Aucun rôle modo.', { title: 'Rôles modo' });
      const c = config.update(ctx.guild.id, c => { const i = c.modRoles.indexOf(role.id); i >= 0 ? c.modRoles.splice(i, 1) : c.modRoles.push(role.id); });
      ctx.ok(`${role} ${c.modRoles.includes(role.id) ? 'est maintenant' : 'n\'est plus'} un rôle modo.`);
    },
  },
  {
    name: 'setadminrole', aliases: ['adminrole'], usage: '<rôle>', perms: ['Administrator'], owner: true,
    description: 'Ajouter/retirer un rôle admin du bot (accès complet aux commandes).',
    async run(ctx) {
      const role = ctx.findRole(ctx.rest());
      if (!role) return ctx.embed(ctx.cfg.adminRoles.map(r => `<@&${r}>`).join(' ') || 'Aucun rôle admin.', { title: 'Rôles admin' });
      const c = config.update(ctx.guild.id, c => { const i = c.adminRoles.indexOf(role.id); i >= 0 ? c.adminRoles.splice(i, 1) : c.adminRoles.push(role.id); });
      ctx.ok(`${role} ${c.adminRoles.includes(role.id) ? 'est maintenant' : 'n\'est plus'} un rôle admin.`);
    },
  },
  {
    name: 'stripstaff', aliases: ['strip'], usage: '<membre|réponse>', perms: ['Administrator'], botPerms: ['ManageRoles'],
    description: 'Retirer à un membre tous les rôles avec des permissions dangereuses.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || !(await check(ctx, m))) return;
      const danger = [P.Administrator, P.BanMembers, P.KickMembers, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageWebhooks, P.MentionEveryone, P.ModerateMembers];
      const roles = m.roles.cache.filter(r => r.editable && danger.some(p => r.permissions.has(p)));
      await m.roles.remove(roles);
      ctx.ok(`**${roles.size}** rôles staff retirés à **${m.user.tag}**.`);
    },
  },
  {
    name: 'massnick', usage: '<pseudo|reset>', perms: ['Administrator'], botPerms: ['ManageNicknames'],
    description: 'Changer ou réinitialiser le pseudo de tout le monde.',
    async run(ctx) {
      const n = ctx.rest();
      if (!n) return ctx.usage();
      let c = 0;
      for (const m of (await ctx.guild.members.fetch()).values()) if (m.manageable) await m.setNickname(n === 'reset' ? null : n.slice(0, 32)).then(() => c++).catch(() => {});
      ctx.ok(`**${c}** pseudos mis à jour.`);
    },
  },
  {
    name: 'topic', usage: '<texte>', perms: ['ManageChannels'], botPerms: ['ManageChannels'], description: 'Changer la description du salon.',
    async run(ctx) { await ctx.channel.setTopic(ctx.rest().slice(0, 1024)); ctx.ok('Description mise à jour.'); },
  },
  {
    name: 'renamechannel', aliases: ['rename'], usage: '<nom>', perms: ['ManageChannels'], botPerms: ['ManageChannels'], description: 'Renommer le salon.',
    async run(ctx) { const n = ctx.rest(); if (!n) return ctx.usage(); await ctx.channel.setName(n); ctx.ok('Salon renommé.'); },
  },
  {
    name: 'nsfw', perms: ['ManageChannels'], botPerms: ['ManageChannels'], description: 'Activer/désactiver le NSFW sur le salon.',
    async run(ctx) { await ctx.channel.setNSFW(!ctx.channel.nsfw); ctx.ok(`NSFW ${ctx.channel.nsfw ? 'activé' : 'désactivé'}.`); },
  },
  {
    name: 'pin', perms: ['ManageMessages'], botPerms: ['ManageMessages'], usage: '(réponse)', description: 'Épingler le message auquel tu réponds.',
    async run(ctx) { if (!ctx.replied) return ctx.fail('Réponds à un message.'); await ctx.replied.pin(); ctx.ok('Épinglé.'); },
  },
  {
    name: 'unpin', perms: ['ManageMessages'], botPerms: ['ManageMessages'], usage: '(réponse)', description: 'Désépingler le message auquel tu réponds.',
    async run(ctx) { if (!ctx.replied) return ctx.fail('Réponds à un message.'); await ctx.replied.unpin(); ctx.ok('Désépinglé.'); },
  },
  {
    name: 'delete', aliases: ['del'], perms: ['ManageMessages'], botPerms: ['ManageMessages'], usage: '(réponse)', description: 'Supprimer le message auquel tu réponds.',
    async run(ctx) { if (!ctx.replied) return ctx.fail('Réponds à un message.'); await ctx.replied.delete(); ctx.message.delete().catch(() => {}); },
  },
];

module.exports.sendLog = sendLog;
