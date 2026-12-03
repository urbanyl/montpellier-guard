// Result cards for the one-shot casino games. Soft pastel backgrounds, one palette per game.
// Interactive games (mines, blackjack, tower, highlow, crash) keep their button embeds.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');
const { avatar } = require('./cards'); // registers Inter + shared avatar cache
const { fmtNum } = require('./util');

const W = 450, H = 290;
const F = (w, s) => `${w} ${s}px Inter`;
const C = { ink: '#1d1d1f', sub: '#6e6e73', faint: '#a1a1a6', win: '#16b364', lose: '#f0466e', tie: '#8e8e93' };

// Flaticon icons (author 3153, standard style), downloaded into assets/casino.
const ICON_DIR = path.join(__dirname, '..', '..', 'assets', 'casino');
const SLOT_ICON = { '7': 'seven', '€': 'money', A: 'gem', K: 'crown', Q: 'bell', J: 'cherries' };
const DIE_ICON = { 1: 'die1', 2: 'die2', 3: 'die3', 4: 'die4', 5: 'die5', 6: 'die6' };
const ICONS = {};
const iconsReady = Promise.all(
  [...Object.values(SLOT_ICON), ...Object.values(DIE_ICON)].map(async name => {
    try { ICONS[name] = await loadImage(path.join(ICON_DIR, `${name}.png`)); } catch { ICONS[name] = null; }
  }),
);

const THEMES = {
  slots: ['#ffd8e4', '#ffe9cf', '#ffc2d6'],
  coinflip: ['#fff2bf', '#ffe1c2', '#ffe58f'],
  dice: ['#d3f6e8', '#d8eaff', '#b8efd9'],
  roulette: ['#ffdada', '#d8f6e4', '#ffc4c4'],
  wheel: ['#e6dcff', '#ffd9ef', '#d4c6ff'],
  scratch: ['#d5efff', '#e4dcff', '#bfe4ff'],
  limbo: ['#cff3f5', '#dfe6ff', '#b7ecf0'],
  rps: ['#efe0ff', '#dff4ff', '#e2ccff'],
  race: ['#e4f8cf', '#fff0cc', '#d2f3b0'],
  beer: ['#dcf5d3', '#fff3c9', '#bfeaa9'],
};

// Backgrounds never change: render each once and blit.
const bgCache = new Map();
function background(theme) {
  if (bgCache.has(theme)) return bgCache.get(theme);
  const [a, b, blob] = THEMES[theme];
  const c = createCanvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const [cx, cy, r] of [[60, 30, 150], [420, 250, 170], [380, 20, 90]]) {
    const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, blob + 'cc'); rg.addColorStop(1, blob + '00');
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.35})`; x.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
  bgCache.set(theme, c);
  return c;
}

function rr(ctx, x, y, w, h, r, fill, stroke, lw = 1) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function text(ctx, s, x, y, font, color, align = 'left', maxW) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  s = String(s);
  if (maxW) while (ctx.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -2) + '…';
  ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
}
function circle(ctx, x, y, r, fill, stroke, lw = 1) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function shadow(ctx, on) {
  ctx.shadowColor = on ? 'rgba(60,40,90,0.10)' : 'transparent';
  ctx.shadowBlur = on ? 18 : 0; ctx.shadowOffsetY = on ? 6 : 0;
}

/**
 * Shared frame: player chip, game title, outcome pill, white stage, money footer.
 * draw(ctx, stage) paints inside stage = { x, y, w, h }.
 */
async function frame({ theme, title, user, outcome, label, delta, bet, balance, currency, sub }, draw) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.drawImage(background(theme), 0, 0);
  const cur = n => `${fmtNum(Math.floor(Math.abs(n)))} ${currency}`;

  // player chip
  const img = await avatar(user.displayAvatarURL({ extension: 'png', size: 64 }));
  rr(ctx, 16, 14, 150, 32, 16, 'rgba(255,255,255,0.7)');
  ctx.save(); ctx.beginPath(); ctx.arc(32, 30, 12, 0, Math.PI * 2); ctx.clip();
  if (img) ctx.drawImage(img, 20, 18, 24, 24); else { ctx.fillStyle = '#d1d1d6'; ctx.fillRect(20, 18, 24, 24); }
  ctx.restore();
  text(ctx, user.displayName || user.username, 52, 35, F(600, 12), C.ink, 'left', 106);

  // outcome pill
  const col = C[outcome];
  ctx.font = F(700, 11);
  const pw = ctx.measureText(label.toUpperCase()).width + 26;
  rr(ctx, W - 16 - pw, 18, pw, 24, 12, col);
  text(ctx, label.toUpperCase(), W - 16 - pw / 2, 34, F(700, 11), '#fff', 'center');

  text(ctx, title, 18, 76, F(800, 20), C.ink);
  if (sub) text(ctx, sub, W - 18, 76, F(500, 12), C.sub, 'right', 230);

  // stage
  const stage = { x: 16, y: 90, w: W - 32, h: 128 };
  shadow(ctx, true); rr(ctx, stage.x, stage.y, stage.w, stage.h, 20, 'rgba(255,255,255,0.88)'); shadow(ctx, false);
  ctx.save(); draw(ctx, stage); ctx.restore();

  // footer
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
  text(ctx, `${sign}${cur(delta)}`, 20, 262, F(800, 28), delta > 0 ? C.win : delta < 0 ? C.lose : C.ink);
  text(ctx, delta > 0 ? 'gagné' : delta < 0 ? 'perdu' : 'rendu', 20, 280, F(500, 11), C.sub);
  text(ctx, `Mise ${cur(bet)}`, W - 20, 256, F(600, 13), C.ink, 'right');
  text(ctx, `Solde ${cur(balance)}`, W - 20, 276, F(500, 12), C.sub, 'right');

  return new AttachmentBuilder(await c.encode('png'), { name: `${theme}.png` });
}

// ---------- pieces ----------
const SYM = { '7': '#f0466e', '€': '#16b364', A: '#7c5cff', K: '#ff8a3d', Q: '#2fa8ff', J: '#e0a800', '9': '#8a94a6', '10': '#8a94a6', X: '#b0b6c2' };
const SYM_BG = { '7': '#ffe1e8', '€': '#d9f7e7', A: '#ebe5ff', K: '#ffeadb', Q: '#dcf0ff', J: '#fff4c7', '9': '#eef0f4', '10': '#eef0f4', X: '#f1f2f5' };

function symbolTile(ctx, s, x, y, w, h, hot, size) {
  rr(ctx, x, y, w, h, 16, SYM_BG[s] || '#f2f2f7', hot ? SYM[s] : null, 2.5);
  text(ctx, s, x + w / 2, y + h / 2 + size * 0.36, F(800, size), SYM[s] || C.ink, 'center');
}

function drawIcon(ctx, name, x, y, w, h) {
  const im = ICONS[name];
  if (!im) return false;
  const r = Math.min(w / im.width, h / im.height);
  const dw = im.width * r, dh = im.height * r;
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

function slotTile(ctx, s, x, y, w, h, hot) {
  const name = SLOT_ICON[s];
  if (!name || !ICONS[name]) return symbolTile(ctx, s, x, y, w, h, hot, 56);
  rr(ctx, x, y, w, h, 16, SYM_BG[s] || '#f2f2f7', hot ? SYM[s] : null, 2.5);
  drawIcon(ctx, name, x + 12, y + 10, w - 24, h - 20);
}

function die(ctx, x, y, s, n, tint = '#ffffff', pip = C.ink) {
  rr(ctx, x, y, s, s, s * 0.22, tint, 'rgba(0,0,0,0.08)', 1.5);
  if (drawIcon(ctx, DIE_ICON[n], x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88)) return;
  const p = s / 4, r = s * 0.085;
  const at = { tl: [x + p, y + p], tr: [x + s - p, y + p], ml: [x + p, y + s / 2], mr: [x + s - p, y + s / 2], bl: [x + p, y + s - p], br: [x + s - p, y + s - p], c: [x + s / 2, y + s / 2] };
  const map = { 1: ['c'], 2: ['tl', 'br'], 3: ['tl', 'c', 'br'], 4: ['tl', 'tr', 'bl', 'br'], 5: ['tl', 'tr', 'c', 'bl', 'br'], 6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br'] };
  for (const k of map[n]) circle(ctx, at[k][0], at[k][1], r, pip);
}

const ROUL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const roulColor = n => (n === 0 ? '#16b364' : REDS.includes(n) ? '#f0466e' : '#2c2c3a');

const COIN = { heads: 'face', tails: 'pile' };
const RPS = { rock: 'pierre', paper: 'feuille', scissors: 'ciseaux' };

const WHEEL_COL = m => (m === 0 ? '#c7c7cc' : m < 1 ? '#ffb4c6' : m === 1 ? '#b9c9ff' : m < 2 ? '#a8e6cf' : m < 5 ? '#ffd166' : '#c3a6ff');

function rpsGlyph(ctx, kind, cx, cy, color) {
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  if (kind === 'rock') {
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 10); ctx.quadraticCurveTo(cx - 24, cy - 12, cx - 6, cy - 18);
    ctx.quadraticCurveTo(cx + 18, cy - 22, cx + 22, cy - 2); ctx.quadraticCurveTo(cx + 24, cy + 16, cx + 4, cy + 18);
    ctx.quadraticCurveTo(cx - 16, cy + 20, cx - 20, cy + 10); ctx.fill();
  } else if (kind === 'paper') {
    rr(ctx, cx - 16, cy - 21, 32, 42, 5, color);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(cx - 9, cy - 11 + i * 8); ctx.lineTo(cx + 9, cy - 11 + i * 8); ctx.stroke(); }
  } else {
    ctx.beginPath(); ctx.moveTo(cx - 8, cy + 6); ctx.lineTo(cx + 18, cy - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 8, cy + 6); ctx.lineTo(cx - 18, cy - 20); ctx.stroke();
    ctx.lineWidth = 3.5;
    circle(ctx, cx - 11, cy + 13, 7, null, color, 3.5); circle(ctx, cx + 11, cy + 13, 7, null, color, 3.5);
  }
}

// ---------- beer bottle ----------
function bottlePath(ctx) {
  // bottle standing on (0,0), 104 tall, drawn upward
  ctx.beginPath();
  ctx.moveTo(-18, -4); ctx.quadraticCurveTo(-18, 0, -14, 0); ctx.lineTo(14, 0); ctx.quadraticCurveTo(18, 0, 18, -4);
  ctx.lineTo(18, -58); ctx.bezierCurveTo(18, -70, 7, -72, 7, -82); ctx.lineTo(7, -96);
  ctx.lineTo(-7, -96); ctx.lineTo(-7, -82); ctx.bezierCurveTo(-7, -72, -18, -70, -18, -58); ctx.closePath();
}
function bottle(ctx, x, y, state = 'cold', alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = alpha;
  const flat = state === 'flat';
  ctx.fillStyle = 'rgba(30,80,30,0.14)'; ctx.beginPath(); ctx.ellipse(0, 1, 24, 4, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(-18, 0, 18, 0);
  g.addColorStop(0, flat ? '#5f8a66' : '#0f6b2c'); g.addColorStop(0.35, flat ? '#7da583' : '#25a046'); g.addColorStop(1, flat ? '#4c7353' : '#0b4f20');
  bottlePath(ctx); ctx.fillStyle = g; ctx.fill();
  // highlight
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.roundRect(-12, -62, 4, 54, 2); ctx.fill();
  // label
  ctx.fillStyle = '#f7f4ea'; ctx.beginPath(); ctx.roundRect(-16, -48, 32, 26, 5); ctx.fill();
  ctx.fillStyle = '#1b7a35'; ctx.beginPath(); ctx.roundRect(-16, -48, 32, 5, [5, 5, 0, 0]); ctx.fill();
  ctx.font = F(800, 8); ctx.textAlign = 'center'; ctx.fillStyle = '#1b7a35'; ctx.fillText('LAGER', 0, -30);
  ctx.font = F(600, 4); ctx.fillStyle = '#6e6e73'; ctx.fillText('MONTPELLIER', 0, -25);
  // neck label + cap
  ctx.fillStyle = '#f7f4ea'; ctx.fillRect(-7, -86, 14, 6);
  const cap = state === 'golden' ? ['#ffe27a', '#e0a800'] : ['#e9ecef', '#adb5bd'];
  const cg = ctx.createLinearGradient(-9, 0, 9, 0); cg.addColorStop(0, cap[0]); cg.addColorStop(1, cap[1]);
  ctx.fillStyle = cg; ctx.beginPath(); ctx.roundRect(-9, -103, 18, 8, 2); ctx.fill();
  if (state === 'golden') {
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let a = 0; a < 8; a++) { const r = a * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(r) * 15, -99 + Math.sin(r) * 15); ctx.lineTo(Math.cos(r) * 22, -99 + Math.sin(r) * 22); ctx.stroke(); }
  }
  if (state === 'cold' || state === 'golden') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [dx, dy, r] of [[8, -60, 1.6], [12, -14, 1.3], [-4, -10, 1.8], [10, -66, 1.1], [-14, -16, 1.2], [5, -54, 1]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = 'rgba(160,220,255,0.9)'; ctx.lineWidth = 2;
    for (const [dx, dy] of [[-34, -70], [32, -40], [-30, -26]]) { ctx.beginPath(); ctx.moveTo(dx - 5, dy); ctx.lineTo(dx + 5, dy); ctx.moveTo(dx, dy - 5); ctx.lineTo(dx, dy + 5); ctx.moveTo(dx - 3.5, dy - 3.5); ctx.lineTo(dx + 3.5, dy + 3.5); ctx.moveTo(dx + 3.5, dy - 3.5); ctx.lineTo(dx - 3.5, dy + 3.5); ctx.stroke(); }
  }
  if (state === 'warm') {
    ctx.strokeStyle = 'rgba(255,140,60,0.7)'; ctx.lineWidth = 2;
    for (const dx of [-30, 30]) { ctx.beginPath(); for (let k = 0; k <= 30; k++) ctx.lineTo(dx + Math.sin(k / 4) * 3, -30 - k * 1.5); ctx.stroke(); }
  }
  if (flat) { ctx.font = F(700, 11); ctx.fillStyle = '#8e8e93'; ctx.fillText('zzz', 24, -96); }
  ctx.restore();
}
function dropped(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(240,200,80,0.45)'; ctx.beginPath(); ctx.ellipse(x + 8, y - 4, 62, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x + 52, y - 19); ctx.rotate(-Math.PI / 2 + 0.06);
  bottle(ctx, 0, 0, 'dropped');
  ctx.restore();
  ctx.fillStyle = '#1f8a3a';
  for (const [dx, dy, s] of [[-78, -8, 7], [-64, -30, 5], [-88, -20, 4], [-56, -4, 6], [-72, -40, 3]]) {
    ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx + s, y + dy - s * 1.4); ctx.lineTo(x + dx + s * 1.6, y + dy); ctx.closePath(); ctx.fill();
  }
}
function stolen(ctx, x, y) {
  ctx.save(); ctx.translate(x, y);
  bottlePath(ctx); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#a1a1a6'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  ctx.font = F(800, 30); ctx.textAlign = 'center'; ctx.fillStyle = '#c7c7cc'; ctx.fillText('?', 0, -36);
  ctx.restore();
}
function wrap(ctx, str, x, y, maxW, font, color, lh) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'left';
  let line = '', yy = y;
  for (const w of String(str).split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  if (line) ctx.fillText(line, x, yy);
}

// ---------- cards ----------
/** Casino leaderboard. rows: [{ user, name, value, sub }], tabs label, totals line. */
async function boardCard({ title, rows, totals, mine }) {
  const BW = 450, RH = 38, top = 84, BH = top + Math.max(1, rows.length) * RH + (mine ? 48 : 0) + 40;
  const c = createCanvas(BW, BH), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, BW, BH);
  g.addColorStop(0, '#ffe3ee'); g.addColorStop(0.5, '#efe6ff'); g.addColorStop(1, '#dff3ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, BW, BH);
  for (const [cx, cy, r, col] of [[60, 20, 140, '#ffc2d6'], [420, BH - 30, 170, '#bfe4ff']]) {
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col + 'aa'); rg.addColorStop(1, col + '00');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, BW, BH);
  }
  text(ctx, 'Classement du casino', 20, 38, F(800, 20), C.ink);
  ctx.font = F(700, 11); const pw = ctx.measureText(title.toUpperCase()).width + 24;
  rr(ctx, BW - 20 - pw, 22, pw, 24, 12, C.ink);
  text(ctx, title.toUpperCase(), BW - 20 - pw / 2, 38, F(700, 11), '#fff', 'center');
  text(ctx, totals, 20, 62, F(500, 11), C.sub, 'left', BW - 40);

  const MEDAL = ['#ffc94a', '#c7cdd6', '#e8a77a'];
  const imgs = await Promise.all(rows.map(r => avatar(r.user?.displayAvatarURL?.({ extension: 'png', size: 64 }))));
  shadow(ctx, true); rr(ctx, 14, top - 6, BW - 28, Math.max(1, rows.length) * RH + 10, 18, 'rgba(255,255,255,0.88)'); shadow(ctx, false);
  if (!rows.length) text(ctx, 'Personne n\'a encore joué.', BW / 2, top + 24, F(600, 13), C.sub, 'center');
  rows.forEach((r, i) => {
    const y = top + i * RH;
    if (i) { ctx.fillStyle = '#f0f0f5'; ctx.fillRect(30, y - 1, BW - 60, 1); }
    circle(ctx, 42, y + RH / 2, 12, MEDAL[i] || '#f2f2f7');
    text(ctx, i + 1, 42, y + RH / 2 + 4, F(800, 11), i < 3 ? '#fff' : C.sub, 'center');
    ctx.save(); ctx.beginPath(); ctx.arc(76, y + RH / 2, 13, 0, Math.PI * 2); ctx.clip();
    if (imgs[i]) ctx.drawImage(imgs[i], 63, y + RH / 2 - 13, 26, 26); else { ctx.fillStyle = '#d1d1d6'; ctx.fillRect(63, y + 6, 26, 26); }
    ctx.restore();
    text(ctx, r.name, 98, y + 17, F(700, 13), C.ink, 'left', 190);
    text(ctx, r.sub, 98, y + 31, F(500, 10), C.sub, 'left', 232);
    text(ctx, r.value, BW - 32, y + 24, F(800, 14), r.color || C.ink, 'right');
  });
  if (mine) {
    const y = top + Math.max(1, rows.length) * RH + 14;
    rr(ctx, 14, y, BW - 28, 36, 14, 'rgba(255,255,255,0.7)');
    text(ctx, mine.left, 30, y + 23, F(600, 12), C.ink, 'left', 260);
    text(ctx, mine.right, BW - 32, y + 23, F(800, 13), mine.color || C.ink, 'right');
  }
  return new AttachmentBuilder(await c.encode('png'), { name: 'casino-top.png' });
}

module.exports = {
  boardCard,
  heinekenCard(o) {
    return frame({ ...o, theme: 'beer', title: 'Heineken' }, (ctx, s) => {
      const bx = s.x + 92, by = s.y + s.h - 10;
      if (o.state === 'dropped') dropped(ctx, bx, by);
      else if (o.state === 'stolen') stolen(ctx, bx, by);
      else bottle(ctx, bx, by, o.state);
      wrap(ctx, o.line, s.x + 190, s.y + 52, s.w - 205, F(600, 15), C.ink, 21);
    });
  },

  async slotsCard(o) {
    await iconsReady;
    return frame({ ...o, theme: 'slots', title: 'Machine à sous' }, (ctx, s) => {
      const tw = 112, gap = 14, x0 = s.x + (s.w - (tw * 3 + gap * 2)) / 2;
      const hot = i => o.reels.filter(r => r === o.reels[i]).length > 1;
      o.reels.forEach((r, i) => slotTile(ctx, r, x0 + i * (tw + gap), s.y + 14, tw, s.h - 28, hot(i)));
    });
  },

  coinCard(o) {
    return frame({ ...o, theme: 'coinflip', title: 'Pile ou face', sub: `T'as choisi ${COIN[o.pick]}` }, (ctx, s) => {
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2, r = 46;
      const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      g.addColorStop(0, '#ffe27a'); g.addColorStop(1, '#f4b740');
      circle(ctx, cx, cy, r, g); circle(ctx, cx, cy, r - 7, null, 'rgba(255,255,255,0.65)', 2);
      text(ctx, o.result === 'heads' ? 'F' : 'P', cx, cy + 15, F(800, 42), '#a86b00', 'center');
      text(ctx, COIN[o.result], cx - r - 30, cy + 6, F(700, 16), C.ink, 'right');
      text(ctx, o.result === o.pick ? 'bien vu' : 'raté', cx + r + 30, cy + 6, F(600, 14), o.result === o.pick ? C.win : C.lose);
    });
  },

  async diceCard(o) {
    // o.mode: 'guess' { roll, guess } | 'versus' { you:[a,b], house:[a,b] }
    await iconsReady;
    return frame({ ...o, theme: 'dice', title: 'Dés', sub: o.mode === 'guess' ? `Ton pari : ${o.guess}` : 'Le plus gros total gagne' }, (ctx, s) => {
      const cy = s.y + s.h / 2;
      if (o.mode === 'guess') {
        die(ctx, s.x + s.w / 2 - 42, cy - 42, 84, o.roll, '#ffffff');
        return;
      }
      const side = (dice, cx, who, tint) => {
        dice.forEach((d, i) => die(ctx, cx - 62 + i * 66, cy - 40, 58, d, tint));
        text(ctx, `${who} · ${dice[0] + dice[1]}`, cx, s.y + s.h - 12, F(600, 12), C.sub, 'center');
      };
      side(o.you, s.x + s.w * 0.27, 'Toi', '#e3f8ef');
      side(o.house, s.x + s.w * 0.73, 'Maison', '#f2f2f7');
      text(ctx, 'vs', s.x + s.w / 2, cy + 4, F(700, 14), C.faint, 'center');
    });
  },

  rouletteCard(o) {
    return frame({ ...o, theme: 'roulette', title: 'Roulette', sub: `Ton pari : ${o.choice}` }, (ctx, s) => {
      const i = ROUL_ORDER.indexOf(o.number), cy = s.y + s.h / 2;
      for (let k = -3; k <= 3; k++) {
        const n = ROUL_ORDER[(i + k + 37) % 37], main = k === 0;
        const r = main ? 36 : 22 - Math.abs(k) * 2, cx = s.x + s.w / 2 + k * 56 + Math.sign(k) * 14;
        ctx.globalAlpha = main ? 1 : 0.85 - Math.abs(k) * 0.15;
        circle(ctx, cx, cy, r, roulColor(n));
        text(ctx, n, cx, cy + (main ? 10 : 6), F(800, main ? 28 : 15), '#fff', 'center');
      }
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(s.x + s.w / 2 - 7, s.y + 6); ctx.lineTo(s.x + s.w / 2 + 7, s.y + 6); ctx.lineTo(s.x + s.w / 2, s.y + 16); ctx.fillStyle = C.ink; ctx.fill();
    });
  },

  wheelCard(o) {
    return frame({ ...o, theme: 'wheel', title: 'Roue', sub: `Tombé sur x${o.landed}` }, (ctx, s) => {
      const cols = 6, gw = 58, gh = 44, gap = 8, x0 = s.x + (s.w - (cols * gw + (cols - 1) * gap)) / 2;
      let hit = false;
      o.segments.forEach((m, i) => {
        const x = x0 + (i % cols) * (gw + gap), y = s.y + 14 + Math.floor(i / cols) * (gh + 12);
        const on = !hit && i === o.index; if (on) hit = true;
        ctx.globalAlpha = on ? 1 : 0.5;
        rr(ctx, x, y, gw, gh, 12, WHEEL_COL(m), on ? C.ink : null, 2.5);
        text(ctx, `x${m}`, x + gw / 2, y + gh / 2 + 6, F(on ? 800 : 700, on ? 16 : 14), C.ink, 'center');
      });
      ctx.globalAlpha = 1;
    });
  },

  scratchCard(o) {
    return frame({ ...o, theme: 'scratch', title: 'Grattage', sub: o.mult ? `Trois ${o.match} · x${o.mult}` : 'Pas de brelan' }, (ctx, s) => {
      const tw = 62, th = 34, gap = 6, x0 = s.x + (s.w - (tw * 3 + gap * 2)) / 2;
      o.card.forEach((sym, i) => {
        const x = x0 + (i % 3) * (tw + gap), y = s.y + 10 + Math.floor(i / 3) * (th + 4);
        ctx.globalAlpha = !o.match || sym === o.match ? 1 : 0.45;
        symbolTile(ctx, sym, x, y, tw, th, sym === o.match, 20);
      });
      ctx.globalAlpha = 1;
    });
  },

  limboCard(o) {
    return frame({ ...o, theme: 'limbo', title: 'Limbo', sub: `Cible x${o.target.toFixed(2)}` }, (ctx, s) => {
      const win = o.roll >= o.target;
      text(ctx, `x${o.roll.toFixed(2)}`, s.x + s.w / 2, s.y + 66, F(800, 46), win ? C.win : C.lose, 'center');
      const bx = s.x + 30, bw = s.w - 60, by = s.y + 90;
      const scale = v => Math.min(1, Math.log(v) / Math.log(Math.max(o.target, o.roll) * 1.25));
      rr(ctx, bx, by, bw, 10, 5, '#eef0f6');
      rr(ctx, bx, by, Math.max(10, bw * scale(o.roll)), 10, 5, win ? '#7fe0ad' : '#ffa3b9');
      const tx = bx + bw * scale(o.target);
      rr(ctx, tx - 1.5, by - 6, 3, 22, 1.5, C.ink);
      text(ctx, 'cible', tx, by + 30, F(600, 10), C.sub, 'center');
    });
  },

  rpsCard(o) {
    return frame({ ...o, theme: 'rps', title: 'Pierre-feuille-ciseaux' }, (ctx, s) => {
      const cy = s.y + s.h / 2 - 8;
      const side = (kind, cx, who, tint, color) => {
        circle(ctx, cx, cy, 40, tint);
        rpsGlyph(ctx, kind, cx, cy, color);
        text(ctx, `${who} · ${RPS[kind]}`, cx, s.y + s.h - 12, F(600, 12), C.sub, 'center');
      };
      side(o.you, s.x + s.w * 0.27, 'Toi', '#efe5ff', '#7c5cff');
      side(o.bot, s.x + s.w * 0.73, 'Maison', '#e2f3ff', '#2fa8ff');
      text(ctx, 'vs', s.x + s.w / 2, cy + 5, F(700, 14), C.faint, 'center');
    });
  },

  raceCard(o) {
    return frame({ ...o, theme: 'race', title: 'Course hippique', sub: o.sub || `T'as parié sur le n°${o.pick} · le n°${o.winner} gagne` }, (ctx, s) => {
      const COLS = o.colors || ['#ff8fab', '#7cc6fe', '#ffd166', '#95e1a3', '#c3a6ff'];
      const max = Math.max(...o.pos), lx = s.x + (o.names ? 92 : 40), lw = s.w - (o.names ? 122 : 70);
      o.pos.forEach((p, i) => {
        const y = s.y + 14 + i * 21, me = i + 1 === o.pick, win = i + 1 === o.winner;
        text(ctx, o.names ? o.names[i] : `#${i + 1}`, s.x + 14, y + 11, F(me ? 800 : 600, o.names ? 10 : 12), me ? C.ink : C.sub, 'left', o.names ? 74 : 30);
        rr(ctx, lx, y + 2, lw, 12, 6, '#f2f2f7');
        rr(ctx, lx, y + 2, Math.max(12, lw * (p / max)), 12, 6, COLS[i], win ? C.ink : null, 1.5);
        if (win) text(ctx, '1er', lx + lw + 8, y + 12, F(700, 11), C.ink);
      });
    });
  },
};
