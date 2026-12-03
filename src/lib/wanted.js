// "Wanted" poster for +prime: worn paper, gritty street-style mugshot, the bounty in euros.
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const path = require('node:path');
const { avatar } = require('./cards');
const { fmtNum } = require('./util');

const dir = p => path.dirname(require.resolve(`@fontsource/${p}/package.json`)) + '/files';
GlobalFonts.registerFromPath(`${dir('rye')}/rye-latin-400-normal.woff2`, 'Rye');
GlobalFonts.registerFromPath(`${dir('special-elite')}/special-elite-latin-400-normal.woff2`, 'Elite');

const W = 600, H = 860, INK = '#4a3a2c';

// seeded rng so a member's poster keeps the same stains
function rng(seed) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function paper(ctx, r) {
  ctx.fillStyle = '#6b5a48'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 560);
  g.addColorStop(0, '#efe3c6'); g.addColorStop(0.7, '#e2d1a8'); g.addColorStop(1, '#bfa77c');
  ctx.fillStyle = g; ctx.fillRect(14, 14, W - 28, H - 28);
  for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '90,70,40' : '255,250,235'},${r() * 0.08})`; ctx.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 6; i++) { // coffee stains
    const x = r() * W, y = r() * H, rad = 30 + r() * 70;
    const s = ctx.createRadialGradient(x, y, rad * 0.6, x, y, rad);
    s.addColorStop(0, 'rgba(120,85,40,0)'); s.addColorStop(0.85, 'rgba(120,85,40,0.10)'); s.addColorStop(1, 'rgba(120,85,40,0)');
    ctx.fillStyle = s; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.strokeStyle = 'rgba(74,58,44,0.55)'; ctx.lineWidth = 3; ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.lineWidth = 1; ctx.strokeRect(38, 38, W - 76, H - 76);
}

function text(ctx, s, x, y, font, color = INK, spacing = 0) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(s, x, y);
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
}
function fit(ctx, s, font, size, max) { do { ctx.font = font(size); } while (ctx.measureText(s).width > max && --size > 14); return font(size); }

async function photo(ctx, user, x, y, w, h) {
  ctx.fillStyle = '#2b2622'; ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  const img = await avatar(user.displayAvatarURL?.({ extension: 'png', size: 512 }));
  const c = createCanvas(w, h), p = c.getContext('2d');
  if (img) { const s = Math.max(w / img.width, h / img.height); p.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s); }
  else { p.fillStyle = '#555'; p.fillRect(0, 0, w, h); }
  // street mugshot: harsh B&W, crushed contrast, red tint, grain
  const d = p.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    let v = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2];
    v = Math.max(0, Math.min(255, (v - 128) * 1.6 + 118 + (Math.random() - 0.5) * 38));
    a[i] = Math.min(255, v * 1.08 + 18); a[i + 1] = v * 0.92; a[i + 2] = v * 0.86;
  }
  p.putImageData(d, 0, 0);
  const vg = p.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.65)');
  p.fillStyle = vg; p.fillRect(0, 0, w, h);
  // height chart lines like a police lineup
  p.strokeStyle = 'rgba(255,255,255,0.18)'; p.lineWidth = 1;
  for (let ly = 20; ly < h; ly += 28) { p.beginPath(); p.moveTo(0, ly); p.lineTo(w, ly); p.stroke(); }
  // red tape stamp
  p.save(); p.translate(w - 128, h - 44); p.rotate(-0.16);
  p.strokeStyle = 'rgba(200,30,30,0.9)'; p.lineWidth = 4; p.strokeRect(-112, -26, 224, 48);
  p.font = '30px Rye'; p.fillStyle = 'rgba(200,30,30,0.9)'; p.textAlign = 'center'; p.fillText('LA PAILLADE', 0, 11);
  p.restore();
  ctx.drawImage(c, x, y);
  ctx.strokeStyle = '#2b2622'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
}

/** o: { user, name, amount, currency, count } */
async function wantedPoster(o) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  paper(ctx, rng(Number(String(o.user.id).slice(-9)) || 7));
  text(ctx, 'WANTED', W / 2, 140, '108px Rye', INK, 4);
  await photo(ctx, o.user, 70, 172, W - 140, 380);
  text(ctx, 'MORT OU VIF', W / 2, 610, '38px Rye', INK, 10);
  const name = o.name.toUpperCase();
  text(ctx, name, W / 2, 676, fit(ctx, name, s => `${s}px Rye`, 58, W - 120), INK, 2);
  const amt = `${fmtNum(o.amount)} ${o.currency} —`;
  text(ctx, amt, W / 2, 742, fit(ctx, amt, s => `${s}px Elite`, 52, W - 120), INK, 3);
  ctx.textAlign = 'center'; ctx.font = '15px Elite'; ctx.fillStyle = INK;
  ['Recherché dans tout Montpellier, de la Mosson', 'à la Comédie. Prime payée cash à qui le serre.', o.count > 1 ? `${o.count} primes cumulées sur sa tête.` : 'Une prime sur sa tête.']
    .forEach((l, i) => ctx.fillText(l, W / 2, 780 + i * 19));
  return new AttachmentBuilder(await c.encode('png'), { name: 'prime.png' });
}

module.exports = { wantedPoster };
