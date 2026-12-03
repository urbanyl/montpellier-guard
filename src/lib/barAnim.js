// Animated GIFs for the bar: drink, cheers, shot duel, beer pong.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
require('./cards'); // registers Inter

const W = 360, H = 210;
const F = (w, s) => `${w} ${s}px Inter`;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- gif helper ----------
/** scenes: array of { draw(ctx), delay }. Renders, builds one palette, encodes once (plays once). */
function encode(scenes, name) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  const frames = scenes.map(s => { ctx.save(); s.draw(ctx); ctx.restore(); return ctx.getImageData(0, 0, W, H).data; });
  // palette from a few spread frames so every colour that appears is represented
  const picks = [0, Math.floor(frames.length / 3), Math.floor((frames.length * 2) / 3), frames.length - 1];
  const sample = new Uint8ClampedArray(W * H * 4 * picks.length);
  picks.forEach((p, i) => sample.set(frames[p], i * W * H * 4));
  const palette = quantize(sample, 256);
  const gif = GIFEncoder();
  frames.forEach((f, i) => gif.writeFrame(applyPalette(f, palette), W, H, { palette, delay: scenes[i].delay, repeat: -1 }));
  gif.finish();
  const ms = scenes.slice(0, -1).reduce((a, s) => a + s.delay, 0);
  return { file: new AttachmentBuilder(Buffer.from(gif.bytes()), { name: `${name}.gif` }), ms };
}

// ---------- background ----------
const bgCache = new Map();
function bg(top, bottom) {
  const k = top + bottom;
  if (bgCache.has(k)) return bgCache.get(k);
  const c = createCanvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, top); g.addColorStop(1, bottom);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // bar counter
  x.fillStyle = 'rgba(150,95,55,0.20)'; x.fillRect(0, H - 34, W, 34);
  x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(0, H - 34, W, 2);
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.3})`; x.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
  bgCache.set(k, c);
  return c;
}
const BASE = H - 30;
function text(ctx, s, x, y, font, color, align = 'left', maxW) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  s = String(s);
  if (maxW) while (ctx.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -2) + '…';
  ctx.fillText(s, x, y);
}
function pill(ctx, s, cx, y, fill = '#ffffff', color = '#1d1d1f') {
  ctx.font = F(700, 12); const w = ctx.measureText(s).width + 22;
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(cx - w / 2, y - 16, w, 24, 12); ctx.fill();
  text(ctx, s, cx, y, F(700, 12), color, 'center');
}

// ---------- glasses ----------
const GLASS = {
  pint: { top: 46, bottom: 34, h: 82, stem: 0 },
  wine: { top: 46, bottom: 18, h: 44, stem: 30, foot: 34 },
  shot: { top: 30, bottom: 23, h: 34, stem: 0 },
  highball: { top: 40, bottom: 37, h: 88, stem: 0 },
  rocks: { top: 52, bottom: 46, h: 44, stem: 0 },
  flute: { top: 26, bottom: 12, h: 62, stem: 26, foot: 28 },
  cup: { top: 34, bottom: 24, h: 38, stem: 0 },
};
const DRINKS = {
  heineken: { glass: 'pint', color: '#f2b632', foam: true },
  beer: { glass: 'pint', color: '#f0a92e', foam: true },
  wine: { glass: 'wine', color: '#8e1b3a' },
  vodka: { glass: 'shot', color: '#e3f1f7' },
  tequila: { glass: 'shot', color: '#f4d06f', lime: true },
  mojito: { glass: 'highball', color: '#c8f0b4', mint: true, ice: true },
  whisky: { glass: 'rocks', color: '#c97a1e', ice: true },
  champagne: { glass: 'flute', color: '#f7e08a', bubbles: true },
  absinthe: { glass: 'rocks', color: '#7ee04a', glow: '#b6ff8a' },
  special: { glass: 'highball', color: '#ff6bd6', rainbow: true, glow: '#ffd6f5', bubbles: true },
  water: { glass: 'highball', color: '#cfe9ff', ice: true },
  milk: { glass: 'highball', color: '#fbfbf5' },
};

function bowl(ctx, g, cx, by) {
  const y0 = by - (g.stem || 0), y1 = y0 - g.h;
  ctx.beginPath();
  if (g.stem) { // rounded bowl
    ctx.moveTo(cx - g.top / 2, y1); ctx.lineTo(cx + g.top / 2, y1);
    ctx.bezierCurveTo(cx + g.top / 2, y0 - g.h * 0.2, cx + g.bottom / 2 + 6, y0, cx, y0);
    ctx.bezierCurveTo(cx - g.bottom / 2 - 6, y0, cx - g.top / 2, y0 - g.h * 0.2, cx - g.top / 2, y1);
  } else {
    ctx.moveTo(cx - g.top / 2, y1); ctx.lineTo(cx + g.top / 2, y1);
    ctx.lineTo(cx + g.bottom / 2, y0 - 3); ctx.quadraticCurveTo(cx + g.bottom / 2, y0, cx + g.bottom / 2 - 3, y0);
    ctx.lineTo(cx - g.bottom / 2 + 3, y0); ctx.quadraticCurveTo(cx - g.bottom / 2, y0, cx - g.bottom / 2, y0 - 3);
  }
  ctx.closePath();
  return { y0, y1 };
}

/**
 * Draw a glass standing on (cx, by). level 0..1, tilt in radians around the base.
 * phase drives bubbles. Returns the rim centre in canvas space (before tilt) for pour streams.
 */
function glass(ctx, type, cx, by, level, d = {}, tilt = 0, phase = 0) {
  const g = GLASS[type];
  ctx.save();
  ctx.translate(cx, by); ctx.rotate(tilt); ctx.translate(-cx, -by);
  // shadow
  ctx.fillStyle = 'rgba(80,50,30,0.16)'; ctx.beginPath(); ctx.ellipse(cx, by + 1, (g.foot || g.bottom) / 2 + 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  if (g.stem) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(cx, by - 1.5, g.foot / 2, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 1.5, by - g.stem, 3, g.stem);
  }
  const { y0, y1 } = bowl(ctx, g, cx, by);
  if (d.glow && level > 0) { ctx.shadowColor = d.glow; ctx.shadowBlur = 18; }
  ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
  // liquid
  if (level > 0) {
    ctx.save(); bowl(ctx, g, cx, by); ctx.clip();
    const top = y0 - g.h * level;
    // keep the surface level while tilted
    ctx.translate(cx, by); ctx.rotate(-tilt); ctx.translate(-cx, -by);
    let fill = d.color || '#f0a92e';
    if (d.rainbow) { const lg = ctx.createLinearGradient(0, top, 0, y0); lg.addColorStop(0, '#ffd166'); lg.addColorStop(0.5, '#ff6bd6'); lg.addColorStop(1, '#7c5cff'); fill = lg; }
    ctx.fillStyle = fill; ctx.fillRect(cx - 80, top, 160, 140);
    if (d.foam && level > 0.12) { ctx.fillStyle = '#fffdf6'; ctx.fillRect(cx - 80, top - 1, 160, 8); }
    if ((d.foam || d.bubbles) && level > 0.15) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 7; i++) { const bx = cx - g.bottom / 2 + ((i * 37) % g.bottom), byy = y0 - ((phase * 9 + i * 13) % (g.h * level)); ctx.beginPath(); ctx.arc(bx, byy, 1.3, 0, Math.PI * 2); ctx.fill(); }
    }
    if (d.ice) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(cx - 12, Math.max(top + 2, y0 - 24), 13, 12); ctx.fillRect(cx + 2, Math.max(top + 6, y0 - 16), 12, 11); }
    if (d.mint && level > 0.3) { ctx.fillStyle = '#3fae54'; for (const [mx, my] of [[-8, 14], [6, 22], [-2, 34]]) { ctx.beginPath(); ctx.ellipse(cx + mx, top + my, 5, 2.5, 0.6, 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore();
  }
  // rim + outline
  bowl(ctx, g, cx, by);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.strokeStyle = 'rgba(120,150,170,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(cx - g.top / 2 + 5, y1 + 6, 3, g.h * 0.6);
  if (d.lime) { ctx.fillStyle = '#8fd14f'; ctx.beginPath(); ctx.arc(cx + g.top / 2 - 2, y1 + 2, 8, Math.PI, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#d8f5b0'; ctx.beginPath(); ctx.arc(cx + g.top / 2 - 2, y1 + 2, 5.5, Math.PI, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  return { x: cx, y: y1 };
}

function stream(ctx, x, yTop, yBottom, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yBottom); ctx.stroke();
}
function tap(ctx, x) {
  ctx.fillStyle = '#c9ccd3'; ctx.beginPath(); ctx.roundRect(x - 22, 18, 44, 10, 4); ctx.fill();
  ctx.fillStyle = '#aeb2bb'; ctx.beginPath(); ctx.roundRect(x - 4, 26, 8, 12, 3); ctx.fill();
}
function sparkles(ctx, cx, cy, r, color, n = 8, rot = 0) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) { const a = rot + (i * Math.PI * 2) / n; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.lineTo(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7)); ctx.stroke(); }
}

// ---------- scenes ----------
/** Pour, bubble, drink it down. */
function drinkGif({ key, title, caption, final }) {
  const d = DRINKS[key] || DRINKS.beer, type = d.glass;
  const B = bg('#fff4dc', '#ffe1ea');
  const cx = W / 2, scenes = [];
  const head = c => { c.drawImage(B, 0, 0); text(c, title, 16, H - 11, F(700, 12), '#5a4636', 'left', W - 32); };
  // pour
  for (let i = 0; i <= 10; i++) scenes.push({ delay: 70, draw: c => { head(c); tap(c, cx); const lv = ease(i / 10) * 0.85; const rim = glass(c, type, cx, BASE, lv, d, 0, i); if (i < 10) stream(c, cx, 38, BASE - (GLASS[type].stem || 0) - GLASS[type].h * lv, d.rainbow ? '#ff6bd6' : d.color); } });
  // settle
  for (let i = 0; i < 6; i++) scenes.push({ delay: 90, draw: c => { head(c); glass(c, type, cx, BASE, 0.85, d, 0, 10 + i); if (i > 1) pill(c, caption, cx, 52); } });
  // drink: lift + tilt + level down
  for (let i = 0; i <= 12; i++) scenes.push({ delay: 75, draw: c => { head(c); const t = ease(i / 12); glass(c, type, cx + t * 30, BASE - Math.sin(t * Math.PI) * 26, 0.85 * (1 - t), d, -t * 0.9 * Math.sin(Math.PI * Math.min(1, t * 1.1)), 16 + i); pill(c, caption, cx, 52); } });
  // final
  scenes.push({ delay: 3500, draw: c => { head(c); glass(c, type, cx, BASE, 0.03, d, 0, 0); pill(c, final, cx, 52, '#1d1d1f', '#ffffff'); text(c, '*gulp*', cx + 50, BASE - 50, F(700, 13), '#8e8e93'); } });
  return encode(scenes, 'drink');
}

/** Two glasses clink. */
function cheersGif({ a, b, key = 'beer' }) {
  const d = DRINKS[key] || DRINKS.beer, type = d.glass;
  const B = bg('#fff2d6', '#e7f6ff');
  const scenes = [];
  const names = c => { text(c, a, 70, H - 10, F(700, 12), '#3a3a3c', 'center', 120); text(c, b, W - 70, H - 10, F(700, 12), '#3a3a3c', 'center', 120); };
  const frame = (t, extra) => c => {
    c.drawImage(B, 0, 0); names(c);
    const off = lerp(0, 62, t), lift = Math.sin(t * Math.PI / 2) * 30;
    glass(c, type, 90 + off, BASE - 12 - lift, 0.8, d, t * 0.35, t * 8);
    glass(c, type, W - 90 - off, BASE - 12 - lift, 0.8, d, -t * 0.35, t * 8);
    extra && extra(c);
  };
  for (let i = 0; i <= 8; i++) scenes.push({ delay: 70, draw: frame(ease(i / 8)) });
  for (let i = 0; i < 4; i++) scenes.push({ delay: 90, draw: frame(1, c => {
    sparkles(c, W / 2, 62, 12 + i * 5, '#ffc145', 10, i * 0.2);
    c.fillStyle = d.color; for (let k = 0; k < 6; k++) { const ang = -Math.PI / 2 + (k - 2.5) * 0.35; c.beginPath(); c.arc(W / 2 + Math.cos(ang) * (12 + i * 9), 70 + Math.sin(ang) * (12 + i * 9) + i * i, 3, 0, Math.PI * 2); c.fill(); }
    pill(c, 'TCHIN', W / 2, 28, '#1d1d1f', '#ffffff');
  }) });
  for (let i = 8; i >= 3; i--) scenes.push({ delay: 70, draw: frame(ease(i / 8)) });
  scenes.push({ delay: 3500, draw: frame(ease(3 / 8), c => pill(c, 'Santé !', W / 2, 28, '#1d1d1f', '#ffffff')) });
  return encode(scenes, 'cheers');
}

/** Shot duel. rounds = number of shots, loser = 0|1. */
function shotsGif({ a, b, rounds, loser, amount }) {
  const d = DRINKS.vodka, B = bg('#efe6ff', '#ffe3ec');
  const X = [110, W - 110], scenes = [];
  const shown = rounds <= 6 ? [...Array(rounds).keys()].map(i => i + 1) : [1, 2, null, rounds - 2, rounds - 1, rounds];
  const sway = (p, r) => Math.sin(r * 1.7 + p) * Math.min(0.25, r * 0.025);
  const base = (c, r, label) => {
    c.drawImage(B, 0, 0);
    text(c, a, X[0], H - 10, F(700, 12), '#3a3a3c', 'center', 140); text(c, b, X[1], H - 10, F(700, 12), '#3a3a3c', 'center', 140);
    pill(c, label || `Shot ${r}`, W / 2, 30);
  };
  for (const r of shown) {
    if (r === null) { scenes.push({ delay: 500, draw: c => { base(c, 0, '…'); X.forEach((x, k) => glass(c, 'shot', x, BASE, 0.75, d, sway(k, 4))); } }); continue; }
    for (let i = 0; i <= 7; i++) scenes.push({ delay: 65, draw: c => {
      base(c, r);
      const t = i <= 3 ? ease(i / 3) : ease((7 - i) / 4);
      const lv = i <= 3 ? 0.75 : i === 7 ? 0.75 : 0;
      X.forEach((x, k) => glass(c, 'shot', x + (k ? -1 : 1) * t * 10, BASE - t * 40, lv, d, (i >= 3 && i <= 5 ? (k ? 1 : -1) * 1.1 : 0) * t + sway(k, r)));
    } });
  }
  // loser falls
  for (let i = 0; i <= 8; i++) scenes.push({ delay: 70, draw: c => {
    base(c, rounds);
    X.forEach((x, k) => {
      if (k === loser) { const t = ease(i / 8); glass(c, 'shot', x + (k ? 1 : -1) * t * 20, BASE, 0, d, (k ? 1 : -1) * t * 1.45); }
      else glass(c, 'shot', x, BASE, 0, d, sway(k, rounds));
    });
  } });
  scenes.push({ delay: 3800, draw: c => {
    base(c, rounds, `${loser ? a : b} gagne${amount ? ` ${amount}` : ''}`);
    X.forEach((x, k) => k === loser ? glass(c, 'shot', x + (k ? 20 : -20), BASE, 0, d, (k ? 1 : -1) * 1.45) : glass(c, 'shot', x, BASE, 0, d));
    text(c, 'zzz', X[loser] + 26, BASE - 46, F(800, 16), '#8e8e93', 'center');
    sparkles(c, X[1 - loser], BASE - 60, 22, '#ffc145', 10);
  } });
  return encode(scenes, 'shots');
}

/** Beer pong, top-down. hits = [{ by: 'you'|'house' }] in order; each hit removes one cup on the other side. */
function pongGif({ name, hits, won }) {
  const B = bg('#e3f6ff', '#fff0d9');
  const scenes = [];
  // cup triangles: 3-2-1 pointing to the centre
  const tri = side => [[0, -1], [0, 0], [0, 1], [1, -0.5], [1, 0.5], [2, 0]].map(([col, row]) => [side ? W - 44 - col * 26 : 44 + col * 26, 106 + row * 28]);
  const cups = { you: tri(0), house: tri(1) };
  const alive = { you: [1, 1, 1, 1, 1, 1], house: [1, 1, 1, 1, 1, 1] };
  const table = (c, st) => {
    c.drawImage(B, 0, 0);
    c.fillStyle = '#2f7a52'; c.beginPath(); c.roundRect(14, 50, W - 28, 112, 14); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(W / 2 - 1, 50, 2, 112);
    text(c, name, 20, 186, F(700, 12), '#3a3a3c', 'left', 150); text(c, 'Barman', W - 20, 186, F(700, 12), '#3a3a3c', 'right');
    for (const side of ['you', 'house']) cups[side].forEach(([x, y], i) => {
      if (!st[side][i]) { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2); c.stroke(); return; }
      c.fillStyle = '#ff4d6d'; c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f2b632'; c.beginPath(); c.arc(x, y, 8.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x - 3, y - 3, 2.5, 0, Math.PI * 2); c.fill();
    });
  };
  const score = (c, st) => pill(c, `${6 - st.house.filter(Boolean).length} - ${6 - st.you.filter(Boolean).length}`, W / 2, 30);
  const snap = () => ({ you: [...alive.you], house: [...alive.house] });
  { const st = snap(); scenes.push({ delay: 600, draw: c => { table(c, st); score(c, st); } }); }
  for (const h of hits) {
    const target = h.by === 'you' ? 'house' : 'you';
    const idx = alive[target].map((v, i) => (v ? i : -1)).filter(i => i >= 0);
    const pickI = idx[Math.floor(Math.random() * idx.length)];
    const [tx, ty] = cups[target][pickI], sx = h.by === 'you' ? 20 : W - 20, sy = 106;
    const before = snap();
    for (let i = 0; i <= 6; i++) scenes.push({ delay: 60, draw: c => {
      table(c, before); score(c, before);
      const t = i / 6, x = lerp(sx, tx, t), y = lerp(sy, ty, t), r = 4 + Math.sin(t * Math.PI) * 5;
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.arc(x, y + Math.sin(t * Math.PI) * 18, 4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    } });
    alive[target][pickI] = 0;
    const after = snap();
    scenes.push({ delay: 180, draw: c => { table(c, after); score(c, after); c.fillStyle = 'rgba(242,182,50,0.8)'; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(tx + Math.cos(k) * 15, ty + Math.sin(k) * 15, 2.5, 0, Math.PI * 2); c.fill(); } } });
  }
  const end = snap();
  scenes.push({ delay: 3800, draw: c => { table(c, end); pill(c, won ? `${name} gagne` : 'Le barman gagne', W / 2, 30, '#1d1d1f', '#ffffff'); } });
  return encode(scenes, 'beerpong');
}

module.exports = { drinkGif, cheersGif, shotsGif, pongGif, DRINKS };
