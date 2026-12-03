const { config, members, activity } = require('../lib/db');
const { rankCard, statsCard, leaderboardCard, serverCard } = require('../lib/cards');
const { levelFromXp, totalXpFor, fmtNum, compact, hours, embed, E } = require('../lib/util');

const BOARDS = {
  xp: { field: 'xp', title: 'Niveaux', fmt: r => `Niv. ${levelFromXp(r.score).level}`, sub: r => `${compact(r.score)} XP` },
  messages: { field: 'messages', title: 'Messages', fmt: r => compact(r.score), sub: () => 'messages' },
  voice: { field: 'voice', title: 'Vocal', fmt: r => hours(r.score), sub: () => 'en vocal' },
};

async function names(guild, rows) {
  return Promise.all(rows.map(async r => {
    const m = guild.members.cache.get(r.user_id) || await guild.members.fetch(r.user_id).catch(() => null);
    const u = m?.user || await guild.client.users.fetch(r.user_id).catch(() => null);
    return { name: m?.displayName || u?.username || 'Inconnu', avatar: u?.displayAvatarURL({ extension: 'png', size: 64 }) };
  }));
}
async function board(ctx, type, page = 1, days) {
  const b = BOARDS[type];
  const rows = days ? activity.topRange(ctx.guild.id, b.field, days, 10) : members.top(ctx.guild.id, b.field, 10, (page - 1) * 10);
  const info = await names(ctx.guild, rows);
  const file = await leaderboardCard({
    title: `Classement · ${b.title}`, subtitle: `${ctx.guild.name} · ${days ? (days === 1 ? 'aujourd\'hui' : `${days} derniers jours`) : `page ${page}`}`,
    guildIcon: ctx.guild.iconURL({ extension: 'png', size: 128 }),
    rows: rows.map((r, i) => ({ pos: (page - 1) * 10 + i + 1, name: info[i].name, avatar: info[i].avatar, value: b.fmt(r), sub: b.sub(r) })),
  });
  ctx.send({ files: [file] });
}
const series = (rows, days) => {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const r = rows.find(x => x.day === d);
    out.push({ label: d.slice(8), messages: r?.messages || 0, voice: r?.voice || 0, value: r?.messages || 0 });
  }
  return out;
};

module.exports = [
  {
    name: 'su', aliases: ['stats', 'statsuser', 'me', 'activity'], usage: '[membre|réponse]', cooldown: 3,
    description: 'Carte de stats : messages, heures en vocal, niveau, classements et activité sur 14 jours.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      ctx.client.flushVoice?.(m);
      const g = ctx.guild.id;
      const row = members.get(g, m.id);
      const lv = levelFromXp(row.xp);
      const week = activity.sum(g, m.id, 7), day = activity.sum(g, m.id, 1);
      const file = await statsCard({
        user: m.user, displayName: m.displayName, guildName: ctx.guild.name,
        joinedAt: m.joinedAt?.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' }) || '—',
        createdAt: m.user.createdAt.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' }),
        msgs: { total: row.messages, week: week.messages, day: day.messages },
        voice: { total: row.voice, week: week.voice, day: day.voice },
        level: { level: lv.level, xp: row.xp, current: lv.current, needed: lv.needed },
        ranks: { xp: members.rank(g, m.id, 'xp'), messages: members.rank(g, m.id, 'messages'), voice: members.rank(g, m.id, 'voice'), money: members.rank(g, m.id, 'networth'), total: ctx.guild.memberCount },
        series: series(activity.user(g, m.id, 14), 14),
      });
      ctx.send({ files: [file] });
    },
  },
  {
    name: 'rank', aliases: ['level', 'lvl', 'xp'], usage: '[membre|réponse]', cooldown: 3, description: 'Ta carte de niveau.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const row = members.get(ctx.guild.id, m.id);
      const lv = levelFromXp(row.xp);
      ctx.send({ files: [await rankCard({ user: m.user, displayName: m.displayName, level: lv.level, rank: members.rank(ctx.guild.id, m.id, 'xp'), current: lv.current, needed: lv.needed, totalXp: row.xp, messages: row.messages })] });
    },
  },
  { name: 'levels', aliases: ['top', 'lb', 'leaderboard', 'xptop'], usage: '[page]', cooldown: 3, description: 'Classement des niveaux.', run: ctx => board(ctx, 'xp', Math.max(1, parseInt(ctx.args[0]) || 1)) },
  { name: 'topmessages', aliases: ['tm', 'msgtop', 'messagestop'], usage: '[page]', cooldown: 3, description: 'Classement des messages (depuis toujours).', run: ctx => board(ctx, 'messages', Math.max(1, parseInt(ctx.args[0]) || 1)) },
  { name: 'topvoice', aliases: ['tv', 'vctop', 'voicetop'], usage: '[page]', cooldown: 3, description: 'Classement du vocal (depuis toujours).', run: ctx => board(ctx, 'voice', Math.max(1, parseInt(ctx.args[0]) || 1)) },
  { name: 'topweek', aliases: ['tw', 'weekly-top'], cooldown: 3, description: 'Les plus actifs de la semaine (messages).', run: ctx => board(ctx, 'messages', 1, 7) },
  { name: 'topvoiceweek', aliases: ['tvw'], cooldown: 3, description: 'Les plus actifs en vocal cette semaine.', run: ctx => board(ctx, 'voice', 1, 7) },
  { name: 'topday', aliases: ['td'], cooldown: 3, description: 'Les plus actifs aujourd\'hui.', run: ctx => board(ctx, 'messages', 1, 1) },
  { name: 'topmonth', aliases: ['tmo'], cooldown: 3, description: 'Les plus actifs des 30 derniers jours.', run: ctx => board(ctx, 'messages', 1, 30) },
  {
    name: 'messages', aliases: ['msgs', 'mc'], usage: '[membre|réponse]', description: 'Nombre de messages.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      const r = members.get(ctx.guild.id, m.id), w = activity.sum(ctx.guild.id, m.id, 7);
      ctx.embed(`**${m.displayName}** a envoyé **${fmtNum(r.messages)}** messages ${E.dot} **${fmtNum(w.messages)}** cette semaine ${E.dot} classement #${members.rank(ctx.guild.id, m.id, 'messages')}`);
    },
  },
  {
    name: 'voicetime', aliases: ['vt', 'vc', 'voice'], usage: '[membre|réponse]', description: 'Temps en vocal.',
    async run(ctx) {
      const m = await ctx.target({ self: true });
      ctx.client.flushVoice?.(m);
      const r = members.get(ctx.guild.id, m.id), w = activity.sum(ctx.guild.id, m.id, 7);
      ctx.embed(`**${m.displayName}** a passé **${hours(r.voice)}** en vocal ${E.dot} **${hours(w.voice)}** cette semaine ${E.dot} classement #${members.rank(ctx.guild.id, m.id, 'voice')}`);
    },
  },
  {
    name: 'serverstats', aliases: ['ss', 'sstats', 'guildstats'], cooldown: 5, description: 'Carte d\'activité du serveur.',
    async run(ctx) {
      const g = ctx.guild;
      const rows = activity.guild(g.id, 14);
      const s = series(rows, 14);
      const week = rows.slice(-7).reduce((a, r) => a + r.messages, 0);
      const vweek = rows.slice(-7).reduce((a, r) => a + r.voice, 0);
      const inVoice = g.voiceStates.cache.filter(v => v.channelId).size;
      ctx.send({ files: [await serverCard({ guild: g, series: s, stats: [
        ['Membres', compact(g.memberCount), `${g.members.cache.filter(m => m.user.bot).size} bots`],
        ['Messages', compact(week), 'cette semaine'],
        ['Vocal', hours(vweek), `${inVoice} en vocal là`],
        ['Actifs', String(rows.at(-1)?.users || 0), 'membres aujourd\'hui'],
      ] })] });
    },
  },
  {
    name: 'setxp', usage: '<membre|réponse> <xp>', perms: ['ManageGuild'], description: 'Définit l\'XP d\'un membre.',
    async run(ctx) {
      const m = await ctx.target(); const v = parseInt(ctx.args[0]);
      if (!m || isNaN(v)) return ctx.usage();
      members.set(ctx.guild.id, m.id, { xp: Math.max(0, v), level: levelFromXp(v).level });
      ctx.ok(`**${m.displayName}** a maintenant **${fmtNum(v)}** XP (niveau ${levelFromXp(v).level}).`);
    },
  },
  {
    name: 'setlevel', usage: '<membre|réponse> <niveau>', perms: ['ManageGuild'], description: 'Définit le niveau d\'un membre.',
    async run(ctx) {
      const m = await ctx.target(); const l = parseInt(ctx.args[0]);
      if (!m || isNaN(l)) return ctx.usage();
      members.set(ctx.guild.id, m.id, { xp: totalXpFor(l), level: l });
      await ctx.client.levels.applyRewards(m, l, ctx.cfg.levels);
      ctx.ok(`**${m.displayName}** est maintenant niveau **${l}**.`);
    },
  },
  {
    name: 'addxp', aliases: ['givexp'], usage: '<membre|réponse> <xp>', perms: ['ManageGuild'], description: 'Donne de l\'XP.',
    async run(ctx) {
      const m = await ctx.target(); const v = parseInt(ctx.args[0]);
      if (!m || isNaN(v)) return ctx.usage();
      await ctx.client.levels.addXp(m, v, ctx.channel);
      ctx.ok(`**${fmtNum(v)}** XP donnés à **${m.displayName}**.`);
    },
  },
  {
    name: 'removexp', aliases: ['takexp'], usage: '<membre|réponse> <xp>', perms: ['ManageGuild'], description: 'Retire de l\'XP.',
    async run(ctx) {
      const m = await ctx.target(); const v = parseInt(ctx.args[0]);
      if (!m || isNaN(v)) return ctx.usage();
      const xp = Math.max(0, members.get(ctx.guild.id, m.id).xp - v);
      members.set(ctx.guild.id, m.id, { xp, level: levelFromXp(xp).level });
      ctx.ok(`**${fmtNum(v)}** XP retirés à **${m.displayName}**.`);
    },
  },
  {
    name: 'resetxp', usage: '<membre|réponse|tout>', perms: ['Administrator'], description: 'Remet à zéro l\'XP d\'un membre ou de tout le monde.',
    async run(ctx) {
      if (['all', 'tout'].includes(ctx.args[0]?.toLowerCase())) { members.resetField(ctx.guild.id, 'xp'); members.resetField(ctx.guild.id, 'level'); return ctx.ok('Toute l\'XP a été remise à zéro.'); }
      const m = await ctx.targetUser();
      if (!m) return ctx.usage();
      members.set(ctx.guild.id, m.id, { xp: 0, level: 0 });
      ctx.ok(`XP de **${m.username}** remise à zéro.`);
    },
  },
  {
    name: 'resetstats', usage: '<messages|voice> [tout]', perms: ['Administrator'], owner: true, description: 'Remet à zéro les compteurs de messages ou de vocal pour tout le monde.',
    async run(ctx) {
      const f = ctx.args[0];
      if (!['messages', 'voice'].includes(f)) return ctx.usage();
      members.resetField(ctx.guild.id, f);
      ctx.ok(`Tous les compteurs de ${f === 'voice' ? 'vocal' : 'messages'} remis à zéro.`);
    },
  },
  {
    name: 'levelrole', aliases: ['lr', 'reward'], usage: '<niveau> <rôle|remove>', perms: ['ManageGuild'], description: 'Donne un rôle quand un niveau est atteint.',
    async run(ctx) {
      const l = parseInt(ctx.args[0]);
      if (isNaN(l)) {
        const r = Object.entries(ctx.cfg.levels.rewards).sort((a, b) => a[0] - b[0]);
        return ctx.embed(r.length ? r.map(([lv, id]) => `Niveau **${lv}** ${E.arrow} <@&${id}>`).join('\n') : 'Aucune récompense de niveau.', { title: 'Récompenses de niveau', footer: `Cumul des rôles : ${ctx.cfg.levels.stack ? 'activé' : 'désactivé'}` });
      }
      if (['remove', 'retirer'].includes(ctx.args[1]?.toLowerCase())) { config.update(ctx.guild.id, c => delete c.levels.rewards[l]); return ctx.ok(`Récompense du niveau ${l} retirée.`); }
      const role = ctx.findRole(ctx.rest(1));
      if (!role) return ctx.usage();
      config.update(ctx.guild.id, c => (c.levels.rewards[l] = role.id));
      ctx.ok(`Niveau **${l}** ${E.arrow} ${role}.`);
    },
  },
  { name: 'levelrewards', aliases: ['rewards'], description: 'Liste des récompenses de niveau.', run: ctx => { ctx.args = []; return ctx.client.commands.get('levelrole').run(ctx); } },
  {
    name: 'stackroles', perms: ['ManageGuild'], description: 'Active/désactive le cumul des anciens rôles de niveau.',
    async run(ctx) { const c = config.update(ctx.guild.id, c => (c.levels.stack = !c.levels.stack)); ctx.ok(`Cumul des rôles ${c.levels.stack ? 'activé' : 'désactivé'}.`); },
  },
  {
    name: 'levelchannel', aliases: ['lvlchannel'], usage: '<#salon|current|dm|off>', perms: ['ManageGuild'], description: 'Où envoyer les messages de passage de niveau.',
    async run(ctx) {
      const a = ctx.args[0];
      if (!a) return ctx.usage();
      const v = a === 'current' ? null : a === 'dm' ? 'dm' : a === 'off' ? 'off' : ctx.findChannel(a)?.id;
      if (v === undefined) return ctx.fail('Salon introuvable.');
      config.update(ctx.guild.id, c => (c.levels.channel = v));
      ctx.ok(`Messages de passage de niveau : **${a}**.`);
    },
  },
  {
    name: 'levelmessage', aliases: ['lvlmsg'], usage: '<texte avec {user} {level}>', perms: ['ManageGuild'], description: 'Message de passage de niveau personnalisé.',
    async run(ctx) { const t = ctx.rest(); if (!t) return ctx.usage(); config.update(ctx.guild.id, c => (c.levels.message = t)); ctx.ok('Message de passage de niveau mis à jour.'); },
  },
  {
    name: 'xprate', usage: '<min> <max>', perms: ['ManageGuild'], description: 'Fourchette d\'XP par message.',
    async run(ctx) {
      const [a, b] = ctx.args.map(Number);
      if (!a || !b || a > b || b > 500) return ctx.usage();
      config.update(ctx.guild.id, c => { c.levels.min = a; c.levels.max = b; });
      ctx.ok(`Les messages donnent **${a}-${b}** XP.`);
    },
  },
  {
    name: 'xpcooldown', usage: '<secondes>', perms: ['ManageGuild'], description: 'Délai entre deux gains d\'XP.',
    async run(ctx) { const s = parseInt(ctx.args[0]); if (isNaN(s)) return ctx.usage(); config.update(ctx.guild.id, c => (c.levels.cooldown = s)); ctx.ok(`Délai d\'XP : **${s} s**.`); },
  },
  {
    name: 'voicexp', usage: '<xp par minute|0>', perms: ['ManageGuild'], description: 'XP par minute en vocal.',
    async run(ctx) { const s = parseInt(ctx.args[0]); if (isNaN(s)) return ctx.usage(); config.update(ctx.guild.id, c => (c.levels.voiceXp = s)); ctx.ok(`XP en vocal : **${s}/min**.`); },
  },
  {
    name: 'noxp', usage: '<#salon|@rôle>', perms: ['ManageGuild'], description: 'Active/désactive un salon ou un rôle qui ne gagne pas d\'XP.',
    async run(ctx) {
      const ch = ctx.findChannel(ctx.args[0]); const role = !ch && ctx.findRole(ctx.rest());
      if (!ch && !role) return ctx.embed(`Salons : ${ctx.cfg.levels.noXpChannels.map(c => `<#${c}>`).join(' ') || '—'}\nRôles : ${ctx.cfg.levels.noXpRoles.map(r => `<@&${r}>`).join(' ') || '—'}`, { title: 'Sans XP' });
      const key = ch ? 'noXpChannels' : 'noXpRoles', id = (ch || role).id;
      const c = config.update(ctx.guild.id, c => { const l = c.levels[key]; const i = l.indexOf(id); i >= 0 ? l.splice(i, 1) : l.push(id); });
      ctx.ok(`${ch || role} ${c.levels[key].includes(id) ? 'ne gagne plus d\'XP' : 'regagne de l\'XP'}.`);
    },
  },
  {
    name: 'xpmultiplier', aliases: ['xpboost'], usage: '<rôle> <multiplicateur|0>', perms: ['ManageGuild'], description: 'Multiplicateur d\'XP pour un rôle (ex. boosters x2).',
    async run(ctx) {
      const v = parseFloat(ctx.args.at(-1)); const role = ctx.findRole(ctx.args.slice(0, -1).join(' '));
      if (!role || isNaN(v)) return ctx.usage();
      config.update(ctx.guild.id, c => { if (v <= 1) delete c.levels.multipliers[role.id]; else c.levels.multipliers[role.id] = v; });
      ctx.ok(v <= 1 ? `Multiplicateur retiré pour ${role}.` : `${role} gagne **x${v}** XP.`);
    },
  },
  {
    name: 'levelsystem', aliases: ['togglelevels'], perms: ['ManageGuild'], description: 'Active ou désactive le système de niveaux.',
    async run(ctx) { const c = config.update(ctx.guild.id, c => (c.levels.enabled = !c.levels.enabled)); ctx.ok(`Système de niveaux ${c.levels.enabled ? 'activé' : 'désactivé'}.`); },
  },
];
