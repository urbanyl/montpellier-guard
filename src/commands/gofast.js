const { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const { members } = require('../lib/db');
const { embed, fmtNum, pick, rand } = require('../lib/util');
const anim = require('../lib/gofastAnim');

const active = new Set();
const wait = ms => new Promise(r => setTimeout(r, ms));
const btn = (id, label, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row = (...b) => new ActionRowBuilder().addComponents(...b);
const left = state => Math.max(0, state.deadline - Date.now());
const timeLeft = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const isPlayer = (state, i) => state.roster.some(p => p.id === i.user.id);
const mention = roster => roster.map(p => `<@${p.id}>`).join(' ');

function lobbyView(hostId, roster) {
  const list = roster.length
    ? roster.map((p, i) => `\`${i + 1}\` <@${p.id}>`).join('\n')
    : 'Personne. Le parking est vide.';
  const e = embed(
    `Un van. Cinq épreuves. Personne regarde derrière.\n\n**Hôte** <@${hostId}>\n\n${list}`,
    {
      title: 'GO FAST · Le convoi',
      fields: [
        ['Places', `${roster.length}/5`, true],
        ['Vies', '3', true],
        ['Chrono', '4 min', true],
      ],
      footer: roster.length < 2 ? 'Il faut au moins 2 joueurs pour lancer le convoi.' : 'L’hôte lance quand tout le monde est prêt.',
    },
  );
  return {
    embeds: [e],
    components: [row(
      btn('gf:join', 'Rejoindre', ButtonStyle.Primary, roster.length >= 5),
      btn('gf:leave', 'Quitter', ButtonStyle.Secondary, roster.length === 0),
      btn('gf:start', 'Lancer le convoi', ButtonStyle.Success, roster.length < 2),
      btn('gf:cancel', 'Annuler', ButtonStyle.Danger),
    )],
  };
}

async function finish(thread, state, won, why) {
  const ms = left(state);
  const bonus = won ? Math.min(150, Math.floor(ms / 1000)) : 0;
  const payout = won ? 150 + 50 * Math.max(0, state.lives) + bonus : 25;
  const cur = state.currency;
  for (const p of state.roster) {
    members.add(state.guildId, p.id, 'wallet', payout);
    members.data(state.guildId, p.id, d => {
      const s = d.gofast || { runs: 0, wins: 0, best: 0 };
      s.runs++;
      if (won) s.wins++;
      s.best = Math.max(s.best || 0, payout);
      d.gofast = s;
    });
  }
  const title = won ? 'CONVOI PASSÉ' : 'CONVOI ARRÊTÉ';
  const sub = won ? `${fmtNum(payout)} ${cur} par joueur` : `${fmtNum(payout)} ${cur} de consolation`;
  const lines = [
    `Vies restantes : ${Math.max(0, state.lives)}  ·  Bonus temps : ${fmtNum(bonus)} ${cur}`,
    won ? 'La ville est derrière vous. Le van aussi.' : (why || 'Le convoi s’est arrêté.'),
  ];
  const gif = anim.finalGif({ won, title, sub, lines });
  const e = embed(
    won
      ? `**Le convoi a traversé la ville.**\nChaque joueur empoche **${fmtNum(payout)} ${cur}**.\n\n${why || 'Personne n’a vu le van repartir.'}`
      : `**Le convoi est bloqué.**\nChaque joueur récupère **${fmtNum(payout)} ${cur}** pour le voyage.\n\n${why || 'Trop de gyrophares.'}`,
    {
      title,
      fields: [
        ['Vies', `${Math.max(0, state.lives)}/3`, true],
        ['Temps restant', timeLeft(ms), true],
        ['Gain / joueur', `${fmtNum(payout)} ${cur}`, true],
      ],
      footer: 'GO FAST · Le convoi',
    },
  );
  e.setImage(`attachment://${gif.file.name}`);
  await thread.send({
    content: mention(state.roster),
    embeds: [e],
    files: [gif.file],
    allowedMentions: { users: state.roster.map(p => p.id) },
  }).catch(() => {});
}

async function reflex(thread, state) {
  const letters = ['A', 'B', 'C', 'D'];
  let target = rand(0, 3), hits = 0, misses = 0, ended = false;
  const view = note => embed(
    `${note}\n\nCible **${letters[target]}**\n\nTouches **${hits}/3**  ·  Ratés **${misses}/3**  ·  Vies **${state.lives}**`,
    { title: 'Épreuve 1 · Réflexe', color: 0x5ce1ff, footer: `Temps : ${timeLeft(left(state))}` },
  );
  const comps = () => [row(...letters.map((l, i) => btn(`gf:r:${i}`, l)))];
  const msg = await thread.send({ embeds: [view('Clique la lettre indiquée. Prends ton temps.')], components: comps() }).catch(() => null);
  if (!msg) return false;
  const rotate = setInterval(() => {
    if (ended) return;
    target = rand(0, 3);
    msg.edit({ embeds: [view('Ça bouge.')], components: comps() }).catch(() => {});
  }, 2600);
  return await new Promise(resolve => {
    const col = msg.createMessageComponentCollector({
      filter: i => isPlayer(state, i) && i.customId.startsWith('gf:r:'),
      time: Math.max(1000, Math.min(45000, left(state))),
    });
    col.on('collect', async i => {
      if (ended) return i.deferUpdate().catch(() => {});
      const choice = Number(i.customId.split(':')[2]);
      if (choice === target) {
        hits++;
        if (hits >= 3) {
          ended = true; clearInterval(rotate); col.stop('win');
          await i.update({ embeds: [view('Trois sur trois. Le convoi démarre.')], components: [] }).catch(() => {});
          resolve(true);
        } else {
          target = rand(0, 3);
          await i.update({ embeds: [view('Bien joué.')], components: comps() }).catch(() => {});
        }
      } else {
        misses++;
        if (misses >= 3) {
          ended = true; clearInterval(rotate); col.stop('lose');
          await i.update({ embeds: [view('Trois ratés. Le convoi perd une vie.')], components: [] }).catch(() => {});
          resolve(false);
        } else {
          target = rand(0, 3);
          await i.update({ embeds: [view('Raté, mais tu as encore une chance.')], components: comps() }).catch(() => {});
        }
      }
    });
    col.on('end', (_, r) => {
      if (ended) return;
      ended = true; clearInterval(rotate);
      if (r !== 'win') msg.edit({ embeds: [view('Trop lent. Le convoi perd une vie.')], components: [] }).catch(() => {});
      resolve(false);
    });
  });
}

async function memory(thread, state) {
  const dirs = ['↑', '↓', '←', '→'];
  const seq = Array.from({ length: 3 }, () => rand(0, 3));
  const shown = seq.map(i => dirs[i]).join('  ');
  const msg = await thread.send({
    embeds: [embed(`Mémorise la séquence :\n\n# ${shown}`, { title: 'Épreuve 2 · Mémoire', color: 0xb18cff, footer: 'Tu as 6 secondes.' })],
    components: [],
  }).catch(() => null);
  if (!msg) return false;
  await wait(Math.min(6000, left(state)));
  if (left(state) <= 0) return false;
  const view = note => embed(`${note}\n\nSéquence : **${shown}**`, { title: 'Épreuve 2 · Mémoire', color: 0xb18cff, footer: `Temps : ${timeLeft(left(state))}` });
  const comps = () => [row(...dirs.map((d, i) => btn(`gf:m:${i}`, d)))];
  await msg.edit({ embeds: [view('À toi. Clique dans l’ordre.')], components: comps() }).catch(() => {});
  return await new Promise(resolve => {
    let pos = 0, retried = false, ended = false;
    const col = msg.createMessageComponentCollector({
      filter: i => isPlayer(state, i) && i.customId.startsWith('gf:m:'),
      time: Math.max(1000, Math.min(30000, left(state))),
    });
    col.on('collect', async i => {
      if (ended) return i.deferUpdate().catch(() => {});
      const choice = Number(i.customId.split(':')[2]);
      if (choice !== seq[pos]) {
        if (retried) {
          ended = true; col.stop('lose');
          await i.update({ embeds: [view('Deuxième erreur. Le convoi perd une vie.')], components: [] }).catch(() => {});
          resolve(false);
        } else {
          retried = true; pos = 0;
          await i.update({ embeds: [view('Mauvaise direction. Dernière chance, recommence depuis le début.')], components: comps() }).catch(() => {});
        }
        return;
      }
      pos++;
      if (pos >= seq.length) {
        ended = true; col.stop('win');
        await i.update({ embeds: [view('Séquence parfaite.')], components: [] }).catch(() => {});
        resolve(true);
      } else {
        await i.update({ embeds: [view(`Bien. Encore ${seq.length - pos}.`)], components: comps() }).catch(() => {});
      }
    });
    col.on('end', (_, r) => {
      if (ended) return;
      ended = true;
      if (r !== 'win') msg.edit({ embeds: [view('Trop tard. Le convoi perd une vie.')], components: [] }).catch(() => {});
      resolve(false);
    });
  });
}

function calcQuestion() {
  const a = rand(2, 9), b = rand(2, 9), op = pick(['+', '-']);
  const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const opts = new Set([ans]);
  while (opts.size < 4) {
    const v = ans + rand(1, 9) * (Math.random() < 0.5 ? -1 : 1);
    if (v !== ans) opts.add(v);
  }
  return { q: `${a} ${op} ${b}`, ans, opts: [...opts].sort(() => Math.random() - 0.5) };
}

async function calc(thread, state) {
  let q = calcQuestion();
  const view = note => embed(`${note}\n\n# ${q.q} = ?`, { title: 'Épreuve 3 · Calcul', color: 0xffcf5c, footer: `Temps : ${timeLeft(left(state))}` });
  const comps = () => [row(...q.opts.map(v => btn(`gf:c:${v}`, String(v))))];
  const msg = await thread.send({ embeds: [view('Deux calculs. Pas de calculatrice.')], components: comps() }).catch(() => null);
  if (!msg) return false;
  for (let k = 0; k < 2; k++) {
    if (k > 0) {
      q = calcQuestion();
      await msg.edit({ embeds: [view('Encore un.')], components: comps() }).catch(() => {});
    }
    const i = await msg.awaitMessageComponent({
      filter: x => isPlayer(state, x) && x.customId.startsWith('gf:c:'),
      time: Math.max(1000, Math.min(18000, left(state))),
    }).catch(() => null);
    if (!i) {
      await msg.edit({ embeds: [embed('Trop lent. Le convoi perd une vie.', { title: 'Épreuve 3 · Calcul', color: 0xffcf5c })], components: [] }).catch(() => {});
      return false;
    }
    const choice = Number(i.customId.split(':')[2]);
    if (choice !== q.ans) {
      await i.update({ embeds: [embed(`Faux. C’était **${q.ans}**. Le convoi perd une vie.`, { title: 'Épreuve 3 · Calcul', color: 0xffcf5c })], components: [] }).catch(() => {});
      return false;
    }
    if (k === 1) {
      await i.update({ embeds: [embed('Deux sur deux. Le convoi garde sa trajectoire.', { title: 'Épreuve 3 · Calcul', color: 0xffcf5c })], components: [] }).catch(() => {});
      return true;
    }
    await i.update({ embeds: [embed('Correct. Encore un.', { title: 'Épreuve 3 · Calcul', color: 0xffcf5c })], components: [] }).catch(() => {});
  }
  return false;
}

async function timing(thread, state) {
  const N = 20, width = 8;
  const green = rand(4, N - width - 2);
  let pos = 0, dir = 1, ended = false;
  const bar = () => Array.from({ length: N }, (_, i) => i === pos ? 'X' : i >= green && i < green + width ? '=' : '-').join('');
  const view = note => embed(`${note}\n\n\`${bar()}\`\nSTOP dans la zone \`=\``, { title: 'Épreuve 4 · Timing', color: 0x22d3a6, footer: `Temps : ${timeLeft(left(state))}` });
  const msg = await thread.send({ embeds: [view('Le curseur va et vient. Vise la zone verte.')], components: [row(btn('gf:t:stop', 'STOP', ButtonStyle.Success))] }).catch(() => null);
  if (!msg) return false;
  const tick = setInterval(() => {
    if (ended) return;
    pos += dir;
    if (pos <= 0 || pos >= N - 1) dir *= -1;
    msg.edit({ embeds: [view('Maintenant ou jamais.')], components: [row(btn('gf:t:stop', 'STOP', ButtonStyle.Success))] }).catch(() => {});
  }, 320);
  const i = await msg.awaitMessageComponent({
    filter: x => isPlayer(state, x) && x.customId === 'gf:t:stop',
    time: Math.max(1000, Math.min(25000, left(state))),
  }).catch(() => null);
  ended = true;
  clearInterval(tick);
  if (!i) {
    await msg.edit({ embeds: [view('Trop tard. Le convoi perd une vie.')], components: [] }).catch(() => {});
    return false;
  }
  const hit = pos >= green && pos < green + width;
  await i.update({
    embeds: [view(hit ? 'Pile dans la zone. Le feu passe au vert.' : 'Raté. Le convoi perd une vie.')],
    components: [],
  }).catch(() => {});
  return hit;
}

async function boss(thread, state) {
  const target = state.roster.length * 3;
  let clicks = 0, blockedUntil = 0, ended = false;
  const bar = () => '▰'.repeat(Math.floor((clicks / target) * 12)) + '▱'.repeat(12 - Math.floor((clicks / target) * 12));
  const view = note => embed(
    `${note}\n\n\`${bar()}\`\n**${clicks}/${target}** clics\nChaque joueur doit marteler. Tous les 6 clics, un contrôle bloque le convoi 1,2 s.`,
    { title: 'Épreuve 5 · Le boss', color: 0xff3b5c, footer: `Temps : ${timeLeft(left(state))}` },
  );
  const comps = disabled => [row(btn('gf:b:push', disabled ? 'CONTRÔLE…' : 'FONCER', ButtonStyle.Danger, disabled))];
  const msg = await thread.send({ embeds: [view('Le van est bloqué. Martelez.')], components: comps(false) }).catch(() => null);
  if (!msg) return false;
  return await new Promise(resolve => {
    const col = msg.createMessageComponentCollector({
      filter: i => isPlayer(state, i) && i.customId === 'gf:b:push',
      time: Math.max(1000, Math.min(50000, left(state))),
    });
    col.on('collect', async i => {
      if (ended) return i.deferUpdate().catch(() => {});
      if (Date.now() < blockedUntil) {
        await i.reply({ content: 'Le convoi est bloqué. Attends le déblocage.', ephemeral: true }).catch(() => {});
        return;
      }
      clicks++;
      const control = clicks % 6 === 0 && clicks < target;
      if (control) blockedUntil = Date.now() + 1200;
      if (clicks >= target) {
        ended = true; col.stop('win');
        await i.update({ embeds: [view('Le van passe. Le convoi est libre.')], components: comps(true) }).catch(() => {});
        resolve(true);
        return;
      }
      await i.update({ embeds: [view(control ? '🚨 Contrôle. Le convoi est bloqué 1,2 s.' : 'Ça force.')], components: comps(control) }).catch(() => {});
      if (control) setTimeout(() => {
        if (ended) return;
        msg.edit({ embeds: [view('Le contrôle repart. Martelez.')], components: comps(false) }).catch(() => {});
      }, 1200);
    });
    col.on('end', (_, r) => {
      if (ended) return;
      ended = true;
      if (r !== 'win') msg.edit({ embeds: [view('Le convoi est bloqué.')], components: [] }).catch(() => {});
      resolve(false);
    });
  });
}

const META = {
  reflex: { name: 'Réflexe', icon: '!', color: '#5ce1ff', fn: reflex },
  memory: { name: 'Mémoire', icon: '◆', color: '#b18cff', fn: memory },
  calc: { name: 'Calcul', icon: '=', color: '#ffcf5c', fn: calc },
  timing: { name: 'Timing', icon: '▮', color: '#22d3a6', fn: timing },
  boss: { name: 'Le boss', icon: '✕', color: '#ff3b5c', fn: boss },
};

async function play(thread, roster, ctx) {
  const state = { roster, lives: 3, deadline: Date.now() + 240000, guildId: ctx.guild.id, currency: ctx.cfg.economy.currency };
  const order = ['reflex', 'memory', 'calc', 'timing'].sort(() => Math.random() - 0.5);
  order.push('boss');
  for (let k = 0; k < order.length; k++) {
    const type = order[k], meta = META[type];
    if (left(state) <= 0) return finish(thread, state, false, 'Temps écoulé.');
    const banner = anim.roundGif({ index: k + 1, total: 5, name: meta.name, icon: meta.icon, color: meta.color, lives: state.lives });
    await thread.send({ files: [banner.file] }).catch(() => {});
    const ok = await meta.fn(thread, state);
    if (type === 'boss') {
      if (!ok) return finish(thread, state, false, left(state) <= 0 ? 'Temps écoulé.' : 'Le convoi est resté bloqué.');
      continue;
    }
    const result = anim.resultGif({ ok, title: ok ? 'BIEN JOUÉ' : 'UNE VIE EN MOINS', detail: ok ? `Vies restantes : ${state.lives}` : `Vies restantes : ${Math.max(0, state.lives - 1)}` });
    await thread.send({ files: [result.file] }).catch(() => {});
    if (!ok) {
      state.lives--;
      if (state.lives <= 0) return finish(thread, state, false, 'Plus de vies.');
    }
    if (left(state) <= 0) return finish(thread, state, false, 'Temps écoulé.');
    await wait(900);
  }
  return finish(thread, state, true, 'Le convoi a traversé la ville sans se faire arrêter.');
}

module.exports = [
  {
    name: 'gofast',
    aliases: ['gf', 'convoi'],
    category: 'fun',
    cooldown: 20,
    description: 'Convoi d’équipe : 5 épreuves, 3 vies, 4 minutes, 2 à 5 joueurs.',
    async run(ctx) {
      const guildId = ctx.guild.id;
      if (active.has(guildId)) return ctx.fail('Un convoi est déjà en cours sur ce serveur.');
      if (ctx.channel.isThread()) return ctx.fail('Lance GO FAST depuis un salon, pas dans un fil.');
      const perms = ctx.channel.permissionsFor(ctx.guild.members.me);
      const missing = [
        [PermissionFlagsBits.CreatePublicThreads, 'Créer des fils publics'],
        [PermissionFlagsBits.SendMessagesInThreads, 'Envoyer des messages dans les fils'],
      ].filter(([p]) => !perms?.has(p)).map(([, n]) => n);
      if (missing.length) return ctx.fail(`Il me manque : ${missing.join(', ')}.`);
      active.add(guildId);
      const hostId = ctx.author.id;
      const roster = new Map([[ctx.author.id, ctx.member]]);
      let lobby;
      try {
        lobby = await ctx.send(lobbyView(hostId, [...roster.values()]));
      } catch (err) {
        active.delete(guildId);
        throw err;
      }
      if (!lobby) {
        active.delete(guildId);
        return;
      }
      const reason = await new Promise(resolve => {
        const col = lobby.createMessageComponentCollector({ time: 60000 });
        col.on('collect', async i => {
          try {
            if (i.customId === 'gf:join') {
              if (roster.size >= 5) {
                await i.reply({ content: 'Le convoi est complet.', ephemeral: true }).catch(() => {});
                return;
              }
              roster.set(i.user.id, i.member);
              await i.update(lobbyView(hostId, [...roster.values()])).catch(() => {});
              return;
            }
            if (i.customId === 'gf:leave') {
              if (i.user.id === hostId) {
                await i.reply({ content: 'L’hôte peut annuler mais pas quitter le convoi.', ephemeral: true }).catch(() => {});
                return;
              }
              roster.delete(i.user.id);
              await i.update(lobbyView(hostId, [...roster.values()])).catch(() => {});
              return;
            }
            if (i.customId === 'gf:start') {
              if (i.user.id !== hostId) {
                await i.reply({ content: 'Seul l’hôte lance le convoi.', ephemeral: true }).catch(() => {});
                return;
              }
              if (roster.size < 2) {
                await i.reply({ content: 'Il faut au moins 2 joueurs.', ephemeral: true }).catch(() => {});
                return;
              }
              await i.update({ embeds: [embed('Le convoi démarre. Le fil va s’ouvrir.', { title: 'GO FAST · Le convoi' })], components: [] }).catch(() => {});
              col.stop('start');
              return;
            }
            if (i.customId === 'gf:cancel') {
              if (i.user.id !== hostId) {
                await i.reply({ content: 'Seul l’hôte peut annuler.', ephemeral: true }).catch(() => {});
                return;
              }
              await i.update({ embeds: [embed('Convoi annulé. Le van reste au parking.', { title: 'GO FAST · Le convoi' })], components: [] }).catch(() => {});
              col.stop('cancel');
            }
          } catch (err) {
            console.error('[gofast lobby]', err);
          }
        });
        col.on('end', (_, r) => resolve(r));
      });
      if (reason !== 'start') {
        active.delete(guildId);
        if (reason !== 'cancel') lobby.edit({ embeds: [embed('Personne n’a lancé le convoi. Le van repart seul.', { title: 'GO FAST · Le convoi' })], components: [] }).catch(() => {});
        return;
      }
      const players = [...roster.values()];
      if (players.length < 2) {
        active.delete(guildId);
        return lobby.edit({ embeds: [embed('Pas assez de joueurs. Le convoi est annulé.', { title: 'GO FAST · Le convoi' })], components: [] }).catch(() => {});
      }
      let thread;
      try {
        thread = await lobby.startThread({ name: 'GO FAST · Le convoi', autoArchiveDuration: 60, reason: `GO FAST par ${ctx.author.username}` });
      } catch (err) {
        active.delete(guildId);
        console.error('[gofast thread]', err);
        return lobby.edit({ embeds: [embed('Impossible d’ouvrir le fil. Vérifie mes permissions.', { title: 'GO FAST · Le convoi' })], components: [] }).catch(() => {});
      }
      try {
        await thread.send({ content: mention(players), allowedMentions: { users: players.map(p => p.id) } }).catch(() => {});
        const intro = anim.introGif({ title: 'GO FAST', sub: 'Le convoi' });
        await thread.send({ files: [intro.file] }).catch(() => {});
        await play(thread, players, ctx);
      } catch (err) {
        console.error('[gofast]', err);
        await thread.send({ embeds: [embed(`Le convoi a un problème : \`${String(err.message).slice(0, 180)}\``, { title: 'GO FAST · Le convoi' })] }).catch(() => {});
      } finally {
        active.delete(guildId);
      }
    },
  },
];
