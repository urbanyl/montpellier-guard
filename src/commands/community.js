const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ChannelType, PermissionFlagsBits: P, AttachmentBuilder } = require('discord.js');
const { config, kv } = require('../lib/db');
const { embed, parseDuration, fmtDuration, ts, E } = require('../lib/util');

const btn = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...c) => new ActionRowBuilder().addComponents(...c);

async function openTicket(i, topic) {
  const cfg = config.get(i.guild.id);
  const existing = i.guild.channels.cache.find(c => c.topic?.startsWith(`ticket:${i.user.id}`));
  if (existing) return i.reply({ embeds: [embed(`T'as déjà un ticket ouvert : ${existing}`)], ephemeral: true });
  await i.deferReply({ ephemeral: true });
  const num = cfg.tickets.count + 1;
  config.update(i.guild.id, c => (c.tickets.count = num));
  const ch = await i.guild.channels.create({
    name: `ticket-${String(num).padStart(4, '0')}`, type: ChannelType.GuildText, parent: cfg.tickets.category || null, topic: `ticket:${i.user.id}:${topic || 'general'}`,
    permissionOverwrites: [
      { id: i.guild.id, deny: [P.ViewChannel] },
      { id: i.user.id, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.ReadMessageHistory] },
      { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels] },
      ...cfg.tickets.staff.map(r => ({ id: r, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] })),
    ],
  });
  await ch.send({
    content: `<@${i.user.id}> ${cfg.tickets.staff.map(r => `<@&${r}>`).join(' ')}`,
    embeds: [embed(`Le staff arrive très vite. Explique ton problème juste en dessous.\nSujet : **${topic || 'Général'}**`, { title: `Ticket #${num}` })],
    components: [row(btn('tk:close', 'Fermer'), btn('tk:claim', 'Prendre en charge'), btn('tk:transcript', 'Transcript'))],
    allowedMentions: { users: [i.user.id], roles: cfg.tickets.staff },
  });
  i.editReply({ embeds: [embed(`Ticket créé : ${ch}`)] });
}
async function transcript(ch) {
  const all = [];
  let before;
  for (let n = 0; n < 10; n++) {
    const b = await ch.messages.fetch({ limit: 100, before }); if (!b.size) break;
    all.push(...b.values()); before = b.last().id;
  }
  const txt = all.reverse().map(m => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}${m.attachments.size ? ' ' + m.attachments.map(a => a.url).join(' ') : ''}`).join('\n');
  return new AttachmentBuilder(Buffer.from(txt || 'Vide'), { name: `${ch.name}.txt` });
}
const isStaff = (i) => i.memberPermissions.has(P.ManageChannels) || config.get(i.guild.id).tickets.staff.some(r => i.member.roles.cache.has(r));

module.exports = {
  commands: [
    {
      name: 'giveaway', aliases: ['gstart', 'gw'], usage: '<durée> <gagnants> <lot> [| @rôle requis]', perms: ['ManageGuild'], description: 'Lancer un giveaway.',
      async run(ctx) {
        const d = parseDuration(ctx.args[0]); const w = parseInt(ctx.args[1]);
        const [prize, roleQ] = ctx.rest(2).split('|').map(s => s.trim());
        if (!d || !w || !prize) return ctx.usage();
        const role = roleQ ? ctx.findRole(roleQ) : null;
        const end = Date.now() + d;
        ctx.message.delete().catch(() => {});
        const msg = await ctx.channel.send({ embeds: [embed(`**${prize}**\n\nFin ${ts(end)} (${ts(end, 'f')})\nOrganisé par <@${ctx.author.id}>\nGagnants : **${w}**${role ? `\nRôle requis : ${role}` : ''}\nParticipants : **0**`, { title: 'GIVEAWAY' })], components: [row(btn('gw:join', 'Participer', ButtonStyle.Primary))] });
        kv.set('giveaway', msg.id, { guild: ctx.guild.id, channel: ctx.channel.id, prize, winners: w, end, host: ctx.author.id, entries: [], role: role?.id || null, ended: false });
      },
    },
    {
      name: 'gend', aliases: ['giveawayend'], usage: '<id du message>', perms: ['ManageGuild'], description: 'Terminer un giveaway maintenant.',
      async run(ctx) { const id = ctx.args[0] || ctx.replied?.id; const g = id && kv.get('giveaway', id); if (!g || g.ended) return ctx.fail('Aucun giveaway en cours trouvé.'); await ctx.client.endGiveaway(id, g); ctx.message.delete().catch(() => {}); },
    },
    {
      name: 'greroll', aliases: ['reroll'], usage: '<id du message>', perms: ['ManageGuild'], description: 'Tirer un nouveau gagnant.',
      async run(ctx) {
        const id = ctx.args[0] || ctx.replied?.id; const g = id && kv.get('giveaway', id);
        if (!g?.ended) return ctx.fail('Aucun giveaway terminé trouvé.');
        if (!g.entries.length) return ctx.fail('Aucun participant.');
        const w = g.entries[Math.floor(Math.random() * g.entries.length)];
        ctx.send({ content: `Nouveau gagnant : <@${w}>, tu remportes **${g.prize}** !`, allowedMentions: { users: [w] } });
      },
    },
    {
      name: 'glist', aliases: ['giveaways'], perms: ['ManageGuild'], description: 'Giveaways en cours.',
      async run(ctx) { const l = kv.all('giveaway').filter(x => x.value.guild === ctx.guild.id && !x.value.ended); ctx.embed(l.map(x => `**${x.value.prize}** ${E.dot} <#${x.value.channel}> ${E.dot} fin ${ts(x.value.end)} ${E.dot} \`${x.key}\``).join('\n') || 'Aucun.', { title: 'Giveaways' }); },
    },
    {
      name: 'poll', usage: '<question> | <option> | <option> ...', description: 'Sondage à boutons avec résultats en direct (5 options max). Sans options : oui/non.',
      async run(ctx) {
        const [q, ...opts] = ctx.rest().split('|').map(s => s.trim()).filter(Boolean);
        if (!q) return ctx.usage();
        ctx.message.delete().catch(() => {});
        if (!opts.length) {
          const m = await ctx.channel.send({ embeds: [embed(q, { title: 'Sondage', author: { name: ctx.author.tag, iconURL: ctx.author.displayAvatarURL() } })] });
          await m.react('👍'); await m.react('👎'); return;
        }
        const options = opts.slice(0, 5);
        const m = await ctx.channel.send({ embeds: [embed(options.map(o => `**${o}**\n\`${'░'.repeat(20)}\` 0% · 0`).join('\n\n'), { title: q, footer: '0 vote' })], components: [row(...options.map((o, n) => btn(`poll:${n}`, o.slice(0, 80))))] });
        kv.set('poll', m.id, { question: q, options, votes: {} });
      },
    },
    {
      name: 'suggest', aliases: ['suggestion'], usage: '<idée>', description: 'Proposer une suggestion.',
      async run(ctx) {
        const t = ctx.rest(); const chId = ctx.cfg.suggestions;
        if (!t) return ctx.usage();
        const ch = chId ? ctx.guild.channels.cache.get(chId) : ctx.channel;
        const num = kv.get('suggestcount', ctx.guild.id, 0) + 1; kv.set('suggestcount', ctx.guild.id, num);
        const s = await ch.send({ embeds: [embed(t.slice(0, 3000), { author: { name: `Suggestion #${num} · ${ctx.author.tag}`, iconURL: ctx.author.displayAvatarURL() }, footer: 'En attente', timestamp: true })] });
        await s.react('👍'); await s.react('👎');
        kv.set(`suggest:${ctx.guild.id}`, String(num), { msg: s.id, channel: ch.id, author: ctx.author.id });
        if (ch.id !== ctx.channel.id) ctx.ok(`Suggestion #${num} envoyée dans ${ch}.`);
      },
    },
    ...['approve', 'deny', 'consider', 'implemented'].map(status => ({
      name: status, usage: '<numéro> [raison]', perms: ['ManageGuild'], description: `Marquer une suggestion comme ${{ approve: 'acceptée', deny: 'refusée', consider: 'à l\'étude', implemented: 'mise en place' }[status]}.`,
      async run(ctx) {
        const s = kv.get(`suggest:${ctx.guild.id}`, ctx.args[0]);
        if (!s) return ctx.fail('Suggestion introuvable.');
        const ch = ctx.guild.channels.cache.get(s.channel); const m = await ch?.messages.fetch(s.msg).catch(() => null);
        if (!m) return ctx.fail('Le message de la suggestion a disparu.');
        const e = m.embeds[0];
        const label = { approve: 'Acceptée', deny: 'Refusée', consider: 'À l\'étude', implemented: 'Mise en place' }[status];
        await m.edit({ embeds: [embed(e.description, { author: { name: e.author.name, iconURL: e.author.iconURL }, footer: `${label} par ${ctx.author.tag}`, fields: ctx.rest(1) ? [['Réponse', ctx.rest(1), false]] : [] })] });
        ctx.client.users.fetch(s.author).then(u => u.send({ embeds: [embed(`Ta suggestion #${ctx.args[0]} sur **${ctx.guild.name}** est : **${label.toLowerCase()}**.${ctx.rest(1) ? `\n${ctx.rest(1)}` : ''}`)] })).catch(() => {});
        ctx.ok(`Suggestion #${ctx.args[0]} : ${label.toLowerCase()}.`);
      },
    })),
    {
      name: 'suggestchannel', usage: '<#salon|off>', perms: ['ManageGuild'], description: 'Les messages de ce salon deviennent des suggestions.',
      async run(ctx) { const ch = ctx.args[0] === 'off' ? null : ctx.findChannel(ctx.args[0]) || ctx.channel; config.update(ctx.guild.id, c => (c.suggestions = ch?.id || null)); ctx.ok(`Salon des suggestions : ${ch || 'désactivé'}`); },
    },
    {
      name: 'ticketpanel', aliases: ['tpanel', 'tickets'], usage: '[titre] | [description] | [sujet, sujet...]', perms: ['ManageGuild'], description: 'Poster un panneau de tickets.',
      async run(ctx) {
        const [title = 'Support', desc = 'Ouvre un ticket pour parler en privé avec le staff.', topics] = ctx.rest().split('|').map(s => s.trim()).filter(Boolean).concat([]);
        ctx.message.delete().catch(() => {});
        const comps = topics
          ? [row(new StringSelectMenuBuilder().setCustomId('tk:open').setPlaceholder('Choisis un sujet').addOptions(topics.split(',').map(t => t.trim()).filter(Boolean).slice(0, 25).map(t => ({ label: t, value: t }))))]
          : [row(btn('tk:open', 'Ouvrir un ticket'))];
        ctx.channel.send({ embeds: [embed(desc, { title })], components: comps });
      },
    },
    {
      name: 'ticketsetup', usage: '<id|nom de catégorie> [@rôles staff...]', perms: ['ManageGuild'], description: 'Catégorie des tickets et rôles du staff.',
      async run(ctx) {
        const cat = ctx.guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && (c.id === ctx.args[0] || c.name.toLowerCase() === ctx.args[0]?.toLowerCase()));
        const roles = [...ctx.message.mentions.roles.keys()];
        config.update(ctx.guild.id, c => { if (cat) c.tickets.category = cat.id; if (roles.length) c.tickets.staff = roles; });
        ctx.ok(`Catégorie : ${cat ? cat.name : 'inchangée'} ${E.dot} Staff : ${roles.map(r => `<@&${r}>`).join(' ') || 'inchangé'}`);
      },
    },
    {
      name: 'ticketlog', usage: '<#salon|off>', perms: ['ManageGuild'], description: 'Salon pour les transcripts des tickets.',
      async run(ctx) { const ch = ctx.args[0] === 'off' ? null : ctx.findChannel(ctx.args[0]); config.update(ctx.guild.id, c => (c.tickets.log = ch?.id || null)); ctx.ok(`Logs des tickets : ${ch || 'désactivés'}`); },
    },
    {
      name: 'tadd', aliases: ['ticketadd'], usage: '<membre|réponse>', perms: ['ManageChannels'], description: 'Ajouter quelqu\'un à ce ticket.',
      async run(ctx) { const m = await ctx.target(); if (!m || !ctx.channel.topic?.startsWith('ticket:')) return ctx.usage(); await ctx.channel.permissionOverwrites.edit(m.id, { ViewChannel: true, SendMessages: true }); ctx.ok(`${m} ajouté.`); },
    },
    {
      name: 'tremove', aliases: ['ticketremove'], usage: '<membre|réponse>', perms: ['ManageChannels'], description: 'Retirer quelqu\'un de ce ticket.',
      async run(ctx) { const m = await ctx.target(); if (!m || !ctx.channel.topic?.startsWith('ticket:')) return ctx.usage(); await ctx.channel.permissionOverwrites.delete(m.id); ctx.ok(`${m} retiré.`); },
    },
    {
      name: 'close', aliases: ['tclose'], perms: ['ManageChannels'], description: 'Fermer ce ticket.',
      async run(ctx) { if (!ctx.channel.topic?.startsWith('ticket:')) return ctx.fail('Ce salon n\'est pas un ticket.'); await closeTicket(ctx.channel, ctx.author); },
    },
    {
      name: 'rolepanel', aliases: ['buttonroles', 'rp'], usage: '<titre> | @rôle @rôle ...', perms: ['ManageRoles'], botPerms: ['ManageRoles'], description: 'Boutons d\'auto-rôles (25 rôles max).',
      async run(ctx) {
        const [title] = ctx.rest().split('|');
        const roles = [...ctx.message.mentions.roles.values()].filter(r => r.editable).slice(0, 25);
        if (!roles.length) return ctx.usage();
        ctx.message.delete().catch(() => {});
        const rows = []; for (let i = 0; i < roles.length; i += 5) rows.push(row(...roles.slice(i, i + 5).map(r => btn(`role:${r.id}`, r.name.slice(0, 80)))));
        ctx.channel.send({ embeds: [embed(roles.map(r => `${r}`).join('\n'), { title: title.trim() || 'Rôles', footer: 'Clique sur un bouton pour ajouter ou retirer un rôle' })], components: rows });
      },
    },
    {
      name: 'rolemenu', aliases: ['dropdownroles', 'rm'], usage: '<titre> | @rôle @rôle ...', perms: ['ManageRoles'], botPerms: ['ManageRoles'], description: 'Menu déroulant d\'auto-rôles.',
      async run(ctx) {
        const [title] = ctx.rest().split('|');
        const roles = [...ctx.message.mentions.roles.values()].filter(r => r.editable).slice(0, 25);
        if (!roles.length) return ctx.usage();
        ctx.message.delete().catch(() => {});
        ctx.channel.send({ embeds: [embed(roles.map(r => `${r}`).join('\n'), { title: title.trim() || 'Rôles' })], components: [row(new StringSelectMenuBuilder().setCustomId('rolemenu').setPlaceholder('Choisis tes rôles').setMinValues(0).setMaxValues(roles.length).addOptions(roles.map(r => ({ label: r.name.slice(0, 100), value: r.id }))))] });
      },
    },
    {
      name: 'reactionrole', aliases: ['rr'], usage: '<id du message|réponse> <emoji> <rôle>', perms: ['ManageRoles'], botPerms: ['ManageRoles'], description: 'Ajouter un rôle-réaction à un message.',
      async run(ctx) {
        const id = ctx.replied ? ctx.replied.id : ctx.args.shift();
        const emoji = ctx.args.shift(); const role = ctx.findRole(ctx.rest());
        if (!id || !emoji || !role) return ctx.usage();
        const msg = ctx.replied || await ctx.channel.messages.fetch(id).catch(() => null);
        if (!msg) return ctx.fail('Message introuvable dans ce salon.');
        await msg.react(emoji);
        const key = emoji.match(/<a?:\w+:(\d+)>/)?.[1] || emoji;
        kv.set(`rr:${ctx.guild.id}`, `${msg.id}:${key}`, role.id);
        ctx.ok(`${emoji} ${E.arrow} ${role}`);
      },
    },
    {
      name: 'welcome', usage: '<#salon|off|message <texte>|image on/off|dm <texte|off>|test>', perms: ['ManageGuild'], description: 'Messages de bienvenue avec une carte image. Variables : {user} {tag} {username} {server} {count} {inviter}',
      async run(ctx) {
        const [a, ...r] = ctx.args;
        if (a === 'test') return ctx.client.emit('guildMemberAdd', ctx.member);
        if (a === 'off') { config.update(ctx.guild.id, c => (c.welcome.channel = null)); return ctx.ok('Bienvenue désactivée.'); }
        if (a === 'message' && r.length) { config.update(ctx.guild.id, c => (c.welcome.message = r.join(' '))); return ctx.ok('Message de bienvenue enregistré.'); }
        if (a === 'image') { config.update(ctx.guild.id, c => (c.welcome.image = r[0] !== 'off')); return ctx.ok(`Image de bienvenue ${r[0] !== 'off' ? 'activée' : 'désactivée'}.`); }
        if (a === 'dm') { config.update(ctx.guild.id, c => (c.welcome.dm = r[0] === 'off' ? null : r.join(' '))); return ctx.ok('MP de bienvenue mis à jour.'); }
        const ch = ctx.findChannel(a);
        if (!ch) { const w = ctx.cfg.welcome; return ctx.embed(`Salon : ${w.channel ? `<#${w.channel}>` : 'désactivé'}\nImage : ${w.image ? 'activée' : 'désactivée'}\nMessage : ${w.message}\nMP : ${w.dm || 'désactivé'}`, { title: 'Bienvenue' }); }
        config.update(ctx.guild.id, c => (c.welcome.channel = ch.id));
        ctx.ok(`Salon de bienvenue : ${ch}`);
      },
    },
    {
      name: 'goodbye', aliases: ['leave'], usage: '<#salon|off|message <texte>>', perms: ['ManageGuild'], description: 'Messages de départ.',
      async run(ctx) {
        const [a, ...r] = ctx.args;
        if (a === 'off') { config.update(ctx.guild.id, c => (c.goodbye.channel = null)); return ctx.ok('Messages de départ désactivés.'); }
        if (a === 'message' && r.length) { config.update(ctx.guild.id, c => (c.goodbye.message = r.join(' '))); return ctx.ok('Message de départ enregistré.'); }
        const ch = ctx.findChannel(a); if (!ch) return ctx.usage();
        config.update(ctx.guild.id, c => (c.goodbye.channel = ch.id)); ctx.ok(`Salon des départs : ${ch}`);
      },
    },
    {
      name: 'autorole', usage: '<rôle|list|clear> [bots]', perms: ['ManageRoles'], description: 'Rôles donnés à l\'arrivée (ajoute "bots" pour les rôles des bots).',
      async run(ctx) {
        const bots = ctx.args.at(-1) === 'bots'; if (bots) ctx.args.pop();
        const key = bots ? 'botroles' : 'autoroles';
        if (ctx.args[0] === 'clear') { config.update(ctx.guild.id, c => (c[key] = [])); return ctx.ok('Liste vidée.'); }
        const role = ctx.findRole(ctx.rest());
        if (!role) return ctx.embed(ctx.cfg[key].map(r => `<@&${r}>`).join(' ') || 'Aucun.', { title: bots ? 'Autorôles des bots' : 'Autorôles' });
        const c = config.update(ctx.guild.id, c => { const l = c[key]; const i = l.indexOf(role.id); i >= 0 ? l.splice(i, 1) : l.push(role.id); });
        ctx.ok(`${role} ${c[key].includes(role.id) ? 'ajouté aux' : 'retiré des'} autorôles.`);
      },
    },
    {
      name: 'starboard', usage: '<#salon|off> [seuil] [emoji]', perms: ['ManageGuild'], description: 'Configurer le starboard.',
      async run(ctx) {
        if (ctx.args[0] === 'off') { config.update(ctx.guild.id, c => (c.starboard.channel = null)); return ctx.ok('Starboard désactivé.'); }
        const ch = ctx.findChannel(ctx.args[0]); if (!ch) return ctx.usage();
        config.update(ctx.guild.id, c => { c.starboard.channel = ch.id; if (+ctx.args[1]) c.starboard.threshold = +ctx.args[1]; if (ctx.args[2]) c.starboard.emoji = ctx.args[2]; });
        ctx.ok(`Starboard : ${ch} ${E.dot} ${ctx.cfg.starboard.threshold} ${ctx.cfg.starboard.emoji}`);
      },
    },
    {
      name: 'counting', usage: '<#salon|off>', perms: ['ManageGuild'], description: 'Salon du jeu de comptage.',
      async run(ctx) { const ch = ctx.args[0] === 'off' ? null : ctx.findChannel(ctx.args[0]) || ctx.channel; config.update(ctx.guild.id, c => { c.counting.channel = ch?.id || null; c.counting.current = 0; c.counting.last = null; }); ctx.ok(`Comptage : ${ch || 'désactivé'}${ch ? '. Commencez à 1.' : ''}`); },
    },
    {
      name: 'autoresponder', aliases: ['ar+', 'autoreply'], usage: '<add|remove|list> <déclencheur> | <réponse> [| exact]', perms: ['ManageGuild'], description: 'Réponses automatiques à des mots-clés.',
      async run(ctx) {
        const a = ctx.args.shift();
        if (a === 'list') return ctx.embed(kv.all(`ar:${ctx.guild.id}`).map(x => `\`${x.key}\` ${E.arrow} ${x.value.reply.slice(0, 60)}${x.value.exact ? ' (exact)' : ''}`).join('\n') || 'Aucune.', { title: 'Réponses auto' });
        const [t, reply, exact] = ctx.rest().split('|').map(s => s?.trim());
        if (a === 'remove' && t) return kv.del(`ar:${ctx.guild.id}`, t.toLowerCase()) ? ctx.ok('Supprimée.') : ctx.fail('Introuvable.');
        if (a === 'add' && t && reply) { kv.set(`ar:${ctx.guild.id}`, t.toLowerCase(), { reply, exact: exact === 'exact' }); return ctx.ok(`\`${t}\` ${E.arrow} ${reply.slice(0, 100)}`); }
        ctx.usage();
      },
    },
    {
      name: 'tag', aliases: ['t'], usage: '<nom>', description: 'Afficher un tag enregistré.',
      async run(ctx) {
        const t = kv.get(`tag:${ctx.guild.id}`, ctx.args[0]?.toLowerCase());
        if (!t) return ctx.fail('Tag introuvable.');
        kv.set(`tag:${ctx.guild.id}`, ctx.args[0].toLowerCase(), { ...t, uses: (t.uses || 0) + 1 });
        ctx.channel.send({ content: t.content, allowedMentions: { parse: [] }, reply: ctx.replied ? { messageReference: ctx.replied.id } : undefined });
      },
    },
    {
      name: 'tagcreate', aliases: ['tagadd', 'addtag'], usage: '<nom> <contenu>', perms: ['ManageMessages'], description: 'Créer un tag.',
      async run(ctx) { const n = ctx.args.shift()?.toLowerCase(); const c = ctx.rest(); if (!n || !c) return ctx.usage(); kv.set(`tag:${ctx.guild.id}`, n, { content: c, author: ctx.author.id, uses: 0 }); ctx.ok(`Tag \`${n}\` enregistré.`); },
    },
    {
      name: 'tagdelete', aliases: ['tagdel', 'deltag'], usage: '<nom>', perms: ['ManageMessages'], description: 'Supprimer un tag.',
      async run(ctx) { kv.del(`tag:${ctx.guild.id}`, ctx.args[0]?.toLowerCase()) ? ctx.ok('Supprimé.') : ctx.fail('Introuvable.'); },
    },
    {
      name: 'tags', aliases: ['taglist'], description: 'Liste des tags.',
      async run(ctx) { ctx.embed(kv.all(`tag:${ctx.guild.id}`).map(t => `\`${t.key}\` ${E.dot} ${t.value.uses || 0} utilisations`).join('\n') || 'Aucun tag.', { title: 'Tags' }); },
    },
    {
      name: 'afk', usage: '[raison]', description: 'Te mettre en AFK.',
      async run(ctx) {
        const reason = ctx.rest() || 'AFK';
        kv.set(`afk:${ctx.guild.id}`, ctx.author.id, { reason, at: Date.now() });
        if (ctx.member.manageable && !ctx.member.displayName.startsWith('[AFK]')) ctx.member.setNickname(`[AFK] ${ctx.member.displayName}`.slice(0, 32)).catch(() => {});
        ctx.ok(`T'es AFK : ${reason}`);
      },
    },
    {
      name: 'remind', aliases: ['reminder', 'remindme'], usage: '<durée> <texte>', description: 'Créer un rappel.',
      async run(ctx) {
        const d = parseDuration(ctx.args.shift()); const t = ctx.rest() || (ctx.replied ? `[Message](${ctx.replied.url})` : null);
        if (!d || !t) return ctx.usage();
        const id = `${ctx.author.id}:${Date.now()}`;
        kv.set('reminder', id, { user: ctx.author.id, channel: ctx.channel.id, text: t, at: Date.now() + d, created: Date.now() });
        ctx.ok(`Je te le rappelle ${ts(Date.now() + d)}.`);
      },
    },
    {
      name: 'reminders', description: 'Tes rappels en attente.',
      async run(ctx) { const l = kv.all('reminder').filter(r => r.value.user === ctx.author.id); ctx.embed(l.map((r, i) => `\`${i + 1}\` ${ts(r.value.at)} ${E.dot} ${r.value.text.slice(0, 80)}`).join('\n') || 'Aucun.', { title: 'Rappels' }); },
    },
    {
      name: 'sticky', aliases: ['stickymessage'], usage: '<texte|off>', perms: ['ManageMessages'], description: 'Message qui reste toujours en bas du salon.',
      async run(ctx) {
        const t = ctx.rest(); if (!t) return ctx.usage();
        if (t === 'off') { kv.del(`sticky:${ctx.guild.id}`, ctx.channel.id); return ctx.ok('Message épinglé retiré.'); }
        const m = await ctx.channel.send({ embeds: [embed(t, { footer: 'Message épinglé' })] });
        kv.set(`sticky:${ctx.guild.id}`, ctx.channel.id, { text: t, last: m.id });
        ctx.message.delete().catch(() => {});
      },
    },
    {
      name: 'say', aliases: ['echo'], usage: '<texte>', perms: ['ManageMessages'], description: 'Faire parler le bot.',
      async run(ctx) { const t = ctx.rest(); if (!t) return ctx.usage(); ctx.message.delete().catch(() => {}); ctx.channel.send({ content: t, allowedMentions: { parse: [] } }); },
    },
    {
      name: 'embed', aliases: ['emb'], usage: '<titre> | <description> | [url image] | [footer]', perms: ['ManageMessages'], description: 'Envoyer un embed perso.',
      async run(ctx) {
        const [title, desc, image, footer] = ctx.rest().split('|').map(s => s?.trim());
        if (!title) return ctx.usage();
        ctx.message.delete().catch(() => {});
        ctx.channel.send({ embeds: [embed(desc || null, { title, image: image || undefined, footer: footer || undefined })] });
      },
    },
    {
      name: 'announce', aliases: ['ann'], usage: '<#salon> <texte>', perms: ['ManageGuild'], description: 'Envoyer une annonce.',
      async run(ctx) {
        const ch = ctx.findChannel(ctx.args.shift()); const t = ctx.rest();
        if (!ch || !t) return ctx.usage();
        await ch.send({ embeds: [embed(t, { title: 'Annonce', footer: ctx.guild.name, timestamp: true })] });
        ctx.ok(`Envoyée dans ${ch}.`);
      },
    },
    {
      name: 'dm', usage: '<membre|réponse> <texte>', perms: ['Administrator'], description: 'Envoyer un MP à un membre via le bot.',
      async run(ctx) { const m = await ctx.target(); const t = ctx.rest(); if (!m || !t) return ctx.usage(); await m.send({ embeds: [embed(t, { footer: `De la part de ${ctx.guild.name}` })] }).then(() => ctx.ok('Envoyé.')).catch(() => ctx.fail('Ses MP sont fermés.')); },
    },
    {
      name: 'invites', usage: '[membre|réponse]', description: 'Nombre d\'invitations.',
      async run(ctx) { const { members } = require('../lib/db'); const m = await ctx.target({ self: true }); const d = members.get(ctx.guild.id, m.id).data; ctx.embed(`**${m.displayName}** a **${d.invites || 0}** invitations (${d.leaves || 0} partis).`); },
    },
    {
      name: 'inviter', aliases: ['invitedby'], usage: '[membre|réponse]', description: 'Qui a invité un membre.',
      async run(ctx) { const { members } = require('../lib/db'); const m = await ctx.target({ self: true }); const by = members.get(ctx.guild.id, m.id).data.invitedBy; ctx.embed(by ? `**${m.displayName}** a été invité par <@${by}>.` : 'Inconnu.'); },
    },
    {
      name: 'invitetop', aliases: ['topinvites', 'ilb'], description: 'Classement des invitations.',
      async run(ctx) {
        const { db } = require('../lib/db');
        const rows = db.prepare("SELECT user_id, json_extract(data,'$.invites') AS n FROM members WHERE guild_id = ? AND n > 0 ORDER BY n DESC LIMIT 10").all(ctx.guild.id);
        ctx.embed(rows.map((r, i) => `\`${i + 1}\` <@${r.user_id}> ${E.dot} **${r.n}**`).join('\n') || 'Pas de données.', { title: 'Top inviteurs' });
      },
    },
  ],
  components: {
    async tk(i, [a]) {
      if (a === 'open') return openTicket(i, i.isStringSelectMenu() ? i.values[0] : null);
      if (!isStaff(i) && !(a === 'close' && i.channel.topic?.startsWith(`ticket:${i.user.id}`))) return i.reply({ embeds: [embed('Réservé au staff.')], ephemeral: true });
      if (a === 'claim') return i.reply({ embeds: [embed(`Pris en charge par <@${i.user.id}>.`)] });
      if (a === 'transcript') return i.reply({ files: [await transcript(i.channel)], ephemeral: true });
      if (a === 'close') { await i.reply({ embeds: [embed('Fermeture dans 5 secondes...')] }); closeTicket(i.channel, i.user); }
    },
  },
};

async function closeTicket(ch, by) {
  const cfg = config.get(ch.guild.id);
  const file = await transcript(ch);
  const owner = ch.topic.split(':')[1];
  const log = cfg.tickets.log && ch.guild.channels.cache.get(cfg.tickets.log);
  log?.send({ embeds: [embed(`**${ch.name}** fermé par <@${by.id}>\nOuvert par <@${owner}>`, { timestamp: true })], files: [file] }).catch(() => {});
  setTimeout(() => ch.delete().catch(() => {}), 5000);
}
