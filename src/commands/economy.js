const { config, members, kv, db } = require('../lib/db');
const { leaderboardCard, profileCard } = require('../lib/cards');
const { walletCard, homeCard } = require('../lib/walletCards');
const { embed, fmtNum, compact, rand, pick, fmtDuration, levelFromXp, E } = require('../lib/util');
const { earn } = require('../lib/boost');

const cur = ctx => ctx.cfg.economy.currency;
const money = (ctx, n) => `${fmtNum(n)} ${cur(ctx)}`;
function parseAmount(arg, max) {
  if (!arg) return NaN;
  if (['all', 'max', 'tout'].includes(arg.toLowerCase())) return max;
  if (['half', 'moitié', 'moitie'].includes(arg.toLowerCase())) return Math.floor(max / 2);
  const m = arg.toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)(k|m|b|md)?$/);
  if (!m) return NaN;
  return Math.floor(parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9, md: 1e9 }[m[2]] || 1));
}
function cd(ctx, key, sec) {
  const k = `${ctx.guild.id}:${ctx.author.id}`;
  const last = kv.get(`cd:${key}`, k, 0);
  const left = last + sec * 1000 - Date.now();
  if (left > 0) { ctx.fail(`Tu pourras refaire ça dans **${fmtDuration(left)}**.`); return false; }
  kv.set(`cd:${key}`, k, Date.now());
  return true;
}

const JOBS = [
  ['T\'as réparé les serveurs d\'un hébergeur', 1], ['T\'as livré des colis dans tout Montpellier', 1], ['T\'as codé un site pour un client', 1.2],
  ['T\'as fait un shift au port de Sète', 1], ['T\'as réparé le moteur d\'un yacht à Palavas', 1.3], ['T\'as donné des cours de maths à un lycéen', 0.9],
  ['T\'as nettoyé la Place de la Comédie', 1], ['T\'as vendu du poisson au marché du port', 0.9], ['T\'as vérifié les comptes d\'une boîte', 1.2], ['T\'as mixé à une soirée sur la plage', 1.1],
];
const CRIMES = ['T\'as piraté un distributeur', 'T\'as passé de la marchandise en douce à la douane', 'T\'as organisé une fausse tombola', 'T\'as fait les poches d\'un touriste à la Comédie', 'T\'as blanchi de l\'argent dans un lavage auto', 'T\'as vendu des fausses montres'];
const CRIME_FAIL = ['La police t\'a chopé', 'Ton complice t\'a balancé', 'Une caméra a tout filmé', 'T\'as trébuché en t\'enfuyant'];
const GATHER = {
  fish: { verb: 'pêché', desc: 'Va pêcher pour te faire de l\'argent.', items: [['une vieille godasse', 5], ['une sardine', 40], ['un saumon', 120], ['un thon', 260], ['un requin', 700]], cd: 300 },
  hunt: { verb: 'chassé', desc: 'Va chasser pour te faire de l\'argent.', items: [['que de la boue', 0], ['un lapin', 60], ['un cerf', 220], ['un sanglier', 350], ['un ours', 800]], cd: 300 },
  mine: { verb: 'miné', desc: 'Va miner pour te faire de l\'argent.', items: [['de la pierre', 10], ['du charbon', 50], ['du fer', 140], ['de l\'or', 400], ['un diamant', 1000]], cd: 300 },
  chop: { verb: 'coupé', desc: 'Va couper du bois pour te faire de l\'argent.', items: [['des brindilles', 10], ['des bûches de chêne', 70], ['des bûches de bouleau', 110], ['de l\'ébène', 380]], cd: 240 },
  dig: { verb: 'déterré', desc: 'Va creuser pour te faire de l\'argent.', items: [['de la terre', 0], ['une pièce', 30], ['une vieille bague', 250], ['un coffre au trésor', 900]], cd: 300 },
};

module.exports = [
  {
    name: 'balance', aliases: ['bal', 'money', 'cash', 'wallet'], usage: '[membre|réponse]', description: 'Carte de ton solde.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const BK = require('../lib/banking');
      if (BK.account(ctx.guild.id, m.id)) return BK.panel(ctx, m, 'bank');
      if (m.id !== ctx.author.id) return ctx.fail(`${m.displayName} n'a pas encore de banque.`);
      { // no bank yet: pick one right here, then show it
        const { ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
        const pick = await ctx.send({
          embeds: [embed(`T'as pas encore de banque. Choisis-en une pour voir ton solde.\n\nCash : **${money(ctx, members.get(ctx.guild.id, m.id).wallet)}**`, { title: 'Ouvrir un compte' })],
          components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('bank').setPlaceholder('Choisis ta banque')
            .addOptions(Object.entries(BK.BANKS).map(([k, b]) => ({ label: b.name, value: k }))))],
        });
        const i = await pick?.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 60000 }).catch(() => null);
        if (!i) return pick?.edit({ components: [] }).catch(() => {});
        const acc = BK.open(ctx.guild.id, m.id, i.values[0]);
        await i.update({ content: `Compte ouvert chez **${BK.BANKS[i.values[0]].name}**.${acc.bonus ? ` Cadeau de bienvenue : **+${acc.bonus} ${cur(ctx)}** sur ton compte.` : ''}`, embeds: [], components: [] });
        return BK.panel(ctx, m, 'bank');
      }
      const r = members.get(ctx.guild.id, m.id);
      const rank = members.rank(ctx.guild.id, m.id, 'networth');
      const above = rank > 1 ? members.top(ctx.guild.id, 'networth', 1, rank - 2)[0] : null;
      const away = above ? Math.max(1, above.score - (r.wallet + r.bank) + 1) : 0;
      ctx.send({ files: [await walletCard({ user: m.user, wallet: r.wallet, bank: r.bank, rank, away, currency: cur(ctx) })] });
    },
  },
  ...[
    ['cashapp', 'Cash App', ['app', 'home', 'money-app']],
    ['revolut', 'Revolut', ['revo']],
    ['creditagricole', 'Crédit Agricole', ['credit', 'agricole']],
    ['caissedepargne', "Caisse d'Épargne", ['caisse', 'cde']],
    ['hellobank', 'Hello bank!', ['hello']],
  ].map(([key, label, aliases]) => ({
    name: key, aliases, usage: '[membre|réponse]', cooldown: 3, description: `Écran d'accueil ${label} : solde, banque, niveau, messages, vocal, classement, réputation. Réservé aux clients ${label}.`,
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const acc = members.get(ctx.guild.id, m.id).data.bankAcc;
      if (acc?.key !== key) {
        if (m.id !== ctx.author.id) return ctx.fail(`${m.displayName} n'est pas client ${label}.`);
        return ctx.fail(acc ? `T'es client ${require('../lib/bankCards').BANKS[acc.key].name}, pas ${label}. Utilise \`${ctx.prefix}${acc.key}\` ou change avec \`${ctx.prefix}switchbank ${key}\`.` : `Réservé aux clients ${label}. Ouvre un compte avec \`${ctx.prefix}createaccount ${key}\`.`);
      }
      return require('../lib/banking').panel(ctx, m, 'home');
    },
  })),
  {
    name: 'daily', description: 'Récupère ta récompense quotidienne. Plus ta série est longue, plus tu gagnes.',
    async run(ctx) {
      const r = members.get(ctx.guild.id, ctx.author.id);
      const last = r.data.lastDaily || 0;
      if (Date.now() - last < 864e5) return ctx.fail(`Reviens dans **${fmtDuration(last + 864e5 - Date.now())}**.`);
      const streak = Date.now() - last < 2 * 864e5 ? (r.data.streak || 0) + 1 : 1;
      const amount = 500 + Math.min(streak, 30) * 50;
      members.add(ctx.guild.id, ctx.author.id, 'wallet', amount);
      members.data(ctx.guild.id, ctx.author.id, d => { d.lastDaily = Date.now(); d.streak = streak; });
      ctx.ok(`T\'as récupéré **${money(ctx, amount)}**. Série : **${streak}** jour${streak > 1 ? 's' : ''}.`);
    },
  },
  {
    name: 'weekly', description: 'Récupère ta récompense hebdomadaire.',
    async run(ctx) { if (!cd(ctx, 'weekly', 604800)) return; const a = rand(3000, 6000); members.add(ctx.guild.id, ctx.author.id, 'wallet', a); ctx.ok(`T'as récupéré **${money(ctx, a)}**.`); },
  },
  {
    name: 'monthly', description: 'Récupère ta récompense mensuelle.',
    async run(ctx) { if (!cd(ctx, 'monthly', 2592000)) return; const a = rand(15000, 25000); members.add(ctx.guild.id, ctx.author.id, 'wallet', a); ctx.ok(`T'as récupéré **${money(ctx, a)}**.`); },
  },
  {
    name: 'work', aliases: ['w0rk', 'job'], description: 'Bosse pour gagner de l\'argent (toutes les 1 h).',
    async run(ctx) {
      if (!cd(ctx, 'work', 3600)) return;
      const e = ctx.cfg.economy; const [txt, mult] = pick(JOBS);
      const r = earn(ctx, Math.round(rand(e.workMin, e.workMax) * mult));
      ctx.ok(`${txt} et t\'as gagné **${money(ctx, r.a)}**.${r.note}`);
    },
  },
  {
    name: 'crime', description: 'De l\'argent risqué (toutes les 2 h).',
    async run(ctx) {
      if (!cd(ctx, 'crime', 7200)) return;
      const e = ctx.cfg.economy;
      if (Math.random() * 100 < e.crimeFail) {
        const loss = rand(e.crimeMin, e.crimeMax);
        members.add(ctx.guild.id, ctx.author.id, 'wallet', -loss);
        return ctx.fail(`${pick(CRIME_FAIL)}. T\'as payé une amende de **${money(ctx, loss)}**.`);
      }
      const r = earn(ctx, rand(e.crimeMin, e.crimeMax) * 2);
      ctx.ok(`${pick(CRIMES)} et t\'as empoché **${money(ctx, r.a)}**.${r.note}`);
    },
  },
  {
    name: 'slut', aliases: ['hustle'], description: 'Fais du business dans la rue (toutes les 1 h).',
    async run(ctx) {
      if (!cd(ctx, 'hustle', 3600)) return;
      if (Math.random() < 0.35) { const l = rand(50, 300); members.add(ctx.guild.id, ctx.author.id, 'wallet', -l); return ctx.fail(`Personne n\'a rien acheté et t\'as perdu **${money(ctx, l)}**.`); }
      const r = earn(ctx, rand(150, 600)); ctx.ok(`T\'as fait ton business et t\'as gagné **${money(ctx, r.a)}**.${r.note}`);
    },
  },
  {
    name: 'beg', description: 'Fais la manche (toutes les 5 min).',
    async run(ctx) {
      if (!cd(ctx, 'beg', 300)) return;
      if (Math.random() < 0.4) return ctx.fail('Personne ne t\'a rien donné.');
      const r = earn(ctx, rand(10, 120));
      ctx.ok(`Un passant t\'a donné **${money(ctx, r.a)}**.${r.note}`);
    },
  },
  {
    name: 'search', aliases: ['scavenge'], description: 'Fouille un endroit pour trouver de l\'argent (toutes les 10 min).',
    async run(ctx) {
      if (!cd(ctx, 'search', 600)) return;
      const place = pick(['le canapé', 'une vieille veste', 'la voiture', 'une poubelle', 'la plage de Carnon', 'un casier']);
      if (Math.random() < 0.25) return ctx.fail(`T\'as fouillé ${place} et t\'as rien trouvé.`);
      const r = earn(ctx, rand(30, 350));
      ctx.ok(`T\'as fouillé ${place} et t\'as trouvé **${money(ctx, r.a)}**.${r.note}`);
    },
  },
  ...Object.entries(GATHER).map(([name, g]) => ({
    name, description: g.desc,
    async run(ctx) {
      if (!cd(ctx, name, g.cd)) return;
      const weights = g.items.map((_, i) => g.items.length - i);
      let r = Math.random() * weights.reduce((a, b) => a + b), idx = 0;
      while ((r -= weights[idx]) > 0) idx++;
      const [item, value] = g.items[idx];
      const got = value ? earn(ctx, value) : { a: 0, note: '' };
      ctx.embed(`T\'as ${g.verb} **${item}**${value ? ` qui vaut **${money(ctx, got.a)}**` : ''}.${got.note}`);
    },
  })),
  {
    name: 'rob', aliases: ['steal'], usage: '<membre|réponse>', description: 'Vole le cash de quelqu\'un (toutes les 4 h).',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || m.id === ctx.author.id || m.user.bot) return ctx.usage();
      const t = members.get(ctx.guild.id, m.id);
      if (t.wallet < 200) return ctx.fail('Il a pas assez de cash à voler.');
      if (!cd(ctx, 'rob', 14400)) return;
      if (Math.random() * 100 < ctx.cfg.economy.robFail) {
        const fine = Math.min(members.get(ctx.guild.id, ctx.author.id).wallet, rand(200, 800));
        members.add(ctx.guild.id, ctx.author.id, 'wallet', -Math.max(fine, 200));
        members.add(ctx.guild.id, m.id, 'wallet', Math.max(fine, 200));
        return ctx.fail(`Tu t\'es fait choper et t\'as dû payer ${money(ctx, Math.max(fine, 200))} à **${m.displayName}**.`);
      }
      const a = Math.floor(t.wallet * (rand(10, 40) / 100));
      members.add(ctx.guild.id, m.id, 'wallet', -a); members.add(ctx.guild.id, ctx.author.id, 'wallet', a);
      ctx.ok(`T\'as volé **${money(ctx, a)}** à **${m.displayName}**.`);
    },
  },
  {
    name: 'deposit', aliases: ['dep', 'd'], usage: '<montant|tout>', description: 'Mets ton cash à la banque.',
    async run(ctx) {
      const BK = require('../lib/banking');
      const acc = BK.account(ctx.guild.id, ctx.author.id);
      if (!acc) return ctx.fail(`Il te faut un compte en banque. Ouvre-le avec \`${ctx.prefix}createaccount\` (Revolut, Cash App, Crédit Agricole, Caisse d'Épargne, Hello bank).`);
      const r = members.get(ctx.guild.id, ctx.author.id);
      const a = parseAmount(ctx.args[0], r.wallet);
      if (!a || a < 1) return ctx.usage();
      if (a > r.wallet) return ctx.fail('T\'as pas autant de cash.');
      members.set(ctx.guild.id, ctx.author.id, { wallet: r.wallet - a, bank: r.bank + a });
      BK.log(ctx.guild.id, ctx.author.id, 'dep', a);
      ctx.send({ content: `T'as déposé **${money(ctx, a)}** chez **${BK.BANKS[acc.key].name}**.`, files: [await BK.card(ctx, ctx.member)] });
    },
  },
  {
    name: 'withdraw', aliases: ['with', 'wd'], usage: '<montant|tout>', description: 'Retire de l\'argent de la banque.',
    async run(ctx) {
      const BK = require('../lib/banking');
      const acc = BK.account(ctx.guild.id, ctx.author.id);
      if (!acc) return ctx.fail(`Il te faut un compte en banque. Ouvre-le avec \`${ctx.prefix}createaccount\`, ton argent déjà en banque y sera.`);
      const r = members.get(ctx.guild.id, ctx.author.id);
      const a = parseAmount(ctx.args[0], r.bank);
      if (!a || a < 1) return ctx.usage();
      if (a > r.bank) return ctx.fail('T\'as pas autant à la banque.');
      members.set(ctx.guild.id, ctx.author.id, { wallet: r.wallet + a, bank: r.bank - a });
      BK.log(ctx.guild.id, ctx.author.id, 'wd', -a);
      ctx.send({ content: `T'as retiré **${money(ctx, a)}** de **${BK.BANKS[acc.key].name}**.`, files: [await BK.card(ctx, ctx.member)] });
    },
  },
  {
    name: 'pay', aliases: ['give', 'transfer'], usage: '<membre|réponse> <montant>', description: 'Envoie du cash à quelqu\'un.',
    async run(ctx) {
      const m = await ctx.target();
      const r = members.get(ctx.guild.id, ctx.author.id);
      const a = parseAmount(ctx.args[0], r.wallet);
      if (!m || !a || a < 1 || m.id === ctx.author.id || m.user.bot) return ctx.usage();
      if (a > r.wallet) return ctx.fail('T\'as pas autant de cash.');
      members.add(ctx.guild.id, ctx.author.id, 'wallet', -a); members.add(ctx.guild.id, m.id, 'wallet', a);
      ctx.ok(`T\'as envoyé **${money(ctx, a)}** à **${m.displayName}**.`);
    },
  },
  {
    name: 'richest', aliases: ['baltop', 'moneytop', 'rich'], usage: '[page]', cooldown: 3, description: 'Classement des plus riches.',
    async run(ctx) {
      const page = Math.max(1, parseInt(ctx.args[0]) || 1);
      const rows = members.top(ctx.guild.id, 'networth', 10, (page - 1) * 10);
      const info = await Promise.all(rows.map(async r => { const u = await ctx.client.users.fetch(r.user_id).catch(() => null); return { name: ctx.guild.members.cache.get(r.user_id)?.displayName || u?.username || 'Inconnu', avatar: u?.displayAvatarURL({ extension: 'png', size: 64 }) }; }));
      ctx.send({ files: [await leaderboardCard({ title: 'Les plus riches', subtitle: `${ctx.guild.name} · page ${page}`, guildIcon: ctx.guild.iconURL({ extension: 'png', size: 128 }), rows: rows.map((r, i) => ({ pos: (page - 1) * 10 + i + 1, name: info[i].name, avatar: info[i].avatar, value: compact(r.score) + ' ' + cur(ctx), sub: `${compact(r.bank)} ${cur(ctx)} en banque` })) })] });
    },
  },
  {
    name: 'addmoney', aliases: ['add-money', 'givemoney'], usage: '<membre|réponse> <montant> [banque]', perms: ['ManageGuild'], description: 'Ajoute de l\'argent à un membre.',
    async run(ctx) {
      const m = await ctx.target(); const a = parseAmount(ctx.args[0], 0);
      if (!m || isNaN(a)) return ctx.usage();
      members.add(ctx.guild.id, m.id, ['bank', 'banque'].includes(ctx.args[1]?.toLowerCase()) ? 'bank' : 'wallet', a);
      ctx.ok(`**${money(ctx, a)}** ajoutés à **${m.displayName}**.`);
    },
  },
  {
    name: 'giveall', aliases: ['addmoneyall', 'moneyall', 'giveeveryone', 'rain'], usage: '<montant> [banque] [@rôle]', perms: ['Administrator'], description: 'Donne de l\'argent à tous les membres du serveur (ou d\'un rôle). Les bots sont ignorés.',
    async run(ctx) {
      const a = parseAmount(ctx.args[0], 0);
      if (isNaN(a) || a <= 0) return ctx.usage();
      const isBank = x => ['bank', 'banque'].includes(x.toLowerCase());
      const toBank = ctx.args.slice(1).some(isBank);
      const roleArg = ctx.args.slice(1).find(x => !isBank(x));
      const role = roleArg ? ctx.guild.roles.cache.get(roleArg.replace(/\D/g, '')) || ctx.guild.roles.cache.find(r => r.name.toLowerCase() === roleArg.toLowerCase()) : null;
      if (roleArg && !role) return ctx.fail('Rôle introuvable.');
      const all = await ctx.guild.members.fetch().catch(() => ctx.guild.members.cache);
      const list = [...all.values()].filter(m => !m.user.bot && (!role || m.roles.cache.has(role.id)));
      if (!list.length) return ctx.fail('Personne à payer.');
      db.exec('BEGIN');
      try { for (const m of list) members.add(ctx.guild.id, m.id, toBank ? 'bank' : 'wallet', a); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
      ctx.ok(`**${money(ctx, a)}** ${toBank ? 'en banque ' : ''}donnés à **${fmtNum(list.length)}** membres${role ? ` avec ${role}` : ''} (${money(ctx, a * list.length)} au total).`);
    },
  },
  {
    name: 'removemoney', aliases: ['remove-money', 'takemoney'], usage: '<membre|réponse> <montant> [banque]', perms: ['ManageGuild'], description: 'Retire de l\'argent à un membre.',
    async run(ctx) {
      const m = await ctx.target(); const a = parseAmount(ctx.args[0], 0);
      if (!m || isNaN(a)) return ctx.usage();
      members.add(ctx.guild.id, m.id, ['bank', 'banque'].includes(ctx.args[1]?.toLowerCase()) ? 'bank' : 'wallet', -a);
      ctx.ok(`**${money(ctx, a)}** retirés à **${m.displayName}**.`);
    },
  },
  {
    name: 'resetmoney', aliases: ['reset-money', 'resetbal', 'resetbalance', 'wipemoney', 'reseteco'], usage: '<membre|réponse|tout>', perms: ['Administrator'], description: 'Remet à zéro le cash et la banque d\'un membre, ou de tout le monde (demande confirmation).',
    async run(ctx) {
      const g = ctx.guild.id, start = ctx.cfg.economy.start || 0;
      if (/^(all|everyone|tous|tout|server)$/i.test(ctx.args[0] || '')) {
        const { n, total } = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(CAST(wallet AS REAL) + bank), 0) total FROM members WHERE guild_id = ?').get(g);
        const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
        const msg = await ctx.send({
          embeds: [embed(`Remettre à zéro l\'argent de **${fmtNum(n)}** membres ?\n**${money(ctx, total)}** en cash et en banque vont être effacés. Tout le monde repart avec ${money(ctx, start)} en cash.\nC\'est irréversible.`, { title: 'Reset de tout l\'argent' })],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('yes').setLabel('Reset tout le monde').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('no').setLabel('Annuler').setStyle(ButtonStyle.Secondary))],
        });
        const i = await msg?.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 30000 }).catch(() => null);
        if (!i || i.customId === 'no') return msg?.edit({ embeds: [embed('Annulé. Rien n\'a été reset.')], components: [] });
        members.resetField(g, 'wallet', start); members.resetField(g, 'bank');
        return i.update({ embeds: [embed(`**${money(ctx, total)}** effacés chez **${fmtNum(n)}** membres. Tout le monde a ${money(ctx, start)}.`, { title: 'Économie remise à zéro' })], components: [] });
      }
      const m = await ctx.targetUser(); if (!m) return ctx.usage();
      const before = members.get(g, m.id);
      members.set(g, m.id, { wallet: start, bank: 0 });
      ctx.ok(`**${m.username}** remis à zéro : ${money(ctx, before.wallet)} de cash et ${money(ctx, before.bank)} de banque retirés. Nouveau solde : ${money(ctx, start)}.`);
    },
  },
  {
    name: 'currency', aliases: ['setcurrency'], usage: '<symbole>', perms: ['ManageGuild'], description: 'Change le symbole de la monnaie.',
    async run(ctx) { const s = ctx.args[0]; if (!s) return ctx.usage(); config.update(ctx.guild.id, c => (c.economy.currency = s.slice(0, 20))); ctx.ok(`Monnaie changée : ${s}`); },
  },
  {
    name: 'setpayout', usage: '<work|crime> <min> <max>', perms: ['ManageGuild'], description: 'Règle les gains de work/crime.',
    async run(ctx) {
      const [t, a, b] = [ctx.args[0], parseInt(ctx.args[1]), parseInt(ctx.args[2])];
      if (!['work', 'crime'].includes(t) || !a || !b || a > b) return ctx.usage();
      config.update(ctx.guild.id, c => { c.economy[`${t}Min`] = a; c.economy[`${t}Max`] = b; });
      ctx.ok(`${t} rapporte **${a}-${b}**.`);
    },
  },
  {
    name: 'shop', aliases: ['store'], description: 'Boutique du serveur.',
    async run(ctx) {
      const s = ctx.cfg.economy.shop;
      if (!s.length) return ctx.embed(`La boutique est vide. Admins : \`${ctx.prefix}additem <prix> <nom> | [description] | [@rôle]\``);
      ctx.embed(s.map((i, n) => `\`${n + 1}\` **${i.name}** ${E.dot} ${money(ctx, i.price)}${i.role ? ` ${E.dot} donne <@&${i.role}>` : ''}${i.stock != null ? ` ${E.dot} ${i.stock} en stock` : ''}\n${i.desc || ''}`).join('\n\n'), { title: 'Boutique', footer: `${ctx.prefix}buy <numéro|nom>` });
    },
  },
  {
    name: 'additem', aliases: ['createitem'], usage: '<prix> <nom> | [description] | [@rôle] | [stock]', perms: ['ManageGuild'], description: 'Ajoute un article à la boutique.',
    async run(ctx) {
      const price = parseAmount(ctx.args.shift(), 0);
      const [name, desc, roleQ, stock] = ctx.rest().split('|').map(s => s?.trim());
      if (!price || !name) return ctx.usage();
      const role = roleQ ? ctx.findRole(roleQ) : null;
      config.update(ctx.guild.id, c => c.economy.shop.push({ name, price, desc: desc || null, role: role?.id || null, stock: stock ? parseInt(stock) : null }));
      ctx.ok(`**${name}** ajouté pour ${money(ctx, price)}.`);
    },
  },
  {
    name: 'removeitem', aliases: ['delitem'], usage: '<numéro>', perms: ['ManageGuild'], description: 'Retire un article de la boutique.',
    async run(ctx) {
      const n = parseInt(ctx.args[0]) - 1;
      if (!ctx.cfg.economy.shop[n]) return ctx.usage();
      const [it] = config.update(ctx.guild.id, () => {}).economy.shop.splice(n, 1); config.save(ctx.guild.id);
      ctx.ok(`**${it.name}** retiré.`);
    },
  },
  {
    name: 'buy', usage: '<numéro|nom> [quantité]', description: 'Achète un article de la boutique.',
    async run(ctx) {
      const shop = ctx.cfg.economy.shop;
      const q = ctx.args[0]; if (!q) return ctx.usage();
      const idx = /^\d+$/.test(q) ? parseInt(q) - 1 : shop.findIndex(i => i.name.toLowerCase().startsWith(ctx.rest().toLowerCase()));
      const it = shop[idx]; if (!it) return ctx.fail('Article introuvable.');
      const r = members.get(ctx.guild.id, ctx.author.id);
      if (r.wallet < it.price) return ctx.fail(`Il te faut ${money(ctx, it.price)} en cash.`);
      if (it.stock === 0) return ctx.fail('Rupture de stock.');
      members.add(ctx.guild.id, ctx.author.id, 'wallet', -it.price);
      if (it.stock != null) config.update(ctx.guild.id, c => c.economy.shop[idx].stock--);
      if (it.role) await ctx.member.roles.add(it.role).catch(() => {});
      else members.data(ctx.guild.id, ctx.author.id, d => { d.inv = d.inv || {}; d.inv[it.name] = (d.inv[it.name] || 0) + 1; });
      ctx.ok(`T\'as acheté **${it.name}** pour ${money(ctx, it.price)}.`);
    },
  },
  {
    name: 'inventory', aliases: ['inv', 'items'], usage: '[membre|réponse]', description: 'Tes objets.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const inv = Object.entries(members.get(ctx.guild.id, m.id).data.inv || {}).filter(([, n]) => n > 0);
      ctx.embed(inv.length ? inv.map(([k, n]) => `**${k}** × ${n}`).join('\n') : 'Vide.', { title: `Inventaire · ${m.displayName}` });
    },
  },
  {
    name: 'giveitem', usage: '<membre|réponse> <nom de l\'objet>', description: 'Donne un objet à quelqu\'un.',
    async run(ctx) {
      const m = await ctx.target(); const name = ctx.rest();
      if (!m || !name) return ctx.usage();
      const inv = members.get(ctx.guild.id, ctx.author.id).data.inv || {};
      const key = Object.keys(inv).find(k => k.toLowerCase() === name.toLowerCase() && inv[k] > 0);
      if (!key) return ctx.fail('T\'as pas cet objet.');
      members.data(ctx.guild.id, ctx.author.id, d => d.inv[key]--);
      members.data(ctx.guild.id, m.id, d => { d.inv = d.inv || {}; d.inv[key] = (d.inv[key] || 0) + 1; });
      ctx.ok(`T\'as donné **${key}** à **${m.displayName}**.`);
    },
  },
  {
    name: 'roleincome', aliases: ['income'], usage: '<rôle> <montant par jour|0>', perms: ['ManageGuild'], description: 'Revenu quotidien pour un rôle, à récupérer avec collect.',
    async run(ctx) {
      const a = parseInt(ctx.args.pop()); const role = ctx.findRole(ctx.rest());
      if (!role || isNaN(a)) {
        const l = Object.entries(ctx.cfg.economy.income);
        return ctx.embed(l.length ? l.map(([r, v]) => `<@&${r}> ${E.arrow} ${money(ctx, v)}/jour`).join('\n') : 'Aucun revenu de rôle.', { title: 'Revenus des rôles' });
      }
      config.update(ctx.guild.id, c => { if (a <= 0) delete c.economy.income[role.id]; else c.economy.income[role.id] = a; });
      ctx.ok(a > 0 ? `${role} gagne ${money(ctx, a)}/jour.` : `Revenu retiré pour ${role}.`);
    },
  },
  {
    name: 'collect', description: 'Récupère le revenu de tes rôles (une fois par jour).',
    async run(ctx) {
      const inc = Object.entries(ctx.cfg.economy.income).filter(([r]) => ctx.member.roles.cache.has(r));
      if (!inc.length) return ctx.fail('Aucun de tes rôles n\'a de revenu.');
      if (!cd(ctx, 'collect', 86400)) return;
      const total = inc.reduce((a, [, v]) => a + v, 0);
      members.add(ctx.guild.id, ctx.author.id, 'bank', total);
      ctx.ok(`T\'as récupéré **${money(ctx, total)}** sur ton compte grâce à ${inc.map(([r]) => `<@&${r}>`).join(', ')}.`);
    },
  },
  {
    name: 'interest', description: 'Récupère 2 % d\'intérêts sur ta banque (une fois par jour, max 5 000).',
    async run(ctx) {
      if (!cd(ctx, 'interest', 86400)) return;
      const a = Math.min(5000, Math.floor(members.get(ctx.guild.id, ctx.author.id).bank * 0.02));
      members.add(ctx.guild.id, ctx.author.id, 'bank', a);
      ctx.ok(`T\'as touché **${money(ctx, a)}** d\'intérêts.`);
    },
  },
  {
    name: 'cooldowns', aliases: ['cds'], description: 'Tes temps de recharge.',
    async run(ctx) {
      const k = `${ctx.guild.id}:${ctx.author.id}`;
      const list = [['work', 3600], ['crime', 7200], ['hustle', 3600], ['rob', 14400], ['beg', 300], ['search', 600], ['weekly', 604800], ['monthly', 2592000], ['collect', 86400], ['interest', 86400], ['rep', 86400], ...Object.entries(GATHER).map(([n, g]) => [n, g.cd])];
      ctx.embed(list.map(([n, s]) => { const left = kv.get(`cd:${n}`, k, 0) + s * 1000 - Date.now(); return `**${n}** ${E.dot} ${left > 0 ? fmtDuration(left, true) : 'prêt'}`; }).join('\n'), { title: 'Temps de recharge' });
    },
  },
  {
    name: 'rep', aliases: ['reputation', '+rep'], usage: '<membre|réponse>', description: 'Donne un point de réputation (une fois par jour).',
    async run(ctx) {
      const m = await ctx.target();
      if (!m) { const r = members.get(ctx.guild.id, ctx.author.id).data.rep || 0; return ctx.embed(`T\'as **${r}** de réputation.`); }
      if (m.id === ctx.author.id || m.user.bot) return ctx.fail('Choisis quelqu\'un d\'autre.');
      if (!cd(ctx, 'rep', 86400)) return;
      const d = members.data(ctx.guild.id, m.id, d => { d.rep = (d.rep || 0) + 1; });
      ctx.ok(`**${m.displayName}** a maintenant **${d.rep}** de réputation.`);
    },
  },
  {
    name: 'setbio', aliases: ['bio'], usage: '<texte>', description: 'Change la bio de ton profil.',
    async run(ctx) { const t = ctx.rest().slice(0, 90); members.data(ctx.guild.id, ctx.author.id, d => (d.bio = t || null)); ctx.ok(t ? 'Bio mise à jour.' : 'Bio supprimée.'); },
  },
  {
    name: 'profile', aliases: ['p', 'card'], usage: '[membre|réponse]', cooldown: 3, description: 'Carte de profil.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const r = members.get(ctx.guild.id, m.id);
      const partner = r.data.partner ? (await ctx.client.users.fetch(r.data.partner).catch(() => null))?.username : null;
      const badges = [];
      if (m.id === ctx.guild.ownerId) badges.push('PROPRIO');
      if (m.permissions.has('Administrator')) badges.push('ADMIN');
      if (m.premiumSince) badges.push('BOOSTER');
      if (members.rank(ctx.guild.id, m.id, 'xp') <= 10) badges.push('TOP 10');
      ctx.send({ files: [await profileCard({ user: m.user, displayName: m.displayName, bio: r.data.bio, badges, level: levelFromXp(r.xp).level, money: compact(r.wallet + r.bank) + ' ' + cur(ctx), rep: r.data.rep || 0, married: partner })] });
    },
  },
  {
    name: 'marry', usage: '<membre|réponse>', description: 'Demande quelqu\'un en mariage.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || m.id === ctx.author.id || m.user.bot) return ctx.usage();
      if (members.get(ctx.guild.id, ctx.author.id).data.partner) return ctx.fail('T\'es déjà marié(e).');
      if (members.get(ctx.guild.id, m.id).data.partner) return ctx.fail('Cette personne est déjà mariée.');
      const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
      const msg = await ctx.send({ content: `<@${m.id}>`, embeds: [embed(`**${ctx.member.displayName}** demande **${m.displayName}** en mariage.`)], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('yes').setLabel('Accepter').setStyle(ButtonStyle.Secondary), new ButtonBuilder().setCustomId('no').setLabel('Refuser').setStyle(ButtonStyle.Secondary))], allowedMentions: { users: [m.id] } });
      const i = await msg.awaitMessageComponent({ filter: x => x.user.id === m.id, time: 60000 }).catch(() => null);
      if (!i || i.customId === 'no') return msg.edit({ embeds: [embed(i ? 'Demande refusée.' : 'Pas de réponse.')], components: [] });
      members.data(ctx.guild.id, ctx.author.id, d => (d.partner = m.id));
      members.data(ctx.guild.id, m.id, d => (d.partner = ctx.author.id));
      i.update({ embeds: [embed(`**${ctx.member.displayName}** et **${m.displayName}** sont maintenant mariés.`)], components: [] });
    },
  },
  {
    name: 'divorce', description: 'Mets fin à ton mariage.',
    async run(ctx) {
      const p = members.get(ctx.guild.id, ctx.author.id).data.partner;
      if (!p) return ctx.fail('T\'es pas marié(e).');
      members.data(ctx.guild.id, ctx.author.id, d => delete d.partner);
      members.data(ctx.guild.id, p, d => delete d.partner);
      ctx.ok('T\'es maintenant divorcé(e).');
    },
  },
];
module.exports.parseAmount = parseAmount;
