// The MONTPELLIER bar: buy drinks, get drunk, and a pile of useless commands around it.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { db, members } = require('../lib/db');
const { embed, fmtNum, rand, pick } = require('../lib/util');
const { heinekenCard } = require('../lib/casinoCards');
const anim = require('../lib/barAnim');
const stats = require('../lib/casinoStats');
const wait = ms => new Promise(r => setTimeout(r, ms));
const withGif = (e, gif) => { e.setImage(`attachment://${gif.file.name}`); return { embeds: [e], files: [gif.file] }; };
const { parseAmount } = require('./economy');
const { STRAINS, active } = require('../lib/boost');
const { fmtDuration } = require('../lib/util');
const BOOSTED = '`work` `crime` `hustle` `beg` `search` `fish` `hunt` `mine` `chop` `dig`';
const findStrain = s => { s = (s || '').toLowerCase().replace(/[^a-z]/g, ''); return STRAINS[s] ? s : Object.keys(STRAINS).find(k => s.length > 1 && (k.startsWith(s) || STRAINS[k].name.toLowerCase().replace(/[^a-z]/g, '').startsWith(s))); };

const MENU = {
  heineken: { name: 'Heineken', price: 15, units: 1, lines: ['Bien fraîche. Bouteille verte. La vie est belle.', 'Tu décolles l\'étiquette comme un vrai philosophe.', 'Goût Amsterdam et mauvaises décisions.'] },
  beer: { name: 'Pinte de bière', price: 10, units: 1, lines: ['La moitié finit sur ton t-shirt.', 'Tu la tiens comme un trophée.', 'Moustache de mousse débloquée.'] },
  wine: { name: 'Verre de rouge', price: 30, units: 1.5, lines: ['Tu le fais tourner et tu dis « notes boisées ». Personne te croit.', 'Très classe. Petit doigt levé.'] },
  vodka: { name: 'Shot de vodka', price: 25, units: 1.5, lines: ['Ta tête se plie en deux.', 'Na zdorovie. Ta gorge porte plainte.'] },
  tequila: { name: 'Shot de tequila', price: 25, units: 1.5, lines: ['Sel, shot, citron. T\'as oublié l\'ordre.', 'Une tequila, deux tequilas, trois tequilas, par terre.'] },
  mojito: { name: 'Mojito', price: 45, units: 2, lines: ['De la menthe coincée entre les dents pour toute la soirée.', 'Tu te sens proprio d\'un yacht. T\'en as pas.'] },
  whisky: { name: 'Whisky', price: 60, units: 2, lines: ['Sec. Tu fixes une fenêtre qui existe pas.', 'Tu parles avec une voix grave sans raison.'] },
  champagne: { name: 'Bouteille de champagne', price: 400, units: 2.5, lines: ['Le bouchon tape le ventilo. Tout le monde se baisse.', 'Tu en mets partout comme si t\'avais gagné un Grand Prix.'] },
  absinthe: { name: 'Absinthe', price: 150, units: 3, lines: ['Une petite fée verte te demande ton portefeuille.', 'Les murs respirent. Ils ont l\'air sympas.'] },
  special: { name: 'Spéciale Montpellier', price: 2500, units: 4, lines: ['Personne sait ce qu\'il y a dedans. Même pas le barman.', 'Ça brille. Ça devrait pas briller.', 'Tu entends les couleurs maintenant.'] },
  water: { name: 'Verre d\'eau', price: 3, units: -2, lines: ['Hydratation. Le barman est fier de toi.', 'Responsable. Chiant. Respect.'] },
  milk: { name: 'Verre de lait', price: 5, units: -1, lines: ['T\'as commandé du lait dans un bar. Tout le monde se retourne.', 'Le cowboy au bout du comptoir hoche lentement la tête.'] },
};
const ALIAS = { heine: 'heineken', hk: 'heineken', pint: 'beer', pinte: 'beer', biere: 'beer', bière: 'beer', vin: 'wine', rouge: 'wine', red: 'wine', shot: 'vodka', tequila: 'tequila', rhum: 'mojito', champ: 'champagne', champagne: 'champagne', abs: 'absinthe', montpellier: 'special', mtp: 'special', speciale: 'special', spéciale: 'special', eau: 'water', lait: 'milk' };
const findDrink = s => { s = (s || '').toLowerCase(); return MENU[s] ? s : ALIAS[s] || Object.keys(MENU).find(k => k.startsWith(s) && s.length > 1); };

const DECAY = 20 * 60 * 1000; // one unit wears off every 20 minutes
const CUT_OFF = 10;
function bar(g, u) {
  const b = members.get(g, u).data.bar || { drunk: 0, at: Date.now(), tab: 0, drinks: 0, counts: {} };
  b.drunk = Math.max(0, b.drunk - (Date.now() - b.at) / DECAY);
  return b;
}
function saveBar(g, u, fn) {
  members.data(g, u, d => {
    const b = d.bar || { drunk: 0, at: Date.now(), tab: 0, drinks: 0, counts: {} };
    b.drunk = Math.max(0, b.drunk - (Date.now() - b.at) / DECAY); b.at = Date.now();
    fn(b); b.drunk = Math.max(0, Math.round(b.drunk * 100) / 100);
    d.bar = b;
  });
}
const LEVELS = [[0, 'Sobre'], [1, 'Pompette'], [3, 'Éméché'], [5, 'Bourré'], [7, 'Arraché'], [10, 'Officiellement une flaque']];
const level = u => LEVELS.filter(([n]) => u >= n).pop()[1];
const gl = u => (u * 0.25).toFixed(2); // fake blood alcohol, g/L
const cur = ctx => ctx.cfg.economy.currency;
const $ = (ctx, n) => `${fmtNum(Math.floor(n))} ${cur(ctx)}`;
const wallet = (g, u) => members.get(g, u).wallet;
const btn = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...b) => new ActionRowBuilder().addComponents(...b);

function slur(text, u) {
  const p = Math.min(0.5, 0.06 + u * 0.045);
  let out = '';
  for (const w of text.split(/(\s+)/)) {
    if (/^\s+$/.test(w)) { out += w; continue; }
    let s = [...w];
    if (Math.random() < p && s.length > 3) { const i = rand(1, s.length - 3); [s[i], s[i + 1]] = [s[i + 1], s[i]]; }
    s = s.map(c => (/[aeiouyàâéèêëîïôûù]/i.test(c) && Math.random() < p ? c.repeat(rand(2, 4)) : c));
    if (Math.random() < p / 2) s = s.map(c => c.toUpperCase());
    out += s.join('');
    if (Math.random() < p / 2.5) out += ' *hic*';
  }
  return out;
}

const base = { category: 'fun' };
module.exports = [
  {
    ...base, name: 'bar', aliases: ['menu', 'drinks', 'carte'], description: 'La carte du bar.',
    async run(ctx) {
      const b = bar(ctx.guild.id, ctx.author.id);
      const lines = Object.entries(MENU).map(([k, d]) => `**${d.name}** · ${$(ctx, d.price)} · \`${ctx.prefix}drink ${k}\``);
      ctx.send(embed(lines.join('\n'), { title: 'Le bar MONTPELLIER', footer: `Toi : ${level(b.drunk)} · ${gl(b.drunk)} g/L · ${ctx.prefix}drink <boisson> [@membre] pour en offrir une` }));
    },
  },
  {
    ...base, name: 'drink', aliases: ['order', 'boire', 'buydrink', 'offer'], usage: '<boisson> [membre|réponse]', cooldown: 3, description: 'Commande un verre pour toi ou offre-le à quelqu\'un.',
    async run(ctx) {
      const key = findDrink(ctx.args[0]);
      if (!key) return ctx.fail(`C'est pas sur la carte. Regarde \`${ctx.prefix}bar\`.`);
      const d = MENU[key], g = ctx.guild.id;
      const other = ctx.args[1] ? await ctx.findMember(ctx.args[1]) : ctx.replied ? ctx.replied.member : null;
      const to = other && !other.user.bot ? other : ctx.member;
      const b = bar(g, to.id);
      if (b.drunk >= CUT_OFF && d.units > 0) return ctx.fail(`Le barman regarde ${to.id === ctx.author.id ? 'ta tronche' : `**${to.displayName}**`} et glisse un verre d'eau à la place. C'est fini pour ce soir.`);
      if (wallet(g, ctx.author.id) < d.price) return ctx.fail(`**${d.name}** : ${$(ctx, d.price)}. T'as pas les moyens. L'eau du robinet est gratuite aux toilettes.`);
      members.add(g, ctx.author.id, 'wallet', -d.price);
      saveBar(g, ctx.author.id, x => (x.tab += d.price));
      saveBar(g, to.id, x => { x.drunk += d.units; x.drinks += d.units > 0 ? 1 : 0; x.counts[key] = (x.counts[key] || 0) + 1; });
      const now = bar(g, to.id);
      const who = to.id === ctx.author.id ? `**${ctx.member.displayName}** commande : **${d.name}**.` : `**${ctx.member.displayName}** offre à **${to.displayName}** : **${d.name}**.`;
      const gif = anim.drinkGif({ key, title: who.replace(/\*/g, ''), caption: d.name, final: `${to.displayName} · ${level(now.drunk)}` });
      ctx.send(withGif(embed(`${who}\n${pick(d.lines)}\n\n${to.displayName} : **${level(now.drunk)}** · ${gl(now.drunk)} g/L`, { footer: `${$(ctx, d.price)} ajoutés à l'ardoise de ${ctx.member.displayName}` }), gif));
    },
  },
  {
    ...base, name: 'heineken', aliases: ['heine', 'hk', 'binouze'], usage: '<mise>', cooldown: 3, category: 'casino',
    description: 'Parie sur une Heineken. Capsule dorée x5, bien fraîche x2, bouteille tombée = rien.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id;
      const b = parseAmount(ctx.args[0], wallet(g, u));
      if (!b || b < 10) return ctx.usage();
      const max = ctx.cfg.economy.maxBet;
      if (max && b > max) return ctx.fail(`La mise max est de ${$(ctx, max)}.`);
      if (b > wallet(g, u)) return ctx.fail(`T'as que ${$(ctx, wallet(g, u))} en liquide.`);
      const drunk = bar(g, u).drunk;
      if (drunk >= CUT_OFF) return ctx.fail('Le barman planque les Heineken quand il te voit arriver. Bois de l\'eau.');
      members.add(g, u, 'wallet', -b); stats.wager(g, u, 'heineken', b);
      // Each unit you already drank shifts a bit of the "ice cold" chance into "dropped".
      const slip = Math.min(12, drunk * 1.5);
      const table = [
        ['golden', 3, 5, 'Capsule dorée', 'Sous la capsule : gagnant. Le bar devient fou.'],
        ['cold', 27 - slip, 2, 'Bien fraîche', 'Température parfaite. Gorgée parfaite.'],
        ['warm', 20, 1, 'Tiède', 'Buvable. À peine. Tu récupères ta mise.'],
        ['flat', 18, 0.5, 'Éventée', 'Ouverte depuis hier. Moitié remboursée pour le trauma.'],
        ['dropped', 27 + slip, 0, 'Tombée', drunk >= 3 ? 'Tes mains répondent plus.' : 'Elle t\'a glissé des mains. Du verre partout.'],
        ['stolen', 5, 0, 'Volée', 'T\'as tourné la tête une seconde. Quelqu\'un l\'a bue.'],
      ];
      let r = Math.random() * 100, i = 0;
      while ((r -= table[i][1]) > 0 && i < table.length - 1) i++;
      const [state, , mult, label, line] = table[i];
      const payout = Math.floor(b * mult);
      if (payout) { members.add(g, u, 'wallet', payout); stats.payout(g, u, 'heineken', payout, b); }
      if (state !== 'dropped' && state !== 'stolen') saveBar(g, u, x => { x.drunk += 1; x.drinks++; x.counts.heineken = (x.counts.heineken || 0) + 1; });
      const delta = payout - b;
      ctx.send({ files: [await heinekenCard({ user: ctx.member, state, sub: `${label} · x${mult}`, line, outcome: delta > 0 ? 'win' : delta < 0 ? 'lose' : 'tie', label: delta > 0 ? 'Gagné' : delta < 0 ? 'Perdu' : 'Égalité', delta, bet: b, balance: wallet(g, u), currency: cur(ctx) })] });
    },
  },
  {
    ...base, name: 'drunk', aliases: ['breathalyzer', 'alcootest', 'bac', 'promille'], usage: '[membre|réponse]', description: 'Alcootest.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const b = bar(ctx.guild.id, m.id);
      const verdict = b.drunk < 1 ? 'Clean. Bizarrement clean.' : b.drunk < 3 ? 'Peut encore conduire un caddie.' : b.drunk < 5 ? 'Devrait pas écrire à son ex là, maintenant.' : b.drunk < 7 ? 'En train d\'expliquer le Bitcoin à un inconnu.' : b.drunk < 10 ? 'Fait un câlin au videur.' : 'Fait maintenant partie du sol.';
      const sober = b.drunk > 0 ? ` Sobre dans environ ${Math.ceil(b.drunk * 20)} min.` : '';
      ctx.send(embed(`**${m.displayName}** souffle dans le ballon.\n\n**${gl(b.drunk)} g/L** · ${level(b.drunk)}\n${verdict}${sober}`, { title: 'Alcootest' }));
    },
  },
  {
    ...base, name: 'tab', aliases: ['addition', 'bill', 'bartab'], usage: '[membre|réponse]', description: 'L\'ardoise et la boisson préférée.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const b = bar(ctx.guild.id, m.id);
      const fav = Object.entries(b.counts || {}).sort((a, c) => c[1] - a[1])[0];
      ctx.send(embed(`Dépensé au bar **${$(ctx, b.tab)}**\nVerres **${fmtNum(b.drinks)}**\nBoisson préférée **${fav ? `${MENU[fav[0]]?.name || fav[0]} (${fav[1]})` : 'rien pour l\'instant'}**`, { title: `L'ardoise de ${m.displayName}` }));
    },
  },
  {
    ...base, name: 'drinkers', aliases: ['alcos', 'barlb', 'regulars'], description: 'Les plus gros buveurs du serveur.',
    async run(ctx) {
      const rows = db.prepare(`SELECT user_id, json_extract(data, '$.bar.drinks') AS d, json_extract(data, '$.bar.tab') AS t FROM members WHERE guild_id = ? AND d > 0 ORDER BY d DESC LIMIT 10`).all(ctx.guild.id);
      if (!rows.length) return ctx.fail('Personne boit ici. Serveur chelou.');
      ctx.send(embed(rows.map((r, i) => `\`${i + 1}\` <@${r.user_id}> · ${fmtNum(r.d)} verres · ${$(ctx, r.t || 0)}`).join('\n'), { title: 'Les habitués du bar' }));
    },
  },
  {
    ...base, name: 'drunktext', aliases: ['slur', 'hic'], usage: '<texte>', description: 'Dis un truc comme après quelques verres.',
    async run(ctx) {
      const t = ctx.rest(0);
      if (!t) return ctx.usage();
      const d = Math.max(4, bar(ctx.guild.id, ctx.author.id).drunk);
      ctx.send({ content: slur(t, d).slice(0, 1900), allowedMentions: { parse: [] } });
    },
  },
  {
    ...base, name: 'cheers', aliases: ['santé', 'sante', 'toast', 'prost'], usage: '[membre|réponse]', description: 'Lève ton verre.',
    async run(ctx) {
      const m = await ctx.target();
      const lines = m && m.id !== ctx.member.id
        ? [`**${ctx.member.displayName}** et **${m.displayName}** trinquent. En se regardant dans les yeux. Sept ans de bonheur assurés.`, `**${ctx.member.displayName}** trinque avec **${m.displayName}**. La moitié du verre finit sur la table.`, `**${ctx.member.displayName}** lève son verre à **${m.displayName}** et fait un discours de 12 minutes que personne a demandé.`]
        : [`**${ctx.member.displayName}** lève son verre à personne en particulier.`, `**${ctx.member.displayName}** trinque au bot. Le bot est ému.`, `**${ctx.member.displayName}** gueule SANTÉ et tout le bar répond.`];
      const gif = anim.cheersGif({ a: ctx.member.displayName, b: m && m.id !== ctx.member.id ? m.displayName : 'Le bar' });
      ctx.send(withGif(embed(pick(lines)), gif));
    },
  },
  {
    ...base, name: 'burp', aliases: ['rot'], description: 'Très nécessaire.',
    async run(ctx) {
      const d = bar(ctx.guild.id, ctx.author.id).drunk;
      const len = Math.min(40, 3 + Math.floor(d * 3) + rand(0, 6));
      ctx.send(embed(`**B${'U'.repeat(len)}RP**\n${pick(['Les vitres tremblent.', 'Un chien aboie au loin.', 'Noté 7/10 par le barman.', 'Quelqu\'un applaudit.', 'La musique s\'arrête une seconde.'])}`));
    },
  },
  {
    ...base, name: 'water', aliases: ['sober', 'eau', 'soberup'], description: 'Bois un verre d\'eau pour dessoûler un peu.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id;
      if (wallet(g, u) < MENU.water.price) return ctx.fail('T\'es trop fauché pour un verre d\'eau. Respect, c\'est fort.');
      members.add(g, u, 'wallet', -MENU.water.price);
      saveBar(g, u, x => { x.drunk -= 2; x.tab += MENU.water.price; });
      ctx.ok(`${pick(MENU.water.lines)} Tu es maintenant **${level(bar(g, u).drunk)}**.`);
    },
  },
  {
    ...base, name: 'hangover', aliases: ['gueuledebois', 'headache'], description: 'Le lendemain matin.',
    async run(ctx) {
      const b = bar(ctx.guild.id, ctx.author.id);
      if (b.drinks === 0) return ctx.send(embed('T\'as jamais rien bu ici. Ta tête va très bien. Chiant.'));
      ctx.send(embed(pick([
        'Tu te réveilles avec une seule chaussure et un plot de chantier. Aucune idée d\'où ils viennent.',
        'Ton tel a 14 messages envoyés. Tu vas pas les lire.',
        'Y a un kebab dans ta poche. Il est encore chaud.',
        'Tu jures de plus jamais boire. Encore.',
        `Ton appli bancaire affiche ${$(ctx, b.tab)} au bar. Tu fermes l'appli.`,
        'Le soleil t\'agresse personnellement.',
      ]), { title: 'Gueule de bois' }));
    },
  },
  {
    ...base, name: 'uber', aliases: ['taxi', 'ridehome'], cooldown: 30, description: 'Rentre chez toi en VTC. Résultats variables.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, cost = rand(15, 90);
      if (wallet(g, u) < cost) return ctx.fail('Carte refusée. Tu rentres à pied.');
      members.add(g, u, 'wallet', -cost);
      ctx.send(embed(`${pick([
        'Le chauffeur met de l\'accordéon pendant 40 minutes. Tu arrives à la mauvaise adresse.',
        'Tu t\'endors. Tu te réveilles à Nîmes.',
        'Le chauffeur te raconte toute sa vie. Vous pleurez ensemble.',
        'Tu mets 5 étoiles au chauffeur. Il t\'en met 1.',
        'Tu ouvres la fenêtre et tu chantes tout le trajet.',
        'T\'arrives chez toi. Tes clés sont restées au bar.',
      ])}\n\nPrix de la course **${$(ctx, cost)}**.`, { title: 'Retour à la maison' }));
    },
  },
  {
    ...base, name: 'barfight', aliases: ['bagarre', 'brawl'], usage: '<membre|réponse>', cooldown: 10, description: 'Lance une bagarre de bar. Rien de bon n\'en sort.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || m.id === ctx.member.id) return ctx.usage();
      const [w, l] = Math.random() < 0.5 ? [ctx.member, m] : [m, ctx.member];
      ctx.send(embed(pick([
        `**${ctx.member.displayName}** balance une cacahuète sur **${m.displayName}**. C'est le chaos. **${w.displayName}** repart avec la veste de **${l.displayName}**.`,
        `**${ctx.member.displayName}** provoque **${m.displayName}**. Les deux glissent sur la même flaque. Le videur sort **${l.displayName}**.`,
        `**${ctx.member.displayName}** tente une droite sur **${m.displayName}** et touche le juke-box. Il passe plus qu'une seule chanson. C'est **${l.displayName}** qui prend.`,
        `**${ctx.member.displayName}** et **${m.displayName}** font un bras de fer pendant 20 minutes. **${w.displayName}** gagne. Tout le monde est rentré.`,
      ]), { title: 'Bagarre au bar' }));
    },
  },
  {
    ...base, name: 'lastcall', aliases: ['lastround', 'tournee'], description: 'Dernière tournée. Paie un verre aux derniers qui ont parlé.',
    async run(ctx) {
      const msgs = await ctx.channel.messages.fetch({ limit: 40 }).catch(() => null);
      const people = [...new Set((msgs ? [...msgs.values()] : []).filter(x => !x.author.bot).map(x => x.author.id))].slice(0, 8);
      const cost = MENU.beer.price * people.length;
      if (!people.length) return ctx.fail('Y a personne.');
      if (wallet(ctx.guild.id, ctx.author.id) < cost) return ctx.fail(`Une tournée pour ${people.length} coûte ${$(ctx, cost)}. T'as pas les moyens d'être généreux.`);
      members.add(ctx.guild.id, ctx.author.id, 'wallet', -cost);
      saveBar(ctx.guild.id, ctx.author.id, x => (x.tab += cost));
      for (const id of people) saveBar(ctx.guild.id, id, x => { x.drunk += 1; x.drinks++; x.counts.beer = (x.counts.beer || 0) + 1; });
      ctx.send({ content: people.map(id => `<@${id}>`).join(' '), embeds: [embed(`**${ctx.member.displayName}** sonne la cloche. Tournée générale !\n${people.length} verres · ${$(ctx, cost)}`, { title: 'Dernière tournée' })], allowedMentions: { users: people } });
    },
  },
  {
    ...base, name: 'shots', aliases: ['shotduel', 'cuite'], usage: '<membre|réponse> [mise]', description: 'Shot pour shot. Le premier qui tombe a perdu.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || m.user.bot || m.id === ctx.member.id) return ctx.usage();
      const g = ctx.guild.id;
      const amount = ctx.args[0] ? parseAmount(ctx.args[0], wallet(g, ctx.author.id)) || 0 : 0;
      if (amount && (wallet(g, ctx.author.id) < amount || wallet(g, m.id) < amount)) return ctx.fail('Vous devez avoir ce montant en liquide tous les deux.');
      const msg = await ctx.send({ content: `<@${m.id}>`, embeds: [embed(`**${ctx.member.displayName}** te défie en duel de shots${amount ? ` pour **${$(ctx, amount)}**` : ''}.`)], components: [row(btn('ok', 'Sers-les', ButtonStyle.Success), btn('no', 'Se dégonfler'))], allowedMentions: { users: [m.id] } });
      const i = await msg.awaitMessageComponent({ filter: x => x.user.id === m.id, time: 60000 }).catch(() => null);
      if (!i || i.customId === 'no') return msg.edit({ embeds: [embed(i ? `**${m.displayName}** s'est dégonflé.` : 'Pas de réponse.')], components: [] });
      if (amount && (wallet(g, ctx.author.id) < amount || wallet(g, m.id) < amount)) return i.update({ embeds: [embed('Quelqu\'un a dépensé l\'argent entre-temps.')], components: [] });
      const players = [ctx.member, m], level0 = players.map(p => bar(g, p.id).drunk);
      const log = []; let loser = null, n = 0;
      while (!loser && n < 15) {
        n++;
        for (let k = 0; k < 2 && !loser; k++) {
          const risk = 0.04 + (level0[k] + n * 1.5) * 0.025;
          if (Math.random() < risk) { loser = players[k]; log.push(`Shot ${n} : **${players[k].displayName}** s'écroule.`); }
        }
        if (!loser) log.push(`Shot ${n} : les deux tiennent encore debout${n > 4 ? ', à peine' : ''}.`);
      }
      loser = loser || players[rand(0, 1)];
      const winner = players.find(p => p.id !== loser.id);
      for (const p of players) saveBar(g, p.id, x => { x.drunk += n * 1.5; x.drinks += n; x.counts.vodka = (x.counts.vodka || 0) + n; });
      if (amount) { members.add(g, winner.id, 'wallet', amount); members.add(g, loser.id, 'wallet', -amount); }
      const gif = anim.shotsGif({ a: ctx.member.displayName, b: m.displayName, rounds: n, loser: players.indexOf(loser), amount: amount ? $(ctx, amount) : '' });
      await i.update({ content: null, embeds: [embed(`Shot pour shot : **${ctx.member.displayName}** vs **${m.displayName}**${amount ? ` pour **${$(ctx, amount)}**` : ''}.`, { title: 'Duel de shots' }).setImage(`attachment://${gif.file.name}`)], files: [gif.file], components: [] });
      await wait(gif.ms + 800);
      ctx.send(embed(`${log.slice(-8).join('\n')}\n\n**${winner.displayName}** gagne${amount ? ` **${$(ctx, amount)}**` : ''}. **${loser.displayName}** dort sous la table.`, { title: 'Duel de shots' }));
    },
  },
  {
    ...base, name: 'pochon', aliases: ['weed', 'beuh', 'bag', 'dealer'], usage: '[variété]', cooldown: 5, category: 'economy',
    description: 'Achète un pochon au dealer. Très cher, booste tes revenus de travail pendant un moment.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id;
      const key = findStrain(ctx.args[0]);
      if (!key) {
        const now = active(g, u);
        const lines = Object.entries(STRAINS).map(([k, s]) => `**${s.name}** · ${$(ctx, s.price)}\n+${s.pct}% de revenus pendant ${s.min} min · \`${ctx.prefix}pochon ${k}\``);
        return ctx.send(embed(`${lines.join('\n\n')}\n\nBooste ${BOOSTED}. Les jeux du casino ne sont pas boostés.${now ? `\n\nActif : **${now.name}** · encore ${fmtDuration(now.until - Date.now())}` : ''}`, { title: 'Le dealer', footer: 'Cash uniquement. Pas de remboursement. Il te connaît pas.' }));
      }
      const s = STRAINS[key], now = active(g, u);
      if (now) return ctx.fail(`T'es encore sous **${now.name}** pendant ${fmtDuration(now.until - Date.now())}. Le dealer dit de repasser plus tard.`);
      if (wallet(g, u) < s.price) return ctx.fail(`**${s.name}**, c'est ${$(ctx, s.price)}. Le dealer se fout de ton portefeuille.`);
      members.add(g, u, 'wallet', -s.price);
      saveBar(g, u, x => (x.weed = (x.weed || 0) + s.price));
      if (Math.random() < 0.07) {
        return ctx.send(embed(`${pick(['Tu ouvres le pochon. C\'est de l\'origan.', 'C\'est du thé vert. D\'un sachet de thé. On voit encore l\'étiquette.', 'Le dealer t\'a vendu de l\'herbe. De la vraie herbe de pelouse.', 'Les flics débarquent. Tu jettes le pochon dans un buisson et tu cours.'])}\n\nT'as perdu **${$(ctx, s.price)}**. Pas de boost.`, { title: 'Arnaqué' }));
      }
      const until = Date.now() + s.min * 60000;
      members.data(g, u, d => (d.pochon = { key, until }));
      ctx.send(embed(`T'as acheté un pochon de **${s.name}** pour **${$(ctx, s.price)}**.\n${s.line}\n\n**+${s.pct}%** sur ${BOOSTED} jusqu'à <t:${Math.floor(until / 1000)}:t>.`, { title: 'Pochon' }));
    },
  },
  {
    ...base, name: 'high', aliases: ['planer', 'stoned', 'boost'], usage: '[membre|réponse]', description: 'Vérifie un boost de pochon actif.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const b = active(ctx.guild.id, m.id);
      if (!b) return ctx.send(embed(`**${m.displayName}** a les idées claires. Pas de boost.`));
      ctx.send(embed(`**${m.displayName}** est sous **${b.name}**.\n**+${b.pct}%** de revenus · encore ${fmtDuration(b.until - Date.now())}\n${pick(['Fixe un mur. Le mur est en train de gagner.', 'Se marre devant une cuillère.', 'Est « sur le point de se mettre au taf » depuis 20 minutes.', 'A commandé trois pizzas. En a mangé quatre.'])}`));
    },
  },
  {
    ...base, name: 'munchies', aliases: ['dalle', 'snack'], cooldown: 10, description: 'La dalle sans raison.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, cost = rand(20, 120);
      if (!active(g, u)) return ctx.send(embed('T\'es même pas perché. Mange une salade.'));
      if (wallet(g, u) < cost) return ctx.fail('Fauché et affamé. Tragique.');
      members.add(g, u, 'wallet', -cost);
      ctx.send(embed(`${pick(['T\'as mangé une pizza familiale tout seul.', 'T\'as mis des céréales dans un kebab. C\'était incroyable.', 'T\'as acheté tous les parfums de chips à l\'épicerie de nuit.', 'T\'as mis de la glace au micro-ondes. Pose pas de questions.', 'T\'as mangé les snacks que tu gardais pour demain. Et ceux d\'après-demain.'])}\n\nCourses de grignotage **${$(ctx, cost)}**.`, { title: 'La dalle' }));
    },
  },
  {
    ...base, name: 'beerpong', aliases: ['bp', 'pong'], usage: '<mise>', cooldown: 3, category: 'casino', description: 'Beer pong contre le barman. Plus t\'es bourré, plus tu rates.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id;
      const b = parseAmount(ctx.args[0], wallet(g, u));
      if (!b || b < 10) return ctx.usage();
      const max = ctx.cfg.economy.maxBet;
      if (max && b > max) return ctx.fail(`La mise max est de ${$(ctx, max)}.`);
      if (b > wallet(g, u)) return ctx.fail(`T'as que ${$(ctx, wallet(g, u))} en liquide.`);
      members.add(g, u, 'wallet', -b); stats.wager(g, u, 'beerpong', b);
      const drunk = bar(g, u).drunk;
      const aim = Math.max(0.1, 0.31 - drunk * 0.02), house = 0.33;
      let you = 6, them = 6, turns = 0; const hits = [];
      while (you && them && turns < 200) { turns++; if (Math.random() < aim) { them--; hits.push({ by: 'you' }); } if (them && Math.random() < house) { you--; hits.push({ by: 'house' }); } }
      const won = them === 0;
      if (won) { members.add(g, u, 'wallet', b * 2); stats.payout(g, u, 'beerpong', b * 2, b); }
      saveBar(g, u, x => { x.drunk += (6 - you) * 0.5; x.drinks += 6 - you; });
      const gif = anim.pongGif({ name: ctx.member.displayName, hits, won });
      await ctx.send(withGif(embed(`**${ctx.member.displayName}** contre le barman pour **${$(ctx, b)}**.`, { title: 'Beer pong' }), gif));
      await wait(gif.ms + 800);
      ctx.send(embed(`${won ? `T'as mis la dernière balle. Tu gagnes **${$(ctx, b)}**.` : `Le barman a vidé ton côté. Tu perds **${$(ctx, b)}** et t'as bu ${6 - you} verre${6 - you > 1 ? 's' : ''}.`}`, { title: 'Beer pong' }));
    },
  },
];
