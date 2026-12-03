const { ChannelType, version: djsVersion } = require('discord.js');
const { embed, ts, fmtDuration, fmtNum, E, pick, rand, PERM_NAMES, permName } = require('../lib/util');

const date = d => `${ts(d, 'D')} (${ts(d)})`;
const KEY_PERMS = ['Administrator', 'ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers', 'KickMembers', 'ModerateMembers', 'ManageMessages', 'MentionEveryone', 'ManageWebhooks'];
const yn = b => (b ? 'Oui' : 'Non');
const CH_TYPES = { GuildText: 'Textuel', GuildVoice: 'Vocal', GuildCategory: 'Catégorie', GuildAnnouncement: 'Annonces', GuildStageVoice: 'Conférence', GuildForum: 'Forum', GuildMedia: 'Média', PublicThread: 'Fil public', PrivateThread: 'Fil privé', AnnouncementThread: 'Fil d\'annonces' };

module.exports = [
  {
    name: 'userinfo', aliases: ['ui', 'whois', 'user'], usage: '[membre|réponse]', description: 'Infos sur un membre.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const u = await m.user.fetch();
      const roles = m.roles.cache.filter(r => r.id !== ctx.guild.id).sort((a, b) => b.position - a.position);
      await ctx.guild.members.fetch();
      const pos = [...ctx.guild.members.cache.values()].sort((a, b) => a.joinedTimestamp - b.joinedTimestamp).findIndex(x => x.id === m.id) + 1;
      ctx.send(embed(null, {
        author: { name: u.tag, iconURL: u.displayAvatarURL() }, thumb: u.displayAvatarURL({ size: 256 }), image: u.bannerURL({ size: 1024 }) || undefined,
        fields: [['ID', `\`${u.id}\``], ['Surnom', m.nickname || '—'], ['Bot', yn(u.bot)], ['Compte créé', date(u.createdTimestamp), false], ['Arrivé', date(m.joinedTimestamp), false], ['Position d\'arrivée', `#${pos}`], ['Booste', m.premiumSince ? ts(m.premiumSinceTimestamp) : 'Non'],
          ['Permissions clés', KEY_PERMS.filter(p => m.permissions.has(p)).map(permName).join(', ') || 'Aucune', false], [`Rôles · ${roles.size}`, roles.map(r => `${r}`).slice(0, 25).join(' ') || 'Aucun', false]],
      }));
    },
  },
  {
    name: 'avatar', aliases: ['av', 'pfp'], usage: '[membre|réponse]', description: 'Avatar d\'un membre.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const g = m.avatarURL({ size: 1024 }); const u = m.user.displayAvatarURL({ size: 1024 });
      ctx.send(embed(`[PNG](${m.user.displayAvatarURL({ extension: 'png', size: 1024 })}) ${E.dot} [WEBP](${m.user.displayAvatarURL({ extension: 'webp', size: 1024 })})${g ? ` ${E.dot} [Avatar du serveur](${g})` : ''}`, { title: m.user.username, image: g || u }));
    },
  },
  {
    name: 'banner', usage: '[membre|réponse]', description: 'Bannière d\'un membre.',
    async run(ctx) { const u = await (await ctx.targetUser({ self: true })).fetch(); const b = u.bannerURL({ size: 1024 }); b ? ctx.send(embed(null, { title: u.username, image: b })) : ctx.fail('Pas de bannière.'); },
  },
  {
    name: 'serverinfo', aliases: ['si', 'server', 'guildinfo'], description: 'Infos sur le serveur.',
    async run(ctx) {
      const g = ctx.guild; const owner = await g.fetchOwner();
      const ch = g.channels.cache;
      ctx.send(embed(g.description || null, {
        title: g.name, thumb: g.iconURL({ size: 256 }), image: g.bannerURL({ size: 1024 }) || undefined,
        fields: [['Propriétaire', `${owner.user.tag}`], ['ID', `\`${g.id}\``], ['Créé', date(g.createdTimestamp), false],
          ['Membres', fmtNum(g.memberCount)], ['Rôles', String(g.roles.cache.size)], ['Emojis', String(g.emojis.cache.size)],
          ['Salons', `${ch.filter(c => c.type === ChannelType.GuildText).size} textuels ${E.dot} ${ch.filter(c => c.isVoiceBased()).size} vocaux ${E.dot} ${ch.filter(c => c.type === ChannelType.GuildCategory).size} catégories`, false],
          ['Boosts', `${g.premiumSubscriptionCount} (niveau ${g.premiumTier})`], ['Vérification', String(g.verificationLevel)], ['URL perso', g.vanityURLCode || '—']],
      }));
    },
  },
  { name: 'servericon', aliases: ['icon', 'sicon'], description: 'Icône du serveur.', run: ctx => (ctx.guild.iconURL() ? ctx.send(embed(null, { title: ctx.guild.name, image: ctx.guild.iconURL({ size: 1024 }) })) : ctx.fail('Pas d\'icône.')) },
  { name: 'serverbanner', aliases: ['sbanner'], description: 'Bannière du serveur.', run: ctx => (ctx.guild.bannerURL() ? ctx.send(embed(null, { image: ctx.guild.bannerURL({ size: 1024 }) })) : ctx.fail('Pas de bannière.')) },
  {
    name: 'membercount', aliases: ['mc2', 'members'], description: 'Nombre de membres.',
    async run(ctx) { await ctx.guild.members.fetch(); const all = ctx.guild.members.cache; ctx.embed(`**${fmtNum(all.size)}** membres ${E.dot} **${fmtNum(all.filter(m => !m.user.bot).size)}** humains ${E.dot} **${all.filter(m => m.user.bot).size}** bots`); },
  },
  {
    name: 'roleinfo', aliases: ['ri'], usage: '<rôle>', description: 'Infos sur un rôle.',
    async run(ctx) {
      const r = ctx.findRole(ctx.rest()); if (!r) return ctx.usage();
      await ctx.guild.members.fetch();
      ctx.send(embed(null, { title: r.name, fields: [['ID', `\`${r.id}\``], ['Couleur', r.hexColor], ['Membres', String(r.members.size)], ['Position', String(r.position)], ['Affiché à part', yn(r.hoist)], ['Mentionnable', yn(r.mentionable)], ['Créé', date(r.createdTimestamp), false], ['Permissions', r.permissions.toArray().map(permName).join(', ').slice(0, 1000) || 'Aucune', false]] }));
    },
  },
  {
    name: 'inrole', aliases: ['members-in'], usage: '<rôle>', description: 'Membres qui ont un rôle.',
    async run(ctx) { const r = ctx.findRole(ctx.rest()); if (!r) return ctx.usage(); await ctx.guild.members.fetch(); ctx.embed(r.members.map(m => `${m} \`${m.user.tag}\``).slice(0, 50).join('\n') || 'Personne.', { title: `${r.name} · ${r.members.size}` }); },
  },
  {
    name: 'roles', description: 'Liste des rôles du serveur.',
    async run(ctx) { ctx.embed(ctx.guild.roles.cache.filter(r => r.id !== ctx.guild.id).sort((a, b) => b.position - a.position).map(r => `${r}`).join(' ').slice(0, 4000), { title: `Rôles · ${ctx.guild.roles.cache.size - 1}` }); },
  },
  {
    name: 'channelinfo', aliases: ['ci'], usage: '[#salon]', description: 'Infos sur un salon.',
    async run(ctx) { const c = ctx.findChannel(ctx.args[0]) || ctx.channel; ctx.send(embed(c.topic || null, { title: `#${c.name}`, fields: [['ID', `\`${c.id}\``], ['Type', CH_TYPES[ChannelType[c.type]] || ChannelType[c.type]], ['Catégorie', c.parent?.name || '—'], ['Créé', date(c.createdTimestamp), false], ['Mode lent', c.rateLimitPerUser ? fmtDuration(c.rateLimitPerUser * 1000) : 'Désactivé'], ['NSFW', yn(c.nsfw)]] })); },
  },
  {
    name: 'emojis', aliases: ['emotes'], description: 'Liste des emojis du serveur.',
    async run(ctx) { ctx.embed(ctx.guild.emojis.cache.map(e => `${e}`).join(' ').slice(0, 4000) || 'Aucun.', { title: `Emojis · ${ctx.guild.emojis.cache.size}` }); },
  },
  {
    name: 'emojiinfo', aliases: ['ei', 'enlarge', 'jumbo', 'bigemoji'], usage: '<emoji>', description: 'Agrandir un emoji perso.',
    async run(ctx) {
      const m = ctx.args[0]?.match(/<(a?):(\w+):(\d+)>/); if (!m) return ctx.usage();
      const url = `https://cdn.discordapp.com/emojis/${m[3]}.${m[1] ? 'gif' : 'png'}?size=512`;
      ctx.send(embed(`\`${m[2]}\` ${E.dot} \`${m[3]}\` ${E.dot} [Lien](${url})`, { image: url }));
    },
  },
  {
    name: 'addemoji', aliases: ['stealemoji', 'emojisteal'], usage: '<emoji|url> [nom]', perms: ['ManageGuildExpressions'], botPerms: ['ManageGuildExpressions'], description: 'Ajouter un emoji au serveur.',
    async run(ctx) {
      const src = ctx.args[0] || ctx.replied?.content; const m = src?.match(/<(a?):(\w+):(\d+)>/);
      const url = m ? `https://cdn.discordapp.com/emojis/${m[3]}.${m[1] ? 'gif' : 'png'}` : /^https?:\/\//.test(src || '') ? src : null;
      if (!url) return ctx.usage();
      const e = await ctx.guild.emojis.create({ attachment: url, name: ctx.args[1] || m?.[2] || 'emoji' }).catch(err => ctx.fail(err.message));
      if (e?.id) ctx.ok(`Ajouté : ${e}`);
    },
  },
  {
    name: 'boosters', aliases: ['boosts'], description: 'Boosters du serveur.',
    async run(ctx) { await ctx.guild.members.fetch(); const b = ctx.guild.members.cache.filter(m => m.premiumSince); ctx.embed(b.map(m => `${m} ${E.dot} ${ts(m.premiumSinceTimestamp)}`).join('\n') || 'Aucun booster.', { title: `Boosters · ${b.size}` }); },
  },
  {
    name: 'botinfo', aliases: ['bi', 'about', 'info'], description: 'À propos du bot.',
    async run(ctx) {
      const c = ctx.client;
      ctx.send(embed('Modération, protection, niveaux, économie, casino et communauté, tout dans un seul bot.', { title: 'MONTPELLIER GUARD', thumb: c.user.displayAvatarURL(), fields: [['Commandes', String(c.commands.size)], ['Serveurs', String(c.guilds.cache.size)], ['Utilisateurs', fmtNum(c.guilds.cache.reduce((a, g) => a + g.memberCount, 0))], ['En ligne depuis', fmtDuration(Date.now() - c.startedAt)], ['Ping', `${c.ws.ping}ms`], ['Mémoire', `${Math.round(process.memoryUsage().rss / 1048576)} Mo`], ['Node', process.version], ['discord.js', djsVersion]] }));
    },
  },
  {
    name: 'invite', aliases: ['botinvite'], description: 'Lien d\'invitation du bot.',
    async run(ctx) { ctx.embed(`[Inviter MONTPELLIER GUARD](https://discord.com/oauth2/authorize?client_id=${ctx.client.user.id}&permissions=8&scope=bot)`); },
  },
  {
    name: 'snipe', aliases: ['s'], usage: '[index]', description: 'Dernier message supprimé dans ce salon.',
    async run(ctx) {
      const l = ctx.client.snipes.get(ctx.channel.id) || []; const s = l[(parseInt(ctx.args[0]) || 1) - 1];
      if (!s) return ctx.fail('Rien à snipe.');
      ctx.send(embed(s.content || '*pas de texte*', { author: { name: s.author.tag, iconURL: s.author.displayAvatarURL() }, image: s.image, footer: `${l.indexOf(s) + 1}/${l.length} · supprimé il y a ${fmtDuration(Date.now() - s.at)}` }));
    },
  },
  {
    name: 'editsnipe', aliases: ['es'], usage: '[index]', description: 'Dernier message modifié dans ce salon.',
    async run(ctx) {
      const l = ctx.client.editSnipes.get(ctx.channel.id) || []; const s = l[(parseInt(ctx.args[0]) || 1) - 1];
      if (!s) return ctx.fail('Rien à snipe.');
      ctx.send(embed(null, { author: { name: s.author.tag, iconURL: s.author.displayAvatarURL() }, fields: [['Avant', s.before || '—', false], ['Après', s.after || '—', false]], footer: `modifié il y a ${fmtDuration(Date.now() - s.at)}` }));
    },
  },
  { name: 'clearsnipe', aliases: ['cs'], perms: ['ManageMessages'], description: 'Vider les snipes.', run: ctx => { ctx.client.snipes.delete(ctx.channel.id); ctx.client.editSnipes.delete(ctx.channel.id); ctx.ok('Snipes vidés.'); } },
  {
    name: 'firstmessage', aliases: ['fm', 'first'], description: 'Premier message de ce salon.',
    async run(ctx) { const m = (await ctx.channel.messages.fetch({ after: '0', limit: 1 })).first(); m ? ctx.embed(`[Aller au premier message](${m.url}) de <@${m.author.id}> ${ts(m.createdTimestamp)}`) : ctx.fail('Aucun message.'); },
  },
  {
    name: 'permissions', aliases: ['perms'], usage: '[membre|réponse]', description: 'Permissions d\'un membre dans ce salon.',
    async run(ctx) { const m = await ctx.target({ self: true }); ctx.embed(m.permissionsIn(ctx.channel).toArray().map(p => `\`${permName(p)}\``).join(' ') || 'Aucune', { title: `Permissions · ${m.displayName}` }); },
  },
  {
    name: 'joinposition', aliases: ['joinpos'], usage: '[membre|réponse]', description: 'Position d\'arrivée.',
    async run(ctx) { const m = await ctx.target({ self: true }); await ctx.guild.members.fetch(); const p = [...ctx.guild.members.cache.values()].sort((a, b) => a.joinedTimestamp - b.joinedTimestamp).findIndex(x => x.id === m.id) + 1; ctx.embed(`**${m.displayName}** est le membre n°**${p}**.`); },
  },
  {
    name: 'calc', aliases: ['math', 'calculate'], usage: '<calcul>', description: 'Calculatrice.',
    async run(ctx) {
      const ex = ctx.rest().replace(/x/g, '*').replace(/\^/g, '**');
      if (!ex || !/^[\d+\-*/().%\s*]+$/.test(ex)) return ctx.fail('Seuls les chiffres et + - * / ^ % ( ) sont autorisés.');
      try { const r = Function(`"use strict";return (${ex})`)(); ctx.embed(`\`${ctx.rest()}\` = **${Number.isFinite(r) ? +r.toFixed(10) : 'indéfini'}**`); } catch { ctx.fail('Calcul invalide.'); }
    },
  },
  {
    name: 'timestamp', aliases: ['time'], usage: '<durée à partir de maintenant>', description: 'Timestamps Discord pour un moment donné.',
    async run(ctx) { const { parseDuration } = require('../lib/util'); const t = Date.now() + (parseDuration(ctx.rest()) || 0); const s = Math.floor(t / 1000); ctx.embed(['t', 'T', 'd', 'D', 'f', 'F', 'R'].map(f => `\`<t:${s}:${f}>\` ${E.arrow} <t:${s}:${f}>`).join('\n')); },
  },
  {
    name: 'color', aliases: ['colour', 'hex'], usage: '<hex>', description: 'Aperçu d\'une couleur.',
    async run(ctx) {
      const h = (ctx.args[0] || Math.floor(Math.random() * 0xffffff).toString(16)).replace('#', '').padStart(6, '0');
      if (!/^[0-9a-f]{6}$/i.test(h)) return ctx.usage();
      const n = parseInt(h, 16);
      ctx.send(embed(`**#${h.toUpperCase()}** ${E.dot} rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`, { color: n, thumb: `https://singlecolorimage.com/get/${h}/100x100` }));
    },
  },
  { name: 'choose', aliases: ['pick'], usage: '<a> | <b> | ...', description: 'Choisir une option au hasard.', run: ctx => { const o = ctx.rest().split('|').map(s => s.trim()).filter(Boolean); o.length < 2 ? ctx.usage() : ctx.embed(`Je choisis **${pick(o)}**.`); } },
  { name: 'random', aliases: ['rng'], usage: '<min> <max>', description: 'Nombre aléatoire.', run: ctx => { const a = parseInt(ctx.args[0]) || 1, b = parseInt(ctx.args[1]) || 100; ctx.embed(`**${rand(Math.min(a, b), Math.max(a, b))}**`); } },
  { name: 'base64', aliases: ['b64'], usage: '<encode|decode> <texte>', description: 'Base64.', run: ctx => { const [m, ...t] = ctx.args; const s = t.join(' '); if (!s) return ctx.usage(); ctx.embed(`\`\`\`${(m === 'decode' ? Buffer.from(s, 'base64').toString() : Buffer.from(s).toString('base64')).slice(0, 4000)}\`\`\``); } },
  { name: 'binary', usage: '<texte>', description: 'Texte en binaire.', run: ctx => { const s = ctx.rest(); if (!s) return ctx.usage(); ctx.embed(`\`\`\`${[...s].map(c => c.charCodeAt(0).toString(2).padStart(8, '0')).join(' ').slice(0, 4000)}\`\`\``); } },
  { name: 'reverse', usage: '<texte>', description: 'Inverser un texte.', run: ctx => ctx.rest() ? ctx.embed([...ctx.rest()].reverse().join('')) : ctx.usage() },
  { name: 'charcount', aliases: ['length', 'len'], usage: '<texte>', description: 'Compter les caractères et les mots.', run: ctx => ctx.embed(`**${ctx.rest().length}** caractères ${E.dot} **${ctx.rest().split(/\s+/).filter(Boolean).length}** mots`) },
  { name: 'upper', usage: '<texte>', description: 'MAJUSCULES.', run: ctx => ctx.embed(ctx.rest().toUpperCase() || '—') },
  { name: 'lower', usage: '<texte>', description: 'minuscules.', run: ctx => ctx.embed(ctx.rest().toLowerCase() || '—') },
  { name: 'id', usage: '[membre|réponse]', description: 'Récupérer un ID.', run: async ctx => { const u = await ctx.targetUser({ self: true }); ctx.send(`\`${u.id}\``); } },
  { name: 'created', aliases: ['accountage2', 'age'], usage: '[membre|réponse]', description: 'Date de création du compte.', run: async ctx => { const u = await ctx.targetUser({ self: true }); ctx.embed(`**${u.username}** a créé son compte ${date(u.createdTimestamp)}.`); } },
  { name: 'snowflake', usage: '<id>', description: 'Décoder la date d\'un ID Discord.', run: ctx => { const id = ctx.args[0]; if (!/^\d{17,20}$/.test(id || '')) return ctx.usage(); ctx.embed(`Créé ${date(Number((BigInt(id) >> 22n) + 1420070400000n))}`); } },
  {
    name: 'servers', aliases: ['guilds'], owner: true, description: 'Serveurs où est le bot.',
    async run(ctx) { ctx.embed(ctx.client.guilds.cache.map(g => `**${g.name}** ${E.dot} ${g.memberCount} ${E.dot} \`${g.id}\``).join('\n')); },
  },
  {
    name: 'stealsticker', aliases: ['addsticker'], perms: ['ManageGuildExpressions'], usage: '(réponds à un sticker)', description: 'Ajouter le sticker du message auquel tu réponds.',
    async run(ctx) {
      const s = ctx.replied?.stickers.first(); if (!s) return ctx.fail('Réponds à un message qui contient un sticker.');
      const st = await ctx.guild.stickers.create({ file: s.url, name: s.name, tags: 'montpellier' }).catch(e => ctx.fail(e.message));
      if (st?.id) ctx.ok(`Sticker **${st.name}** ajouté.`);
    },
  },
  { name: 'perm-names', aliases: ['permlist'], description: 'Tous les noms de permissions.', run: ctx => ctx.embed(Object.values(PERM_NAMES).join(', ').slice(0, 4000)) },
];
