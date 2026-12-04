const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');

const C = { white: 0xf5f5f7, black: 0x0b0b0c, gray: 0x8e8e93 };
const E = { ok: '`✓`', no: '`✕`', dot: '·', arrow: '→' };

function embed(desc, opts = {}) {
  const e = new EmbedBuilder().setColor(opts.color ?? C.white);
  if (desc) e.setDescription(String(desc).slice(0, 4096));
  if (opts.title) e.setTitle(opts.title);
  if (opts.footer) e.setFooter({ text: opts.footer });
  if (opts.thumb) e.setThumbnail(opts.thumb);
  if (opts.image) e.setImage(opts.image);
  if (opts.author) e.setAuthor(opts.author);
  if (opts.fields) e.addFields(opts.fields.map(f => ({ name: f[0], value: String(f[1] ?? '—').slice(0, 1024) || '—', inline: f[2] ?? true })));
  if (opts.timestamp) e.setTimestamp();
  return e;
}
const ok = t => embed(`${E.ok} ${t}`);
const fail = t => embed(`${E.no} ${t}`, { color: C.black });

const UNITS = { s: 1, m: 60, h: 3600, d: 86400, j: 86400, w: 604800, y: 31536000, a: 31536000 };
function parseDuration(str) {
  if (!str) return null;
  const re = /(\d+(?:[.,]\d+)?)\s*(sem|semaines?|s|sec|secs|m|min|mins|h|hr|hrs|d|day|days|j|jours?|w|wk|week|weeks|y|yr|ans?)\b/gi;
  let total = 0, m, matched = '';
  while ((m = re.exec(str))) {
    const u = m[2].toLowerCase();
    total += parseFloat(m[1].replace(',', '.')) * (u.startsWith('sem') ? UNITS.w : UNITS[u[0]]);
    matched += m[0];
  }
  if (!total || matched.replace(/\s/g, '').length !== str.replace(/\s/g, '').length) return null;
  return Math.round(total * 1000);
}
function fmtDuration(ms, short = false) {
  let s = Math.max(0, Math.floor(ms / 1000));
  const parts = [];
  for (const [n, l, sl] of [[86400, 'jour', 'j'], [3600, 'heure', 'h'], [60, 'minute', 'min'], [1, 'seconde', 's']]) {
    const v = Math.floor(s / n); s %= n;
    if (v) parts.push(short ? `${v}${sl}` : `${v} ${l}${v > 1 ? 's' : ''}`);
  }
  return parts.slice(0, short ? 3 : 2).join(short ? ' ' : ' et ') || (short ? '0s' : '0 seconde');
}
// French formatting: 1 234 567 · 1,5 k · 2,5 M · 400 Md (milliards) · 4 000 Bn (billions)
const fmtNum = n => {
  n = Number(n || 0);
  const a = Math.abs(n), U = [[1e15, ' Bd'], [1e12, ' B'], [1e9, ' Md'], [1e6, ' M']].find(([v]) => a >= v);
  if (U) return (n / U[0][0] === undefined ? 0 : n / U[0]).toFixed(2).replace(/.?0+$/, '').replace('.', ',') + U[1];
  return n.toLocaleString('fr-FR').replace(/[  ]/g, ' ');
};
const compact = n => {
  n = Number(n || 0);
  const f = (v, u) => v.toFixed(1).replace(/\.0$/, '').replace('.', ',') + u;
  if (Math.abs(n) >= 1e12) return f(n / 1e12, ' Bn');
  if (Math.abs(n) >= 1e9) return f(n / 1e9, ' Md');
  if (Math.abs(n) >= 1e6) return f(n / 1e6, ' M');
  if (Math.abs(n) >= 1e3) return f(n / 1e3, ' k');
  return String(Math.round(n));
};
const hours = sec => (sec / 3600).toFixed(1) + 'h';
const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chunk = (arr, n) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };
const clean = s => String(s).replace(/[`*_~|>]/g, m => '\\' + m);

const xpFor = lvl => 5 * lvl * lvl + 50 * lvl + 100;
function levelFromXp(xp) { let l = 0; while (xp >= xpFor(l)) { xp -= xpFor(l); l++; } return { level: l, current: xp, needed: xpFor(l) }; }
function totalXpFor(level) { let t = 0; for (let i = 0; i < level; i++) t += xpFor(i); return t; }

function template(str, member, extra = {}) {
  const g = member.guild;
  return String(str)
    .replace(/{user}/g, `<@${member.id}>`).replace(/{mention}/g, `<@${member.id}>`)
    .replace(/{tag}/g, member.user.tag).replace(/{username}/g, member.user.username)
    .replace(/{server}/g, g.name).replace(/{count}/g, g.memberCount)
    .replace(/{id}/g, member.id)
    .replace(/{(\w+)}/g, (m, k) => (k in extra ? extra[k] : m));
}

function canModerate(mod, target) {
  if (!target) return 'Membre introuvable.';
  if (target.id === mod.id) return 'Tu peux pas te cibler toi-même.';
  if (target.id === target.guild.ownerId) return 'Tu peux pas cibler le propriétaire du serveur.';
  if (target.id === target.client.user.id) return 'Tu peux pas me cibler.';
  if (mod.id !== mod.guild.ownerId && target.roles.highest.position >= mod.roles.highest.position) return 'Ce membre a un rôle supérieur ou égal au tien.';
  const me = target.guild.members.me;
  if (target.roles.highest.position >= me.roles.highest.position) return 'Mon rôle est trop bas pour agir sur ce membre.';
  return null;
}

const PERM_FR = {
  Administrator: 'Administrateur', ManageGuild: 'Gérer le serveur', ManageRoles: 'Gérer les rôles', ManageChannels: 'Gérer les salons',
  BanMembers: 'Bannir des membres', KickMembers: 'Expulser des membres', ModerateMembers: 'Exclure temporairement', ManageMessages: 'Gérer les messages',
  MentionEveryone: 'Mentionner @everyone', ManageWebhooks: 'Gérer les webhooks', ManageGuildExpressions: 'Gérer les expressions', ManageNicknames: 'Gérer les pseudos',
  ViewAuditLog: 'Voir les logs', ViewChannel: 'Voir les salons', SendMessages: 'Envoyer des messages', ReadMessageHistory: 'Voir l\'historique',
  AttachFiles: 'Joindre des fichiers', EmbedLinks: 'Intégrer des liens', AddReactions: 'Ajouter des réactions', ManageThreads: 'Gérer les fils',
  CreateInstantInvite: 'Créer une invitation', ChangeNickname: 'Changer de pseudo', Connect: 'Se connecter', Speak: 'Parler',
  MuteMembers: 'Rendre muet', DeafenMembers: 'Mettre en sourdine', MoveMembers: 'Déplacer des membres', UseExternalEmojis: 'Emojis externes',
  ManageEvents: 'Gérer les événements', UseApplicationCommands: 'Commandes d\'applications',
};
const permName = k => PERM_FR[k] || k.replace(/([A-Z])/g, ' $1').trim();
const PERM_NAMES = Object.fromEntries(Object.entries(PermissionFlagsBits).map(([k, v]) => [v.toString(), permName(k)]));

module.exports = { C, E, embed, ok, fail, parseDuration, fmtDuration, fmtNum, compact, hours, ts, rand, pick, chunk, clean, xpFor, levelFromXp, totalXpFor, template, canModerate, PERM_NAMES, permName };
