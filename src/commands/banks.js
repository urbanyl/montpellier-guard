// Open a bank account, look at your bank app, switch banks.
const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { members } = require('../lib/db');
const { embed } = require('../lib/util');
const B = require('../lib/banking');

const base = { category: 'economy' };
const FEE = 699;
const list = () => Object.entries(B.BANKS).map(([k, b]) => `**${b.name}** · \`${k}\``).join('\n');
const menu = id => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(id).setPlaceholder('Choisis ta banque')
  .addOptions(Object.entries(B.BANKS).map(([k, b]) => ({ label: b.name, value: k }))));

async function pickBank(ctx, title) {
  const key = B.findBank(ctx.args.join(' '));
  if (key) return { key };
  if (ctx.args.length) { ctx.fail(`Banque inconnue. Au choix :\n${list()}`); return null; }
  const msg = await ctx.send({ embeds: [embed('Choisis ta banque dans le menu.', { title })], components: [menu('bank')] });
  const i = await msg?.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 60000 }).catch(() => null);
  if (!i) { msg?.edit({ components: [] }).catch(() => {}); return null; }
  return { key: i.values[0], i, msg };
}

module.exports = [
  {
    ...base, name: 'createaccount', aliases: ['openaccount', 'ouvrircompte', 'newbank'], usage: '[revolut|cashapp|creditagricole|caissedepargne|hellobank]', cooldown: 5,
    description: 'Ouvre un compte en banque. Obligatoire pour déposer ou retirer.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, had = B.account(g, u);
      if (had) return ctx.fail(`T'as déjà un compte chez **${B.BANKS[had.key].name}**. Pour changer : \`${ctx.prefix}switchbank\`.`);
      const p = await pickBank(ctx, 'Ouvrir un compte'); if (!p) return;
      const acc = B.open(g, u, p.key);
      const payload = { content: `Compte ouvert chez **${B.BANKS[p.key].name}**.${acc.bonus ? ` Cadeau de bienvenue : **+${acc.bonus} ${ctx.cfg.economy.currency}** sur ton compte.` : ''} Tu peux maintenant faire \`${ctx.prefix}deposit\`.`, embeds: [], components: [], files: [await B.card(ctx, ctx.member)] };
      return p.i ? p.i.update(payload) : ctx.send(payload);
    },
  },
  {
    ...base, name: 'switchbank', aliases: ['changebank', 'changerbanque'], usage: '[banque]', cooldown: 10, description: 'Change de banque (frais : 699 €). Ton argent suit.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, had = B.account(g, u);
      if (!had) return ctx.fail(`T'as pas de compte. Ouvre-en un avec \`${ctx.prefix}createaccount\`.`);
      const fee = () => { const r = members.get(g, u); return r.bank + r.wallet >= FEE; };
      if (!fee()) return ctx.fail(`Changer de banque coûte **${FEE} ${ctx.cfg.economy.currency}**. T'as pas assez.`);
      const p = await pickBank(ctx, `Changer de banque (frais : ${FEE} ${ctx.cfg.economy.currency})`); if (!p) return;
      if (p.key === had.key) { const t = `T'es déjà chez **${B.BANKS[p.key].name}**.`; return p.i ? p.i.update({ content: t, embeds: [], components: [] }) : ctx.fail(t); }
      if (!fee()) { const t = "T'as plus assez pour les frais."; return p.i ? p.i.update({ content: t, embeds: [], components: [] }) : ctx.fail(t); }
      const r = members.get(g, u), fromBank = Math.min(r.bank, FEE);
      members.set(g, u, { bank: r.bank - fromBank, wallet: r.wallet - (FEE - fromBank) });
      B.open(g, u, p.key);
      B.log(g, u, 'fee', -FEE);
      const payload = { content: `Bienvenue chez **${B.BANKS[p.key].name}**. Frais de changement : **-${FEE} ${ctx.cfg.economy.currency}**. Ton solde a été transféré.`, embeds: [], components: [], files: [await B.card(ctx, ctx.member)] };
      return p.i ? p.i.update(payload) : ctx.send(payload);
    },
  },
  {
    ...base, name: 'bankapp', aliases: ['banque', 'monapp', 'appbank', 'compte'], usage: '[membre|réponse]', cooldown: 3, description: 'Ouvre ton appli bancaire.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      if (!B.account(ctx.guild.id, m.id)) return ctx.fail(m.id === ctx.author.id ? `T'as pas de compte. Ouvre-en un avec \`${ctx.prefix}createaccount\`.` : `${m.displayName} n'a pas de compte en banque.`);
      B.panel(ctx, m, 'bank');
    },
  },
  {
    ...base, name: 'closeaccount', aliases: ['fermercompte'], cooldown: 10, description: 'Ferme ton compte. Tout ton solde bancaire repasse en cash.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, acc = B.account(g, u);
      if (!acc) return ctx.fail('T\'as pas de compte.');
      const r = members.get(g, u);
      members.set(g, u, { wallet: r.wallet + r.bank, bank: 0 });
      B.close(g, u);
      ctx.ok(`Compte **${B.BANKS[acc.key].name}** fermé. Ton solde est repassé en cash.`);
    },
  },
];
