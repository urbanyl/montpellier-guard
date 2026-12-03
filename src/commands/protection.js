const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ChannelSelectMenuBuilder, ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { config } = require('../lib/db');
const { embed, parseDuration, fmtDuration, E } = require('../lib/util');

const on = v => (v ? '`ON `' : '`OFF`');
const FILTERS = { spam: 'Spam & doublons', invites: 'Invitations Discord', links: 'Liens', mentions: 'Mentions en masse', caps: 'Majuscules', emojis: 'Spam d\'emojis', zalgo: 'Texte zalgo', badwords: 'Mots interdits', newlines: 'Spam de lignes', ghostping: 'Ghost pings' };
const NUKE = { channels: 'Création/suppression de salons', roles: 'Création/suppression/perms de rôles', bans: 'Bans en masse', kicks: 'Kicks en masse', webhooks: 'Webhooks', bots: 'Ajout de bots', guild: 'Modifs du serveur', everyone: 'Spam @everyone' };
const ACTIONS = { timeout: 'Timeout', kick: 'Kick', ban: 'Ban', none: 'Aucune' };

function automodPanel(guild) {
  const am = config.get(guild.id).automod;
  const e = embed(Object.entries(FILTERS).map(([k, v]) => `${on(am[k])} ${v}`).join('\n') +
    `\n\nAvertissements **${am.strikes}** ${E.arrow} **${am.strikeAction}**${am.strikeAction === 'timeout' ? ` (${fmtDuration(am.strikeDuration * 1000)})` : ''}\nLimite spam **${am.spamLimit}** msgs / **${am.spamWindow}s** ${E.dot} Mentions **${am.mentionLimit}** ${E.dot} Majuscules **${am.capsPercent}%**\nMots interdits **${am.words.length}** ${E.dot} Salons ignorés **${am.ignoredChannels.length}** ${E.dot} rôles **${am.ignoredRoles.length}**`,
  { title: `Automod · ${am.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'}` });
  const rows = [
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('am:filters').setPlaceholder('Activer/désactiver les filtres').setMinValues(0).setMaxValues(Object.keys(FILTERS).length)
      .addOptions(Object.entries(FILTERS).map(([k, v]) => ({ label: v, value: k, default: !!am[k] })))),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('am:action').setPlaceholder('Sanction après les avertissements')
      .addOptions(['timeout', 'kick', 'ban', 'none'].map(v => ({ label: ACTIONS[v], value: v, default: am.strikeAction === v })))),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('am:toggle').setLabel(am.enabled ? 'Désactiver l\'automod' : 'Activer l\'automod').setStyle(am.enabled ? ButtonStyle.Secondary : ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('am:preset').setLabel('Preset recommandé').setStyle(ButtonStyle.Secondary)),
  ];
  return { embeds: [e], components: rows };
}
function nukePanel(guild) {
  const an = config.get(guild.id).antinuke, ar = config.get(guild.id).antiraid;
  const e = embed(Object.entries(NUKE).map(([k, v]) => `${on(an[k])} ${v}`).join('\n') +
    `\n\nLimite **${an.limit}** actions / **${an.window}s** ${E.arrow} **${an.punishment}**\nWhitelist **${an.whitelist.length}** membres\n\n**Anti-raid** ${on(ar.enabled)} ${E.dot} **${ar.joinLimit}** arrivées / **${ar.joinWindow}s** ${E.dot} âge min. du compte **${ar.minAge}j** ${E.dot} mode raid ${on(ar.raidmode)}`,
  { title: `Anti-nuke · ${an.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'}`, footer: 'Le propriétaire et les membres whitelistés ne sont jamais sanctionnés' });
  return {
    embeds: [e], components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('an:modules').setPlaceholder('Activer/désactiver les modules').setMinValues(0).setMaxValues(Object.keys(NUKE).length)
        .addOptions(Object.entries(NUKE).map(([k, v]) => ({ label: v, value: k, default: !!an[k] })))),
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('an:punish').setPlaceholder('Sanction')
        .addOptions([['strip', 'Retirer tous les rôles'], ['kick', 'Kick'], ['ban', 'Ban']].map(([v, l]) => ({ label: l, value: v, default: an.punishment === v })))),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('an:toggle').setLabel(an.enabled ? 'Désactiver l\'anti-nuke' : 'Activer l\'anti-nuke').setStyle(an.enabled ? ButtonStyle.Secondary : ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('an:raid').setLabel(ar.enabled ? 'Désactiver l\'anti-raid' : 'Activer l\'anti-raid').setStyle(ButtonStyle.Secondary)),
    ],
  };
}
function logPanel(guild) {
  const l = config.get(guild.id).logs;
  return {
    embeds: [embed(Object.entries(l).map(([k, v]) => `**${k}** ${E.arrow} ${v ? `<#${v}>` : '`non défini`'}`).join('\n'), { title: 'Logs', footer: 'Choisis un type, puis un salon' })],
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('logtype').setPlaceholder('Choisis un type de logs').addOptions(Object.keys(l).map(k => ({ label: `Logs ${k}`, value: k }))))],
  };
}
const guard = (i) => {
  if (i.memberPermissions.has(P.ManageGuild)) return true;
  i.reply({ embeds: [embed('Il te faut la permission Gérer le serveur.')], ephemeral: true });
  return false;
};
const ownerGuard = (i) => {
  if (i.user.id === i.guild.ownerId || i.client.owners.includes(i.user.id)) return true;
  i.reply({ embeds: [embed('Seul le propriétaire du serveur peut modifier l\'anti-nuke.')], ephemeral: true });
  return false;
};

module.exports = {
  commands: [
    { name: 'automod', aliases: ['am', 'filters'], perms: ['ManageGuild'], description: 'Panneau de contrôle de l\'automod.', run: ctx => ctx.send(automodPanel(ctx.guild)) },
    { name: 'antinuke', aliases: ['an', 'security'], perms: ['Administrator'], description: 'Panneau anti-nuke et anti-raid.', run: ctx => ctx.send(nukePanel(ctx.guild)) },
    { name: 'logs', aliases: ['setlogs', 'logging'], perms: ['ManageGuild'], description: 'Panneau des logs.', run: ctx => ctx.send(logPanel(ctx.guild)) },
    {
      name: 'setlog', usage: '<mod|message|member|voice|server|automod|all> <#salon|off>', perms: ['ManageGuild'], description: 'Définir un salon de logs.',
      async run(ctx) {
        const [t0, c] = ctx.args;
        const t = t0 === 'tout' ? 'all' : t0;
        const types = t === 'all' ? Object.keys(ctx.cfg.logs) : [t];
        if (!t || !types.every(x => x in ctx.cfg.logs)) return ctx.usage();
        const ch = c === 'off' ? null : (ctx.findChannel(c) || ctx.channel);
        config.update(ctx.guild.id, cfg => types.forEach(x => (cfg.logs[x] = ch?.id || null)));
        ctx.ok(`Logs ${types.join(', ')} ${E.arrow} ${ch || 'off'}`);
      },
    },
    {
      name: 'badword', aliases: ['blockword', 'bw'], usage: '<add|remove|list|clear> [mots...]', perms: ['ManageGuild'], description: 'Gérer les mots interdits.',
      async run(ctx) {
        const [a, ...w] = ctx.args;
        const words = w.map(x => x.toLowerCase());
        if (a === 'add' && words.length) { config.update(ctx.guild.id, c => c.automod.words = [...new Set([...c.automod.words, ...words])]); ctx.message.delete().catch(() => {}); return ctx.ok(`**${words.length}** mot(s) ajouté(s).`); }
        if (a === 'remove' && words.length) { config.update(ctx.guild.id, c => c.automod.words = c.automod.words.filter(x => !words.includes(x))); return ctx.ok('Retiré.'); }
        if (a === 'clear') { config.update(ctx.guild.id, c => c.automod.words = []); return ctx.ok('Liste vidée.'); }
        if (a === 'list') return ctx.embed(ctx.cfg.automod.words.map(x => `||${x}||`).join(', ') || 'Aucun.', { title: 'Mots interdits' });
        ctx.usage();
      },
    },
    {
      name: 'allowlink', aliases: ['whitelistlink'], usage: '<domaine|list>', perms: ['ManageGuild'], description: 'Autoriser/retirer un domaine pour le filtre de liens.',
      async run(ctx) {
        const d = ctx.args[0]?.toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
        if (!d || d === 'list') return ctx.embed(ctx.cfg.automod.allowedLinks.join('\n') || 'Aucun.', { title: 'Domaines autorisés' });
        const c = config.update(ctx.guild.id, c => { const l = c.automod.allowedLinks; const i = l.indexOf(d); i >= 0 ? l.splice(i, 1) : l.push(d); });
        ctx.ok(`\`${d}\` ${c.automod.allowedLinks.includes(d) ? 'autorisé' : 'retiré'}.`);
      },
    },
    {
      name: 'automodignore', aliases: ['amignore'], usage: '<#salon|@rôle>', perms: ['ManageGuild'], description: 'Faire ignorer (ou plus) un salon ou un rôle par l\'automod.',
      async run(ctx) {
        const ch = ctx.findChannel(ctx.args[0]); const r = !ch && ctx.findRole(ctx.rest());
        if (!ch && !r) return ctx.usage();
        const key = ch ? 'ignoredChannels' : 'ignoredRoles', id = (ch || r).id;
        const c = config.update(ctx.guild.id, c => { const l = c.automod[key]; const i = l.indexOf(id); i >= 0 ? l.splice(i, 1) : l.push(id); });
        ctx.ok(`${ch || r} ${c.automod[key].includes(id) ? 'est ignoré' : 'n\'est plus ignoré'}.`);
      },
    },
    {
      name: 'automodset', aliases: ['amset'], usage: '<spamlimit|spamwindow|mentions|caps|emojis|lines|strikes|duration> <valeur>', perms: ['ManageGuild'], description: 'Régler les seuils de l\'automod.',
      async run(ctx) {
        const map = { spamlimit: 'spamLimit', spamwindow: 'spamWindow', mentions: 'mentionLimit', caps: 'capsPercent', emojis: 'emojiLimit', lines: 'newlineLimit', strikes: 'strikes', duration: 'strikeDuration' };
        const k = map[ctx.args[0]]; let v = ctx.args[1];
        if (!k || !v) return ctx.usage();
        v = k === 'strikeDuration' ? Math.floor((parseDuration(v) || 0) / 1000) : parseInt(v);
        if (!v || v < 1) return ctx.fail('Valeur invalide.');
        config.update(ctx.guild.id, c => (c.automod[k] = v));
        ctx.ok(`${ctx.args[0]} réglé sur **${ctx.args[1]}**.`);
      },
    },
    {
      name: 'whitelist', aliases: ['wl', 'trust'], usage: '<membre|réponse|list>', owner: true, description: 'Ajouter/retirer un membre de la whitelist anti-nuke.',
      async run(ctx) {
        const u = await ctx.targetUser();
        if (!u) return ctx.embed(ctx.cfg.antinuke.whitelist.map(id => `<@${id}> \`${id}\``).join('\n') || 'Personne.', { title: 'Whitelist anti-nuke' });
        const c = config.update(ctx.guild.id, c => { const l = c.antinuke.whitelist; const i = l.indexOf(u.id); i >= 0 ? l.splice(i, 1) : l.push(u.id); });
        ctx.ok(`**${u.tag}** ${c.antinuke.whitelist.includes(u.id) ? 'est dans la whitelist' : 'n\'est plus dans la whitelist'}.`);
      },
    },
    {
      name: 'antinukelimit', aliases: ['anlimit'], usage: '<actions> <secondes>', owner: true, description: 'Seuil de déclenchement de l\'anti-nuke.',
      async run(ctx) {
        const [a, s] = ctx.args.map(Number);
        if (!a || !s) return ctx.usage();
        config.update(ctx.guild.id, c => { c.antinuke.limit = a; c.antinuke.window = s; });
        ctx.ok(`L'anti-nuke se déclenche à **${a}** actions en **${s}s**.`);
      },
    },
    {
      name: 'antiraid', aliases: ['ar'], usage: '<on|off|joins <n> <sec>|age <jours> [kick|ban]>', perms: ['Administrator'], description: 'Configurer l\'anti-raid.',
      async run(ctx) {
        const [a, b, c2] = ctx.args;
        if (a === 'on' || a === 'off') { config.update(ctx.guild.id, c => (c.antiraid.enabled = a === 'on')); return ctx.ok(`Anti-raid ${a === 'on' ? 'activé' : 'désactivé'}.`); }
        if (a === 'joins' && +b && +c2) { config.update(ctx.guild.id, c => { c.antiraid.joinLimit = +b; c.antiraid.joinWindow = +c2; }); return ctx.ok(`Raid = **${b}** arrivées en **${c2}s**.`); }
        if (a === 'age' && !isNaN(+b)) { config.update(ctx.guild.id, c => { c.antiraid.minAge = +b; if (['kick', 'ban'].includes(c2)) c.antiraid.ageAction = c2; }); return ctx.ok(`Âge minimum du compte : **${b} jours**.`); }
        ctx.send(nukePanel(ctx.guild));
      },
    },
    {
      name: 'raidmode', usage: '<on|off>', perms: ['Administrator'], description: 'Expulser chaque nouveau membre tant qu\'il est actif.',
      async run(ctx) {
        const v = ctx.args[0] === 'on' ? true : ctx.args[0] === 'off' ? false : !ctx.cfg.antiraid.raidmode;
        config.update(ctx.guild.id, c => { c.antiraid.raidmode = v; if (v) c.antiraid.enabled = true; });
        ctx.ok(`Mode raid ${v ? 'activé : les nouveaux membres seront expulsés' : 'désactivé'}.`);
      },
    },
    {
      name: 'minage', aliases: ['accountage'], usage: '<jours|0>', perms: ['Administrator'], description: 'Expulser les comptes de moins de X jours.',
      async run(ctx) { const d = parseInt(ctx.args[0]); if (isNaN(d)) return ctx.usage(); config.update(ctx.guild.id, c => { c.antiraid.minAge = d; if (d) c.antiraid.enabled = true; }); ctx.ok(d ? `Les comptes de moins de **${d} jours** sont expulsés.` : 'Vérification de l\'âge des comptes désactivée.'); },
    },
    {
      name: 'verification', aliases: ['setverify'], usage: '<rôle|off>', perms: ['Administrator'], description: 'Définir le rôle donné après la vérification captcha.',
      async run(ctx) {
        if (ctx.args[0] === 'off') { config.update(ctx.guild.id, c => (c.verify.enabled = false)); return ctx.ok('Vérification désactivée.'); }
        const role = ctx.findRole(ctx.rest());
        if (!role) return ctx.usage();
        config.update(ctx.guild.id, c => { c.verify.enabled = true; c.verify.role = role.id; });
        ctx.ok(`Rôle vérifié : ${role}. Poste le panneau avec \`${ctx.prefix}verifypanel\`.`);
      },
    },
    {
      name: 'verifypanel', perms: ['Administrator'], description: 'Poster le bouton de vérification.',
      async run(ctx) {
        if (!ctx.cfg.verify.role) return ctx.fail(`Définis d'abord un rôle : \`${ctx.prefix}verification <rôle>\``);
        ctx.message.delete().catch(() => {});
        ctx.channel.send({ embeds: [embed(`Appuie sur le bouton ci-dessous et résous le captcha pour accéder à **${ctx.guild.name}**.`, { title: 'Vérification' })], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('verify').setLabel('Vérifier').setStyle(ButtonStyle.Secondary))] });
      },
    },
    {
      name: 'security-audit', aliases: ['audit', 'scan'], perms: ['Administrator'], description: 'Scanner les rôles et bots avec des permissions dangereuses.',
      async run(ctx) {
        const danger = ['Administrator', 'ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers', 'KickMembers', 'ManageWebhooks', 'MentionEveryone'];
        const FR = { Administrator: 'Administrateur', ManageGuild: 'Gérer le serveur', ManageRoles: 'Gérer les rôles', ManageChannels: 'Gérer les salons', BanMembers: 'Bannir', KickMembers: 'Expulser', ManageWebhooks: 'Gérer les webhooks', MentionEveryone: 'Mentionner @everyone' };
        const fr = list => list.map(p => FR[p] || p).join(', ');
        const roles = ctx.guild.roles.cache.filter(r => r.id !== ctx.guild.id && danger.some(p => r.permissions.has(p))).sort((a, b) => b.position - a.position);
        await ctx.guild.members.fetch();
        const bots = ctx.guild.members.cache.filter(m => m.user.bot && m.permissions.has('Administrator'));
        const everyone = danger.filter(p => ctx.guild.roles.everyone.permissions.has(p));
        ctx.embed([
          `**Anti-nuke** ${on(ctx.cfg.antinuke.enabled)} ${E.dot} **Automod** ${on(ctx.cfg.automod.enabled)} ${E.dot} **Anti-raid** ${on(ctx.cfg.antiraid.enabled)}`,
          `**Niveau de vérification** ${ctx.guild.verificationLevel} ${E.dot} **2FA pour les modos** ${ctx.guild.mfaLevel ? 'oui' : 'non'}`,
          `\n**Perms dangereuses de @everyone** ${everyone.length ? fr(everyone) : 'aucune'}`,
          `\n**Bots admin (${bots.size})**\n${bots.map(b => `${b.user.tag}`).join(', ') || 'aucun'}`,
          `\n**Rôles dangereux (${roles.size})**\n${roles.map(r => `<@&${r.id}> ${E.dot} ${r.members.size} membres ${E.dot} ${fr(danger.filter(p => r.permissions.has(p)))}`).slice(0, 15).join('\n') || 'aucun'}`,
        ].join('\n'), { title: 'Audit de sécurité' });
      },
    },
  ],
  components: {
    async am(i, [a]) {
      if (!guard(i)) return;
      config.update(i.guild.id, c => {
        if (a === 'toggle') c.automod.enabled = !c.automod.enabled;
        if (a === 'filters') for (const k of Object.keys(FILTERS)) c.automod[k] = i.values.includes(k);
        if (a === 'action') c.automod.strikeAction = i.values[0];
        if (a === 'preset') Object.assign(c.automod, { enabled: true, spam: true, invites: true, mentions: true, badwords: true, zalgo: true, caps: true, emojis: true, newlines: true, links: false, ghostping: true, strikes: 3, strikeAction: 'timeout', strikeDuration: 600 });
      });
      i.update(automodPanel(i.guild));
    },
    async an(i, [a]) {
      if (!ownerGuard(i)) return;
      config.update(i.guild.id, c => {
        if (a === 'toggle') c.antinuke.enabled = !c.antinuke.enabled;
        if (a === 'raid') c.antiraid.enabled = !c.antiraid.enabled;
        if (a === 'modules') for (const k of Object.keys(NUKE)) c.antinuke[k] = i.values.includes(k);
        if (a === 'punish') c.antinuke.punishment = i.values[0];
      });
      i.update(nukePanel(i.guild));
    },
    async logtype(i) {
      if (!guard(i)) return;
      const type = i.values[0];
      i.reply({ embeds: [embed(`Choisis le salon pour les logs **${type}** (vide pour désactiver).`)], ephemeral: true, components: [new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId(`logs:${type}:${i.message.id}`).setChannelTypes(ChannelType.GuildText).setMinValues(0).setMaxValues(1))] });
    },
    async logs(i, [type, panelId]) {
      if (!guard(i)) return;
      config.update(i.guild.id, c => (c.logs[type] = i.values[0] || null));
      i.update({ embeds: [embed(`Logs **${type}** ${E.arrow} ${i.values[0] ? `<#${i.values[0]}>` : 'off'}`)], components: [] });
      const panel = await i.channel.messages.fetch(panelId).catch(() => null);
      panel?.edit(logPanel(i.guild)).catch(() => {});
    },
  },
};
