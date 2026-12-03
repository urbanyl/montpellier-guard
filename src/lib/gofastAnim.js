const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
require('./cards');

const W = 480, H = 240;
const F = (w, s) => `${w} ${s}px Inter`;
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function encode(scenes, name) {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  const frames = scenes.map(s => { ctx.save(); s.draw(ctx); ctx.restore(); return ctx.getImageData(0, 0, W, H).data; });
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

const BG = (() => {
  const c = createCanvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#050510'); g.addColorStop(0.55, '#11142b'); g.addColorStop(1, '#241133');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(130,90,255,0.10)';
  x.beginPath(); x.arc(395, 54, 62, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#e8e4ff'; x.beginPath(); x.arc(395, 54, 24, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 74; i++) {
    const sx = (i * 83 + 17) % W, sy = (i * 47 + 11) % 142, r = i % 7 === 0 ? 1.6 : 0.8;
    x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = '#0b0c18';
  for (let i = 0; i < 18; i++) {
    const bw = 18 + (i * 13) % 34, bh = 28 + (i * 23) % 76, bx = i * 28 - 8, by = 176 - bh;
    x.fillRect(bx, by, bw, bh);
    x.fillStyle = 'rgba(90,190,255,0.32)';
    for (let yy = by + 8; yy < 170; yy += 14) for (let xx = bx + 6; xx < bx + bw - 3; xx += 11) if ((xx + yy) % 3) x.fillRect(xx, yy, 3, 4);
    x.fillStyle = '#0b0c18';
  }
  x.fillStyle = '#080910'; x.fillRect(0, 176, W, 64);
  x.fillStyle = 'rgba(255,255,255,0.13)'; x.fillRect(0, 176, W, 2);
  x.fillStyle = '#ff3b5c';
  for (let x1 = -20; x1 < W; x1 += 90) x.fillRect(x1, 206, 38, 3);
  x.fillStyle = 'rgba(70,230,255,0.28)'; x.fillRect(0, 228, W, 1);
  x.fillStyle = 'rgba(255,59,92,0.20)'; x.fillRect(0, 232, W, 1);
  return c;
})();

function text(ctx, s, x, y, font, color, align = 'left', maxW) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  s = String(s);
  if (maxW) while (ctx.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -2) + '…';
  ctx.fillText(s, x, y);
}

function pill(ctx, s, cx, y, fill = '#f5f5f7', color = '#0b0b0c') {
  ctx.font = F(700, 12); const w = Math.min(W - 28, ctx.measureText(s).width + 24);
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(cx - w / 2, y - 16, w, 24, 12); ctx.fill();
  text(ctx, s, cx, y, F(700, 12), color, 'center', w - 12);
}

function panel(ctx, x, y, w, h, fill = 'rgba(7,10,24,0.78)', stroke = 'rgba(255,255,255,0.16)') {
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}

function van(ctx, x, y, s = 1, t = 0, on = true) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 28, 76, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9deea'; ctx.beginPath(); ctx.roundRect(-70, -30, 140, 55, 11); ctx.fill();
  ctx.fillStyle = '#b8c0d3'; ctx.beginPath(); ctx.roundRect(-54, -47, 98, 23, 8); ctx.fill();
  ctx.fillStyle = '#0b1730'; ctx.beginPath(); ctx.roundRect(22, -23, 35, 20, 4); ctx.fill();
  ctx.fillStyle = 'rgba(85,210,255,0.24)'; ctx.beginPath(); ctx.roundRect(26, -20, 13, 14, 3); ctx.fill();
  ctx.fillStyle = '#0b1730'; ctx.beginPath(); ctx.roundRect(-30, -23, 39, 20, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,59,92,0.22)'; ctx.beginPath(); ctx.roundRect(-26, -20, 13, 14, 3); ctx.fill();
  ctx.fillStyle = '#ff3b5c'; ctx.fillRect(-68, -5, 136, 5);
  ctx.fillStyle = '#0b0b0c'; ctx.fillRect(-68, 9, 136, 3);
  text(ctx, 'GO FAST', -52, 8, F(800, 9), '#0b0b0c', 'left', 70);
  ctx.fillStyle = '#fdf3be'; ctx.beginPath(); ctx.roundRect(65, -14, 6, 10, 2); ctx.fill();
  if (on) { ctx.shadowColor = '#ffe27a'; ctx.shadowBlur = 18; ctx.fillStyle = '#fff6c7'; ctx.beginPath(); ctx.arc(77, -8, 6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
  ctx.fillStyle = '#ff304f'; ctx.beginPath(); ctx.roundRect(-74, -11, 7, 8, 2); ctx.fill();
  for (const wx of [-43, 45]) {
    ctx.fillStyle = '#07080e'; ctx.beginPath(); ctx.arc(wx, 25, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8992a5'; ctx.beginPath(); ctx.arc(wx, 25, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#202535'; ctx.beginPath(); ctx.arc(wx, 25, 3, 0, Math.PI * 2); ctx.fill();
  }
  const hot = Math.floor(t) % 2 === 0;
  if (hot) { ctx.shadowColor = '#ff2e63'; ctx.shadowBlur = 20; ctx.fillStyle = '#ff2e63'; }
  else { ctx.shadowColor = '#2e6bff'; ctx.shadowBlur = 20; ctx.fillStyle = '#2e6bff'; }
  ctx.beginPath(); ctx.roundRect(-12, -57, 24, 7, 3); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = hot ? '#2e6bff' : '#ff2e63'; ctx.beginPath(); ctx.roundRect(14, -57, 10, 7, 3); ctx.fill();
  ctx.restore();
}

function speed(ctx, t, color = 'rgba(255,255,255,0.35)') {
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = lerp(30, 440, (t * 1.7 + i / 7) % 1), y = 156 + (i % 3) * 10;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 34, y); ctx.stroke();
  }
}

function spark(ctx, x, y, n, color, r = 28, t = 0) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n + t;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8)); ctx.stroke();
  }
}

function introGif({ title = 'GO FAST', sub = 'Le convoi' } = {}) {
  const scenes = [];
  for (let i = 0; i <= 14; i++) {
    const t = ease(i / 14);
    scenes.push({ delay: 65, draw: c => {
      c.drawImage(BG, 0, 0); speed(c, t, 'rgba(100,210,255,0.28)');
      van(c, lerp(-130, 174, t), 176, 1.06, i, true);
      if (i > 4) {
        const a = Math.min(1, (i - 4) / 6);
        c.globalAlpha = a;
        text(c, title, 26, 66, F(900, 39), '#f7f5ff', 'left', 250);
        text(c, sub.toUpperCase(), 28, 90, F(700, 13), '#5ce1ff', 'left', 240);
        c.globalAlpha = 1;
      }
      if (i > 8) pill(c, '2–5 joueurs  ·  3 vies  ·  4 minutes', W / 2, 218, '#ff3b5c', '#ffffff');
    } });
  }
  for (let i = 0; i < 8; i++) scenes.push({ delay: 80, draw: c => {
    c.drawImage(BG, 0, 0); speed(c, 1, 'rgba(100,210,255,0.22)');
    van(c, 174, 176, 1.06, i, true);
    text(c, title, 26, 66, F(900, 39), '#f7f5ff', 'left', 250);
    text(c, sub.toUpperCase(), 28, 90, F(700, 13), '#5ce1ff', 'left', 240);
    spark(c, 90, 52, 9, '#ffcf5c', 24 + i * 2, i * 0.3);
    pill(c, '2–5 joueurs  ·  3 vies  ·  4 minutes', W / 2, 218, '#ff3b5c', '#ffffff');
  } });
  scenes.push({ delay: 2200, draw: c => {
    c.drawImage(BG, 0, 0); van(c, 174, 176, 1.06, 0, true);
    text(c, title, 26, 66, F(900, 39), '#f7f5ff', 'left', 250);
    text(c, sub.toUpperCase(), 28, 90, F(700, 13), '#5ce1ff', 'left', 240);
    pill(c, 'LE CONVOI PART', W / 2, 218, '#1d1d1f', '#ffffff');
  } });
  return encode(scenes, 'gofast-intro');
}

function roundGif({ index = 1, total = 5, name = 'ÉPREUVE', icon = '◎', color = '#ff3b5c', lives = 3 } = {}) {
  const scenes = [];
  for (let i = 0; i <= 12; i++) {
    const t = ease(i / 12);
    scenes.push({ delay: 65, draw: c => {
      c.drawImage(BG, 0, 0); speed(c, t, 'rgba(255,255,255,0.18)');
      van(c, 378, 174, 0.76, i, true);
      const px = lerp(-260, 34, t);
      panel(c, px, 44, 282, 130, 'rgba(7,10,24,0.86)', color);
      c.fillStyle = color; c.beginPath(); c.arc(px + 66, 110, 34, 0, Math.PI * 2); c.fill();
      text(c, icon, px + 66, 123, F(800, 37), '#ffffff', 'center');
      text(c, `ÉPREUVE ${index}/${total}`, px + 116, 84, F(800, 12), color, 'left', 150);
      text(c, name, px + 116, 111, F(800, 21), '#f7f5ff', 'left', 152);
      text(c, 'Le convoi compte sur toi.', px + 116, 134, F(500, 12), '#aeb5c8', 'left', 150);
      pill(c, `VIES ${'●'.repeat(Math.max(0, Math.min(3, lives)))}${'○'.repeat(Math.max(0, 3 - Math.max(0, Math.min(3, lives))))}`, W - 62, 218, '#f5f5f7', '#0b0b0c');
    } });
  }
  scenes.push({ delay: 1800, draw: c => {
    c.drawImage(BG, 0, 0); van(c, 378, 174, 0.76, 0, true);
    panel(c, 34, 44, 282, 130, 'rgba(7,10,24,0.86)', color);
    c.fillStyle = color; c.beginPath(); c.arc(100, 110, 34, 0, Math.PI * 2); c.fill();
    text(c, icon, 100, 123, F(800, 37), '#ffffff', 'center');
    text(c, `ÉPREUVE ${index}/${total}`, 150, 84, F(800, 12), color, 'left', 150);
    text(c, name, 150, 111, F(800, 21), '#f7f5ff', 'left', 152);
    text(c, 'Le convoi compte sur toi.', 150, 134, F(500, 12), '#aeb5c8', 'left', 150);
  } });
  return encode(scenes, 'gofast-round');
}

function resultGif({ ok = true, title = 'BIEN JOUÉ', detail = '' } = {}) {
  const color = ok ? '#22d3a6' : '#ff3b5c';
  const mark = ok ? '✓' : '✕';
  const scenes = [];
  for (let i = 0; i <= 14; i++) {
    const t = ease(i / 14);
    scenes.push({ delay: 55, draw: c => {
      c.drawImage(BG, 0, 0); speed(c, t, ok ? 'rgba(34,211,166,0.25)' : 'rgba(255,59,92,0.25)');
      van(c, 372, 176, 0.74, i, ok);
      panel(c, 30, 52, 300, 120, 'rgba(7,10,24,0.86)', color);
      c.fillStyle = color; c.beginPath(); c.arc(88, 112, 33 + Math.sin(t * Math.PI) * 4, 0, Math.PI * 2); c.fill();
      text(c, mark, 88, 126, F(900, 38), '#ffffff', 'center');
      text(c, title, 138, 98, F(900, 21), '#f7f5ff', 'left', 180);
      text(c, detail, 138, 122, F(600, 12), '#b9c0d2', 'left', 180);
      spark(c, 88, 112, 9, color, 48 + i * 2, i * 0.25);
    } });
  }
  scenes.push({ delay: 2100, draw: c => {
    c.drawImage(BG, 0, 0); van(c, 372, 176, 0.74, 0, ok);
    panel(c, 30, 52, 300, 120, 'rgba(7,10,24,0.86)', color);
    c.fillStyle = color; c.beginPath(); c.arc(88, 112, 33, 0, Math.PI * 2); c.fill();
    text(c, mark, 88, 126, F(900, 38), '#ffffff', 'center');
    text(c, title, 138, 98, F(900, 21), '#f7f5ff', 'left', 180);
    text(c, detail, 138, 122, F(600, 12), '#b9c0d2', 'left', 180);
  } });
  return encode(scenes, 'gofast-result');
}

function finalGif({ won = false, title = 'CONVOI TERMINÉ', sub = '', lines = [] } = {}) {
  const color = won ? '#ffcf5c' : '#ff3b5c';
  const scenes = [];
  for (let i = 0; i <= 18; i++) {
    const t = ease(i / 18);
    scenes.push({ delay: 65, draw: c => {
      c.drawImage(BG, 0, 0); speed(c, t, won ? 'rgba(255,207,92,0.30)' : 'rgba(255,59,92,0.26)');
      van(c, 240, 178, 1.04, i, won);
      if (won) {
        for (let k = 0; k < 18; k++) {
          const x = (k * 73 + i * 17) % W, y = 34 + ((k * 47 + i * 9) % 150);
          c.fillStyle = ['#ffcf5c', '#5ce1ff', '#ff6bd6', '#22d3a6'][k % 4];
          c.fillRect(x, y, 4, 7);
        }
      }
      text(c, title, W / 2, 56, F(900, 28), '#f7f5ff', 'center', W - 30);
      pill(c, sub, W / 2, 82, color, won ? '#1d1d1f' : '#ffffff');
      if (lines.length) panel(c, 34, 104, W - 68, 50, 'rgba(7,10,24,0.72)', 'rgba(255,255,255,0.12)');
      lines.slice(0, 2).forEach((l, k) => text(c, l, W / 2, 124 + k * 17, F(600, 12), '#c7cede', 'center', W - 90));
      if (won) spark(c, 240, 126, 12, '#ffcf5c', 30 + i * 2, i * 0.2);
    } });
  }
  scenes.push({ delay: 3000, draw: c => {
    c.drawImage(BG, 0, 0); van(c, 240, 178, 1.04, 0, won);
    text(c, title, W / 2, 56, F(900, 28), '#f7f5ff', 'center', W - 30);
    pill(c, sub, W / 2, 82, color, won ? '#1d1d1f' : '#ffffff');
    if (lines.length) panel(c, 34, 104, W - 68, 50, 'rgba(7,10,24,0.72)', 'rgba(255,255,255,0.12)');
    lines.slice(0, 2).forEach((l, k) => text(c, l, W / 2, 124 + k * 17, F(600, 12), '#c7cede', 'center', W - 90));
  } });
  return encode(scenes, 'gofast-final');
}

module.exports = { introGif, roundGif, resultGif, finalGif };
