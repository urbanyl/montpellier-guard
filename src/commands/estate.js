// Real estate: buy, customize, collect passive income, rent out, visit.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');
const { members } = require('../lib/db');
const { embed, fmtNum, compact, fmtDuration } = require('../lib/util');
const E = require('../lib/estate');
const { render } = require('../lib/estateArt');
const { parseAmount } = require('./economy');

const MAX_OWNED = 25;
const base = { category: 'estate' };
const cur = ctx => ctx.cfg.economy.currency;
const $ = (ctx, n) => `${fmtNum(Math.floor(n))} ${cur(ctx)}`;
const $c = (ctx, n) => `${compact(n)} ${cur(ctx)}`;
const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row = (...c) => new ActionRowBuilder().addComponents(...c);
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const withImg = (e, file) => { e.setImage(`attachment://${file.name}`); return { embeds: [e], files: [file] }; };

function findType(q) {
  q = norm(q);
  if (!q) return null;
  if (E.TYPES[q]) return q;
  return Object.keys(E.TYPES).find(k => k.startsWith(q)) || Object.keys(E.TYPES).find(k => norm(E.TYPES[k].name).includes(q)) || null;
}
/** Pay from cash first, then bank. */
function spend(g, u, amount) {
  const m = members.get(g, u);
  if (m.wallet + m.bank < amount) return false;
  const fromWallet = Math.min(m.wallet, amount);
  members.add(g, u, 'wallet', -fromWallet);
  if (amount > fromWallet) members.add(g, u, 'bank', -(amount - fromWallet));
  return true;
}
const funds = (g, u) => { const m = members.get(g, u); return m.wallet + m.bank; };

async function names(ctx, ids) {
  const uniq = [...new Set(ids.filter(Boolean))];
  const got = uniq.length ? await ctx.guild.members.fetch({ user: uniq }).catch(() => null) : null;
  return id => got?.get(id)?.displayName || 'Quelqu\'un';
}
async function card(ctx, p) {
  const name = await names(ctx, [p.owner, E.tenantOf(p)?.id]);
  return render(p, { owner: name(p.owner), tenant: E.tenantOf(p) ? name(E.tenantOf(p).id) : null });
}
function getOwned(ctx, id, { owner = true } = {}) {
  const p = E.get(ctx.guild.id, parseInt(String(id || '').replace('#', '')));
  if (!p) { ctx.fail(`Aucun bien avec ce numéro. Regarde \`${ctx.prefix}properties\`.`); return null; }
  if (owner && p.owner !== ctx.author.id) { ctx.fail('Ce bien ne t\'appartient pas.'); return null; }
  return p;
}
function details(ctx, p, nameOf) {
  const t = E.TYPES[p.type], ten = E.tenantOf(p);
  return embed(null, {
    title: `#${p.id} · ${E.label(p)}`,
    fields: [
      ['Propriétaire', `<@${p.owner}>`], ['Type', `${t.name}\n${E.CATS[t.cat].label}`], ['Valeur', $c(ctx, E.value(p))],
      ['Revenus', `${$c(ctx, E.perHour(p))}/h`], ['Bonus', `+${E.bonus(p).toFixed(1)} %`], ['En attente', $c(ctx, E.pending(p))],
      ['Visites', fmtNum(p.visits || 0)], ['J\'aime', fmtNum(p.likes?.length || 0)],
      ['Habitant', t.home ? (ten ? `<@${ten.id}> jusqu'à <t:${Math.floor(ten.until / 1000)}:R>` : p.lease ? `À louer · ${$(ctx, p.lease)}/jour` : members.get(ctx.guild.id, p.owner).data.home === p.id ? 'Le proprio' : 'Personne') : 'Pas un logement'],
    ],
    footer: t.home ? `Les habitants gagnent +${t.home} % sur le travail · ${E.variantCount(p.type)} options de perso` : `${E.variantCount(p.type)} options de perso`,
  });
}

// ---------- customization panel ----------
function slotMenu(p, slot) {
  return new StringSelectMenuBuilder().setCustomId('slot').setPlaceholder('Choisis quoi personnaliser')
    .addOptions(E.slotsFor(p.type).map(s => ({ label: E.SLOTS[s].label, value: s, description: `Actuel : ${E.opt(s, p.custom[s]).name}`.slice(0, 100), default: s === slot })));
}
function optionMenu(ctx, p, slot) {
  return new StringSelectMenuBuilder().setCustomId('opt').setPlaceholder(E.SLOTS[slot].label)
    .addOptions(E.optionsFor(p.type, slot).slice(0, 25).map(x => {
      const cost = E.optionCost(p, slot, x.key);
      return { label: x.name, value: x.key, default: p.custom[slot] === x.key, description: `${cost ? $c(ctx, cost) : 'Gratuit'}${x.bonus ? ` · +${x.bonus} % de revenus` : ''}`.slice(0, 100) };
    }));
}
async function customizePanel(ctx, p, startSlot) {
  let slot = startSlot || E.slotsFor(p.type)[0];
  const view = async (note = '') => withImg(embed(`${note ? `${note}\n` : ''}Choisis un élément, puis un style. Les améliorations payantes augmentent les revenus. Cash d'abord, puis banque.`, { title: `Personnaliser #${p.id} · ${E.label(p)}`, footer: `Bonus +${E.bonus(p).toFixed(1)} % · ${E.variantCount(p.type)} options` }), await card(ctx, p));
  const comps = () => [row(slotMenu(p, slot)), row(optionMenu(ctx, p, slot)), row(btn('done', 'Terminé', ButtonStyle.Success))];
  const msg = await ctx.send({ ...(await view()), components: comps() });
  if (!msg) return;
  const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 300000 });
  col.on('collect', async i => {
    if (i.customId === 'done') { col.stop(); return i.update({ components: [] }); }
    if (i.customId === 'slot') { slot = i.values[0]; return i.update({ components: comps() }); }
    const key = i.values[0], fresh = E.get(ctx.guild.id, p.id);
    if (!fresh || fresh.owner !== ctx.author.id) { col.stop(); return i.update({ components: [] }); }
    p = fresh;
    if (p.custom[slot] === key) return i.deferUpdate();
    const cost = E.optionCost(p, slot, key);
    if (cost && !spend(ctx.guild.id, ctx.author.id, cost)) return i.reply({ content: `Ça coûte ${$(ctx, cost)}. Tu as ${$(ctx, funds(ctx.guild.id, ctx.author.id))}.`, flags: 64 });
    p.custom[slot] = key; p.spent = (p.spent || 0) + cost;
    E.save(ctx.guild.id, p);
    await i.deferUpdate();
    msg.edit({ ...(await view(`**${E.SLOTS[slot].label}** : **${E.opt(slot, key).name}**${cost ? ` pour ${$(ctx, cost)}` : ''}.`)), attachments: [], components: comps() }).catch(() => {});
  });
  col.on('end', (_, r) => { if (r !== 'user') msg.edit({ components: [] }).catch(() => {}); });
}

module.exports = [
  {
    ...base, name: 'realestate', aliases: ['immo', 'estates', 'propertyshop', 'agency'], usage: '[catégorie]', description: 'Agence immobilière : tous les biens à vendre.',
    async run(ctx) {
      const cats = Object.keys(E.CATS);
      let cat = cats.find(c => c.startsWith(norm(ctx.args[0]))) || cats.find(c => ctx.args[0] && norm(E.CATS[c].label).startsWith(norm(ctx.args[0]))) || 'apartment';
      const page = () => {
        const lines = Object.entries(E.TYPES).filter(([, t]) => t.cat === cat).map(([k, t]) => {
          const ph = Math.floor(t.price * E.CATS[cat].yield);
          return `**${t.name}** · ${$c(ctx, t.price)}\n+${$c(ctx, ph)}/h${t.home ? ` · logement +${t.home} % sur le travail` : ''} · \`${ctx.prefix}buyproperty ${k}\``;
        });
        return embed(lines.join('\n\n'), { title: `Agence · ${E.CATS[cat].label}`, footer: 'Les revenus s\'accumulent pendant 48 h, encaisse-les avec +collectprops. Les améliorations et les j\'aime les augmentent.' });
      };
      const menu = () => [row(new StringSelectMenuBuilder().setCustomId('cat').addOptions(cats.map(c => ({ label: E.CATS[c].label, value: c, default: c === cat }))))];
      const msg = await ctx.send({ embeds: [page()], components: menu() });
      if (!msg) return;
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 120000 });
      col.on('collect', i => { cat = i.values[0]; i.update({ embeds: [page()], components: menu() }); });
      col.on('end', () => msg.edit({ components: [] }).catch(() => {}));
    },
  },
  {
    ...base, name: 'buyproperty', aliases: ['buyprop', 'buyhouse', 'buyestate'], usage: '<type> [nom]', cooldown: 3, description: 'Acheter un bien. Payé en cash, puis avec la banque.',
    async run(ctx) {
      const type = findType(ctx.args[0]);
      if (!type) return ctx.fail(`Bien inconnu. Regarde \`${ctx.prefix}realestate\`.`);
      const g = ctx.guild.id, u = ctx.author.id, t = E.TYPES[type];
      if (E.ownedBy(g, u).length >= MAX_OWNED) return ctx.fail(`Tu possèdes déjà ${MAX_OWNED} biens. Vends-en un d'abord.`);
      if (!spend(g, u, t.price)) return ctx.fail(`**${t.name}** coûte ${$(ctx, t.price)}. Tu as ${$(ctx, funds(g, u))} (cash + banque).`);
      const name = ctx.args.slice(1).join(' ').replace(/[^\p{L}\p{N} '\-.&!]/gu, '').trim().slice(0, 32) || null;
      const p = E.create(g, u, type, name);
      ctx.send(withImg(embed(`Tu as acheté **${E.label(p)}** pour **${$(ctx, t.price)}**.\nIl rapporte **${$c(ctx, E.perHour(p))}/h**. Personnalise-le avec \`${ctx.prefix}customize ${p.id}\`.`, { title: `Bien #${p.id}` }), await card(ctx, p)));
    },
  },
  {
    ...base, name: 'properties', aliases: ['props', 'myprops', 'portfolio', 'myproperties'], usage: '[membre|réponse]', description: 'Les biens d\'un membre.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const list = E.ownedBy(ctx.guild.id, m.id);
      if (!list.length) return ctx.fail(`${m.id === ctx.author.id ? 'Tu ne possèdes' : `${m.displayName} ne possède`} rien pour l'instant. Regarde \`${ctx.prefix}realestate\`.`);
      const total = list.reduce((a, p) => a + E.value(p), 0), hour = list.reduce((a, p) => a + E.perHour(p), 0), pend = list.reduce((a, p) => a + E.pending(p), 0);
      const lines = list.map(p => {
        const ten = E.tenantOf(p);
        return `\`#${p.id}\` **${E.label(p)}** · ${$c(ctx, E.value(p))} · +${$c(ctx, E.perHour(p))}/h${ten ? ` · loué par <@${ten.id}>` : p.lease ? ` · à louer ${$c(ctx, p.lease)}/jour` : ''}`;
      });
      ctx.send(embed(`${lines.join('\n')}\n\nValeur **${$c(ctx, total)}** · Revenus **${$c(ctx, hour)}/h** · En attente **${$c(ctx, pend)}**`, { title: `Biens de ${m.displayName}`, footer: `${ctx.prefix}property <numéro> pour en voir un` }));
    },
  },
  {
    ...base, name: 'property', aliases: ['prop', 'viewprop', 'building'], usage: '<numéro>', cooldown: 2, description: 'Voir un bien.',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0], { owner: false }); if (!p) return;
      ctx.send(withImg(details(ctx, p), await card(ctx, p)));
    },
  },
  {
    ...base, name: 'collectprops', aliases: ['collectrent', 'propincome', 'passive', 'cprops'], cooldown: 5, description: 'Encaisser les revenus passifs de tous tes biens.',
    async run(ctx) {
      const g = ctx.guild.id, list = E.ownedBy(g, ctx.author.id);
      if (!list.length) return ctx.fail('Tu ne possèdes aucun bien.');
      let total = 0; const parts = [];
      for (const p of list) { const v = E.pending(p); if (v > 0) { total += v; parts.push([E.label(p), v]); p.last = Date.now(); E.save(g, p); } }
      if (!total) return ctx.fail('Rien à encaisser pour l\'instant.');
      members.add(g, ctx.author.id, 'wallet', total);
      parts.sort((a, b) => b[1] - a[1]);
      ctx.send(embed(`${parts.slice(0, 8).map(([n, v]) => `${n} · **${$c(ctx, v)}**`).join('\n')}${parts.length > 8 ? `\n…et ${parts.length - 8} de plus` : ''}\n\nEncaissé : **${$(ctx, total)}**.`, { title: 'Revenus immobiliers', footer: `Les revenus arrêtent de s'accumuler après ${E.MAX_HOURS} h, repasse régulièrement.` }));
    },
  },
  {
    ...base, name: 'customize', aliases: ['custom', 'decorate', 'renovate', 'design'], usage: '<numéro> [élément] [style]', description: 'Personnaliser un bien : couleurs, toit, fenêtres, piscine, jardin, voitures, éclairage...',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0]); if (!p) return;
      const slot = E.slotsFor(p.type).find(s => norm(s) === norm(ctx.args[1]) || norm(E.SLOTS[s].label).startsWith(norm(ctx.args[1] || '#')));
      if (ctx.args[1] && !slot) return ctx.fail('Éléments modifiables : ' + E.slotsFor(p.type).map(s => '`' + s + '`').join(' '));
      if (slot && ctx.args[2]) {
        const q = norm(ctx.args.slice(2).join(' '));
        const x = E.optionsFor(p.type, slot).find(o => norm(o.key) === q || norm(o.name).startsWith(q));
        if (!x) return ctx.fail(`Options pour ${E.SLOTS[slot].label} : ${E.optionsFor(p.type, slot).map(o => `\`${o.key}\``).join(' ')}`);
        const cost = E.optionCost(p, slot, x.key);
        if (cost && !spend(ctx.guild.id, ctx.author.id, cost)) return ctx.fail(`Ça coûte ${$(ctx, cost)}.`);
        p.custom[slot] = x.key; p.spent = (p.spent || 0) + cost; E.save(ctx.guild.id, p);
        return ctx.send(withImg(embed(`**${E.SLOTS[slot].label}** : **${x.name}**${cost ? ` pour ${$(ctx, cost)}` : ''}.`), await card(ctx, p)));
      }
      customizePanel(ctx, p, slot);
    },
  },
  {
    ...base, name: 'renameprop', aliases: ['propname', 'nameprop'], usage: '<numéro> <nom>', description: 'Renommer un bien (affiché sur les enseignes).',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0]); if (!p) return;
      const name = ctx.args.slice(1).join(' ').replace(/[^\p{L}\p{N} '\-.&!]/gu, '').trim().slice(0, 32);
      if (!name) return ctx.usage();
      p.name = name; E.save(ctx.guild.id, p);
      ctx.ok(`Le bien #${p.id} s'appelle maintenant **${name}**.`);
    },
  },
  {
    ...base, name: 'sellproperty', aliases: ['sellprop', 'sellhouse'], usage: '<numéro>', description: 'Vendre un bien à 70 % de sa valeur.',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0]); if (!p) return;
      const price = Math.floor(E.value(p) * 0.7), pend = E.pending(p);
      const msg = await ctx.send({ embeds: [embed(`Vendre **${E.label(p)}** pour **${$(ctx, price)}**${pend ? ` (+${$(ctx, pend)} de revenus en attente)` : ''} ?${E.tenantOf(p) ? '\nLe locataire actuel sera remboursé et devra partir.' : ''}`)], components: [row(btn('yes', 'Vendre', ButtonStyle.Danger), btn('no', 'Garder'))] });
      const i = await msg?.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 30000 }).catch(() => null);
      if (!i || i.customId === 'no') return msg?.edit({ embeds: [embed('Tu le gardes.')], components: [] });
      const fresh = E.get(ctx.guild.id, p.id);
      if (!fresh || fresh.owner !== ctx.author.id) return i.update({ embeds: [embed('Déjà vendu.')], components: [] });
      const ten = E.tenantOf(fresh);
      if (ten) { const refund = Math.floor(ten.rent * Math.max(0, (ten.until - Date.now()) / 864e5)); if (refund) members.add(ctx.guild.id, ten.id, 'wallet', refund); members.data(ctx.guild.id, ten.id, d => { if (d.home === fresh.id) delete d.home; }); }
      members.data(ctx.guild.id, ctx.author.id, d => { if (d.home === fresh.id) delete d.home; });
      E.remove(ctx.guild.id, fresh.id);
      members.add(ctx.guild.id, ctx.author.id, 'wallet', price + E.pending(fresh));
      i.update({ embeds: [embed(`Tu as vendu **${E.label(fresh)}** pour **${$(ctx, price)}**.`)], components: [] });
    },
  },
  {
    ...base, name: 'lease', aliases: ['rentout', 'setrent'], usage: '<numéro> <loyer par jour|off>', description: 'Mettre un logement en location pour les autres joueurs.',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0]); if (!p) return;
      if (!E.TYPES[p.type].home) return ctx.fail('Seuls les logements (appartements, maisons, villas, yacht, île, tour) peuvent être loués aux joueurs.');
      if (/^(off|stop|none|0)$/i.test(ctx.args[1] || '')) { p.lease = null; E.save(ctx.guild.id, p); return ctx.ok(`**${E.label(p)}** n'est plus à louer.${E.tenantOf(p) ? ' Le bail en cours va jusqu\'à son terme.' : ''}`); }
      const rent = parseAmount(ctx.args[1], 0);
      if (!rent || rent < 1) return ctx.usage();
      p.lease = rent; E.save(ctx.guild.id, p);
      ctx.ok(`**${E.label(p)}** est à louer pour **${$(ctx, rent)}/jour**. Les joueurs le voient dans \`${ctx.prefix}rentals\`.`);
    },
  },
  {
    ...base, name: 'rentals', aliases: ['forrent', 'rentmarket', 'locations'], description: 'Les logements que tu peux louer à d\'autres joueurs.',
    async run(ctx) {
      const list = E.all(ctx.guild.id).filter(p => p.lease && !E.tenantOf(p)).sort((a, b) => a.lease - b.lease).slice(0, 15);
      if (!list.length) return ctx.fail('Aucun logement à louer pour le moment.');
      ctx.send(embed(list.map(p => `\`#${p.id}\` **${E.label(p)}** · <@${p.owner}> · **${$(ctx, p.lease)}/jour** · +${E.TYPES[p.type].home} % sur le travail`).join('\n'), { title: 'Logements à louer', footer: `${ctx.prefix}visit <numéro> pour visiter · ${ctx.prefix}rent <numéro> [jours]` }));
    },
  },
  {
    ...base, name: 'rent', aliases: ['louer', 'renthome'], usage: '<numéro> [jours 1-30]', description: 'Louer le logement d\'un autre joueur. Les habitants gagnent plus au travail.',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0], { owner: false }); if (!p) return;
      const g = ctx.guild.id, u = ctx.author.id;
      if (p.owner === u) return ctx.fail(`C'est à toi. Utilise \`${ctx.prefix}movein ${p.id}\`.`);
      if (!p.lease) return ctx.fail('Ce bien n\'est pas à louer.');
      const ten = E.tenantOf(p);
      if (ten && ten.id !== u) return ctx.fail(`Déjà loué jusqu'à <t:${Math.floor(ten.until / 1000)}:R>.`);
      const days = Math.min(30, Math.max(1, parseInt(ctx.args[1]) || 1)), total = p.lease * days;
      if (members.get(g, u).wallet < total) return ctx.fail(`${days} jour${days > 1 ? 's' : ''} coûte${days > 1 ? 'nt' : ''} ${$(ctx, total)} en cash.`);
      members.add(g, u, 'wallet', -total); members.add(g, p.owner, 'wallet', total);
      p.tenant = { id: u, rent: p.lease, until: (ten ? ten.until : Date.now()) + days * 864e5 };
      E.save(g, p);
      members.data(g, u, d => (d.home = p.id));
      ctx.send(withImg(embed(`Tu loues **${E.label(p)}** à <@${p.owner}> pour **${days} jour${days > 1 ? 's' : ''}** (${$(ctx, total)}).\nTant que tu habites ici, tes revenus du travail sont à **+${E.TYPES[p.type].home} %**.`, { title: 'Nouveau logement' }), await card(ctx, p)));
    },
  },
  {
    ...base, name: 'movein', aliases: ['livehere', 'sethome'], usage: '<numéro>', description: 'Habiter un de tes logements pour profiter de son bonus de travail.',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0]); if (!p) return;
      if (!E.TYPES[p.type].home) return ctx.fail('Tu ne peux pas habiter là.');
      if (E.tenantOf(p)) return ctx.fail('Quelqu\'un le loue en ce moment.');
      members.data(ctx.guild.id, ctx.author.id, d => (d.home = p.id));
      ctx.ok(`Tu habites maintenant **${E.label(p)}**. Revenus du travail **+${E.TYPES[p.type].home} %**.`);
    },
  },
  {
    ...base, name: 'moveout', aliases: ['leavehome'], description: 'Quitter ton logement actuel (sans remboursement).',
    async run(ctx) {
      const g = ctx.guild.id, h = E.homeOf(g, ctx.author.id);
      if (!h) return ctx.fail('Tu n\'as pas de logement.');
      if (E.tenantOf(h)?.id === ctx.author.id) { h.tenant = null; E.save(g, h); }
      members.data(g, ctx.author.id, d => delete d.home);
      ctx.ok(`Tu as quitté **${E.label(h)}**.`);
    },
  },
  {
    ...base, name: 'evict', aliases: ['expulse'], usage: '<numéro>', description: 'Mettre fin au bail d\'un locataire. Les jours non utilisés sont remboursés.',
    async run(ctx) {
      const p = getOwned(ctx, ctx.args[0]); if (!p) return;
      const ten = E.tenantOf(p);
      if (!ten) return ctx.fail('Personne ne le loue.');
      const refund = Math.floor(ten.rent * Math.max(0, (ten.until - Date.now()) / 864e5));
      if (refund && !spend(ctx.guild.id, ctx.author.id, refund)) return ctx.fail(`Il te faut ${$(ctx, refund)} pour rembourser le locataire.`);
      if (refund) members.add(ctx.guild.id, ten.id, 'wallet', refund);
      members.data(ctx.guild.id, ten.id, d => { if (d.home === p.id) delete d.home; });
      p.tenant = null; E.save(ctx.guild.id, p);
      ctx.ok(`<@${ten.id}> a été expulsé et remboursé de ${$(ctx, refund)}.`);
    },
  },
  {
    ...base, name: 'myhome', aliases: ['maison', 'residence'], usage: '[membre|réponse]', cooldown: 3, description: 'Voir où habite quelqu\'un.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const h = E.homeOf(ctx.guild.id, m.id);
      if (!h) return ctx.fail(`${m.id === ctx.author.id ? 'Tu n\'as' : `${m.displayName} n'a`} pas de logement. ${m.id === ctx.author.id ? `Regarde \`${ctx.prefix}rentals\` ou \`${ctx.prefix}realestate\`.` : ''}`);
      ctx.send(withImg(embed(`**${m.displayName}** habite **${E.label(h)}** (#${h.id}). Revenus du travail +${E.TYPES[h.type].home} %.`, { title: 'Logement' }), await card(ctx, h)));
    },
  },
  {
    ...base, name: 'visit', aliases: ['tour', 'visiter'], usage: '<numéro|membre|réponse>', cooldown: 4, description: 'Visiter un bien et laisser un j\'aime.',
    async run(ctx) {
      const g = ctx.guild.id;
      let p = /^#?\d{1,7}$/.test(ctx.args[0] || '') ? E.get(g, parseInt(ctx.args[0].replace('#', ''))) : null;
      if (!p) { const m = await ctx.target(); if (m) p = E.homeOf(g, m.id) || E.ownedBy(g, m.id)[0]; }
      if (!p) return ctx.fail('Rien à visiter. Donne un numéro de bien ou un joueur qui possède quelque chose.');
      if (p.owner !== ctx.author.id) { p.visits = (p.visits || 0) + 1; E.save(g, p); }
      const liked = () => p.likes?.includes(ctx.author.id);
      const ctl = () => [row(btn('like', liked() ? 'Aimé' : 'J\'aime', ButtonStyle.Success, liked() || p.owner === ctx.author.id), ...(p.lease && !E.tenantOf(p) && p.owner !== ctx.author.id ? [btn('rentinfo', `Louer ${$c(ctx, p.lease)}/jour`)] : []))];
      const msg = await ctx.send({ ...withImg(details(ctx, p).setDescription(`**${ctx.member.displayName}** visite **${E.label(p)}**.`), await card(ctx, p)), components: ctl() });
      if (!msg) return;
      const col = msg.createMessageComponentCollector({ time: 60000 });
      col.on('collect', async i => {
        if (i.customId === 'rentinfo') return i.reply({ content: `Utilise \`${ctx.prefix}rent ${p.id} [jours]\` pour emménager.`, flags: 64 });
        const fresh = E.get(g, p.id);
        if (!fresh) return i.deferUpdate();
        if (fresh.owner === i.user.id) return i.reply({ content: 'Tu ne peux pas liker ton propre bien.', flags: 64 });
        if (fresh.likes.includes(i.user.id)) return i.reply({ content: 'Tu l\'as déjà liké.', flags: 64 });
        fresh.likes.push(i.user.id); E.save(g, fresh); p = fresh;
        i.reply({ content: `Tu as liké **${E.label(fresh)}**. Chaque j'aime ajoute +0,5 % de revenus au proprio.`, flags: 64 });
      });
      col.on('end', () => msg.edit({ components: [] }).catch(() => {}));
    },
  },
  {
    ...base, name: 'estatetop', aliases: ['propertytop', 'landlords', 'immotop'], description: 'Les plus gros empires immobiliers.',
    async run(ctx) {
      const by = new Map();
      for (const p of E.all(ctx.guild.id)) { const x = by.get(p.owner) || { value: 0, hour: 0, n: 0 }; x.value += E.value(p); x.hour += E.perHour(p); x.n++; by.set(p.owner, x); }
      const top = [...by.entries()].sort((a, b) => b[1].value - a[1].value).slice(0, 10);
      if (!top.length) return ctx.fail('Personne ne possède de bien pour l\'instant.');
      ctx.send(embed(top.map(([id, x], i) => `\`${i + 1}\` <@${id}> · **${$c(ctx, x.value)}** · ${x.n} bien${x.n > 1 ? 's' : ''} · +${$c(ctx, x.hour)}/h`).join('\n'), { title: 'Empires immobiliers' }));
    },
  },
];
