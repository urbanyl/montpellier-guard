const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { config } = require('../lib/db');
const { embed, E } = require('../lib/util');

const on = v => (v ? '`ON `' : '`OFF`');
function overview(guild) {
  const c = config.get(guild.id);
  const ch = id => (id ? `<#${id}>` : '`—`');
  return embed(null, {
    title: `Configuration · ${guild.name}`,
    fields: [
      ['Préfixe', `\`${c.prefix}\``], ['Automod', on(c.automod.enabled)], ['Anti-nuke', on(c.antinuke.enabled)],
      ['Anti-raid', on(c.antiraid.enabled)], ['Niveaux', on(c.levels.enabled)], ['Vérification', on(c.verify.enabled)],
      ['Bienvenue', ch(c.welcome.channel)], ['Au revoir', ch(c.goodbye.channel)], ['Suggestions', ch(c.suggestions)],
      ['Starboard', ch(c.starboard.channel)], ['Comptage', ch(c.counting.channel)], ['Logs modération', ch(c.logs.mod)],
      ['Rôles modo', c.modRoles.map(r => `<@&${r}>`).join(' ') || '`—`'], ['Autorôles', c.autoroles.map(r => `<@&${r}>`).join(' ') || '`—`'],
      ['Désactivé', c.disabled.map(d => `\`${d}\``).join(' ') || '`—`'],
    ],
  });
}

module.exports = {
  commands: [
    { name: 'settings', aliases: ['config', 'cfg'], perms: ['ManageGuild'], description: 'Vue d\'ensemble de tous les réglages.', run: ctx => ctx.send(overview(ctx.guild)) },
    {
      name: 'setup', aliases: ['panel', 'dashboard'], perms: ['Administrator'], description: 'Panneau de config : installation du serveur en un clic et accès rapide à tous les panneaux.',
      async run(ctx) {
        ctx.send({
          embeds: [embed(`**Config rapide** crée une catégorie privée \`montpellier-logs\` avec les salons de logs, active l'automod avec le preset recommandé, l'anti-raid et l'anti-nuke.\n\nPanneaux : \`${ctx.prefix}automod\` ${E.dot} \`${ctx.prefix}antinuke\` ${E.dot} \`${ctx.prefix}logs\` ${E.dot} \`${ctx.prefix}settings\``, { title: 'MONTPELLIER GUARD · Configuration' })],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('setup:quick').setLabel('Config rapide').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('setup:automod').setLabel('Automod').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('setup:antinuke').setLabel('Anti-nuke').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('setup:logs').setLabel('Logs').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('setup:overview').setLabel('Vue d\'ensemble').setStyle(ButtonStyle.Secondary))],
        });
      },
    },
    {
      name: 'prefix', aliases: ['setprefix'], usage: '<nouveau préfixe>', perms: ['ManageGuild'], description: 'Changer le préfixe.',
      async run(ctx) { const p = ctx.args[0]; if (!p) return ctx.embed(`Préfixe : \`${ctx.prefix}\``); if (p.length > 5) return ctx.fail('5 caractères max.'); config.update(ctx.guild.id, c => (c.prefix = p)); ctx.ok(`Préfixe changé en \`${p}\`.`); },
    },
    {
      name: 'disable', usage: '<commande|catégorie>', perms: ['Administrator'], description: 'Désactiver une commande ou toute une catégorie.',
      async run(ctx) {
        const q = ctx.args[0]?.toLowerCase(); if (!q) return ctx.usage();
        const cmd = ctx.client.commands.get(q) || ctx.client.commands.get(ctx.client.aliases.get(q));
        const cat = [...ctx.client.commands.values()].some(c => c.category === q) ? `cat:${q}` : null;
        const key = cmd?.name || cat;
        if (!key || ['disable', 'enable', 'help'].includes(key)) return ctx.fail('Commande inconnue ou protégée.');
        config.update(ctx.guild.id, c => { if (!c.disabled.includes(key)) c.disabled.push(key); });
        ctx.ok(`\`${key}\` désactivé.`);
      },
    },
    {
      name: 'enable', usage: '<commande|catégorie>', perms: ['Administrator'], description: 'Réactiver une commande ou une catégorie.',
      async run(ctx) {
        const q = ctx.args[0]?.toLowerCase(); if (!q) return ctx.usage();
        const name = ctx.client.commands.get(q)?.name || ctx.client.aliases.get(q);
        config.update(ctx.guild.id, c => (c.disabled = c.disabled.filter(d => d !== name && d !== `cat:${q}`)));
        ctx.ok(`\`${name || q}\` réactivé.`);
      },
    },
    {
      name: 'resetconfig', aliases: ['factoryreset'], owner: true, description: 'Remettre tous les réglages par défaut (les données sont gardées).',
      async run(ctx) {
        const msg = await ctx.send({ embeds: [embed('Réinitialiser tous les réglages ? Les niveaux, l\'économie et les sanctions sont gardés.')], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('y').setLabel('Réinitialiser').setStyle(ButtonStyle.Danger), new ButtonBuilder().setCustomId('n').setLabel('Annuler').setStyle(ButtonStyle.Secondary))] });
        const i = await msg.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 30000 }).catch(() => null);
        if (i?.customId !== 'y') return msg.edit({ embeds: [embed('Annulé.')], components: [] });
        config.reset(ctx.guild.id);
        i.update({ embeds: [embed('Réglages réinitialisés.')], components: [] });
      },
    },
  ],
  components: {
    async setup(i, [a]) {
      if (!i.memberPermissions.has(P.Administrator)) return i.reply({ embeds: [embed('Réservé aux administrateurs.')], ephemeral: true });
      if (['automod', 'antinuke', 'logs'].includes(a)) return i.reply(await panelOf(a, i));
      if (a === 'overview') return i.reply({ embeds: [overview(i.guild)], ephemeral: true });
      if (a === 'quick') {
        await i.deferReply({ ephemeral: true });
        const g = i.guild;
        const cat = await g.channels.create({ name: 'montpellier-logs', type: ChannelType.GuildCategory, permissionOverwrites: [{ id: g.id, deny: [P.ViewChannel] }, { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles] }] });
        const made = {};
        for (const t of ['mod', 'message', 'member', 'voice', 'server', 'automod']) made[t] = (await g.channels.create({ name: `${t}-logs`, parent: cat.id })).id;
        config.update(g.id, c => {
          c.logs = made;
          Object.assign(c.automod, { enabled: true, spam: true, invites: true, mentions: true, badwords: true, zalgo: true, caps: true, emojis: true, newlines: true, ghostping: true });
          c.antiraid.enabled = true; c.antinuke.enabled = true;
        });
        i.editReply({ embeds: [embed(`Configuration terminée.\n${Object.entries(made).map(([k, v]) => `**${k}** ${E.arrow} <#${v}>`).join('\n')}\n\nAutomod, anti-raid et anti-nuke sont activés.`)] });
      }
    },
  },
};

async function panelOf(name, i) {
  // run the panel command against a fake context to capture its payload
  let payload;
  const cmd = i.client.commands.get(name);
  await cmd.run({ guild: i.guild, send: p => (payload = p) });
  return payload;
}
