const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { embed, fmtDuration, E, permName } = require('../lib/util');

const LABELS = {
  moderation: 'Modération', protection: 'Protection', config: 'Configuration', levels: 'Niveaux & stats', economy: 'Économie',
  casino: 'Casino', community: 'Communauté', utility: 'Utilitaires', fun: 'Fun', actions: 'Actions', estate: 'Immobilier', help: 'Info',
};

function categories(client) {
  const map = new Map();
  for (const c of client.commands.values()) { if (!map.has(c.category)) map.set(c.category, []); map.get(c.category).push(c); }
  return map;
}
function home(client, prefix) {
  const cats = categories(client);
  return embed(
    `Préfixe \`${prefix}\` ${E.dot} **${client.commands.size}** commandes\nRéponds au message de quelqu'un avec une commande pour le cibler, ex : réponse + \`${prefix}ban spam\`.\n\n` +
    [...cats].map(([k, v]) => `**${LABELS[k] || k}** ${E.dot} ${v.length}`).join('\n') +
    `\n\n\`${prefix}help <commande>\` pour les détails`,
    { title: 'MONTPELLIER GUARD', thumb: client.user.displayAvatarURL() },
  );
}
function menu(client, uid) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`helpmenu:${uid}`).setPlaceholder('Choisis une catégorie')
    .addOptions([{ label: 'Accueil', value: 'home' }, ...[...categories(client).keys()].map(k => ({ label: LABELS[k] || k, value: k, description: `${categories(client).get(k).length} commandes` }))]));
}

module.exports = {
  commands: [
    {
      name: 'help', aliases: ['h', 'commands', 'cmds'], usage: '[commande|catégorie]', description: 'Panneau d\'aide interactif.',
      async run(ctx) {
        const q = ctx.args[0]?.toLowerCase();
        if (q) {
          const c = ctx.client.commands.get(q) || ctx.client.commands.get(ctx.client.aliases.get(q));
          if (c) return ctx.send(embed(c.description || '—', { title: `${ctx.prefix}${c.name}`, fields: [['Utilisation', `\`${ctx.prefix}${c.name} ${c.usage || ''}\``, false], ['Alias', c.aliases?.map(a => `\`${a}\``).join(' ') || '—'], ['Catégorie', LABELS[c.category] || c.category], ['Permissions', c.perms?.map(permName).join(', ') || 'Tout le monde'], ...(c.cooldown ? [['Cooldown', fmtDuration(c.cooldown * 1000)]] : [])] }));
          const cat = categories(ctx.client).get(q);
          if (cat) return ctx.send(embed(cat.map(c => `\`${c.name}\``).join(' '), { title: LABELS[q] || q }));
          return ctx.fail('Commande introuvable.');
        }
        ctx.send({ embeds: [home(ctx.client, ctx.prefix)], components: [menu(ctx.client, ctx.author.id)] });
      },
    },
    {
      name: 'ping', aliases: ['latency'], description: 'Latence du bot.',
      async run(ctx) {
        const t = Date.now();
        const m = await ctx.send(embed('Ping en cours...'));
        m?.edit({ embeds: [embed(`Gateway **${ctx.client.ws.ping}ms** ${E.dot} Aller-retour **${Date.now() - t}ms**`)] });
      },
    },
    {
      name: 'uptime', description: 'Depuis combien de temps le bot est en ligne.',
      async run(ctx) { ctx.embed(`En ligne depuis **${fmtDuration(Date.now() - ctx.client.startedAt)}**.`); },
    },
  ],
  components: {
    async helpmenu(i, [uid]) {
      if (i.user.id !== uid) return i.reply({ embeds: [embed('Lance la commande help toi-même.')], ephemeral: true });
      const { config } = require('../lib/db');
      const prefix = config.get(i.guild.id).prefix;
      const v = i.values[0];
      if (v === 'home') return i.update({ embeds: [home(i.client, prefix)] });
      const list = categories(i.client).get(v) || [];
      i.update({ embeds: [embed(list.map(c => `\`${prefix}${c.name}\` ${E.dot} ${c.description || ''}`).join('\n').slice(0, 4000), { title: `${LABELS[v] || v} · ${list.length}` })] });
    },
  },
};
