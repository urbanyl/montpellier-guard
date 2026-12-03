// Animated neon half-wheel for +wheel: spins, slows down, lands on the drawn slice.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
require('./cards'); // registers Inter

const W = 520, H = 360, CX = W / 2, CY = 280, R = 240, HUB = 82;
const F = (w, s) => `${w} ${s}px Inter`;
const COL = { 0: '#ff2d55', 0.2: '#e01fd0', 0.5: '#8b3dff', 1: '#2f6bff', 1.5: '#00c2ff', 2: '#13e0a0', 5: '#ffd60a' };
const col = m => COL[m] || '#39ff6a';
const label = m => (m === 0 ? '0X' : `${m}X`);

// static backdrop
let bgc;
function bg() {
  if (bgc) return bgc;
  bgc = createCanvas(W, H); const x = bgc.getContext('2d');
  const g = x.createRadialGradient(CX, CY, 40, CX, CY, 420); g.addColorStop(0, '#0f2a17'); g.addColorStop(1, '#070b0a');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(120,255,150,${Math.random() * 0.12})`; x.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
  return bgc;
}

function draw(ctx, segs, theta, hub, sub, glow, hit) {
  ctx.drawImage(bg(), 0, 0);
  const n = segs.length, s = (Math.PI * 2) / n;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, CY + 1); ctx.clip();
  // outer ring
  ctx.beginPath(); ctx.arc(CX, CY, R + 14, 0, Math.PI * 2); ctx.fillStyle = '#2a3330'; ctx.fill();
  ctx.beginPath(); ctx.arc(CX, CY, R + 6, 0, Math.PI * 2); ctx.fillStyle = '#141a18'; ctx.fill();
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + theta + i * s, a1 = a0 + s;
    ctx.beginPath(); ctx.moveTo(CX, CY); ctx.arc(CX, CY, R, a0, a1); ctx.closePath();
    const hue = (350 - i * (360 / n) + 720) % 360, sc = `hsl(${hue},95%,52%)`;
    ctx.fillStyle = sc; ctx.fill();
    ctx.strokeStyle = '#0b0f0d'; ctx.lineWidth = 3; ctx.stroke();
    // number bubble
    const am = (a0 + a1) / 2, bx = CX + Math.cos(am) * (R - 34), by = CY + Math.sin(am) * (R - 34);
    ctx.beginPath(); ctx.arc(bx, by, 19, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
    ctx.save(); ctx.translate(bx, by); ctx.rotate(am + Math.PI / 2);
    ctx.font = F(800, 13); ctx.fillStyle = `hsl(${hue},85%,40%)`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label(segs[i]), 0, 1);
    ctx.restore();
  }
  // inner shade + hub
  ctx.beginPath(); ctx.arc(CX, CY, HUB + 34, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  ctx.beginPath(); ctx.arc(CX, CY, HUB + 18, 0, Math.PI * 2); ctx.fillStyle = '#121816'; ctx.fill();
  ctx.beginPath(); ctx.arc(CX, CY, HUB, 0, Math.PI * 2); ctx.fillStyle = '#1a211e'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#2a332f'; ctx.stroke();
  ctx.restore();
  // pointer
  ctx.beginPath(); ctx.moveTo(CX, CY - HUB - 44); ctx.lineTo(CX - 13, CY - HUB - 14); ctx.lineTo(CX + 13, CY - HUB - 14); ctx.closePath();
  ctx.fillStyle = '#39ff6a'; ctx.shadowColor = '#39ff6a'; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0;
  // hub text
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (hub === 'DICE') dice(ctx, CX, CY - 40);
  else { ctx.shadowColor = glow; ctx.shadowBlur = 16; ctx.font = F(900, 40); ctx.fillStyle = glow; ctx.fillText(hub, CX, CY - 26); ctx.shadowBlur = 0; }
  if (sub) { ctx.font = F(700, 15); ctx.fillStyle = '#c9d6cf'; ctx.fillText(sub, CX, CY - 4); }
  // bottom bar
  ctx.fillStyle = '#0d1311'; ctx.fillRect(0, CY + 1, W, H - CY);
  ctx.fillStyle = '#1f2a26'; ctx.fillRect(0, CY + 1, W, 1);
  const vals = [...new Set(segs)].sort((a, b) => a - b), cw = 62, gap = 8, x0 = CX - (vals.length * cw + (vals.length - 1) * gap) / 2;
  vals.forEach((v, i) => {
    const x = x0 + i * (cw + gap), y = CY + 22, on = hit === v, cc = col(v);
    ctx.beginPath(); ctx.roundRect(x, y, cw, 32, 6); ctx.fillStyle = on ? cc : 'rgba(255,255,255,0.05)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = cc; ctx.globalAlpha = on ? 1 : 0.55; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.font = F(800, 13); ctx.textAlign = 'center'; ctx.fillStyle = on ? '#0b0f0d' : cc; ctx.fillText(label(v), x + cw / 2, y + 21);
  });
}
function dice(ctx, x, y) {
  const sz = 54;
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.18);
  ctx.shadowColor = '#39ff6a'; ctx.shadowBlur = 18;
  const g = ctx.createLinearGradient(-sz / 2, -sz / 2, sz / 2, sz / 2); g.addColorStop(0, '#7dff7a'); g.addColorStop(1, '#14a83a');
  ctx.beginPath(); ctx.roundRect(-sz / 2, -sz / 2, sz, sz, 12); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff'; [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(a * 14, b * 14, 5, 0, Math.PI * 2); ctx.fill(); });
  ctx.restore();
}

/** segs: multipliers, idx: drawn slice. Returns { file, ms } (ms = spin duration before the result shows). */
function wheelGif({ segs, idx, resultText, win }) {
  const n = segs.length, s = (Math.PI * 2) / n;
  const end = -(idx + 0.5) * s + (Math.random() - 0.5) * s * 0.7 - Math.PI * 2 * 4;
  const start = Math.random() * Math.PI * 2;
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  const frames = [], delays = [], N = 46;
  for (let f = 0; f <= N; f++) {
    const t = f / N, e = 1 - (1 - t) ** 3;
    draw(ctx, segs, start + (end - start) * e, 'DICE', null);
    frames.push(ctx.getImageData(0, 0, W, H).data); delays.push(f < N * 0.6 ? 40 : 40 + (f - N * 0.6) * 9);
  }
  const m = segs[idx];
  draw(ctx, segs, end, label(m), resultText, win ? '#39ff6a' : '#ff2d55', m);
  frames.push(ctx.getImageData(0, 0, W, H).data); delays.push(60000);
  const picks = [0, 12, 30, frames.length - 1], sample = new Uint8ClampedArray(W * H * 4 * picks.length);
  picks.forEach((p, i) => sample.set(frames[p], i * W * H * 4));
  const palette = quantize(sample, 256), gif = GIFEncoder();
  frames.forEach((fr, i) => gif.writeFrame(applyPalette(fr, palette), W, H, { palette, delay: delays[i], repeat: -1 }));
  gif.finish();
  return { file: new AttachmentBuilder(Buffer.from(gif.bytes()), { name: 'wheel.gif' }), ms: delays.slice(0, -1).reduce((a, b) => a + b, 0) };
}

module.exports = { wheelGif };
