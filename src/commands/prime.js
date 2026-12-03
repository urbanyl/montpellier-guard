// Bounties: +prime puts money on someone's head, +kill tries to claim it with a reflex duel.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { members } = require('../lib/db');
const { fmtNum, embed } = require('../lib/util');
const { parseAmount } = require('./economy');
const { wantedPoster } = require('../lib/wanted');

const MIN = 100;
const hunting = new Set(); // targets currently being hunted
const lastHunt = new Map(); // hunter -> ts of last real attempt
const REST = 5 * 60 * 1000;
const cur = ctx => ctx.cfg.economy.currency;
const $ = (ctx, n) => `${fmtNum(Math.floor(n))} ${cur(ctx)}`;
const bounties = (g, u) => members.get(g, u).data.bounty || [];
const total = list => list.reduce((a, b) => a + b.a, 0);

async function poster(ctx, m) {
  const list = bounties(ctx.guild.id, m.id);
  return wantedPoster({ user: m.user || m, name: m.displayName, amount: total(list), currency: cur(ctx), count: list.length });
}

module.exports = [
  {
    name: 'prime', aliases: ['bounty', 'wanted'], usage: '<@joueur> [montant]', category: 'casino', cooldown: 5,
    description: 'Met une prime sur la tête d\'un joueur (ou montre la sienne). N\'importe qui peut la gagner avec +kill.',
    async run(ctx) {
      const g = ctx.guild.id, target = ctx.message.mentions.members.first();
      if (!target) return ctx.usage();
      const raw = ctx.args.find(a => !/^<@!?\d+>$/.test(a));
      if (!raw) {
        if (!bounties(g, target.id).length) return ctx.fail(`Y a aucune prime sur ${target.displayName}.`);
        return ctx.send({ files: [await poster(ctx, target)] });
      }
      if (target.user.bot) return ctx.fail('Tu peux pas mettre de prime sur un bot.');
      if (target.id === ctx.author.id) return ctx.fail('Une prime sur ta propre tête ? T\'es fou.');
      const w = members.get(g, ctx.author.id).wallet, a = parseAmount(raw, w);
      if (!a || isNaN(a)) return ctx.usage();
      if (a < MIN) return ctx.fail(`La prime minimum, c'est ${$(ctx, MIN)}.`);
      if (a > w) return ctx.fail(`T'as que ${$(ctx, w)} en cash.`);
      members.add(g, ctx.author.id, 'wallet', -a);
      members.data(g, target.id, d => { d.bounty = [...(d.bounty || []), { by: ctx.author.id, a, t: Date.now() }]; });
      const sum = total(bounties(g, target.id));
      return ctx.send({
        content: `${ctx.author} met **${$(ctx, a)}** sur la tête de ${target}. Prime totale : **${$(ctx, sum)}**. Pour la gagner : \`${ctx.prefix}kill @${target.displayName}\`.`,
        files: [await poster(ctx, target)], allowedMentions: { users: [target.id] },
      });
    },
  },
  {
    name: 'kill', aliases: ['chasse', 'hunt'], usage: '<@joueur>', category: 'casino', cooldown: 3,
    description: 'Traque un joueur qui a une prime. Gagne le duel de réflexe et la prime est à toi.',
    async run(ctx) {
      const g = ctx.guild.id, me = ctx.author.id, target = ctx.message.mentions.members.first();
      if (!target) return ctx.usage();
      if (target.id === me) return ctx.fail('Tu peux pas te kill toi-même.');
      const claim = bounties(g, target.id).filter(b => b.by !== me);
      if (!claim.length) return ctx.fail(bounties(g, target.id).length ? 'Tu peux pas toucher ta propre prime.' : `Y a aucune prime sur ${target.displayName}.`);
      const left = (lastHunt.get(`${g}:${me}`) || 0) + REST - Date.now();
      if (left > 0) return ctx.fail(`Tu dois te faire oublier encore **${Math.ceil(left / 60000)} min** avant de rechasser.`);
      if (hunting.has(`${g}:${target.id}`)) return ctx.fail(`Quelqu'un traque déjà ${target.displayName}.`);
      hunting.add(`${g}:${target.id}`); lastHunt.set(`${g}:${me}`, Date.now());
      try {
        // reflex duel: 4 buttons, one becomes "TIRE" after a random delay, click it fast
        const decoys = ['🍕 Kebab', '🛴 Trott', '📱 Tel', '🚬 Clope', '🍺 Bière', '🧢 Casquette'].sort(() => Math.random() - 0.5).slice(0, 3);
        const shot = Math.floor(Math.random() * 4);
        const labels = [...decoys]; labels.splice(shot, 0, '🔫 TIRE');
        const row = live => new ActionRowBuilder().addComponents(labels.map((l, i) => new ButtonBuilder().setCustomId(`k${i}`)
          .setLabel(live ? l : '…').setStyle(live && i === shot ? ButtonStyle.Danger : ButtonStyle.Secondary).setDisabled(!live)));
        const msg = await ctx.send({ embeds: [embed(`Tu traques **${target.displayName}** dans les ruelles de la Paillade...\nQuand le **🔫 TIRE** apparaît, clique dessus direct. Pas sur autre chose.`, { title: `Chasse à la prime · ${$(ctx, total(claim))}` })], components: [row(false)] });
        if (!msg) return;
        await new Promise(r => setTimeout(r, 1500 + Math.random() * 3500));
        await msg.edit({ components: [row(true)] });
        const shownAt = Date.now();
        const i = await msg.awaitMessageComponent({ filter: x => x.user.id === me, time: 2200 }).catch(() => null);
        const fast = i && Date.now() - shownAt <= 2200, hit = fast && i.customId === `k${shot}`;
        const done = (text, title) => (i ? i.update({ embeds: [embed(text, { title })], components: [] }) : msg.edit({ embeds: [embed(text, { title })], components: [] })).catch(() => {});
        if (!hit) {
          return done(i ? `T'as cliqué sur le mauvais truc. **${target.displayName}** s'est barré en trott, la prime reste sur sa tête.` : `Trop lent. **${target.displayName}** t'a vu venir et s'est évaporé.`, 'Raté');
        }
        // success: the hunter takes every bounty he didn't post; each poster also robs the target a little
        const prize = total(claim);
        members.data(g, target.id, d => { d.bounty = (d.bounty || []).filter(b => b.by === me); if (!d.bounty.length) delete d.bounty; });
        members.add(g, me, 'wallet', prize);
        const lines = [];
        for (const by of [...new Set(claim.map(b => b.by))]) {
          const tw = members.get(g, target.id).wallet, cap = total(claim.filter(b => b.by === by));
          const take = Math.min(Math.floor(tw * (0.05 + Math.random() * 0.1)), cap);
          if (take > 0) { members.add(g, target.id, 'wallet', -take); members.add(g, by, 'wallet', take); lines.push(`<@${by}> récupère **${$(ctx, take)}** dans les poches de ${target.displayName}.`); }
        }
        return done(`**${ctx.member.displayName}** a serré **${target.displayName}** en ${((Date.now() - shownAt) / 1000).toFixed(2)} s.\nPrime encaissée : **${$(ctx, prize)}**.${lines.length ? '\n' + lines.join('\n') : ''}`, 'Prime encaissée');
      } finally { hunting.delete(`${g}:${target.id}`); }
    },
  },
];
