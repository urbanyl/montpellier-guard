// Mobile-wallet style cards for +balance and +cashapp. Drawn at 2x for crisp text.
// Layout is inspired by banking apps, branded MONTPELLIER so it never passes as a real app screenshot.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { avatar } = require('./cards'); // registers the Inter font + shared avatar cache
const { fmtNum, compact } = require('./util');

const F = (w, s) => `${w} ${s}px Inter`;
const W = 450;
const C = { ink: '#0a0a0a', sub: '#6e6e73', faint: '#aeaeb2', bg: '#f2f2f7', white: '#ffffff', line: '#e5e5ea', green: '#00d632' };
const ICON = { bank: '#00d632', arrow: '#8b2cf5', chat: '#00c3ff', mic: '#7cc0ff', trophy: '#00d632', star: '#8b2cf5' };

function canvas(h) {
  const c = createCanvas(W, h);
  return { c, ctx: c.getContext('2d') };
}
const png = async (c, name) => new AttachmentBuilder(await c.encode('png'), { name });

// Grain and the header/card backgrounds never change: draw them once, then blit.
function noise(w, h, n, alpha) {
  const c = createCanvas(w, h), x = c.getContext('2d');
  for (let i = 0; i < n; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * alpha})`; x.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
  return c;
}
const HEADER = (() => {
  const c = createCanvas(W, 300), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, 300);
  g.addColorStop(0, '#1e7d34'); g.addColorStop(0.5, '#105c38'); g.addColorStop(1, '#0b3a40');
  x.fillStyle = g; x.fillRect(0, 0, W, 300);
  x.drawImage(noise(W, 300, 1400, 0.22), 0, 0);
  return c;
})();
const STRIP = (() => {
  const c = createCanvas(410, 110), x = c.getContext('2d');
  x.beginPath(); x.roundRect(0, 0, 410, 110, 18); x.clip();
  const g = x.createLinearGradient(0, 0, 410, 110);
  g.addColorStop(0, '#1b8fb5'); g.addColorStop(0.5, '#25a85a'); g.addColorStop(1, '#7fd43a');
  x.fillStyle = g; x.fillRect(0, 0, 410, 110);
  x.drawImage(noise(410, 110, 500, 0.6), 0, 0);
  for (let i = 0; i < 5; i++) { x.beginPath(); x.roundRect(10 + i * 5, 10 + i * 5, 390 - i * 10, 200, 14); x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1; x.stroke(); }
  return c;
})();
function rr(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function text(ctx, s, x, y, font, color, align = 'left', maxW) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  s = String(s);
  if (maxW) while (ctx.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -2) + '…';
  ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
}
/** Largest font size (down to min) that fits the width. */
function fit(ctx, s, weight, size, min, maxW) {
  while (size > min) { ctx.font = F(weight, size); if (ctx.measureText(s).width <= maxW) break; size -= 2; }
  return size;
}
function circleAvatar(ctx, img, x, y, d) {
  ctx.save(); ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); ctx.clip();
  if (img) ctx.drawImage(img, x, y, d, d); else { ctx.fillStyle = '#3a3a3c'; ctx.fillRect(x, y, d, d); }
  ctx.restore();
}
function grain(ctx, x, y, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * alpha})`;
    ctx.fillRect(x + Math.random() * w, y + Math.random() * h, 1, 1);
  }
}
function shadow(ctx, on) {
  ctx.shadowColor = on ? 'rgba(0,0,0,0.10)' : 'transparent';
  ctx.shadowBlur = on ? 18 : 0; ctx.shadowOffsetY = on ? 4 : 0;
}
function chevron(ctx, x, y, color = C.faint, size = 6) {
  ctx.beginPath(); ctx.moveTo(x, y - size); ctx.lineTo(x + size * 0.7, y); ctx.lineTo(x, y + size);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}

// Simple monochrome glyphs drawn with paths, centered on (cx, cy).
function glyph(ctx, type, cx, cy, color, r = 10) {
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (type === 'bank') {
    ctx.moveTo(cx - r, cy - r * 0.35); ctx.lineTo(cx, cy - r); ctx.lineTo(cx + r, cy - r * 0.35); ctx.closePath(); ctx.fill();
    for (const dx of [-0.65, 0, 0.65]) { ctx.fillRect(cx + dx * r - 1.5, cy - r * 0.2, 3, r * 0.95); }
    ctx.fillRect(cx - r, cy + r * 0.8, r * 2, 2.5);
  } else if (type === 'arrow') {
    ctx.moveTo(cx - r * 0.7, cy + r * 0.7); ctx.lineTo(cx + r * 0.7, cy - r * 0.7); ctx.moveTo(cx - r * 0.1, cy - r * 0.7); ctx.lineTo(cx + r * 0.7, cy - r * 0.7); ctx.lineTo(cx + r * 0.7, cy + r * 0.1); ctx.stroke();
  } else if (type === 'chat') {
    ctx.roundRect(cx - r, cy - r * 0.8, r * 2, r * 1.4, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.4, cy + r * 0.6); ctx.lineTo(cx - r * 0.7, cy + r); ctx.lineTo(cx, cy + r * 0.6); ctx.stroke();
  } else if (type === 'mic') {
    ctx.roundRect(cx - r * 0.35, cy - r, r * 0.7, r * 1.25, r * 0.35); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.7, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.7); ctx.lineTo(cx, cy + r); ctx.stroke();
  } else if (type === 'trophy') {
    ctx.moveTo(cx - r * 0.6, cy - r * 0.8); ctx.lineTo(cx + r * 0.6, cy - r * 0.8); ctx.lineTo(cx + r * 0.5, cy); ctx.quadraticCurveTo(cx, cy + r * 0.45, cx - r * 0.5, cy); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 1.5, cy + r * 0.2, 3, r * 0.5); ctx.fillRect(cx - r * 0.5, cy + r * 0.7, r, 2.5);
  } else if (type === 'star') {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill();
  } else if (type === 'dollar') {
    ctx.font = F(800, r * 2.2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('€', cx, cy + 1);
  } else if (type === 'clock') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.55); ctx.lineTo(cx, cy); ctx.lineTo(cx + r * 0.45, cy + r * 0.2); ctx.stroke();
  } else if (type === 'card') {
    ctx.roundRect(cx - r, cy - r * 0.7, r * 2, r * 1.4, 4); ctx.stroke(); ctx.fillRect(cx - r * 0.6, cy - r * 0.25, r * 0.5, r * 0.3);
  } else if (type === 'search') {
    ctx.arc(cx - r * 0.15, cy - r * 0.15, r * 0.65, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + r * 0.35, cy + r * 0.35); ctx.lineTo(cx + r * 0.85, cy + r * 0.85); ctx.stroke();
  }
  ctx.restore();
}

/** +balance: dark header with a card strip, light sheet with the big balance. */
async function walletCard({ user, wallet, bank, rank, away, currency }) {
  const tag = user.id.slice(-4), tag2 = user.id.slice(-8, -4);
  const H = 790;
  const { c, ctx } = canvas(H);
  const net = wallet + bank;

  // header + card strip (pre-rendered)
  const av = avatar(user.displayAvatarURL({ extension: 'png', size: 128 }));
  ctx.drawImage(HEADER, 0, 0);
  text(ctx, 'MONTPELLIER', 22, 40, F(700, 11), 'rgba(255,255,255,0.55)');
  text(ctx, 'Portefeuille', 20, 108, F(700, 30), '#ffffff');
  glyph(ctx, 'search', 340, 96, '#ffffff', 11);
  circleAvatar(ctx, await av, 378, 70, 52);
  ctx.drawImage(STRIP, 20, 150);
  rr(ctx, 36, 166, 118, 34, 17, 'rgba(0,0,0,0.22)');
  rr(ctx, 48, 176, 16, 12, 2, '#ffffff');
  text(ctx, `•• ${tag}`, 72, 189, F(500, 15), '#ffffff');

  // sheet
  ctx.fillStyle = C.bg; ctx.beginPath(); ctx.roundRect(0, 220, W, H - 220, [28, 28, 0, 0]); ctx.fill();

  const lw = text(ctx, `Solde cash  •• ${tag2}`, 26, 270, F(600, 15), C.ink);
  chevron(ctx, 26 + lw + 12, 265, C.ink, 5);
  const amt = `${fmtNum(wallet)} ${currency}`;
  text(ctx, amt, 22, 338, F(800, fit(ctx, amt, 800, 58, 26, W - 44)), C.ink);
  text(ctx, `Patrimoine : ${fmtNum(net)} ${currency}`, 26, 366, F(500, 14), C.sub);

  // pills
  for (const [i, label] of ['Déposer', 'Retirer'].entries()) {
    const x = 18 + i * 211;
    rr(ctx, x, 398, 203, 56, 28, C.white);
    text(ctx, label, x + 101, 433, F(600, 17), C.ink, 'center');
  }

  // status card
  rr(ctx, 18, 470, 414, 96, 26, C.white);
  ctx.lineWidth = 2.5; ctx.strokeStyle = C.green; ctx.beginPath(); ctx.roundRect(42, 496, 11, 18, 3); ctx.stroke();
  text(ctx, rank ? `Rang #${rank}` : 'Non classé', 64, 511, F(600, 16), C.ink);
  text(ctx, rank === 1 ? 'N°1 du serveur' : `encore ${compact(away)} ${currency}`, 408, 511, F(600, 15), C.ink, 'right');
  rr(ctx, 44, 540, 362, 5, 2.5, C.line);
  const pct = rank === 1 ? 1 : Math.max(0.03, Math.min(0.97, net / Math.max(1, net + away)));
  rr(ctx, 44, 540, 362 * pct, 5, 2.5, C.green);

  // bank card
  rr(ctx, 18, 582, 414, 132, 26, C.white);
  text(ctx, 'Banque', 44, 622, F(600, 17), C.ink);
  const bankStr = `${fmtNum(bank)} ${currency}`;
  text(ctx, bankStr, 42, 664, F(800, fit(ctx, bankStr, 800, 34, 18, 250)), C.ink);
  text(ctx, `${net ? Math.round((bank / net) * 100) : 0}% du patrimoine`, 44, 690, F(500, 14), C.sub);
  const share = net ? bank / net : 0;
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(368, 648, 36, 0, Math.PI * 2); ctx.strokeStyle = C.line; ctx.stroke();
  if (share > 0) { ctx.beginPath(); ctx.arc(368, 648, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share); ctx.strokeStyle = C.green; ctx.stroke(); }
  glyph(ctx, 'bank', 368, 648, C.green, 11);

  // floating tab bar
  shadow(ctx, true); rr(ctx, 70, 726, 310, 50, 25, C.white); shadow(ctx, false);
  rr(ctx, 76, 731, 96, 40, 20, '#e8e8ed');
  text(ctx, `${compact(wallet)} ${currency}`, 124, 758, F(700, 17), C.ink, 'center', 88);
  glyph(ctx, 'dollar', 250, 751, C.faint, 10);
  glyph(ctx, 'clock', 330, 751, C.faint, 10);

  return png(c, 'balance.png');
}

// Home screen themes, one per bank. cashapp is the original look.
const HOME = {
  cashapp: { brand: 'MONTPELLIER', title: 'Argent', bg: C.bg, card: C.white, ink: C.ink, sub: C.sub, faint: C.faint, accent: C.green, btn: C.bg, line: C.line, icons: ICON },
  revolut: { brand: 'MTP BANK', title: 'Accueil', bg: ['#3a2a7a', '#14102e'], card: 'rgba(255,255,255,0.09)', ink: '#ffffff', sub: 'rgba(255,255,255,0.6)', faint: 'rgba(255,255,255,0.35)', accent: '#a48bff', btn: 'rgba(255,255,255,0.14)', line: 'rgba(255,255,255,0.12)',
    icons: { bank: '#6c4bff', arrow: '#2f80ed', chat: '#00b8d9', mic: '#9b51e0', trophy: '#f2994a', star: '#eb5757' } },
  creditagricole: { brand: 'MTP BANK', title: 'Bonjour', bg: '#f4f5f7', card: '#ffffff', ink: '#1d2939', sub: '#667085', faint: '#98a2b3', accent: '#00855f', btn: '#eef6f2', line: '#e4e7ec',
    icons: { bank: '#00855f', arrow: '#3a9d6e', chat: '#0f6e8c', mic: '#6aa84f', trophy: '#c79a2b', star: '#00855f' } },
  caissedepargne: { brand: 'MTP BANK', title: 'Mes comptes', bg: '#f6f6f6', head: ['#ff5a3c', '#d6001c'], card: '#ffffff', ink: '#222222', sub: '#777777', faint: '#bbbbbb', accent: '#d6001c', btn: '#fdecee', line: '#e6e6e6',
    icons: { bank: '#d6001c', arrow: '#f2994a', chat: '#2f80ed', mic: '#9b51e0', trophy: '#e2001a', star: '#ff5a3c' } },
  hellobank: { brand: 'MTP BANK', title: 'Hello !', bg: '#f2f7fb', head: ['#00c3f0', '#0077c8'], card: '#ffffff', ink: '#0b2540', sub: '#6b8299', faint: '#a9bccd', accent: '#0077c8', btn: '#e6f4fb', line: '#e3ecf3',
    icons: { bank: '#0077c8', arrow: '#00b1eb', chat: '#00a3a3', mic: '#5b6ee1', trophy: '#f2994a', star: '#00c3f0' } },
};

/** +cashapp (and +revolut, +hellobank...): home screen with a balance card and a 2-column tile grid. */
async function homeCard({ user, wallet, bank, currency, level, levelPct, messages, weekMessages, voiceHours, rank, total, rep, streak, theme = 'cashapp' }) {
  const T = HOME[theme] || HOME.cashapp;
  const tiles = [
    { title: 'Banque', icon: 'bank', value: `${compact(bank)} ${currency}`, sub: 'De côté' },
    { title: 'Niveau', icon: 'arrow', value: String(level), sub: `${levelPct} % vers le suivant` },
    { title: 'Messages', icon: 'chat', value: compact(messages), sub: `${compact(weekMessages)} cette semaine` },
    { title: 'Vocal', icon: 'mic', value: `${String(voiceHours).replace('.', ',')} h`, sub: 'Temps en vocal' },
    { title: 'Rang richesse', icon: 'trophy', value: rank ? `#${rank}` : '—', sub: `Sur ${compact(total)} membres` },
    { title: 'Réputation', icon: 'star', value: String(rep), sub: `Série daily : ${streak} j` },
  ];
  const top = 330, th = 178, gap = 14;
  const H = top + Math.ceil(tiles.length / 2) * (th + gap) + 96;
  const { c, ctx } = canvas(H);
  const av = avatar(user.displayAvatarURL({ extension: 'png', size: 128 }));
  if (Array.isArray(T.bg)) { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, T.bg[0]); g.addColorStop(1, T.bg[1]); ctx.fillStyle = g; } else ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, W, H);
  const onHead = !!T.head;
  if (onHead) { const g = ctx.createLinearGradient(0, 0, W, 220); g.addColorStop(0, T.head[0]); g.addColorStop(1, T.head[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 220); }
  const strong = theme === 'cashapp' || theme === 'revolut' ? T.ink : T.accent;

  text(ctx, T.brand, 24, 40, F(800, 11), onHead ? '#ffffff' : T.accent);
  text(ctx, T.title, 22, 92, F(700, 30), onHead ? '#ffffff' : T.ink);
  circleAvatar(ctx, await av, 384, 58, 46);

  // balance card
  rr(ctx, 18, 118, 414, 198, 24, T.card);
  text(ctx, 'Solde cash', 40, 160, F(600, 17), T.ink);
  text(ctx, 'Banque & stats', 392, 160, F(500, 14), T.sub, 'right');
  chevron(ctx, 404, 155, T.faint, 5);
  const amt = `${fmtNum(wallet)} ${currency}`;
  text(ctx, amt, 38, 220, F(800, fit(ctx, amt, 800, 44, 22, 370)), strong);
  for (const [i, label] of ['Déposer', 'Retirer'].entries()) {
    const x = 38 + i * 192;
    rr(ctx, x, 244, 182, 50, 25, T.btn);
    text(ctx, label, x + 91, 275, F(600, 17), strong, 'center');
  }

  // tiles
  tiles.forEach((t, i) => {
    const x = 18 + (i % 2) * (200 + gap), y = top + Math.floor(i / 2) * (th + gap);
    rr(ctx, x, y, 200, th, 22, T.card);
    text(ctx, t.title, x + 22, y + 38, F(600, 17), T.ink, 'left', 140);
    chevron(ctx, x + 176, y + 33, T.faint, 5);
    ctx.beginPath(); ctx.arc(x + 46, y + 84, 24, 0, Math.PI * 2); ctx.fillStyle = T.icons[t.icon] || T.accent; ctx.fill();
    glyph(ctx, t.icon, x + 46, y + 84, '#ffffff', 10);
    text(ctx, t.value, x + 22, y + 140, F(800, fit(ctx, t.value, 800, 22, 14, 160)), T.ink);
    text(ctx, t.sub, x + 22, y + 162, F(500, 13), T.sub, 'left', 160);
  });

  // tab bar
  const ty = H - 80;
  ctx.fillStyle = Array.isArray(T.bg) ? 'rgba(10,8,30,0.6)' : T.card; ctx.fillRect(0, ty, W, 80);
  ctx.fillStyle = T.line; ctx.fillRect(0, ty, W, 1);
  text(ctx, `${compact(wallet)} ${currency}`, 28, ty + 44, F(700, 19), T.ink, 'left', 80);
  [['card', 145], ['dollar', 225], ['search', 305], ['clock', 385]].forEach(([g, x]) => glyph(ctx, g, x, ty + 38, T.faint, 11));
  rr(ctx, 155, H - 12, 140, 5, 2.5, T.ink);

  return png(c, 'money.png');
}

module.exports = { walletCard, homeCard };
