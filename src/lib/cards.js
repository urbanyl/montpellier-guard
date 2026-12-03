// Image cards: black & white, Apple-like (Inter, soft rounded panels, quiet grays).
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const path = require('node:path');
const { compact, fmtNum } = require('./util');

const fontDir = path.dirname(require.resolve('@fontsource/inter/package.json')) + '/files';
for (const w of [400, 500, 600, 700, 800]) GlobalFonts.registerFromPath(`${fontDir}/inter-latin-${w}-normal.woff2`, 'Inter');
const F = (w, s) => `${w} ${s}px Inter`;

const T = {
  bg: '#000000', panel: '#121214', panel2: '#1c1c1e', line: '#2c2c2e',
  text: '#f5f5f7', sub: '#8e8e93', faint: '#48484a', accent: '#ffffff',
};

const avatarCache = new Map();
async function avatar(url) {
  if (!url) return null;
  if (avatarCache.has(url)) return avatarCache.get(url);
  try {
    const res = await fetch(url);
    const img = await loadImage(Buffer.from(await res.arrayBuffer()));
    avatarCache.set(url, img);
    if (avatarCache.size > 300) avatarCache.delete(avatarCache.keys().next().value);
    return img;
  } catch { return null; }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, r = 22, fill = T.panel) {
  rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.stroke();
}
function circleImg(ctx, img, x, y, size, ring = true) {
  ctx.save(); ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  if (img) {
    ctx.drawImage(img, x, y, size, size);
  } else { ctx.fillStyle = T.panel2; ctx.fillRect(x, y, size, size); }
  ctx.restore();
  if (ring) { ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2 + 3, 0, Math.PI * 2); ctx.strokeStyle = T.line; ctx.lineWidth = 2; ctx.stroke(); }
}
function text(ctx, str, x, y, font, color = T.text, align = 'left', maxW) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  str = String(str);
  if (maxW) while (ctx.measureText(str).width > maxW && str.length > 1) str = str.slice(0, -2) + '…';
  ctx.fillText(str, x, y);
}
function bar(ctx, x, y, w, h, pct) {
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = T.line; ctx.fill();
  const fw = Math.max(h, w * Math.min(1, Math.max(0, pct)));
  rr(ctx, x, y, fw, h, h / 2); ctx.fillStyle = T.accent; ctx.fill();
}
function tile(ctx, x, y, w, h, label, value, sub) {
  panel(ctx, x, y, w, h, 18, T.panel2);
  text(ctx, label.toUpperCase(), x + 20, y + 32, F(600, 13), T.sub);
  text(ctx, value, x + 20, y + 72, F(700, 30), T.text, 'left', w - 40);
  if (sub) text(ctx, sub, x + 20, y + 98, F(500, 14), T.sub, 'left', w - 40);
}
function chart(ctx, x, y, w, h, series, { label, unit = '' } = {}) {
  panel(ctx, x, y, w, h, 18, T.panel2);
  if (label) text(ctx, label.toUpperCase(), x + 20, y + 32, F(600, 13), T.sub);
  const top = y + 52, bottom = y + h - 34, left = x + 20, width = w - 40;
  const max = Math.max(1, ...series.map(s => s.value));
  const n = series.length, gap = 8, bw = (width - gap * (n - 1)) / n;
  ctx.strokeStyle = T.line; ctx.lineWidth = 1;
  for (let i = 0; i <= 2; i++) { const gy = top + ((bottom - top) * i) / 2; ctx.beginPath(); ctx.moveTo(left, gy); ctx.lineTo(left + width, gy); ctx.stroke(); }
  series.forEach((s, i) => {
    const bh = Math.max(3, ((bottom - top) * s.value) / max);
    const bx = left + i * (bw + gap);
    rr(ctx, bx, bottom - bh, bw, bh, Math.min(6, bw / 2));
    ctx.fillStyle = i === n - 1 ? T.accent : '#636366'; ctx.fill();
    if (n <= 14) text(ctx, s.label, bx + bw / 2, bottom + 20, F(500, 11), T.faint, 'center');
  });
  text(ctx, `${compact(max)}${unit}`, x + w - 20, y + 32, F(600, 13), T.faint, 'right');
}
function brand(ctx, w, y = 36) {
  text(ctx, 'MONTPELLIER GUARD', w - 36, y, F(700, 12), T.faint, 'right');
}
const out = async (canvas, name) => new AttachmentBuilder(await canvas.encode('png'), { name: `${name}.png` });

async function rankCard({ user, displayName, level, rank, current, needed, totalXp, messages }) {
  const W = 900, H = 260, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  panel(ctx, 16, 16, W - 32, H - 32, 28);
  circleImg(ctx, await avatar(user.displayAvatarURL({ extension: 'png', size: 256 })), 52, 58, 144);
  text(ctx, displayName, 232, 98, F(700, 34), T.text, 'left', 380);
  text(ctx, '@' + user.username, 232, 128, F(500, 17), T.sub, 'left', 380);
  text(ctx, 'RANG', 650, 82, F(600, 13), T.sub, 'right');
  text(ctx, `#${rank}`, 650, 122, F(700, 38), T.text, 'right');
  text(ctx, 'NIVEAU', 830, 82, F(600, 13), T.sub, 'right');
  text(ctx, String(level), 830, 122, F(700, 38), T.text, 'right');
  bar(ctx, 232, 168, 598, 14, current / needed);
  text(ctx, `${fmtNum(current)} / ${fmtNum(needed)} XP`, 232, 210, F(500, 15), T.sub);
  text(ctx, `${compact(totalXp)} au total  ·  ${compact(messages)} messages`, 830, 210, F(500, 15), T.sub, 'right');
  return out(c, 'rank');
}

async function statsCard({ user, displayName, guildName, joinedAt, createdAt, msgs, voice, ranks, level, series }) {
  const W = 1000, H = 640, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  circleImg(ctx, await avatar(user.displayAvatarURL({ extension: 'png', size: 256 })), 36, 32, 88);
  text(ctx, displayName, 146, 70, F(700, 30), T.text, 'left', 520);
  text(ctx, `@${user.username}  ·  ${guildName}`, 146, 100, F(500, 15), T.sub, 'left', 520);
  brand(ctx, W, 56);
  text(ctx, `Arrivé le ${joinedAt}  ·  Compte créé le ${createdAt}`, W - 36, 86, F(500, 13), T.faint, 'right');
  const tw = (W - 72 - 36) / 4, ty = 150, th = 116;
  const hrs = s => (s / 3600).toFixed(1).replace('.', ',');
  tile(ctx, 36, ty, tw, th, 'Messages', compact(msgs.total), `${compact(msgs.week)} sem. · ${compact(msgs.day)} auj.`);
  tile(ctx, 36 + (tw + 12), ty, tw, th, 'Vocal', hrs(voice.total) + ' h', `${hrs(voice.week)} h sem. · ${hrs(voice.day)} h auj.`);
  tile(ctx, 36 + (tw + 12) * 2, ty, tw, th, 'Niveau', String(level.level), `${compact(level.xp)} XP · ${Math.round((level.current / level.needed) * 100)} %`);
  tile(ctx, 36 + (tw + 12) * 3, ty, tw, th, 'Rang serveur', `#${ranks.xp || '—'}`, `sur ${compact(ranks.total)} membres`);
  const rw = (W - 72 - 24) / 3, ry = 280, rh = 76;
  [['Rang messages', ranks.messages], ['Rang vocal', ranks.voice], ['Rang richesse', ranks.money]].forEach(([l, v], i) => {
    const x = 36 + i * (rw + 12);
    panel(ctx, x, ry, rw, rh, 18, T.panel2);
    text(ctx, l.toUpperCase(), x + 20, ry + 32, F(600, 13), T.sub);
    text(ctx, v ? `#${v}` : '—', x + rw - 20, ry + 50, F(700, 26), T.text, 'right');
  });
  const cw = (W - 72 - 12) / 2;
  chart(ctx, 36, 370, cw, 236, series.map(s => ({ label: s.label, value: s.messages })), { label: 'Messages · 14 jours' });
  chart(ctx, 36 + cw + 12, 370, cw, 236, series.map(s => ({ label: s.label, value: s.voice / 3600 })), { label: 'Heures en vocal · 14 jours', unit: ' h' });
  return out(c, 'stats');
}

async function leaderboardCard({ title, subtitle, rows, guildIcon }) {
  const W = 900, rowH = 64, H = 130 + rows.length * (rowH + 8) + 20, c = createCanvas(W, Math.max(H, 220)), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, c.height);
  if (guildIcon) circleImg(ctx, await avatar(guildIcon), 36, 34, 56, false);
  const tx = guildIcon ? 110 : 36;
  text(ctx, title, tx, 66, F(700, 28), T.text);
  if (subtitle) text(ctx, subtitle, tx, 92, F(500, 15), T.sub);
  brand(ctx, W, 56);
  const avs = await Promise.all(rows.map(r => avatar(r.avatar)));
  rows.forEach((r, i) => {
    const y = 120 + i * (rowH + 8);
    panel(ctx, 36, y, W - 72, rowH, 16, i < 3 ? T.panel2 : T.panel);
    text(ctx, String(r.pos), 76, y + 40, F(700, 20), i < 3 ? T.text : T.sub, 'center');
    circleImg(ctx, avs[i], 108, y + 12, 40, false);
    text(ctx, r.name, 164, y + 40, F(600, 19), T.text, 'left', 420);
    text(ctx, r.value, W - 60, y + 36, F(700, 19), T.text, 'right');
    if (r.sub) text(ctx, r.sub, W - 60, y + 54, F(500, 12), T.sub, 'right');
  });
  if (!rows.length) text(ctx, 'Pas encore de données.', W / 2, 170, F(500, 18), T.sub, 'center');
  return out(c, 'leaderboard');
}

async function balanceCard({ user, displayName, wallet, bank, rank, currency }) {
  const W = 900, H = 280, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  circleImg(ctx, await avatar(user.displayAvatarURL({ extension: 'png', size: 256 })), 36, 32, 72);
  text(ctx, displayName, 128, 66, F(700, 26), T.text, 'left', 500);
  text(ctx, rank ? `Rang #${rank}` : 'Non classé', 128, 92, F(500, 15), T.sub);
  brand(ctx, W, 56);
  const tw = (W - 72 - 24) / 3;
  tile(ctx, 36, 136, tw, 112, 'Cash', fmtNum(wallet) + ' ' + currency);
  tile(ctx, 36 + tw + 12, 136, tw, 112, 'Banque', fmtNum(bank) + ' ' + currency);
  tile(ctx, 36 + (tw + 12) * 2, 136, tw, 112, 'Patrimoine', fmtNum(wallet + bank) + ' ' + currency);
  return out(c, 'balance');
}

async function serverCard({ guild, stats, series }) {
  const W = 1000, H = 560, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  circleImg(ctx, await avatar(guild.iconURL({ extension: 'png', size: 256 })), 36, 32, 80);
  text(ctx, guild.name, 136, 70, F(700, 30), T.text, 'left', 560);
  text(ctx, `Créé le ${guild.createdAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`, 136, 98, F(500, 15), T.sub);
  brand(ctx, W, 56);
  const tw = (W - 72 - 36) / 4;
  stats.forEach(([l, v, s], i) => tile(ctx, 36 + i * (tw + 12), 140, tw, 116, l, v, s));
  chart(ctx, 36, 276, W - 72, 250, series, { label: 'Messages · 14 jours' });
  return out(c, 'server');
}

async function welcomeCard(member) {
  const W = 1000, H = 340, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  panel(ctx, 16, 16, W - 32, H - 32, 30);
  circleImg(ctx, await avatar(member.user.displayAvatarURL({ extension: 'png', size: 256 })), W / 2 - 70, 46, 140);
  text(ctx, 'Bienvenue', W / 2, 236, F(600, 18), T.sub, 'center');
  text(ctx, member.displayName, W / 2, 276, F(700, 34), T.text, 'center', W - 120);
  text(ctx, `Membre n°${fmtNum(member.guild.memberCount)}  ·  ${member.guild.name}`, W / 2, 304, F(500, 15), T.faint, 'center', W - 120);
  return out(c, 'welcome');
}

async function profileCard({ user, displayName, bio, badges, level, money, rep, married }) {
  const W = 900, H = 340, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  circleImg(ctx, await avatar(user.displayAvatarURL({ extension: 'png', size: 256 })), 36, 36, 110);
  text(ctx, displayName, 170, 86, F(700, 32), T.text, 'left', 480);
  text(ctx, bio || 'Pas de bio.', 170, 118, F(500, 16), T.sub, 'left', 680);
  brand(ctx, W, 56);
  if (badges?.length) text(ctx, badges.join('   '), 170, 148, F(600, 14), T.text, 'left', 680);
  const tw = (W - 72 - 36) / 4;
  [['Niveau', level], ['Patrimoine', money], ['Réputation', rep], ['Partenaire', married || '—']].forEach(([l, v], i) => tile(ctx, 36 + i * (tw + 12), 190, tw, 112, l, String(v)));
  return out(c, 'profile');
}

async function slotsCard({ reels, result, bet, won, currency }) {
  const W = 700, H = 300, c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  panel(ctx, 16, 16, W - 32, H - 32, 28);
  const sw = 150;
  reels.forEach((s, i) => {
    const x = W / 2 - (sw * 3 + 24) / 2 + i * (sw + 12);
    panel(ctx, x, 46, sw, 140, 20, T.panel2);
    text(ctx, s, x + sw / 2, 138, F(800, 64), T.text, 'center');
  });
  text(ctx, result, W / 2, 232, F(700, 24), T.text, 'center');
  text(ctx, won > 0 ? `+${fmtNum(won)} ${currency}` : `-${fmtNum(bet)} ${currency}`, W / 2, 262, F(600, 16), T.sub, 'center');
  return out(c, 'slots');
}

module.exports = { avatar, rankCard, statsCard, leaderboardCard, balanceCard, serverCard, welcomeCard, profileCard, slotsCard };
