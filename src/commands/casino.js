const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { members } = require('../lib/db');
const cards = require('../lib/casinoCards');
const stats = require('../lib/casinoStats');
const prono = require('../lib/prono');
const { embed, fmtNum, rand, pick, E } = require('../lib/util');
const { parseAmount } = require('./economy');

const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row = (...b) => new ActionRowBuilder().addComponents(...b);
const active = new Set();

async function bet(ctx, argIndex = 0) {
  const w = members.get(ctx.guild.id, ctx.author.id).wallet;
  const raw = ctx.args[argIndex], max = ctx.cfg.economy.maxBet, cur = ctx.cfg.economy.currency;
  const word = /^(all|max|tout|half|moiti[ée])$/i.test(raw || '');
  let a = parseAmount(raw, w);
  if (word && max && a > max) a = max; // "all" = as much as allowed
  if (word && a < 10) {
    const bank = members.get(ctx.guild.id, ctx.author.id).bank;
    await ctx.fail(`T'as que **${fmtNum(w)} ${cur}** en cash, il faut au moins 10 ${cur} pour jouer.${bank >= 10 ? ` Retire de la banque avec \`${ctx.prefix}withdraw\`.` : ''}`); return null;
  }
  if (!a || isNaN(a)) { await ctx.fail(`Utilisation : \`${ctx.prefix}${ctx.command.name} ${ctx.command.usage}\` (mise minimum 10, ou \`all\`)`); return null; }
  if (a < 10) { await ctx.fail(`La mise minimum, c'est 10 ${cur}.`); return null; }
  if (max && a > max) { await ctx.fail(`La mise max, c'est ${fmtNum(max)} ${ctx.cfg.economy.currency}.`); return null; }
  if (a > w) { await ctx.fail(`T'as que ${fmtNum(w)} ${ctx.cfg.economy.currency} en liquide.`); return null; }
  members.add(ctx.guild.id, ctx.author.id, 'wallet', -a);
  stats.wager(ctx.guild.id, ctx.author.id, ctx.command.name, a);
  ctx._stake = a;
  prono.start(ctx, a);
  return a;
}
const pay = (ctx, n) => {
  if (!(n > 0)) return;
  members.add(ctx.guild.id, ctx.author.id, 'wallet', Math.floor(n));
  stats.payout(ctx.guild.id, ctx.author.id, ctx.command.name, n, ctx._stake);
  prono.paid(ctx, Math.floor(n));
};
const $ = (ctx, n) => `${fmtNum(Math.floor(n))} ${ctx.cfg.economy.currency}`;
/** Send a result card. delta = net change for the player (payout - bet). */
async function result(ctx, kind, b, delta, o = {}) {
  const outcome = delta > 0 ? 'win' : delta < 0 ? 'lose' : 'tie';
  const label = { win: 'Gagné', lose: 'Perdu', tie: 'Égalité' }[outcome];
  const file = await cards[kind]({ ...o, user: ctx.member, outcome, label, delta, bet: b, currency: ctx.cfg.economy.currency, balance: members.get(ctx.guild.id, ctx.author.id).wallet });
  prono.done(ctx);
  return ctx.send({ files: [file] });
}
function lock(ctx) {
  const k = `${ctx.guild.id}:${ctx.author.id}`;
  if (active.has(k)) { ctx.fail('Finis ta partie en cours d\'abord.'); return null; }
  active.add(k); return () => active.delete(k);
}

// ---------- blackjack ----------
const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const deck = () => SUITS.flatMap(s => RANKS.map(r => ({ r, s }))).sort(() => Math.random() - 0.5);
const val = hand => { let t = 0, a = 0; for (const c of hand) { if (c.r === 'A') { a++; t += 11; } else t += ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r; } while (t > 21 && a--) t -= 10; return t; };
const show = h => h.map(c => `\`${c.r}${c.s}\``).join(' ');

// French roulette / rps keywords mapped to the English ones used internally.
const ROUL_FR = { rouge: 'red', noir: 'black', vert: 'green', impair: 'odd', pair: 'even', manque: 'low', bas: 'low', passe: 'high', haut: 'high' };
const ROUL_LABEL = { red: 'rouge', black: 'noir', green: 'vert', odd: 'impair', even: 'pair', low: 'manque', high: 'passe' };
const RPS_FR = { pierre: 'rock', feuille: 'paper', ciseaux: 'scissors' };
const SORT_FR = { profit: 'profit', benef: 'profit', mises: 'wagered', misé: 'wagered', gros: 'biggest', record: 'biggest', parties: 'games', victoires: 'wins' };

module.exports = [
  {
    name: 'slots', aliases: ['slot', 'sl'], usage: '<mise>', cooldown: 3, description: 'Machine à sous. Trois pareils, ça paie gros.',
    async run(ctx) {
      const b = await bet(ctx); if (!b) return;
      const S = [['7', 10], ['€', 6], ['A', 4], ['K', 3], ['Q', 2], ['J', 1.5]];
      const w = [1, 2, 3, 4, 5, 6];
      const spin = () => { let r = Math.random() * 21, i = 0; while ((r -= w[i]) > 0) i++; return S[i]; };
      const reels = [spin(), spin(), spin()];
      let mult = 0, label = 'Rien';
      if (reels[0][0] === reels[1][0] && reels[1][0] === reels[2][0]) { mult = reels[0][1] * 3; label = 'Jackpot'; }
      else if (reels[0][0] === reels[1][0] || reels[1][0] === reels[2][0] || reels[0][0] === reels[2][0]) { mult = 1.5; label = 'Une paire'; }
      const won = Math.floor(b * mult);
      pay(ctx, won);
      result(ctx, 'slotsCard', b, won - b, { reels: reels.map(r => r[0]), sub: mult ? `${label} · x${mult}` : label });
    },
  },
  {
    name: 'coinflip', aliases: ['cf', 'flip'], usage: '<mise> <pile|face>', cooldown: 2, description: 'Quitte ou double.',
    async run(ctx) {
      const a = (ctx.args[1] || 'face').toLowerCase();
      const side = a.startsWith('t') || a.startsWith('p') ? 'tails' : 'heads';
      const b = await bet(ctx); if (!b) return;
      const res = Math.random() < 0.5 ? 'heads' : 'tails';
      if (res === side) pay(ctx, b * 2);
      result(ctx, 'coinCard', b, res === side ? b : -b, { pick: side, result: res });
    },
  },
  {
    name: 'dice', aliases: ['roll-bet', 'betdice'], usage: '<mise> [1-6]', cooldown: 2, description: 'Devine le chiffre (x5) ou bats le lancer du bot (x2).',
    async run(ctx) {
      const guess = parseInt(ctx.args[1]);
      const b = await bet(ctx); if (!b) return;
      const r = rand(1, 6);
      if (guess >= 1 && guess <= 6) {
        if (r === guess) pay(ctx, b * 5);
        return result(ctx, 'diceCard', b, r === guess ? b * 4 : -b, { mode: 'guess', roll: r, guess });
      }
      const you = [rand(1, 6), rand(1, 6)], house = [rand(1, 6), rand(1, 6)];
      const d = you[0] + you[1] - house[0] - house[1];
      if (d > 0) pay(ctx, b * 2); else if (d === 0) pay(ctx, b);
      result(ctx, 'diceCard', b, d > 0 ? b : d < 0 ? -b : 0, { mode: 'versus', you, house });
    },
  },
  {
    name: 'roulette', aliases: ['roul', 'rl'], usage: '<mise> <rouge|noir|vert|pair|impair|manque|passe|0-36>', cooldown: 3, description: 'Roulette européenne.',
    async run(ctx) {
      let choice = ctx.args[1]?.toLowerCase();
      if (!choice) return ctx.usage();
      choice = ROUL_FR[choice] || choice;
      const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
      const valid = ['red', 'black', 'green', 'odd', 'even', 'low', 'high'].includes(choice) || (/^\d+$/.test(choice) && +choice <= 36);
      if (!valid) return ctx.usage();
      const b = await bet(ctx); if (!b) return;
      const n = rand(0, 36);
      const color = n === 0 ? 'green' : REDS.includes(n) ? 'red' : 'black';
      let mult = 0;
      if (/^\d+$/.test(choice)) mult = +choice === n ? 36 : 0;
      else if (choice === 'green') mult = n === 0 ? 36 : 0;
      else if (n !== 0) mult = { red: color === 'red', black: color === 'black', odd: n % 2 === 1, even: n % 2 === 0, low: n <= 18, high: n >= 19 }[choice] ? 2 : 0;
      pay(ctx, b * mult);
      const d = mult ? b * mult - b : -b, lbl = ROUL_LABEL[choice] || choice;
      const { file, ms } = require('../lib/rouletteAnim').rouletteGif({ n, choice, win: d > 0, text: d > 0 ? `+${$(ctx, d)} · x${mult}` : `-${$(ctx, -d)}` });
      prono.done(ctx);
      const msg = await ctx.send({ files: [file] });
      const where = n === 0 ? '**0** vert' : `**${n}** ${color === 'red' ? 'rouge' : 'noir'}`;
      setTimeout(() => msg?.edit({ content: `Roulette : ${where} · t'avais misé sur ${lbl} · ${d > 0 ? `t'as gagné **${$(ctx, d)}**.` : `t'as perdu **${$(ctx, -d)}**.`}` }).catch(() => {}), ms);
    },
  },
  {
    name: 'blackjack', aliases: ['bj', '21'], usage: '<mise>', cooldown: 3, description: 'Blackjack : carte, rester ou doubler.',
    async run(ctx) {
      const unlock = lock(ctx); if (!unlock) return;
      let b = await bet(ctx); if (!b) return unlock();
      const d = deck(), you = [d.pop(), d.pop()], dealer = [d.pop(), d.pop()];
      const view = (end, note = '') => embed(`${note}\n\n**Toi** · ${val(you)}\n${show(you)}\n\n**Croupier** · ${end ? val(dealer) : '?'}\n${end ? show(dealer) : `${show([dealer[0]])} \`??\``}`, { title: `Blackjack · ${$(ctx, b)}` });
      const controls = (dis = false) => [row(btn('hit', 'Carte', ButtonStyle.Secondary, dis), btn('stand', 'Rester', ButtonStyle.Secondary, dis), btn('double', 'Doubler', ButtonStyle.Secondary, dis || you.length > 2 || members.get(ctx.guild.id, ctx.author.id).wallet < b))];
      const finish = async (i, msg) => {
        while (val(dealer) < 17) dealer.push(d.pop());
        const p = val(you), q = val(dealer);
        let note;
        if (p > 21) note = `Sauté. T'as perdu **${$(ctx, b)}**.`;
        else if (q > 21 || p > q) { pay(ctx, b * 2); note = `T'as gagné **${$(ctx, b)}**.`; }
        else if (p === q) { pay(ctx, b); note = 'Égalité. Mise rendue.'; }
        else note = `Le croupier gagne. T'as perdu **${$(ctx, b)}**.`;
        unlock();
        const payload = { embeds: [view(true, note)], components: [] };
        return i ? i.update(payload) : msg.edit(payload);
      };
      if (val(you) === 21) { pay(ctx, Math.floor(b * 2.5)); unlock(); return ctx.send(view(true, `Blackjack ! T'as gagné **${$(ctx, b * 1.5)}**.`)); }
      const msg = await ctx.send({ embeds: [view(false)], components: controls() });
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 90000 });
      col.on('collect', async i => {
        if (i.customId === 'hit') { you.push(d.pop()); if (val(you) >= 21) { col.stop('done'); return finish(i); } return i.update({ embeds: [view(false)], components: controls() }); }
        if (i.customId === 'double') { members.add(ctx.guild.id, ctx.author.id, 'wallet', -b); stats.wager(ctx.guild.id, ctx.author.id, 'blackjack', b, false); prono.stake(ctx, b); b *= 2; ctx._stake = b; you.push(d.pop()); col.stop('done'); return finish(i); }
        col.stop('done'); finish(i);
      });
      col.on('end', (_, r) => { if (r !== 'done') finish(null, msg); });
    },
  },
  {
    name: 'crash', aliases: ['cr'], usage: '<mise>', cooldown: 3, description: 'Encaisse avant que le multiplicateur crashe.',
    async run(ctx) {
      const unlock = lock(ctx); if (!unlock) return;
      const b = await bet(ctx); if (!b) return unlock();
      const crashAt = Math.max(1, Math.floor((0.97 / (1 - Math.random())) * 100) / 100);
      let mult = 1, done = false;
      const msg = await ctx.send({ embeds: [embed(`Multiplicateur **x1.00**\nGain **${$(ctx, 0)}**`, { title: 'Crash' })], components: [row(btn('cash', 'Encaisser'))] });
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 60000 });
      const tick = setInterval(async () => {
        if (done) return;
        mult = Math.round((mult + 0.1 + mult * 0.06) * 100) / 100;
        if (mult >= crashAt) {
          done = true; clearInterval(tick); col.stop('crash'); unlock();
          return msg.edit({ embeds: [embed(`Crashé à **x${crashAt.toFixed(2)}**. T'as perdu **${$(ctx, b)}**.`, { title: 'Crash' })], components: [] }).catch(() => {});
        }
        msg.edit({ embeds: [embed(`Multiplicateur **x${mult.toFixed(2)}**\nGain **${$(ctx, b * mult - b)}**`, { title: 'Crash' })] }).catch(() => {});
      }, 1500);
      col.on('collect', i => {
        if (done) return i.deferUpdate();
        done = true; clearInterval(tick); unlock(); col.stop('cash');
        pay(ctx, b * mult);
        i.update({ embeds: [embed(`Encaissé à **x${mult.toFixed(2)}**. T'as gagné **${$(ctx, b * mult - b)}**.\nÇa aurait crashé à x${crashAt.toFixed(2)}.`, { title: 'Crash' })], components: [] });
      });
      col.on('end', () => { if (!done) { done = true; clearInterval(tick); unlock(); pay(ctx, b * mult); msg.edit({ embeds: [embed(`Encaissé automatiquement à **x${mult.toFixed(2)}**.`, { title: 'Crash' })], components: [] }).catch(() => {}); } });
    },
  },
  {
    name: 'mines', aliases: ['mine-game', 'mn'], usage: '<mise> [mines 1-15]', cooldown: 3, description: 'Retourne les cases sûres, évite les mines, encaisse quand tu veux.',
    async run(ctx) {
      const n = Math.min(15, Math.max(1, parseInt(ctx.args[1]) || 3));
      const unlock = lock(ctx); if (!unlock) return;
      const b = await bet(ctx); if (!b) return unlock();
      const SIZE = 20;
      const bombs = new Set(); while (bombs.size < n) bombs.add(rand(0, SIZE - 1));
      const open = new Set(); let hit = -1;
      const tile = (i, emoji, style, disabled) => new ButtonBuilder().setCustomId(`t${i}`).setEmoji(emoji).setStyle(style).setDisabled(disabled);
      const multFor = k => { let m = 1; for (let i = 0; i < k; i++) m *= (SIZE - i) / (SIZE - n - i); return Math.floor(m * 0.97 * 100) / 100; };
      const grid = (reveal = false) => {
        const rows = [];
        for (let r = 0; r < 4; r++) rows.push(row(...Array.from({ length: 5 }, (_, c) => {
          const i = r * 5 + c, o = open.has(i), bomb = bombs.has(i);
          if (!reveal) return tile(i, o ? '💎' : '❔', o ? ButtonStyle.Success : ButtonStyle.Secondary, o);
          if (i === hit) return tile(i, '💥', ButtonStyle.Danger, true);
          return tile(i, bomb ? '💣' : '💎', o ? ButtonStyle.Success : ButtonStyle.Secondary, true);
        })));
        rows.push(row(btn('cash', `Encaisser x${multFor(open.size).toFixed(2)}`, ButtonStyle.Success, reveal || !open.size)));
        return rows;
      };
      const head = note => embed(`${note}\nMines **${n}** ${E.dot} Mise **${$(ctx, b)}** ${E.dot} Suivant **x${multFor(open.size + 1).toFixed(2)}**`, { title: 'Mines' });
      const msg = await ctx.send({ embeds: [head('Choisis une case.')], components: grid() });
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 120000 });
      col.on('collect', i => {
        if (i.customId === 'cash') { const m = multFor(open.size); pay(ctx, b * m); col.stop('done'); return i.update({ embeds: [embed(`Encaissé à **x${m.toFixed(2)}**. T'as gagné **${$(ctx, b * m - b)}**.`, { title: 'Mines' })], components: grid(true) }); }
        const t = +i.customId.slice(1);
        if (bombs.has(t)) { hit = t; col.stop('done'); return i.update({ embeds: [embed(`Boum. T'as perdu **${$(ctx, b)}**.`, { title: 'Mines' })], components: grid(true) }); }
        open.add(t);
        if (open.size === SIZE - n) { const m = multFor(open.size); pay(ctx, b * m); col.stop('done'); return i.update({ embeds: [embed(`Plateau nettoyé. T'as gagné **${$(ctx, b * m - b)}**.`, { title: 'Mines' })], components: grid(true) }); }
        i.update({ embeds: [head(`Ouf, c'est sûr. Actuel **x${multFor(open.size).toFixed(2)}**`)], components: grid() });
      });
      col.on('end', (_, r) => { unlock(); if (r !== 'done') { const m = open.size ? multFor(open.size) : 1; pay(ctx, b * m); msg.edit({ embeds: [embed(`Temps écoulé. Encaissé automatiquement à x${m.toFixed(2)}.`, { title: 'Mines' })], components: grid(true) }).catch(() => {}); } });
    },
  },
  {
    name: 'highlow', aliases: ['hl', 'higherlower'], usage: '<mise>', cooldown: 3, description: 'Devine si la carte suivante est plus haute ou plus basse. Enchaîne les victoires.',
    async run(ctx) {
      const unlock = lock(ctx); if (!unlock) return;
      const b = await bet(ctx); if (!b) return unlock();
      let card = rand(1, 13), mult = 1;
      const name = c => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][c - 1];
      const view = note => embed(`${note}\nCarte **${name(card)}** ${E.dot} Multiplicateur **x${mult.toFixed(2)}**`, { title: 'Plus ou moins' });
      const ctl = (dis = false) => [row(btn('hi', 'Plus haut', ButtonStyle.Secondary, dis), btn('lo', 'Plus bas', ButtonStyle.Secondary, dis), btn('cash', 'Encaisser', ButtonStyle.Success, dis || mult === 1))];
      const msg = await ctx.send({ embeds: [view('Plus haut ou plus bas ?')], components: ctl() });
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 90000 });
      col.on('collect', i => {
        if (i.customId === 'cash') { pay(ctx, b * mult); col.stop('done'); return i.update({ embeds: [embed(`Encaissé. T'as gagné **${$(ctx, b * mult - b)}**.`, { title: 'Plus ou moins' })], components: [] }); }
        const next = rand(1, 13);
        const hi = i.customId === 'hi';
        const chance = hi ? (13 - card) / 13 : (card - 1) / 13;
        const win = hi ? next > card : next < card;
        card = next;
        if (!win) { col.stop('done'); return i.update({ embeds: [embed(`C'était **${name(next)}**. T'as perdu **${$(ctx, b)}**.`, { title: 'Plus ou moins' })], components: [] }); }
        mult *= Math.min(10, 0.97 / Math.max(chance, 0.05));
        i.update({ embeds: [view('Bien vu.')], components: ctl() });
      });
      col.on('end', (_, r) => { unlock(); if (r !== 'done') { pay(ctx, b * mult); msg.edit({ components: [] }).catch(() => {}); } });
    },
  },
  {
    name: 'tower', aliases: ['towers'], usage: '<mise>', cooldown: 3, description: 'Grimpe 8 étages. Chaque étage cache un piège sur trois portes.',
    async run(ctx) {
      const unlock = lock(ctx); if (!unlock) return;
      const b = await bet(ctx); if (!b) return unlock();
      let floor = 0; const MULT = [1, 1.45, 2.1, 3.1, 4.5, 6.6, 9.7, 14.2, 21];
      const view = note => embed(`${note}\nÉtage **${floor}/8** ${E.dot} **x${MULT[floor]}** ${E.dot} suivant **x${MULT[floor + 1] || '—'}**`, { title: 'Tour' });
      const ctl = () => [row(btn('0', 'Gauche'), btn('1', 'Milieu'), btn('2', 'Droite'), btn('cash', 'Encaisser', ButtonStyle.Success, !floor))];
      const msg = await ctx.send({ embeds: [view('Choisis une porte.')], components: ctl() });
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 90000 });
      col.on('collect', i => {
        if (i.customId === 'cash') { pay(ctx, b * MULT[floor]); col.stop('done'); return i.update({ embeds: [embed(`Encaissé à l'étage ${floor}. T'as gagné **${$(ctx, b * MULT[floor] - b)}**.`, { title: 'Tour' })], components: [] }); }
        if (rand(0, 2) === +i.customId) { col.stop('done'); return i.update({ embeds: [embed(`Piège à l'étage ${floor + 1}. T'as perdu **${$(ctx, b)}**.`, { title: 'Tour' })], components: [] }); }
        floor++;
        if (floor === 8) { pay(ctx, b * MULT[8]); col.stop('done'); return i.update({ embeds: [embed(`Sommet atteint ! T'as gagné **${$(ctx, b * MULT[8] - b)}**.`, { title: 'Tour' })], components: [] }); }
        i.update({ embeds: [view('Ouf, c\'est passé.')], components: ctl() });
      });
      col.on('end', (_, r) => { unlock(); if (r !== 'done') { pay(ctx, b * MULT[floor]); msg.edit({ components: [] }).catch(() => {}); } });
    },
  },
  {
    name: 'wheel', aliases: ['spin', 'wof'], usage: '<mise>', cooldown: 3, description: 'Fais tourner la roue des multiplicateurs.',
    async run(ctx) {
      const b = await bet(ctx); if (!b) return;
      const W = [0.5, 1.5, 0.2, 1.3, 0, 1.2, 0.2, 1.8, 1.2, 0.3, 1.3, 2.5]; // ~1.0 return, 58% chance to profit
      // purely random: every slice has exactly the same chance (crypto RNG), the wheel shows each value twice
      const segs = [...W, ...W], idx = require('crypto').randomInt(segs.length), m = segs[idx];
      pay(ctx, b * m);
      const d = Math.floor(b * m) - b;
      const { file, ms } = require('../lib/wheelAnim').wheelGif({ segs, idx, win: d > 0, resultText: d > 0 ? '+' + $(ctx, d) : d < 0 ? '-' + $(ctx, -d) : 'Remboursé' });
      const msg = await ctx.send({ files: [file] });
      const txt = d > 0 ? `t'as gagné **${$(ctx, d)}**.` : d < 0 ? `t'as perdu **${$(ctx, -d)}**.` : 'mise remboursée.';
      setTimeout(() => msg?.edit({ content: `Roue : **x${m}** · ${txt}` }).catch(() => {}), ms);
    },
  },
  {
    name: 'scratch', aliases: ['scratchcard', 'lotto'], usage: '<mise>', cooldown: 3, description: 'Ticket à gratter : aligne trois symboles pareils.',
    async run(ctx) {
      const b = await bet(ctx); if (!b) return;
      const S = ['7', '€', 'A', 'A', 'K', 'K', 'Q', 'Q', 'J', 'J', '9', '9', '10', 'X'];
      const card = Array.from({ length: 9 }, () => pick(S));
      const counts = card.reduce((a, s) => ((a[s] = (a[s] || 0) + 1), a), {});
      const PAY = { '7': 8, '€': 3, A: 1.6, K: 1.5, Q: 1.4, J: 1.3, '9': 0.5, '10': 0.5, X: 0 }; // ~0.96 return, 50% chance to profit
      const match = Object.keys(counts).filter(s => counts[s] >= 3 && PAY[s] > 0).sort((a, c) => PAY[c] - PAY[a])[0];
      const best = match ? PAY[match] : 0;
      pay(ctx, b * best);
      result(ctx, 'scratchCard', b, Math.floor(b * best) - b, { card, match, mult: best });
    },
  },
  {
    name: 'rpsbet', aliases: ['rpsb'], usage: '<mise> <pierre|feuille|ciseaux>', cooldown: 2, description: 'Pierre-feuille-ciseaux, mais avec des thunes.',
    async run(ctx) {
      const a = ctx.args[1]?.toLowerCase() || '#';
      const c = ['rock', 'paper', 'scissors'].find(x => x.startsWith(a)) || RPS_FR[Object.keys(RPS_FR).find(x => x.startsWith(a))];
      if (!c) return ctx.usage();
      const b = await bet(ctx); if (!b) return;
      const bot = pick(['rock', 'paper', 'scissors']);
      const win = (c === 'rock' && bot === 'scissors') || (c === 'paper' && bot === 'rock') || (c === 'scissors' && bot === 'paper');
      pay(ctx, c === bot ? b : win ? b * 2 : 0);
      result(ctx, 'rpsCard', b, c === bot ? 0 : win ? b : -b, { you: c, bot });
    },
  },
  {
    name: 'limbo', usage: '<mise> <multiplicateur cible>', cooldown: 2, description: 'Choisis un multiplicateur cible. Tu gagnes si le tirage l\'atteint.',
    async run(ctx) {
      const t = parseFloat(ctx.args[1]);
      if (!(t >= 1.01 && t <= 1000)) return ctx.usage();
      const b = await bet(ctx); if (!b) return;
      const r = Math.max(1, Math.floor((0.97 / (1 - Math.random())) * 100) / 100);
      if (r >= t) pay(ctx, b * t);
      result(ctx, 'limboCard', b, r >= t ? Math.floor(b * t) - b : -b, { roll: r, target: t });
    },
  },
  {
    name: 'duel', aliases: ['bet', 'challenge'], usage: '<membre|réponse> <mise>', description: 'Défie quelqu\'un : le gagnant rafle les deux mises.',
    async run(ctx) {
      const m = await ctx.target();
      if (!m || m.user.bot || m.id === ctx.author.id) return ctx.usage();
      const b = parseAmount(ctx.args[0], members.get(ctx.guild.id, ctx.author.id).wallet);
      if (!b || b < 10) return ctx.usage();
      if (members.get(ctx.guild.id, ctx.author.id).wallet < b || members.get(ctx.guild.id, m.id).wallet < b) return ctx.fail('Les deux joueurs doivent avoir cette somme en liquide.');
      const msg = await ctx.send({ content: `<@${m.id}>`, embeds: [embed(`**${ctx.member.displayName}** te défie pour **${$(ctx, b)}**.`)], components: [row(btn('acc', 'Accepter'), btn('dec', 'Refuser'))], allowedMentions: { users: [m.id] } });
      const i = await msg.awaitMessageComponent({ filter: x => x.user.id === m.id, time: 60000 }).catch(() => null);
      if (!i || i.customId === 'dec') return msg.edit({ embeds: [embed(i ? 'Refusé. Petite nature.' : 'Pas de réponse.')], components: [] });
      if (members.get(ctx.guild.id, ctx.author.id).wallet < b || members.get(ctx.guild.id, m.id).wallet < b) return i.update({ embeds: [embed('Quelqu\'un n\'a plus assez de liquide.')], components: [] });
      const winner = Math.random() < 0.5 ? ctx.member : m, loser = winner.id === m.id ? ctx.member : m;
      members.add(ctx.guild.id, winner.id, 'wallet', b); members.add(ctx.guild.id, loser.id, 'wallet', -b);
      i.update({ embeds: [embed(`**${winner.displayName}** gagne **${$(ctx, b)}** contre **${loser.displayName}**.`)], components: [] });
    },
  },
  {
    name: 'cleaderboard', aliases: ['clb', 'casinotop', 'ctop', 'casinolb', 'casinoleaderboard'], usage: '[profit|mises|gros|parties|victoires]', cooldown: 5,
    description: 'Meilleurs joueurs du casino : bénéfice, mises, plus gros gain, parties, victoires.',
    async run(ctx) {
      const g = ctx.guild.id;
      const keys = Object.keys(stats.SORTS);
      const arg = (ctx.args[0] || '').toLowerCase();
      let sort = (arg && (keys.find(k => k.startsWith(arg)) || SORT_FR[Object.keys(SORT_FR).find(k => k.startsWith(arg))])) || 'profit';
      const render = async () => {
        const rows = stats.top(g, sort, 10);
        const fetched = rows.length ? await ctx.guild.members.fetch({ user: rows.map(r => r.id) }).catch(() => null) : null;
        const fmtRow = r => {
          const s = r.casino, m = fetched?.get(r.id), rate = s.games ? Math.round((s.wins / s.games) * 100) : 0;
          const net = s.paid - s.wagered;
          const value = sort === 'profit' ? `${net >= 0 ? '+' : '−'}${$(ctx, Math.abs(net))}` : sort === 'games' || sort === 'wins' ? fmtNum(r.score) : $(ctx, r.score);
          const sub = sort === 'biggest' ? `au ${s.bestGame || '—'} · ${fmtNum(s.games)} parties` : `${fmtNum(s.games)} parties · ${rate}% gagnées · ${$(ctx, s.wagered)} misés`;
          return { user: m?.user, name: m?.displayName || 'A quitté le serveur', value, sub, color: sort === 'profit' ? (net >= 0 ? '#16b364' : '#f0466e') : null };
        };
        const all = stats.top(g, sort, 100000), idx = all.findIndex(r => r.id === ctx.author.id);
        const t = stats.totals(g), house = t.wagered - t.paid;
        const mine = idx >= 0 ? (() => { const f = fmtRow(all[idx]); return { left: `T'es #${idx + 1} sur ${all.length}`, right: f.value, color: f.color }; })() : null;
        return cards.boardCard({
          title: stats.SORTS[sort].label, rows: rows.map(fmtRow), mine,
          totals: `${fmtNum(t.players)} joueurs · ${fmtNum(t.games)} parties · ${$(ctx, t.wagered)} misés · maison ${house >= 0 ? '+' : '−'}${$(ctx, Math.abs(house))}`,
        });
      };
      const tabs = (dis = false) => [row(...keys.map(k => btn(k, { profit: 'Bénéfice', wagered: 'Mises', biggest: 'Plus gros gain', games: 'Parties', wins: 'Victoires' }[k], k === sort ? ButtonStyle.Primary : ButtonStyle.Secondary, dis)))];
      const msg = await ctx.send({ files: [await render()], components: tabs() });
      if (!msg) return;
      const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 90000 });
      col.on('collect', async i => { sort = i.customId; await i.deferUpdate(); msg.edit({ files: [await render()], attachments: [], components: tabs() }).catch(() => {}); });
      col.on('end', () => msg.edit({ components: [] }).catch(() => {}));
    },
  },
  {
    name: 'cstats', aliases: ['casinostats', 'gamblestats'], usage: '[membre|réponse]', cooldown: 3, description: 'Stats casino d\'un joueur.',
    async run(ctx) {
      const m = (await ctx.target()) || ctx.member;
      const s = stats.get(ctx.guild.id, m.id);
      if (!s.games) return ctx.fail(`${m.id === ctx.author.id ? 'T\'as' : `${m.displayName} n'a`} encore jamais joué au casino.`);
      const net = s.paid - s.wagered;
      const fav = Object.entries(s.by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(', ');
      const rank = stats.top(ctx.guild.id, 'profit', 100000).findIndex(r => r.id === m.id) + 1;
      ctx.send(embed(null, {
        title: `${m.displayName} au casino`, thumb: m.displayAvatarURL({ size: 128 }),
        fields: [
          ['Bénéfice net', `${net >= 0 ? '+' : '−'}${$(ctx, Math.abs(net))}`], ['Rang', `#${rank}`], ['Parties', fmtNum(s.games)],
          ['Gagnées', `${fmtNum(s.wins)} (${Math.round((s.wins / s.games) * 100)}%)`], ['Misé', $(ctx, s.wagered)], ['Encaissé', $(ctx, s.paid)],
          ['Plus gros gain', s.best ? `${$(ctx, s.best)} au ${s.bestGame}` : '—'], ['Jeux préférés', fav || '—', false],
        ],
      }));
    },
  },
  {
    name: 'maxbet', usage: '<montant|0>', perms: ['ManageGuild'], description: 'Règle la mise max au casino (0 = illimitée).',
    async run(ctx) { const { config } = require('../lib/db'); const a = parseAmount(ctx.args[0], 0); if (isNaN(a)) return ctx.usage(); config.update(ctx.guild.id, c => (c.economy.maxBet = a)); ctx.ok(a ? `Mise max : ${$(ctx, a)}` : 'Plus de mise max.'); },
  },
];
