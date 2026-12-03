const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { members } = require('../lib/db');
const { embed, pick, rand, E } = require('../lib/util');

const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row = (...b) => new ActionRowBuilder().addComponents(...b);
// Strip accents so players can type "e" for "é", etc.
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').toLowerCase();

const BALL = ['C\'est certain.', 'Sans aucun doute.', 'Oui.', 'Très probablement.', 'Tout porte à croire que oui.', 'Redemande plus tard.', 'Impossible à prédire pour l\'instant.', 'Vaut mieux pas te le dire maintenant.', 'Compte pas dessus.', 'Mes sources disent non.', 'J\'en doute fort.', 'Non.'];
const TRIVIA = [
  ['Quel est le plus grand océan du monde ?', 'Pacifique', ['Atlantique', 'Indien', 'Arctique']], ['Combien de bits dans un octet ?', '8', ['4', '16', '10']],
  ['Quelle planète est surnommée la planète rouge ?', 'Mars', ['Vénus', 'Jupiter', 'Mercure']], ['En quelle année Discord est sorti ?', '2015', ['2013', '2016', '2017']],
  ['Quel est le symbole chimique de l\'or ?', 'Au', ['Ag', 'Or', 'Gd']], ['Quel langage tourne nativement dans un navigateur ?', 'JavaScript', ['Python', 'C++', 'Java']],
  ['Quelle est la capitale du Japon ?', 'Tokyo', ['Osaka', 'Kyoto', 'Séoul']], ['Combien y a-t-il de continents ?', '7', ['5', '6', '8']],
  ['Quel est l\'animal terrestre le plus rapide ?', 'Guépard', ['Lion', 'Cheval', 'Gazelle']], ['Combien font 12 × 12 ?', '144', ['124', '132', '156']],
  ['Quel élément a le numéro atomique 1 ?', 'Hydrogène', ['Hélium', 'Oxygène', 'Carbone']], ['Qui a peint la Joconde ?', 'Léonard de Vinci', ['Michel-Ange', 'Raphaël', 'Van Gogh']],
  ['Quel est le plus long fleuve du monde ?', 'Nil', ['Amazone', 'Yangtsé', 'Mississippi']], ['Combien de côtés a un hexagone ?', '6', ['5', '7', '8']],
  ['Quelle est la substance naturelle la plus dure ?', 'Diamant', ['Quartz', 'Fer', 'Granit']], ['Quel pays est le plus peuplé ?', 'Inde', ['Chine', 'États-Unis', 'Indonésie']],
  ['Que veut dire CPU ?', 'Central Processing Unit', ['Computer Power Unit', 'Core Processing Utility', 'Central Program Unit']], ['Quel est le plus petit nombre premier ?', '2', ['1', '3', '0']],
  ['Quel gaz les plantes absorbent-elles ?', 'Dioxyde de carbone', ['Oxygène', 'Azote', 'Hélium']], ['Dans quel pays se trouvent les pyramides de Gizeh ?', 'Égypte', ['Mexique', 'Pérou', 'Soudan']],
  ['Dans quelle région se trouve Montpellier ?', 'Occitanie', ['Provence-Alpes-Côte d\'Azur', 'Nouvelle-Aquitaine', 'Auvergne-Rhône-Alpes']], ['Comment s\'appelle la grande place centrale de Montpellier ?', 'Place de la Comédie', ['Place Bellecour', 'Place du Capitole', 'Place Stanislas']],
];
const WYR = ['pouvoir voler ou être invisible', 'vivre sans musique ou sans films', 'toujours avoir 10 minutes de retard ou 20 minutes d\'avance', 'avoir de l\'argent illimité ou du temps illimité', 'vivre au bord de la mer ou à la montagne', 'ne plus jamais utiliser les réseaux sociaux ou ne plus jamais regarder la télé', 'parler toutes les langues ou jouer de tous les instruments', 'être célèbre ou être riche', 'voyager dans le passé ou dans le futur', 'perdre ton téléphone ou ton portefeuille', 'ne manger que des pizzas ou que des burgers pour toujours', 'avoir un bouton retour arrière ou un bouton pause sur ta vie'];
const TRUTH = ['C\'est quoi le truc le plus gênant que t\'as fait en public ?', 'C\'était qui ton premier crush ?', 'C\'est quoi un secret que t\'as jamais dit à personne ici ?', 'C\'est quoi ta pire habitude ?', 'C\'est quoi le dernier mensonge que t\'as dit ?', 'C\'est quoi ta plus grande peur ?', 'À qui sur ce serveur tu confierais un secret ?', 'C\'est quoi le truc le plus chelou que t\'as cherché sur internet ?', 'De quoi t\'es fier mais t\'en parles jamais ?', 'C\'est quoi l\'emoji que t\'utilises le plus, et pourquoi ?'];
const DARE = ['Change ton pseudo pour un truc choisi par la personne au-dessus de toi pendant 1 heure.', 'Envoie la 5e photo de ta galerie (si c\'est safe).', 'Écris ton prochain message avec tes coudes.', 'Écris un petit poème sur la dernière personne qui a parlé.', 'Écris uniquement en majuscules pendant 10 minutes.', 'Envoie un vocal où tu chantes une ligne d\'une chanson.', 'Fais un compliment à trois personnes du chat.', 'Mets un avatar marrant pendant 30 minutes.', 'Raconte une blague dans le chat, là, maintenant.', 'Parle uniquement avec des questions pendant tes 5 prochains messages.'];
const WORDS = ['montpellier', 'discord', 'gardien', 'clavier', 'javascript', 'trésor', 'port', 'phare', 'minuit', 'satellite', 'blackjack', 'roulette', 'volcan', 'galaxie', 'pingouin', 'montagne', 'comédie', 'garrigue', 'cigale', 'pétanque', 'tramway', 'apéro'];
const SENTENCES = ['Portez ce vieux whisky au juge blond qui fume.', 'Montpellier Guard protège ce serveur tous les jours.', 'C\'est en forgeant qu\'on devient forgeron.', 'Une mer calme n\'a jamais fait un bon marin.', 'Chaque ligne de code raconte une petite histoire.', 'Montpellier est la meilleure ville du sud.'];
const RPS = { Rock: 'Pierre', Paper: 'Feuille', Scissors: 'Ciseaux' };

module.exports = [
  { name: '8ball', aliases: ['8b', 'ask'], usage: '<question>', description: 'Pose une question à la boule magique.', run: ctx => (ctx.rest() ? ctx.embed(`**${ctx.rest()}**\n${pick(BALL)}`) : ctx.usage()) },
  { name: 'coin', aliases: ['coinflip2', 'toss'], description: 'Pile ou face.', run: ctx => ctx.embed(`**${Math.random() < 0.5 ? 'Pile' : 'Face'}**`) },
  { name: 'roll', aliases: ['die'], usage: '[NdM]', description: 'Lance des dés, ex. 2d6.', run: ctx => { const [n = 1, s = 6] = (ctx.args[0] || '1d6').split('d').map(Number); const c = Math.min(Math.max(n || 1, 1), 50); const r = Array.from({ length: c }, () => rand(1, Math.min(Math.max(s || 6, 2), 1000))); ctx.embed(`${r.join(', ')}${c > 1 ? `\nTotal **${r.reduce((a, b) => a + b, 0)}**` : ''}`); } },
  { name: 'rate', usage: '<truc>', description: 'Note un truc sur 10.', run: ctx => ctx.embed(`Je mets **${rand(0, 10)}/10** à **${ctx.rest() || ctx.member.displayName}**.`) },
  {
    name: 'ship', usage: '<membre> [membre|réponse]', description: 'Compatibilité amoureuse.',
    async run(ctx) {
      const a = await ctx.target(); const b = (await ctx.target()) || ctx.member;
      if (!a) return ctx.usage();
      const ids = [a.id, b.id].sort().join('');
      let h = 0; for (const c of ids) h = (h * 31 + c.charCodeAt(0)) % 101;
      const name = a.displayName.slice(0, Math.ceil(a.displayName.length / 2)) + b.displayName.slice(Math.floor(b.displayName.length / 2));
      ctx.embed(`**${a.displayName}** × **${b.displayName}**\n\`${'█'.repeat(Math.round(h / 5)).padEnd(20, '░')}\` **${h}%**\nNom du couple : **${name}**`);
    },
  },
  {
    name: 'rps', aliases: ['rockpaperscissors'], usage: '[membre|réponse]', description: 'Pierre-feuille-ciseaux contre le bot ou un membre.',
    async run(ctx) {
      const opp = await ctx.target();
      const choices = ['Rock', 'Paper', 'Scissors'];
      const beats = (x, y) => (x === 'Rock' && y === 'Scissors') || (x === 'Paper' && y === 'Rock') || (x === 'Scissors' && y === 'Paper');
      const players = opp && !opp.user.bot && opp.id !== ctx.author.id ? [ctx.author.id, opp.id] : [ctx.author.id];
      const picks = {};
      const msg = await ctx.send({ embeds: [embed(players.length > 1 ? `<@${players[0]}> vs <@${players[1]}>. Choisissez.` : 'Choisis.', { title: 'Pierre Feuille Ciseaux' })], components: [row(...choices.map(c => btn(c, RPS[c])))] });
      const col = msg.createMessageComponentCollector({ filter: i => players.includes(i.user.id), time: 60000 });
      col.on('collect', i => {
        if (picks[i.user.id]) return i.reply({ embeds: [embed('T\'as déjà choisi.')], ephemeral: true });
        picks[i.user.id] = i.customId;
        if (players.length === 1) picks.bot = pick(choices);
        if (Object.keys(picks).length < 2) return i.reply({ embeds: [embed(`T'as choisi **${RPS[i.customId]}**.`)], ephemeral: true });
        col.stop('done');
        const [p1, p2] = players.length > 1 ? players : [players[0], 'bot'];
        const a = picks[p1], b = picks[p2];
        const res = a === b ? 'Égalité.' : beats(a, b) ? `<@${p1}> gagne.` : p2 === 'bot' ? 'J\'ai gagné.' : `<@${p2}> gagne.`;
        i.update({ embeds: [embed(`<@${p1}> **${RPS[a]}** vs ${p2 === 'bot' ? 'moi' : `<@${p2}>`} **${RPS[b]}**\n${res}`, { title: 'Pierre Feuille Ciseaux' })], components: [] });
      });
      col.on('end', (_, r) => r !== 'done' && msg.edit({ components: [] }).catch(() => {}));
    },
  },
  {
    name: 'tictactoe', aliases: ['ttt'], usage: '<membre|réponse>', description: 'Morpion contre un membre.',
    async run(ctx) {
      const opp = await ctx.target();
      if (!opp || opp.user.bot || opp.id === ctx.author.id) return ctx.usage();
      const b = Array(9).fill(null), P = [ctx.author.id, opp.id]; let turn = 0;
      const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
      const win = () => lines.find(l => b[l[0]] !== null && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]);
      const grid = (end = false) => [0, 1, 2].map(r => row(...[0, 1, 2].map(c => { const i = r * 3 + c; return btn(`c${i}`, b[i] === null ? '·' : b[i] ? 'O' : 'X', b[i] === null ? ButtonStyle.Secondary : ButtonStyle.Primary, end || b[i] !== null); })));
      const msg = await ctx.send({ content: `<@${P[0]}> (X) vs <@${P[1]}> (O) · Au tour de <@${P[turn]}>`, components: grid(), allowedMentions: { users: [opp.id] } });
      const col = msg.createMessageComponentCollector({ filter: i => P.includes(i.user.id), time: 180000 });
      col.on('collect', i => {
        if (i.user.id !== P[turn]) return i.reply({ embeds: [embed('C\'est pas ton tour.')], ephemeral: true });
        b[+i.customId.slice(1)] = turn;
        const w = win();
        if (w || b.every(x => x !== null)) { col.stop('done'); return i.update({ content: w ? `<@${P[turn]}> gagne.` : 'Match nul.', components: grid(true) }); }
        turn = 1 - turn;
        i.update({ content: `<@${P[0]}> (X) vs <@${P[1]}> (O) · Au tour de <@${P[turn]}>`, components: grid() });
      });
      col.on('end', (_, r) => r !== 'done' && msg.edit({ content: 'Partie expirée.', components: grid(true) }).catch(() => {}));
    },
  },
  {
    name: 'guess', aliases: ['guessnumber', 'gn'], description: 'Devine un nombre entre 1 et 100 en 7 essais.',
    async run(ctx) {
      const n = rand(1, 100); let tries = 0;
      await ctx.embed('J\'ai choisi un nombre entre **1** et **100**. T\'as **7** essais.');
      const col = ctx.channel.createMessageCollector({ filter: m => m.author.id === ctx.author.id && /^\d+$/.test(m.content), time: 90000 });
      col.on('collect', m => {
        tries++; const g = +m.content;
        if (g === n) { col.stop('win'); const reward = 100 * (8 - tries); members.add(ctx.guild.id, ctx.author.id, 'wallet', reward); return m.reply({ embeds: [embed(`Trouvé en **${tries}** essai${tries > 1 ? 's' : ''}. +${reward} ${ctx.cfg.economy.currency}`)] }); }
        if (tries >= 7) { col.stop('lose'); return m.reply({ embeds: [embed(`Plus d'essais. C'était **${n}**.`)] }); }
        m.reply({ embeds: [embed(`${g < n ? 'Plus haut' : 'Plus bas'} ${E.dot} encore ${7 - tries}`)] });
      });
      col.on('end', (_, r) => r === 'time' && ctx.embed(`Temps écoulé. C'était **${n}**.`));
    },
  },
  {
    name: 'fasttype', aliases: ['typerace', 'ft'], description: 'Le premier à taper la phrase gagne.',
    async run(ctx) {
      const s = pick(SENTENCES);
      await ctx.embed(`Tape ça le plus vite possible :\n\n**${s.split(' ').join('​ ')}**`, { title: 'Course de frappe', footer: 'Les accents sont facultatifs' });
      const start = Date.now();
      const target = norm(s).replace(/[’]/g, '\'');
      const m = (await ctx.channel.awaitMessages({ filter: x => !x.author.bot && norm(x.content.trim()).replace(/[’]/g, '\'') === target, max: 1, time: 45000 })).first();
      if (!m) return ctx.embed('Personne n\'a fini à temps.');
      const sec = (Date.now() - start) / 1000;
      members.add(ctx.guild.id, m.author.id, 'wallet', 150);
      m.reply({ embeds: [embed(`Gagné en **${sec.toFixed(2)}s** (${Math.round((s.split(' ').length / sec) * 60)} mots/min). +150 ${ctx.cfg.economy.currency}`)] });
    },
  },
  {
    name: 'trivia', aliases: ['quiz'], description: 'Question de culture G avec une récompense.',
    async run(ctx) {
      const [q, a, wrong] = pick(TRIVIA);
      const opts = [a, ...wrong].sort(() => Math.random() - 0.5);
      const msg = await ctx.send({ embeds: [embed(q, { title: 'Quiz', footer: '20 secondes' })], components: [row(...opts.map((o, i) => btn(`q${i}`, o.slice(0, 80))))] });
      const i = await msg.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 20000 }).catch(() => null);
      if (!i) return msg.edit({ embeds: [embed(`${q}\n\nTemps écoulé. Réponse : **${a}**`, { title: 'Quiz' })], components: [] });
      const right = opts[+i.customId.slice(1)] === a;
      if (right) members.add(ctx.guild.id, ctx.author.id, 'wallet', 200);
      i.update({ embeds: [embed(`${q}\n\n${right ? `Bonne réponse. +200 ${ctx.cfg.economy.currency}` : `Raté. Réponse : **${a}**`}`, { title: 'Quiz' })], components: [] });
    },
  },
  {
    name: 'hangman', aliases: ['hm'], description: 'Pendu : devine les lettres dans le chat.',
    async run(ctx) {
      const word = pick(WORDS), w = norm(word); const got = new Set(); let lives = 6;
      // Show the real (accented) letter once its plain version has been found.
      const view = () => `\`${[...word].map((c, i) => (got.has(w[i]) ? c : '_')).join(' ')}\`\nVies **${lives}** ${E.dot} Essayées : ${[...got].filter(c => !w.includes(c)).join(' ') || '—'}`;
      const msg = await ctx.send(embed(view(), { title: 'Pendu', footer: 'Tape une lettre ou le mot entier (accents facultatifs)' }));
      const col = ctx.channel.createMessageCollector({ filter: m => m.author.id === ctx.author.id && /^[a-zà-ÿœæ]+$/i.test(m.content), time: 120000 });
      col.on('collect', m => {
        const g = norm(m.content); m.delete().catch(() => {});
        if (g.length > 1) { if (g === w) [...w].forEach(c => got.add(c)); else lives--; }
        else { if (!w.includes(g)) lives--; got.add(g); }
        const won = [...w].every(c => got.has(c));
        if (won || lives <= 0) { col.stop('done'); if (won) members.add(ctx.guild.id, ctx.author.id, 'wallet', 150); return msg?.edit({ embeds: [embed(`${won ? `Trouvé ! +150 ${ctx.cfg.economy.currency}` : 'Plus de vies. Pendu.'} Le mot était **${word}**.`, { title: 'Pendu' })] }); }
        msg?.edit({ embeds: [embed(view(), { title: 'Pendu' })] });
      });
    },
  },
  { name: 'wyr', aliases: ['wouldyourather'], description: 'Tu préfères.', run: async ctx => { const [a, b] = pick(WYR).split(' ou '); const m = await ctx.send(embed(`**A** ${a}\n**B** ${b}`, { title: 'Tu préfères…' })); await m?.react('🅰️'); await m?.react('🅱️'); } },
  { name: 'truth', description: 'Question action ou vérité : vérité.', run: ctx => ctx.embed(pick(TRUTH), { title: 'Vérité' }) },
  { name: 'dare', description: 'Question action ou vérité : action.', run: ctx => ctx.embed(pick(DARE), { title: 'Action' }) },
  { name: 'mock', usage: '<texte|réponse>', description: 'tExTe MoQuEuR.', run: ctx => { const t = ctx.rest() || ctx.replied?.content; t ? ctx.send([...t].map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join('')) : ctx.usage(); } },
  { name: 'clap', usage: '<texte>', description: 'Ajoute 👏 entre les mots.', run: ctx => (ctx.rest() ? ctx.send(ctx.rest().split(/\s+/).join(' 👏 ')) : ctx.usage()) },
  { name: 'emojify', usage: '<texte>', description: 'Texte en lettres emoji.', run: ctx => (ctx.rest() ? ctx.send([...norm(ctx.rest())].map(c => (/[a-z]/.test(c) ? `:regional_indicator_${c}:` : c === ' ' ? '   ' : c)).join(' ').slice(0, 2000)) : ctx.usage()) },
  { name: 'spoiler', usage: '<texte>', description: 'Chaque lettre en spoiler.', run: ctx => (ctx.rest() ? ctx.send([...ctx.rest()].map(c => `||${c}||`).join('').slice(0, 2000)) : ctx.usage()) },
  { name: 'howcool', usage: '[membre|réponse]', description: 'Coolomètre.', run: async ctx => { const m = await ctx.target({ self: true }); ctx.embed(`**${m.displayName}** est cool à **${rand(0, 100)}%**.`); } },
  { name: 'iq', usage: '[membre|réponse]', description: 'Test de QI 100% scientifique.', run: async ctx => { const m = await ctx.target({ self: true }); ctx.embed(`**${m.displayName}** a un QI de **${rand(60, 180)}**.`); } },
];
