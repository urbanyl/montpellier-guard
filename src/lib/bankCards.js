// In-game bank app screens. Each bank has its own look, but every screen is branded "MTP BANK"
// and shows in-game money only, with no real account numbers.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { avatar } = require('./cards'); // registers Inter
const { fmtNum } = require('./util');

const W = 450, H = 820;
const F = (w, s) => `${w} ${s}px Inter`;

const BANKS = {
  revolut: { name: 'Revolut', color: '#6c4bff' },
  cashapp: { name: 'Cash App', color: '#00d632' },
  creditagricole: { name: 'Crédit Agricole', color: '#00855f' },
  caissedepargne: { name: "Caisse d'Épargne", color: '#e2001a' },
  hellobank: { name: 'Hello bank!', color: '#00b1eb' },
};

// ---------- helpers ----------
function rr(c, x, y, w, h, r, fill, stroke, lw = 1) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function circle(c, x, y, r, fill, stroke, lw = 1) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function text(c, s, x, y, font, color, align = 'left', max) {
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
  if (max) { while (c.measureText(s).width > max && s.length > 1) s = s.slice(0, -2) + '…'; }
  c.fillText(s, x, y);
}
const euros = n => {
  const v = Math.abs(n), i = Math.floor(v), d = Math.round((v - i) * 100);
  const big = i >= 1e6, dec = String(d).padStart(2, '0');
  return { int: fmtNum(i), dec, d: big ? '' : `,${dec}`, sign: n < 0 ? '-' : '' };
};
const signed = (a, cur) => { const e = euros(a); return `${a >= 0 ? "+" : "-"}${e.int}${e.d} ${cur}`; };
const when = t => {
  const d = new Date(t), now = new Date();
  const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `Aujourd'hui, ${hh}`;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Hier, ${hh}`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
};
const LOG = {
  dep: { label: 'Dépôt de cash', icon: 'plus', color: '#2f80ed' },
  wd: { label: 'Retrait', icon: 'minus', color: '#f2994a' },
  open: { label: "Bonus d'ouverture", icon: 'star', color: '#9b51e0' },
  move: { label: 'Transfert de banque', icon: 'swap', color: '#27ae60' },
  fee: { label: 'Frais de changement', icon: 'minus', color: '#eb5757' },
};
function glyph(c, kind, x, y, s, color) {
  c.strokeStyle = color; c.fillStyle = color; c.lineWidth = Math.max(2, s / 7); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  if (kind === 'plus') { c.moveTo(x - s / 2, y); c.lineTo(x + s / 2, y); c.moveTo(x, y - s / 2); c.lineTo(x, y + s / 2); c.stroke(); }
  else if (kind === 'minus') { c.moveTo(x - s / 2, y); c.lineTo(x + s / 2, y); c.stroke(); }
  else if (kind === 'swap') { c.moveTo(x - s / 2, y - s / 4); c.lineTo(x + s / 2, y - s / 4); c.lineTo(x + s / 4, y - s / 2); c.moveTo(x + s / 2, y + s / 4); c.lineTo(x - s / 2, y + s / 4); c.lineTo(x - s / 4, y + s / 2); c.stroke(); }
  else if (kind === 'bank') { c.moveTo(x - s / 2, y - s / 6); c.lineTo(x, y - s / 2); c.lineTo(x + s / 2, y - s / 6); c.closePath(); c.fill(); for (let i = -1; i <= 1; i++) c.fillRect(x + i * s / 3 - s / 14, y - s / 8, s / 7, s / 2.4); c.fillRect(x - s / 2, y + s / 2.9, s, s / 7); }
  else if (kind === 'dots') { for (let i = -1; i <= 1; i++) { c.beginPath(); c.arc(x + i * s / 3, y, s / 9, 0, Math.PI * 2); c.fill(); } }
  else if (kind === 'card') { c.beginPath(); c.roundRect(x - s / 2, y - s / 3, s, s / 1.5, 3); c.stroke(); c.fillRect(x - s / 2, y - s / 8, s, s / 7); }
  else if (kind === 'doc') { c.beginPath(); c.roundRect(x - s / 2.6, y - s / 2, s / 1.3, s, 3); c.stroke(); c.beginPath(); for (let i = 0; i < 3; i++) { c.moveTo(x - s / 5, y - s / 5 + i * s / 5); c.lineTo(x + s / 5, y - s / 5 + i * s / 5); } c.stroke(); }
  else if (kind === 'pie') { c.beginPath(); c.arc(x, y, s / 2, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s / 2); c.moveTo(x, y); c.lineTo(x + s / 2.2, y + s / 4); c.stroke(); }
  else if (kind === 'chart') { for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(x - s / 2 + i * s / 2.6, y + s / 2 - (i + 1) * s / 3, s / 4, (i + 1) * s / 3, 2); c.fill(); } }
  else if (kind === 'search') { c.beginPath(); c.arc(x - s / 8, y - s / 8, s / 3, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(x + s / 6, y + s / 6); c.lineTo(x + s / 2, y + s / 2); c.stroke(); }
  else if (kind === 'bell') { c.beginPath(); c.arc(x, y - s / 10, s / 3, Math.PI, 0); c.lineTo(x + s / 2.6, y + s / 3); c.lineTo(x - s / 2.6, y + s / 3); c.closePath(); c.stroke(); c.beginPath(); c.arc(x, y + s / 2.2, s / 9, 0, Math.PI * 2); c.fill(); }
  else if (kind === 'star') { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5, b = a + Math.PI / 5; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * s / 2, y + Math.sin(a) * s / 2); c.lineTo(x + Math.cos(b) * s / 4.5, y + Math.sin(b) * s / 4.5); } c.closePath(); c.fill(); }
}
async function face(c, user, x, y, r, ring) {
  const img = await avatar(user.displayAvatarURL?.({ extension: 'png', size: 128 }));
  c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip();
  if (img) c.drawImage(img, x - r, y - r, r * 2, r * 2); else { c.fillStyle = '#c7c7cc'; c.fillRect(x - r, y - r, r * 2, r * 2); }
  c.restore();
  if (ring) circle(c, x, y, r, null, ring, 2);
}
function mtpLogo(c, x, y, size, color, align = 'center') {
  text(c, 'MTP BANK', x, y, F(900, size), color, align);
}
function status(c, color) {
  const d = new Date(), t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  text(c, t, 44, 34, F(700, 15), color);
  c.fillStyle = color; for (let i = 0; i < 4; i++) c.fillRect(352 + i * 6, 30 - i * 3, 4, 4 + i * 3);
  rr(c, 384, 20, 30, 15, 5, null, color, 1.5); rr(c, 387, 23, 18, 9, 3, color);
}
function txRow(c, e, x, y, w, cur, dark) {
  const L = LOG[e.k] || LOG.dep;
  circle(c, x + 22, y, 22, L.color); glyph(c, L.icon, x + 22, y, 16, '#fff');
  text(c, L.label, x + 56, y - 3, F(600, 15), dark ? '#fff' : '#111', 'left', w - 190);
  text(c, when(e.t), x + 56, y + 17, F(400, 12), dark ? 'rgba(255,255,255,0.55)' : '#8e8e93');
  text(c, signed(e.a, cur), x + w, y + 4, F(600, 15), e.a >= 0 ? (dark ? '#fff' : '#1a7f37') : (dark ? '#fff' : '#111'), 'right');
}

// ---------- Revolut-style ----------
async function revolut(c, o) {
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#3a2a7a'); g.addColorStop(0.45, '#2a1f63'); g.addColorStop(1, '#14102e');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = 0.12; c.strokeStyle = '#fff';
  for (let i = 0; i < 4; i++) { c.lineWidth = 30 - i * 6; c.beginPath(); c.moveTo(150 + i * 40, -20); c.lineTo(W + 40, 220 + i * 40); c.stroke(); }
  c.restore();
  status(c, '#fff');
  await face(c, o.user, 44, 88, 22);
  circle(c, 62, 70, 4, '#ff4d4f');
  rr(c, 78, 68, 230, 42, 21, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.18)');
  glyph(c, 'search', 101, 89, 16, '#fff'); text(c, 'Rechercher', 120, 95, F(500, 15), 'rgba(255,255,255,0.85)');
  circle(c, 342, 89, 21, 'rgba(255,255,255,0.12)'); glyph(c, 'chart', 342, 89, 16, '#fff');
  circle(c, 396, 89, 21, 'rgba(255,255,255,0.12)'); glyph(c, 'card', 396, 89, 18, '#fff');
  text(c, 'Personnel · EUR', W / 2, 205, F(500, 15), 'rgba(255,255,255,0.85)', 'center');
  const b = euros(o.balance);
  c.font = F(700, 56); const iw = c.measureText(b.sign + b.int).width; c.font = F(700, 24); const dw = c.measureText(`${b.d} €`).width;
  const sx = W / 2 - (iw + dw) / 2;
  text(c, b.sign + b.int, sx, 262, F(700, 56), '#fff'); text(c, `${b.d} €`, sx + iw, 262, F(700, 24), '#fff');
  const acc = `MTP BANK · Compte ${o.no} · Espèces ${euros(Math.max(0, o.wallet)).int} €`; c.font = F(500, 14); const aw = c.measureText(acc).width;
  glyph(c, 'bank', W / 2 - aw / 2 - 4, 286, 14, '#fff'); text(c, acc, W / 2 + 10, 291, F(500, 14), 'rgba(255,255,255,0.85)', 'center');
  rr(c, 115, 325, 220, 40, 20, 'rgba(255,255,255,0.22)'); text(c, 'Comptes et Portefeuilles', W / 2, 351, F(600, 14), '#fff', 'center');
  const acts = [['plus', "Ajouter de\nl'argent"], ['swap', 'Entre mes\ncomptes'], ['bank', 'Infos'], ['dots', 'Plus']];
  acts.forEach(([ic, l], i) => {
    const x = 70 + i * 103; circle(c, x, 415, 26, 'rgba(255,255,255,0.16)'); glyph(c, ic, x, 415, 18, '#fff');
    l.split('\n').forEach((s, j) => text(c, s, x, 462 + j * 17, F(500, 13), '#fff', 'center'));
  });
  rr(c, 18, 505, W - 36, 250, 22, 'rgba(255,255,255,0.07)');
  const log = o.log.slice(0, 3);
  if (!log.length) text(c, 'Aucune opération', W / 2, 600, F(500, 14), 'rgba(255,255,255,0.6)', 'center');
  log.forEach((e, i) => txRow(c, e, 38, 548 + i * 62, W - 76, o.cur, true));
  text(c, 'Tout afficher', W / 2, 735, F(600, 15), '#fff', 'center');
  rr(c, 18, 765, W - 36, 44, 22, 'rgba(255,255,255,0.1)', 'rgba(255,255,255,0.15)');
  rr(c, 22, 769, 100, 36, 18, 'rgba(255,255,255,0.14)');
  mtpLogo(c, 72, 791, 11, '#fff');
  ['Investir', 'Virements', 'Points'].forEach((s, i) => text(c, s, 172 + i * 95, 792, F(600, 11), 'rgba(255,255,255,0.6)', 'center'));
}

// ---------- Cash App-style ----------
async function cashapp(c, o) {
  c.fillStyle = '#00d632'; c.fillRect(0, 0, W, H);
  status(c, '#fff');
  await face(c, o.user, 44, 84, 20, '#fff');
  mtpLogo(c, W / 2, 92, 16, '#fff');
  circle(c, 404, 84, 20, 'rgba(255,255,255,0.2)'); glyph(c, 'search', 404, 84, 15, '#fff');
  text(c, 'Solde cash', W / 2, 190, F(600, 16), 'rgba(255,255,255,0.85)', 'center');
  const b = euros(o.balance);
  text(c, `${b.sign}${b.int} €`, W / 2, 265, F(800, 64), '#fff', 'center', W - 40);
  text(c, `Compte ${o.no} · Espèces ${euros(Math.max(0, o.wallet)).int} €`, W / 2, 298, F(500, 14), 'rgba(255,255,255,0.8)', 'center');
  rr(c, 40, 330, 175, 50, 25, '#fff'); text(c, 'Ajouter', 127, 362, F(700, 17), '#00b52b', 'center');
  rr(c, 235, 330, 175, 50, 25, 'rgba(255,255,255,0.22)'); text(c, 'Retirer', 322, 362, F(700, 17), '#fff', 'center');
  rr(c, 0, 420, W, H - 420, 28, '#fff');
  text(c, 'Activité', 30, 470, F(800, 22), '#111');
  const log = o.log.slice(0, 4);
  if (!log.length) text(c, 'Aucune opération', W / 2, 560, F(500, 14), '#8e8e93', 'center');
  log.forEach((e, i) => txRow(c, e, 30, 520 + i * 64, W - 60, o.cur, false));
  c.fillStyle = '#e5e5ea'; c.fillRect(0, 768, W, 1);
  ['bank', 'card', 'swap', 'search'].forEach((ic, i) => glyph(c, ic, 70 + i * 103, 792, 18, i === 0 ? '#00d632' : '#8e8e93'));

}

// ---------- Crédit Agricole-style ----------
async function creditagricole(c, o) {
  c.fillStyle = '#f4f5f7'; c.fillRect(0, 0, W, H);
  status(c, '#111');
  text(c, 'Bonjour', 28, 98, F(800, 30), '#1d2939');
  circle(c, 410, 88, 20, '#e9ecef'); glyph(c, 'dots', 410, 88, 14, '#00855f');
  rr(c, 22, 125, W - 44, 285, 18, '#fff');
  c.save(); c.beginPath(); c.roundRect(32, 135, W - 64, 165, 14); c.clip();
  const banner = o.banner ? await avatar(o.banner) : null;
  if (banner) { // the member's Discord profile banner, cropped to fill
    const bw = W - 64, bh = 165, s = Math.max(bw / banner.width, bh / banner.height);
    c.drawImage(banner, 32 + (bw - banner.width * s) / 2, 135 + (bh - banner.height * s) / 2, banner.width * s, banner.height * s);
  } else {
  const sky = c.createLinearGradient(0, 135, 0, 300); sky.addColorStop(0, '#6fb1e6'); sky.addColorStop(1, '#cfe7f7');
  c.fillStyle = sky; c.fillRect(32, 135, W - 64, 165);
  c.fillStyle = 'rgba(255,255,255,0.9)'; [[300, 170, 26], [330, 165, 20], [270, 175, 18]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
  c.fillStyle = '#8fae3e'; c.beginPath(); c.moveTo(32, 250); c.quadraticCurveTo(160, 200, 300, 235); c.quadraticCurveTo(380, 255, 420, 230); c.lineTo(420, 300); c.lineTo(32, 300); c.fill();
  c.fillStyle = '#5f7f24'; c.beginPath(); c.moveTo(32, 280); c.quadraticCurveTo(200, 240, 420, 275); c.lineTo(420, 300); c.lineTo(32, 300); c.fill();
  }
  c.restore();
  circle(c, 98, 200, 44, '#fff'); text(c, 'MTP', 98, 198, F(900, 20), '#00855f', 'center'); text(c, 'BANK', 98, 218, F(800, 11), '#00855f', 'center');
  text(c, o.name, 40, 345, F(700, 20), '#1d2939', 'left', W - 90);
  text(c, `${o.no.slice(0, 3)} ••••• ${o.no.slice(-3)}`, 40, 371, F(500, 14), '#667085');
  text(c, 'Montpellier Hérault', 40, 395, F(500, 13), '#98a2b3');
  rr(c, 22, 425, W - 44, 80, 14, '#fff');
  text(c, 'Compte de dépôt', 40, 460, F(600, 17), '#1d2939');
  const b = euros(o.balance);
  text(c, `${b.sign}${b.int}${b.d} €`, W - 40, 460, F(800, 19), '#00855f', 'right');
  text(c, o.no, 40, 485, F(500, 13), '#667085');
  text(c, `Espèces : ${euros(Math.max(0, o.wallet)).int} €`, W - 40, 485, F(500, 12), '#667085', 'right');
  rr(c, 22, 518, W - 44, 115, 14, '#fff');
  [['card', 'Cartes'], ['doc', 'RIB'], ['swap', 'Virement'], ['pie', 'Budget']].forEach(([ic, l], i) => {
    const x = 70 + i * 103; rr(c, x - 27, 535, 54, 54, 10, '#eef6f2'); glyph(c, ic, x, 562, 20, '#00855f');
    text(c, l, x, 612, F(500, 13), '#1d2939', 'center');
  });
  text(c, 'DERNIÈRES OPÉRATIONS', 28, 665, F(700, 12), '#667085');
  rr(c, 22, 678, W - 44, 122, 14, '#fff');
  const log = o.log.slice(0, 2);
  if (!log.length) text(c, 'Aucune opération', W / 2, 745, F(500, 14), '#98a2b3', 'center');
  log.forEach((e, i) => txRow(c, e, 36, 712 + i * 56, W - 72, o.cur, false));

}

// ---------- Caisse d'Épargne-style ----------
async function caissedepargne(c, o) {
  c.fillStyle = '#f6f6f6'; c.fillRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, W, 330); g.addColorStop(0, '#ff5a3c'); g.addColorStop(1, '#d6001c');
  c.fillStyle = g; c.fillRect(0, 0, W, 330);
  c.save(); c.globalAlpha = 0.18; c.fillStyle = '#fff';
  c.beginPath(); c.arc(-20, 250, 90, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(W + 10, 160, 70, 0, Math.PI * 2); c.fill();
  c.restore();
  status(c, '#fff');
  text(c, `Bonne semaine ${o.first}`, 24, 92, F(700, 17), '#fff', 'left', 300);
  circle(c, 365, 86, 19, '#fff'); glyph(c, 'chart', 365, 86, 14, '#d6001c');
  circle(c, 412, 86, 19, '#fff'); glyph(c, 'bell', 412, 86, 15, '#d6001c');
  const b = euros(o.balance);
  text(c, `${o.balance >= 0 ? '+' : '-'}${b.int}${b.d} €`, W / 2, 205, F(800, 44), '#fff', 'center', W - 40);
  text(c, 'Compte individuel', W / 2, 235, F(700, 14), '#fff', 'center');
  text(c, `N° ·${o.no.slice(0, 1)}••••••${o.no.slice(-1)}`, W / 2, 255, F(500, 13), 'rgba(255,255,255,0.9)', 'center');
  mtpLogo(c, W / 2, 300, 14, 'rgba(255,255,255,0.95)');
  rr(c, 18, 320, W - 36, 345, 18, '#fff');
  const log = o.log.slice(0, 4);
  let y = 352, last = '';
  if (!log.length) text(c, 'Aucune opération', W / 2, 470, F(500, 14), '#8e8e93', 'center');
  for (const e of log) {
    const m = new Date(e.t).toLocaleDateString('fr-FR', { month: 'long' }); const head = m[0].toUpperCase() + m.slice(1) !== last;
    if (y + (head ? 40 : 0) > 560) break;
    const m2 = new Date(e.t).toLocaleDateString('fr-FR', { month: 'long' }); const mm = m[0].toUpperCase() + m.slice(1);
    if (mm !== last) { text(c, mm, 36, y, F(600, 13), '#555'); c.fillStyle = '#e6e6e6'; c.fillRect(36, y + 8, W - 72, 1); y += 40; last = mm; }
    const L = LOG[e.k] || LOG.dep;
    circle(c, 58, y, 19, L.color); glyph(c, L.icon, 58, y, 14, '#fff');
    text(c, L.label.toUpperCase(), 88, y - 3, F(600, 14), '#222', 'left', 200);
    text(c, new Date(e.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), 88, y + 15, F(400, 12), '#777');
    const pos = e.a >= 0;
    if (pos) { c.font = F(600, 14); const w = c.measureText(signed(e.a, o.cur)).width; rr(c, W - 58 - w - 8, y - 15, w + 16, 22, 4, '#e7f6ea'); }
    text(c, signed(e.a, o.cur), W - 58, y + 1, F(600, 14), pos ? '#1a7f37' : '#222', 'right');
    text(c, '›', W - 40, y + 2, F(500, 16), '#999', 'right');
    y += 58;
  }
  rr(c, 40, 605, W - 80, 42, 21, '#d6001c'); text(c, 'Voir tout', W / 2, 632, F(600, 15), '#fff', 'center');
  rr(c, 18, 680, W - 36, 120, 18, '#fff');
  text(c, 'Épargne disponible', 36, 715, F(700, 16), '#222');
  text(c, 'Livret A', 36, 748, F(600, 15), '#222');
  text(c, `·${o.no.slice(1, 2)}••••••${o.no.slice(-2, -1)}`, 36, 768, F(400, 12), '#777');
  text(c, `+${euros(Math.max(0, o.wallet)).int} €`, W - 36, 748, F(600, 15), '#1a7f37', 'right');
  text(c, 'Cash en poche', W - 36, 768, F(400, 12), '#777', 'right');

}

// ---------- Hello bank!-style ----------
async function hellobank(c, o) {
  c.fillStyle = '#f2f7fb'; c.fillRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, W, 300); g.addColorStop(0, '#00c3f0'); g.addColorStop(1, '#0077c8');
  c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, 270); c.quadraticCurveTo(W / 2, 320, 0, 270); c.fill();
  status(c, '#fff');
  text(c, `Hello ${o.first} !`, 26, 98, F(800, 26), '#fff', 'left', 300);
  await face(c, o.user, 410, 88, 20, '#fff');
  text(c, 'Mes comptes', 26, 150, F(600, 15), 'rgba(255,255,255,0.9)');
  rr(c, 22, 168, W - 44, 130, 20, '#fff');
  mtpLogo(c, 42, 200, 13, '#0077c8', 'left');
  text(c, 'Compte courant', 42, 228, F(600, 15), '#0b2540');
  text(c, `•••• ${o.no.slice(-4)}`, 42, 250, F(500, 13), '#6b8299');
  const b = euros(o.balance);
  text(c, `${b.sign}${b.int}${b.d} €`, W - 42, 245, F(800, 26), '#0b2540', 'right');
  text(c, 'Solde disponible', W - 42, 270, F(500, 12), '#6b8299', 'right');
  text(c, `Espèces : ${fmtNum(Math.max(0, Math.floor(o.wallet)))} €`, 42, 278, F(600, 13), '#0077c8', 'left', 220);
  [['swap', 'Virer'], ['plus', 'Déposer'], ['card', 'Ma carte'], ['doc', 'RIB']].forEach(([ic, l], i) => {
    const x = 70 + i * 103; circle(c, x, 360, 28, '#fff'); circle(c, x, 360, 28, null, '#d6e6f2', 1.5); glyph(c, ic, x, 360, 20, '#0077c8');
    text(c, l, x, 410, F(600, 13), '#0b2540', 'center');
  });
  text(c, 'Dernières opérations', 26, 465, F(800, 18), '#0b2540');
  rr(c, 22, 482, W - 44, 250, 18, '#fff');
  const log = o.log.slice(0, 3);
  if (!log.length) text(c, 'Aucune opération', W / 2, 600, F(500, 14), '#6b8299', 'center');
  log.forEach((e, i) => { txRow(c, e, 40, 527 + i * 70, W - 80, o.cur, false); if (i < log.length - 1) { c.fillStyle = '#eef2f6'; c.fillRect(40, 562 + i * 70, W - 80, 1); } });
  rr(c, 22, 748, W - 44, 52, 26, '#0b2540');
  ['bank', 'chart', 'swap', 'dots'].forEach((ic, i) => glyph(c, ic, 80 + i * 97, 774, 18, i === 0 ? '#00c3f0' : '#fff'));

}

const DRAW = { revolut, cashapp, creditagricole, caissedepargne, hellobank };

/** o: { bank, user, name, balance, wallet, log, no, currency } */
async function bankCard(o) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  const name = o.name || o.user.displayName || o.user.username || 'Client';
  await DRAW[o.bank](ctx, { ...o, name, first: name.split(/\s+/)[0], cur: o.currency || '€', log: o.log || [], no: o.no || '00000000000' });
  return new AttachmentBuilder(await c.encode('png'), { name: `bank-${o.bank}.png` });
}

module.exports = { BANKS, bankCard };
