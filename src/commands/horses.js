const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { members } = require('../lib/db');
const { embed, fmtNum, fmtDuration } = require('../lib/util');
const { BREEDS, COATS, newHorse, npcField, raceGif, horseCard } = require('../lib/horses');
const { raceCard } = require('../lib/casinoCards');
const { parseAmount } = require('./economy');
const stats = require('../lib/casinoStats');

const btn = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...b) => new ActionRowBuilder().addComponents(...b);
const $ = (ctx, n) => `${fmtNum(Math.floor(n))} ${ctx.cfg.economy.currency}`;
const wallet = (g, u) => members.get(g, u).wallet;
const horseOf = (g, u) => members.get(g, u).data.horse || null;
const saveHorse = (g, u, fn) => members.data(g, u, d => { if (d.horse) fn(d.horse); });
const cleanName = s => (s || '').replace(/[^\p{L}\p{N} '\-.]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const wait = ms => new Promise(r => setTimeout(r, ms));
const TRAIN_CD = 2 * 3600 * 1000;
const trainCost = h => Math.max(250, Math.floor(BREEDS[h.breed].price * 0.03));

const lobbies = new Set();
const racing = new Set();

module.exports = [
  {
    name: 'horseshop', aliases: ['stables', 'horsemarket', 'breeds'], category: 'casino', description: 'Les chevaux à vendre.',
    async run(ctx) {
      const lines = Object.entries(BREEDS).map(([k, b]) => `**${b.name}** · ${$(ctx, b.price)}\nVitesse ${b.speed} · Endurance ${b.stamina} · s'entraîne jusqu'à ${b.cap} · \`${ctx.prefix}buyhorse ${k}\``);
      ctx.send(embed(lines.join('\n\n'), { title: 'Écurie', footer: 'Un cheval par joueur. Robe et casaque au hasard.' }));
    },
  },
  {
    name: 'buyhorse', aliases: ['horsebuy'], usage: '<race> [nom]', category: 'casino', description: 'Achète ton propre cheval de course.',
    async run(ctx) {
      const key = Object.keys(BREEDS).find(k => k === ctx.args[0]?.toLowerCase().replace(/[^a-z]/g, '') || BREEDS[k].name.toLowerCase().startsWith(ctx.args[0]?.toLowerCase() || '#'));
      if (!key) return ctx.fail(`Race inconnue. Regarde \`${ctx.prefix}horseshop\`.`);
      const g = ctx.guild.id, u = ctx.author.id;
      const own = horseOf(g, u);
      if (own) return ctx.fail(`T'as déjà **${own.name}**. Vends-le d'abord avec \`${ctx.prefix}sellhorse\`.`);
      const b = BREEDS[key];
      if (wallet(g, u) < b.price) return ctx.fail(`Un ${b.name} coûte ${$(ctx, b.price)}. T'as ${$(ctx, wallet(g, u))} en liquide.`);
      const h = newHorse(key, cleanName(ctx.args.slice(1).join(' ')) || undefined);
      members.add(g, u, 'wallet', -b.price);
      members.data(g, u, d => (d.horse = h));
      ctx.send({ content: `T'as acheté **${h.name}**, un ${b.name} ${COATS[h.coat].name.toLowerCase()}.`, files: [await horseCard(h, ctx.member.displayName)] });
    },
  },
  {
    name: 'horse', aliases: ['myhorse', 'stable'], usage: '[membre|réponse]', category: 'casino', cooldown: 3, description: 'Affiche la carte d\'un cheval.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const h = horseOf(ctx.guild.id, m.id);
      if (!h) return ctx.fail(m.id === ctx.author.id ? `T'as pas de cheval. Regarde \`${ctx.prefix}horseshop\`.` : `${m.displayName} n'a pas de cheval.`);
      ctx.send({ files: [await horseCard(h, m.displayName)] });
    },
  },
  {
    name: 'renamehorse', aliases: ['horsename'], usage: '<nom>', category: 'casino', description: 'Renomme ton cheval.',
    async run(ctx) {
      const name = cleanName(ctx.rest(0));
      if (!name) return ctx.usage();
      if (!horseOf(ctx.guild.id, ctx.author.id)) return ctx.fail('You have no horse.');
      saveHorse(ctx.guild.id, ctx.author.id, h => (h.name = name));
      ctx.ok(`Ton cheval s'appelle maintenant **${name}**.`);
    },
  },
  {
    name: 'trainhorse', aliases: ['train', 'horsetrain'], category: 'casino', description: 'Entraîne ton cheval toutes les 2 heures pour monter sa vitesse ou son endurance.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, h = horseOf(g, u);
      if (!h) return ctx.fail('You have no horse.');
      const cap = BREEDS[h.breed].cap;
      if (h.speed >= cap && h.stamina >= cap) return ctx.fail(`**${h.name}** est au max de son entraînement (${cap}/${cap}).`);
      const left = (h.trained || 0) + TRAIN_CD - Date.now();
      if (left > 0) return ctx.fail(`**${h.name}** se repose. Reviens dans ${fmtDuration(left)}.`);
      const cost = trainCost(h);
      if (wallet(g, u) < cost) return ctx.fail(`L'entraînement coûte ${$(ctx, cost)}.`);
      members.add(g, u, 'wallet', -cost);
      const stat = h.speed >= cap ? 'stamina' : h.stamina >= cap ? 'speed' : Math.random() < 0.5 ? 'speed' : 'stamina';
      const gain = Math.min(cap - h[stat], 1 + Math.floor(Math.random() * 3));
      saveHorse(g, u, x => { x[stat] += gain; x.trained = Date.now(); });
      ctx.ok(`**${h.name}** s'est entraîné pour ${$(ctx, cost)}. ${stat === 'speed' ? 'Vitesse' : 'Endurance'} +${gain} (${h[stat] + gain}/${cap}).`);
    },
  },
  {
    name: 'sellhorse', aliases: ['horsesell'], category: 'casino', description: 'Vends ton cheval à moitié prix.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id, h = horseOf(g, u);
      if (!h) return ctx.fail('You have no horse.');
      const price = Math.floor(BREEDS[h.breed].price / 2);
      const msg = await ctx.send({ embeds: [embed(`Vendre **${h.name}** pour **${$(ctx, price)}** ?`)], components: [row(btn('yes', 'Vendre', ButtonStyle.Danger), btn('no', 'Garder'))] });
      const i = await msg.awaitMessageComponent({ filter: x => x.user.id === u, time: 30000 }).catch(() => null);
      if (!i || i.customId === 'no') return msg.edit({ embeds: [embed('Gardé. Il te remercie.')], components: [] });
      if (!horseOf(g, u)) return i.update({ embeds: [embed('Aucun cheval à vendre.')], components: [] });
      members.data(g, u, d => delete d.horse);
      members.add(g, u, 'wallet', price);
      i.update({ embeds: [embed(`**${h.name}** vendu pour **${$(ctx, price)}**.`)], components: [] });
    },
  },
  {
    name: 'race', aliases: ['horserace', 'horse-bet'], usage: '<mise> <1-5|moi>', cooldown: 5, category: 'casino',
    description: 'Parie sur un couloir ou fais courir ton cheval contre la maison. La victoire paie x4.',
    async run(ctx) {
      const g = ctx.guild.id, u = ctx.author.id;
      const mine = /^(mine|me|my|own|horse|moi|mien|perso|cheval)$/i.test(ctx.args[1] || '');
      const lane = parseInt(ctx.args[1]);
      if (!mine && !(lane >= 1 && lane <= 5)) return ctx.usage();
      const own = mine && horseOf(g, u);
      if (mine && !own) return ctx.fail(`T'as pas de cheval. Regarde \`${ctx.prefix}horseshop\`.`);
      const b = parseAmount(ctx.args[0], wallet(g, u));
      if (!b || b < 10) return ctx.usage();
      const max = ctx.cfg.economy.maxBet;
      if (max && b > max) return ctx.fail(`La mise max, c'est ${$(ctx, max)}.`);
      if (b > wallet(g, u)) return ctx.fail(`T'as que ${$(ctx, wallet(g, u))} en liquide.`);
      const k = `${g}:${u}`;
      if (racing.has(k)) return ctx.fail('Ton cheval est déjà en course.');
      racing.add(k);
      try {
        members.add(g, u, 'wallet', -b);
        stats.wager(g, u, 'race', b);
        let field, pick;
        if (own) {
          const avg = (own.speed + own.stamina) / 2;
          field = npcField(4, [own.name, own.silk], avg - 6, avg + 8);
          pick = Math.floor(Math.random() * 5) + 1;
          field.splice(pick - 1, 0, { ...own, owner: ctx.member.displayName });
        } else { field = npcField(5); pick = lane; }
        const mult = 4;
        const race = await raceGif(field, {
          sub: `${ctx.member.displayName} · couloir ${pick} · ${$(ctx, b)}`,
          line: order => (order[0] === pick - 1 ? `T'as gagné ${$(ctx, b * mult - b)}` : `T'avais parié sur le couloir ${pick}`),
        });
        const won = race.order[0] === pick - 1;
        if (won) { members.add(g, u, 'wallet', b * mult); stats.payout(g, u, 'race', b * mult, b); }
        if (own) saveHorse(g, u, h => { h.races++; if (won) { h.wins++; h.earned += b * mult - b; } });
        await ctx.send({ files: [race.file] });
        await wait(race.ms + 1200);
        const pos = race.order.reduce((a, lane, place) => ((a[lane] = 100 - place * 6), a), []);
        const delta = won ? b * mult - b : -b;
        ctx.send({ files: [await raceCard({ user: ctx.member, outcome: won ? 'win' : 'lose', label: won ? 'Gagné' : 'Perdu', delta, bet: b, balance: wallet(g, u), currency: ctx.cfg.economy.currency, pos, pick, winner: race.order[0] + 1, sub: own ? `${own.name} au couloir ${pick}` : null, colors: field.map(f => f.silk), names: field.map((f, i) => `${i + 1} ${f.name}`) })] });
      } finally { racing.delete(k); }
    },
  },
  {
    name: 'derby', aliases: ['horserace-pvp', 'hrace', 'racepvp'], usage: '<entrée>', category: 'casino',
    description: 'Lance une course entre joueurs avec leurs chevaux. Le gagnant rafle le pot ; si un cheval de la maison gagne, tout le monde perd.',
    async run(ctx) {
      const g = ctx.guild.id, chan = ctx.channel.id;
      const entry = parseAmount(ctx.args[0], wallet(g, ctx.author.id));
      if (!entry || entry < 10) return ctx.usage();
      const max = ctx.cfg.economy.maxBet;
      if (max && entry > max) return ctx.fail(`L'entrée max, c'est ${$(ctx, max)}.`);
      if (lobbies.has(chan)) return ctx.fail('Une course est déjà ouverte dans ce salon.');
      const players = new Map(); // id -> { member, horse }
      const join = (member) => {
        const h = horseOf(g, member.id);
        if (!h) return `Il te faut un cheval. Regarde \`${ctx.prefix}horseshop\`.`;
        if (players.has(member.id)) return 'T\'es déjà inscrit.';
        if (players.size >= 8) return 'La course est complète.';
        if (racing.has(`${g}:${member.id}`)) return 'Ton cheval est déjà en course.';
        if (wallet(g, member.id) < entry) return `L'entrée coûte ${$(ctx, entry)} et t'as pas assez de liquide.`;
        members.add(g, member.id, 'wallet', -entry);
        racing.add(`${g}:${member.id}`);
        players.set(member.id, { member, horse: h });
        return null;
      };
      const leave = id => { if (!players.delete(id)) return; members.add(g, id, 'wallet', entry); racing.delete(`${g}:${id}`); };
      const err = join(ctx.member);
      if (err) return ctx.fail(err);
      lobbies.add(chan);

      const view = (note = '') => embed(
        `${note ? `${note}\n\n` : ''}Entrée **${$(ctx, entry)}** · Pot **${$(ctx, entry * players.size)}**\n\n` +
        [...players.values()].map((p, i) => `\`${i + 1}\` **${p.horse.name}** · ${p.member.displayName} · ${p.horse.speed}/${p.horse.stamina}`).join('\n') +
        `\n\nLe premier rafle le pot. À moins de 4 joueurs, des chevaux de la maison s'ajoutent : si l'un d'eux gagne, tout le monde perd.\n${ctx.member.displayName} lance la course. Fermeture dans 60 s.`,
        { title: 'Derby' });
      const ctl = () => [row(btn('join', 'Rejoindre', ButtonStyle.Success), btn('leave', 'Quitter'), btn('start', 'Lancer', ButtonStyle.Primary))];
      const msg = await ctx.send({ embeds: [view()], components: ctl() });
      const col = msg.createMessageComponentCollector({ time: 60000 });
      col.on('collect', async i => {
        const id = i.user.id;
        if (i.customId === 'join') {
          const m = await ctx.guild.members.fetch(id).catch(() => null);
          const e = m ? join(m) : 'Membre introuvable.';
          if (e) return i.reply({ content: e, flags: 64 });
          return i.update({ embeds: [view()] });
        }
        if (i.customId === 'leave') {
          if (id === ctx.author.id) return i.reply({ content: 'L\'organisateur peut pas partir. Laisse le lobby expirer pour annuler.', flags: 64 });
          if (!players.has(id)) return i.reply({ content: 'T\'es pas dans cette course.', flags: 64 });
          leave(id); return i.update({ embeds: [view()] });
        }
        if (id !== ctx.author.id) return i.reply({ content: 'Seul l\'organisateur peut lancer.', flags: 64 });
        if (players.size < 2) return i.reply({ content: 'Il faut au moins 2 joueurs.', flags: 64 });
        col.stop('start'); i.update({ embeds: [view('Les chevaux sont dans les stalles.')], components: [] });
      });
      col.on('end', async (_, reason) => {
        try {
          if (reason !== 'start' && players.size < 2) {
            for (const id of [...players.keys()]) leave(id);
            return msg.edit({ embeds: [embed('Pas assez de joueurs. Entrées remboursées.', { title: 'Derby' })], components: [] }).catch(() => {});
          }
          if (reason !== 'start') msg.edit({ embeds: [view('Les chevaux sont dans les stalles.')], components: [] }).catch(() => {});
          const list = [...players.values()];
          const field = list.map(p => ({ ...p.horse, owner: p.member.displayName, uid: p.member.id }));
          if (field.length < 4) field.push(...npcField(4 - field.length, field.flatMap(f => [f.name, f.silk])));
          field.sort(() => Math.random() - 0.5);
          const pot = entry * list.length;
          for (const p of list) stats.wager(g, p.member.id, 'derby', entry);
          const race = await raceGif(field, {
            title: 'Derby', sub: `${list.length} joueurs · pot ${$(ctx, pot)}`,
            line: order => { const w = field[order[0]]; return w.uid ? `${w.owner} rafle ${$(ctx, pot)}` : `La maison garde ${$(ctx, pot)}`; },
          });
          const placed = race.order.map(i => field[i]);
          // Only a first place finish pays. A house horse in first means everyone loses.
          const winner = placed[0].uid ? placed[0] : null;
          if (winner) {
            members.add(g, winner.uid, 'wallet', pot);
            stats.payout(g, winner.uid, 'derby', pot, entry);
          }
          for (const p of list) saveHorse(g, p.member.id, h => { h.races++; if (winner && p.member.id === winner.uid) { h.wins++; h.earned += pot - entry; } });
          await ctx.send({ files: [race.file] });
          await wait(race.ms + 1200);
          const board = placed.map((f, i) => `\`${i + 1}\` **${f.name}** · ${f.uid ? f.owner : 'Maison'}`).join('\n');
          const ids = list.map(p => p.member.id);
          if (winner) ctx.send({ content: `<@${winner.uid}>`, embeds: [embed(`${board}\n\n**${winner.owner}** gagne **${$(ctx, pot)}** avec **${winner.name}**.`, { title: 'Résultats du derby' })], allowedMentions: { users: [winner.uid] } });
          else ctx.send({ content: ids.map(id => `<@${id}>`).join(' '), embeds: [embed(`${board}\n\nUn cheval de la maison a gagné. Tout le monde perd son entrée et la maison garde **${$(ctx, pot)}**.`, { title: 'Résultats du derby' })], allowedMentions: { users: ids } });
        } finally {
          for (const id of players.keys()) racing.delete(`${g}:${id}`);
          lobbies.delete(chan);
        }
      });
    },
  },
];
