// Draws a property from its type and customization. 480x320: 260px scene + 60px info bar.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
require('./cards'); // registers Inter
const E = require('./estate');
const { compact } = require('./util');

const W = 480, SH = 260, H = 320, GY = 222; // GY = ground line
const F = (w, s) => `${w} ${s}px Inter`;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(c + (amt > 0 ? (255 - c) * amt : c * amt))));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('')}`;
}
function rr(c, x, y, w, h, r, fill, stroke, lw = 1) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function poly(c, pts, fill, stroke, lw = 1) {
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
function text(c, s, x, y, font, color, align = 'left', maxW) {
  c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
  s = String(s);
  if (maxW) while (c.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -2) + '…';
  c.fillText(s, x, y);
}
// seeded random so a property always looks the same
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

// ---------- sky ----------
const SKY = {
  day: ['#9fd3ff', '#e8f6ff', '#bfe6a8', '#cfe9b8'], sunset: ['#ff9f7a', '#ffd9a0', '#c9b98a', '#d8c9a0'],
  night: ['#141a36', '#3a3f6e', '#2f4a3a', '#3b5444'], dawn: ['#f5b8d2', '#d9e4ff', '#b9d6b0', '#c9e0bd'],
};
function sky(c, cz, r) {
  const [a, b, g1, g2] = SKY[cz.time] || SKY.day;
  const gr = c.createLinearGradient(0, 0, 0, GY); gr.addColorStop(0, a); gr.addColorStop(1, b);
  c.fillStyle = gr; c.fillRect(0, 0, W, SH);
  const night = cz.time === 'night';
  if (night || cz.weather === 'stars') for (let i = 0; i < 70; i++) circ(c, r() * W, r() * 150, r() * 1.2 + 0.3, `rgba(255,255,255,${night ? 0.4 + r() * 0.6 : 0.5})`);
  // sun / moon
  const sx = { day: 400, sunset: 90, night: 410, dawn: 70 }[cz.time] || 400, sy = { day: 46, sunset: 150, night: 44, dawn: 140 }[cz.time] || 46;
  const halo = c.createRadialGradient(sx, sy, 0, sx, sy, 60); halo.addColorStop(0, night ? 'rgba(255,255,230,0.35)' : 'rgba(255,240,180,0.6)'); halo.addColorStop(1, 'rgba(255,240,180,0)');
  c.fillStyle = halo; c.fillRect(sx - 60, sy - 60, 120, 120);
  circ(c, sx, sy, night ? 14 : 20, night ? '#f4f1d0' : cz.time === 'sunset' ? '#ff7b54' : '#fff3b0');
  if (night) circ(c, sx + 6, sy - 4, 12, '#1d2448');
  if (cz.weather === 'clouds' || cz.weather === 'clear') {
    const n = cz.weather === 'clouds' ? 6 : 2;
    for (let i = 0; i < n; i++) { const x = r() * W, y = 20 + r() * 80, s = 0.6 + r() * 0.8; c.fillStyle = night ? 'rgba(200,205,230,0.25)' : 'rgba(255,255,255,0.85)'; for (const [dx, dy, rr2] of [[0, 0, 16], [18, -6, 20], [38, 0, 15], [20, 6, 16]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, rr2 * s, 0, Math.PI * 2); c.fill(); } }
  }
  if (cz.weather === 'fireworks') {
    const cols = ['#ff4fa3', '#ffd43b', '#3fa9ff', '#39d98a', '#a970ff'];
    for (let k = 0; k < 4; k++) { const x = 60 + r() * 360, y = 30 + r() * 70, col = cols[k % cols.length]; c.strokeStyle = col; c.lineWidth = 2; c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const an = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(x + Math.cos(an) * 6, y + Math.sin(an) * 6); c.lineTo(x + Math.cos(an) * 20, y + Math.sin(an) * 20); c.stroke(); } }
  }
  // distant hills / city
  c.fillStyle = night ? 'rgba(40,48,90,0.8)' : 'rgba(255,255,255,0.35)';
  c.beginPath(); c.moveTo(0, GY - 30);
  for (let x = 0; x <= W; x += 24) c.lineTo(x, GY - 30 - (r() * 26 + (x % 72 === 0 ? 20 : 0)));
  c.lineTo(W, GY); c.lineTo(0, GY); c.fill();
  return { ground: [g1, g2] };
}
function ground(c, cz, cols, sea) {
  if (sea) {
    const g = c.createLinearGradient(0, GY - 20, 0, SH); g.addColorStop(0, cz.time === 'night' ? '#1f3d66' : '#4fb3e0'); g.addColorStop(1, cz.time === 'night' ? '#0f2140' : '#1d7fb8');
    c.fillStyle = g; c.fillRect(0, GY - 20, W, SH - GY + 20);
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5;
    for (let y = GY - 10; y < SH; y += 9) { c.beginPath(); for (let x = 0; x < W; x += 30) { c.moveTo(x + (y % 18), y); c.quadraticCurveTo(x + 8 + (y % 18), y - 3, x + 16 + (y % 18), y); } c.stroke(); }
    return;
  }
  const g = c.createLinearGradient(0, GY, 0, SH); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
  c.fillStyle = g; c.fillRect(0, GY, W, SH - GY);
  c.fillStyle = 'rgba(120,120,130,0.25)'; c.fillRect(0, GY + 22, W, 14); // pavement
}

// ---------- parts ----------
function windowAt(c, x, y, w, h, cz, glow, lit) {
  const trim = E.opt('trim', cz.trim).color || '#fff', glass = E.opt('glass', cz.glass || 'clear').color;
  const style = cz.windows || 'classic', sh = cz.shutters && cz.shutters !== 'none' ? E.opt('shutters', cz.shutters).color : null;
  const g = style === 'tinted' ? '#3f4a5a' : glass;
  const path = () => {
    c.beginPath();
    if (style === 'arched') { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); }
    else if (style === 'round') c.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    else c.roundRect(x, y, w, h, 2);
  };
  if (sh && style !== 'round' && style !== 'wide') { rr(c, x - w * 0.45 - 2, y, w * 0.45, h, 1, sh); rr(c, x + w + 2, y, w * 0.45, h, 1, sh); c.strokeStyle = shade(sh, -0.25); c.lineWidth = 1; for (let k = 4; k < h; k += 4) { c.beginPath(); c.moveTo(x - w * 0.45, y + k); c.lineTo(x - 2, y + k); c.moveTo(x + w + 2, y + k); c.lineTo(x + w + 2 + w * 0.45, y + k); c.stroke(); } }
  path(); c.fillStyle = g; c.fill(); c.strokeStyle = trim; c.lineWidth = 2; c.stroke();
  c.save(); path(); c.clip(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(x, y + h * 0.7); c.lineTo(x + w * 0.6, y); c.lineTo(x + w * 0.85, y); c.lineTo(x, y + h); c.fill(); c.restore();
  if (style === 'classic' || style === 'tall') { c.strokeStyle = trim; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); if (style === 'classic') { c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); } c.stroke(); }
  if (lit) glow.push(cc => { cc.save(); path.call(null); cc.fillStyle = 'rgba(255,214,120,0.85)'; cc.fill(); cc.restore(); });
}
function door(c, x, y, w, h, cz) {
  const col = E.opt('door', cz.door || 'wood').color, trim = E.opt('trim', cz.trim).color;
  rr(c, x - 3, y - 3, w + 6, h + 3, 3, trim);
  rr(c, x, y, w, h, 2, col);
  c.strokeStyle = shade(col, -0.25); c.lineWidth = 1; c.strokeRect(x + 4, y + 5, w - 8, h * 0.35); c.strokeRect(x + 4, y + h * 0.5, w - 8, h * 0.4);
  circ(c, x + w - 5, y + h * 0.55, 1.6, '#e8c35a');
}
function awning(c, x, y, w, cz) {
  if (!cz.awning || cz.awning === 'none') return;
  const col = E.opt('awning', cz.awning).color, stripes = !['black', 'white'].includes(cz.awning);
  const n = Math.max(4, Math.round(w / 14));
  for (let i = 0; i < n; i++) poly(c, [[x + (i * w) / n, y], [x + ((i + 1) * w) / n, y], [x + ((i + 1) * w) / n + 4, y + 16], [x + (i * w) / n + 4, y + 16]], stripes && i % 2 ? '#fdfdfd' : col);
  c.fillStyle = col; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x + ((i + 0.5) * w) / n + 4, y + 16, w / n / 2, 0, Math.PI); c.fill(); }
}
function sign(c, x, y, w, name, cz, glow) {
  if (!cz.sign || cz.sign === 'none') return;
  const col = E.opt('sign', cz.sign).color;
  rr(c, x, y, w, 20, 4, '#2a2a30');
  c.font = F(800, 12); let s = name.toUpperCase(); while (c.measureText(s).width > w - 10 && s.length > 2) s = s.slice(0, -2) + '…';
  text(c, s, x + w / 2, y + 14.5, F(800, 12), col, 'center');
  glow.push(cc => { cc.save(); cc.shadowColor = col; cc.shadowBlur = 14; text(cc, s, x + w / 2, y + 14.5, F(800, 12), col, 'center'); cc.restore(); });
}
function flag(c, x, y, cz) {
  if (!cz.flag || cz.flag === 'none') return;
  c.strokeStyle = '#6e6e73'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 34); c.stroke();
  const fx = x + 1, fy = y - 34, fw = 24, fh = 15;
  const draw = {
    montpellier: () => { rr(c, fx, fy, fw, fh, 1, '#ffffff'); rr(c, fx, fy, fw, fh / 2, 1, '#d92b2b'); circ(c, fx + fw / 2, fy + fh * 0.72, 3, '#d92b2b'); },
    occitanie: () => { rr(c, fx, fy, fw, fh, 1, '#c8102e'); c.fillStyle = '#ffcc33'; c.fillRect(fx + fw / 2 - 1.5, fy + 2, 3, fh - 4); c.fillRect(fx + 4, fy + fh / 2 - 1.5, fw - 8, 3); },
    france: () => { rr(c, fx, fy, fw, fh, 1, '#ffffff'); c.fillStyle = '#2f4fa8'; c.fillRect(fx, fy, fw / 3, fh); c.fillStyle = '#e03131'; c.fillRect(fx + (2 * fw) / 3, fy, fw / 3, fh); },
    pirate: () => { rr(c, fx, fy, fw, fh, 1, '#1d1d1f'); circ(c, fx + fw / 2, fy + fh / 2 - 1, 3.5, '#fff'); },
    rainbow: () => ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'].forEach((col, i) => { c.fillStyle = col; c.fillRect(fx, fy + (i * fh) / 6, fw, fh / 6 + 0.5); }),
    white: () => rr(c, fx, fy, fw, fh, 1, '#f5f5f5', '#d0d0d0'),
  };
  (draw[cz.flag] || draw.white)();
}
function palm(c, x, y, s = 1) {
  c.strokeStyle = '#8a6a44'; c.lineWidth = 4 * s; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 8 * s, y - 30 * s, x + 4 * s, y - 56 * s); c.stroke();
  c.fillStyle = '#3f9a52';
  for (let i = 0; i < 6; i++) { const a = -Math.PI + (i / 5) * Math.PI; c.beginPath(); c.ellipse(x + 4 * s + Math.cos(a) * 14 * s, y - 56 * s + Math.sin(a) * 6 * s + 4 * s, 16 * s, 4 * s, a, 0, Math.PI * 2); c.fill(); }
}
function tree(c, kind, x, y) {
  if (kind === 'palms') return palm(c, x, y);
  if (kind === 'olives') { c.fillStyle = '#7a5a3a'; c.fillRect(x - 2, y - 22, 4, 22); circ(c, x, y - 30, 14, '#8fa67a'); circ(c, x - 9, y - 26, 9, '#9db588'); circ(c, x + 9, y - 27, 9, '#879e72'); return; }
  if (kind === 'cypress') { poly(c, [[x, y - 64], [x + 8, y - 20], [x + 6, y], [x - 6, y], [x - 8, y - 20]], '#2f5f3a'); return; }
  if (kind === 'hedge') { rr(c, x - 18, y - 16, 36, 16, 8, '#4f8f4a'); return; }
}
function garden(c, cz, left, right, r) {
  const g = cz.garden;
  if (!g || g === 'none') return;
  c.fillStyle = '#7cc46b'; if (g !== 'lavender') c.fillRect(0, GY, W, 6);
  if (g === 'lawn') return;
  if (g === 'flowers' || g === 'lavender') {
    for (const [a, b] of [[8, left - 6], [right + 6, W - 8]]) for (let x = a; x < b; x += 6) for (let row = 0; row < 3; row++) circ(c, x + (row % 2) * 3, GY + 2 + row * 5, 2.2, g === 'lavender' ? (row % 2 ? '#9b7fd4' : '#b39ddb') : ['#ff6b9a', '#ffd43b', '#ffffff', '#ff922b'][(x + row) % 4]);
    return;
  }
  for (const x of [left - 26, left - 62, right + 26, right + 62]) if (x > 10 && x < W - 10) tree(c, g, x, GY + 4);
}
function lights(c, cz, x0, x1, top, glow) {
  const l = cz.lights;
  if (!l || l === 'none') return;
  if (l === 'string') {
    const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([x0 + (x1 - x0) * t, top + Math.sin(t * Math.PI * 3) ** 2 * 10]); }
    c.strokeStyle = '#555'; c.lineWidth = 1; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    const cols = ['#ffd43b', '#ff6b9a', '#4dabf7', '#69db7c'];
    pts.forEach(([x, y], i) => { circ(c, x, y + 3, 2.5, cols[i % 4]); glow.push(cc => { cc.save(); cc.shadowColor = cols[i % 4]; cc.shadowBlur = 10; circ(cc, x, y + 3, 2.8, cols[i % 4]); cc.restore(); }); });
  }
  if (l === 'lanterns') for (const x of [x0 + 8, x1 - 8]) { c.fillStyle = '#333'; c.fillRect(x - 1, GY - 40, 2, 40); rr(c, x - 5, GY - 50, 10, 12, 3, '#ffd98a'); glow.push(cc => { const h = cc.createRadialGradient(x, GY - 44, 0, x, GY - 44, 26); h.addColorStop(0, 'rgba(255,214,120,0.7)'); h.addColorStop(1, 'rgba(255,214,120,0)'); cc.fillStyle = h; cc.fillRect(x - 26, GY - 70, 52, 52); }); }
  if (l === 'neon') glow.push(cc => { cc.save(); cc.shadowColor = '#ff4fd8'; cc.shadowBlur = 18; cc.fillStyle = '#ff7be3'; cc.fillRect(x0, GY - 3, x1 - x0, 3); cc.restore(); });
  if (l === 'spot') for (const x of [x0 + 10, x1 - 10]) glow.push(cc => { const g = cc.createLinearGradient(x, GY, x, 0); g.addColorStop(0, 'rgba(255,250,210,0.55)'); g.addColorStop(1, 'rgba(255,250,210,0)'); cc.fillStyle = g; cc.beginPath(); cc.moveTo(x - 3, GY); cc.lineTo(x + (x < W / 2 ? -60 : 60), 0); cc.lineTo(x + (x < W / 2 ? -20 : 20), 0); cc.closePath(); cc.fill(); });
}
function terrace(c, cz, x0, x1) {
  const t = cz.terrace;
  if (!t || t === 'none') return;
  const xs = [x1 + 14, x1 + 52, x0 - 50].filter(x => x > 8 && x < W - 40);
  for (const x of xs) {
    if (t === 'tables') { rr(c, x, GY + 6, 26, 3, 1, '#ffffff'); c.fillStyle = '#6e6e73'; c.fillRect(x + 12, GY + 9, 2, 12); rr(c, x - 6, GY + 12, 7, 9, 2, '#d64541'); rr(c, x + 25, GY + 12, 7, 9, 2, '#d64541'); }
    if (t === 'loungers') poly(c, [[x, GY + 18], [x + 30, GY + 18], [x + 30, GY + 14], [x + 6, GY + 14], [x, GY + 6]], '#f4f1ea', '#c9c3b5');
    if (t === 'parasols') { c.fillStyle = '#6e6e73'; c.fillRect(x + 12, GY - 14, 2, 34); poly(c, [[x - 6, GY - 10], [x + 13, GY - 24], [x + 32, GY - 10]], '#ff922b'); }
    if (t === 'bbq') { rr(c, x + 4, GY + 4, 22, 10, 5, '#2a2a2e'); c.fillStyle = '#2a2a2e'; c.fillRect(x + 8, GY + 14, 2, 8); c.fillRect(x + 20, GY + 14, 2, 8); c.fillStyle = 'rgba(200,200,200,0.6)'; circ(c, x + 14, GY - 4, 4, 'rgba(220,220,220,0.6)'); }
  }
}
function vehicle(c, cz, x, glow) {
  const v = cz.vehicle;
  if (!v || v === 'none') return;
  const col = E.opt('vehicleColor', cz.vehicleColor || 'red').color, y = GY + 30;
  const wheel = (wx, r = 5) => { circ(c, wx, y, r, '#1d1d1f'); circ(c, wx, y, r * 0.45, '#aeb2bb'); };
  if (v === 'heli') {
    c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y - 4, 22, 0, Math.PI * 2); c.stroke(); text(c, 'H', x, y + 1, F(800, 14), '#ffffff', 'center');
    rr(c, x - 22, y - 26, 34, 16, 8, col); poly(c, [[x + 10, y - 22], [x + 34, y - 20], [x + 34, y - 16], [x + 10, y - 14]], col);
    rr(c, x - 18, y - 24, 12, 8, 4, '#bfe0f2'); c.fillStyle = '#333'; c.fillRect(x - 4, y - 32, 2, 6); c.fillRect(x - 30, y - 33, 54, 2); c.fillRect(x - 16, y - 10, 2, 6); c.fillRect(x + 2, y - 10, 2, 6); c.fillRect(x - 22, y - 5, 30, 2);
    return;
  }
  if (v === 'scooter') { wheel(x - 10, 5); wheel(x + 12, 5); poly(c, [[x - 12, y - 4], [x + 8, y - 4], [x + 12, y - 16], [x + 6, y - 16], [x + 2, y - 8], [x - 12, y - 8]], col); rr(c, x - 10, y - 12, 12, 4, 2, '#2a2a2e'); return; }
  const shapes = {
    city: { len: 46, body: [[0, -6], [46, -6], [46, -14], [36, -16], [30, -26], [10, -26], [4, -16], [0, -14]] },
    sports: { len: 58, body: [[0, -6], [58, -6], [58, -12], [44, -14], [34, -22], [16, -22], [6, -14], [0, -12]] },
    super: { len: 62, body: [[0, -6], [62, -6], [62, -10], [48, -12], [36, -19], [20, -19], [6, -12], [0, -11]], spoiler: true },
    limo: { len: 96, body: [[0, -6], [96, -6], [96, -14], [84, -16], [78, -26], [16, -26], [8, -16], [0, -14]] },
  }[v];
  const x0 = x - shapes.len / 2;
  poly(c, shapes.body.map(([a, b]) => [x0 + a, y + b]), col);
  const top = Math.min(...shapes.body.map(p => p[1]));
  poly(c, [[x0 + shapes.len * 0.28, y + top + 3], [x0 + shapes.len * 0.62, y + top + 3], [x0 + shapes.len * 0.7, y - 13], [x0 + shapes.len * 0.22, y - 13]], '#bfe0f2');
  if (shapes.spoiler) { c.fillStyle = shade(col, -0.3); c.fillRect(x0 - 2, y - 15, 10, 2); c.fillRect(x0 + 3, y - 13, 2, 3); }
  wheel(x0 + shapes.len * 0.18); wheel(x0 + shapes.len * 0.82);
  glow.push(cc => { cc.save(); cc.shadowColor = '#fff3b0'; cc.shadowBlur = 8; circ(cc, x0 + shapes.len - 2, y - 10, 2, '#fff7cc'); cc.restore(); });
}
function pool(c, cz, x, glow) {
  const p = cz.pool;
  if (!p || p === 'none') return;
  const y = GY + 8;
  const water = c.createLinearGradient(0, y, 0, y + 18); water.addColorStop(0, '#7fe0ff'); water.addColorStop(1, '#2fa8e0');
  c.save();
  if (p === 'jacuzzi') { c.beginPath(); c.ellipse(x, y + 8, 24, 8, 0, 0, Math.PI * 2); c.fillStyle = '#e9e4da'; c.fill(); c.beginPath(); c.ellipse(x, y + 8, 19, 5.5, 0, 0, Math.PI * 2); c.fillStyle = water; c.fill(); for (let i = 0; i < 6; i++) circ(c, x - 12 + i * 5, y + 7 + (i % 2), 1.3, '#ffffff'); }
  else if (p === 'lagoon') { c.beginPath(); c.ellipse(x, y + 8, 50, 11, 0, 0, Math.PI * 2); c.fillStyle = '#f0e0b0'; c.fill(); c.beginPath(); c.ellipse(x, y + 8, 44, 8, 0, 0, Math.PI * 2); c.fillStyle = water; c.fill(); }
  else { const w = p === 'infinity' ? 110 : 76; rr(c, x - w / 2 - 3, y - 3, w + 6, 20, 3, '#efe9dd'); rr(c, x - w / 2, y, w, 14, 2, water); if (p === 'infinity') { c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x - w / 2, y + 13, w, 1.5); } c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x - w / 2 + 8 + k * 18, y + 6); c.lineTo(x - w / 2 + 18 + k * 18, y + 6); c.stroke(); } }
  c.restore();
  glow.push(cc => { if (cz.time !== 'night') return; cc.save(); cc.globalAlpha = 0.5; cc.shadowColor = '#3fd0ff'; cc.shadowBlur = 16; cc.fillStyle = '#5fdcff'; cc.fillRect(x - 30, y + 4, 60, 6); cc.restore(); });
}

// ---------- families ----------
function roofShape(c, cz, x0, x1, top, glow) {
  const rc = E.opt('roofColor', cz.roofColor || 'terracotta').color, w = x1 - x0, style = cz.roof || 'gable';
  if (style === 'flat' || style === 'green') { rr(c, x0 - 4, top - 8, w + 8, 8, 2, style === 'green' ? '#5f9e4a' : shade(rc, 0.1)); if (style === 'green') for (let x = x0; x < x1; x += 9) circ(c, x + 4, top - 9, 4, '#4f8f3a'); return top - 8; }
  if (style === 'slant') { poly(c, [[x0 - 8, top], [x1 + 8, top], [x1 + 8, top - 40], [x0 - 8, top - 12]], rc); return top - 40; }
  if (style === 'hip') { poly(c, [[x0 - 10, top], [x1 + 10, top], [x1 - w * 0.22, top - 40], [x0 + w * 0.22, top - 40]], rc); return top - 40; }
  if (style === 'mansard') {
    poly(c, [[x0 - 8, top], [x1 + 8, top], [x1 - 6, top - 34], [x0 + 6, top - 34]], rc);
    for (let x = x0 + 22; x < x1 - 20; x += 46) { rr(c, x, top - 30, 18, 20, 2, shade(rc, -0.15)); windowAt(c, x + 3, top - 26, 12, 14, cz, glow, cz.time === 'night'); }
    return top - 34;
  }
  const peak = top - Math.min(64, w * 0.32);
  poly(c, [[x0 - 12, top], [x1 + 12, top], [(x0 + x1) / 2, peak]], rc);
  if (style === 'tiles') { c.strokeStyle = shade(rc, -0.2); c.lineWidth = 1; for (let y = top - 6; y > peak + 4; y -= 6) { const t = (top - y) / (top - peak), half = (w / 2 + 12) * (1 - t); c.beginPath(); c.moveTo((x0 + x1) / 2 - half, y); c.lineTo((x0 + x1) / 2 + half, y); c.stroke(); } }
  return peak;
}

function drawHouse(c, t, cz, cx, glow, scale = 1, name) {
  const w = t.width * scale, sH = 46 * scale, n = t.storeys || 1;
  const x0 = cx - w / 2, x1 = cx + w / 2, top = GY - n * sH;
  const fc = E.opt('facade', cz.facade).color;
  if (t.towers) for (const tx of [x0 - 18, x1 - 22]) { rr(c, tx, top - 30, 40, GY - top + 30, 3, shade(fc, -0.08)); poly(c, [[tx - 4, top - 30], [tx + 44, top - 30], [tx + 20, top - 78]], E.opt('roofColor', cz.roofColor).color); windowAt(c, tx + 13, top - 10, 14, 22, { ...cz, windows: 'arched', shutters: 'none' }, glow, cz.time === 'night'); }
  rr(c, x0, top, w, GY - top, 2, fc);
  c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(x0, top, w, 5);
  const roofTop = roofShape(c, cz, x0, x1, top, glow);
  const cols = Math.max(2, Math.floor(w / (48 * scale)));
  const r = rng(t.width + n);
  for (let s = 0; s < n; s++) for (let i = 0; i < cols; i++) {
    const wx = x0 + ((i + 0.5) * w) / cols - 9 * scale, wy = top + s * sH + 10 * scale;
    if (s === n - 1 && Math.abs(wx + 9 * scale - cx) < 22 * scale) continue;
    const ww = (cz.windows === 'wide' ? 30 : 18) * scale;
    windowAt(c, wx - (ww - 18 * scale) / 2, wy, ww, (cz.windows === 'tall' && s === n - 1 ? 30 : 24) * scale, cz, glow, cz.time === 'night' && r() > 0.35);
  }
  door(c, cx - 11 * scale, GY - 34 * scale, 22 * scale, 34 * scale, cz);
  awning(c, cx - 26 * scale, GY - 44 * scale, 52 * scale, cz);
  flag(c, x1 - 14, roofTop + 4, cz);
  return { x0, x1, top: roofTop };
}

function drawTower(c, t, cz, cx, glow, name) {
  const n = t.floors, w = t.width, fh = Math.min(26, 190 / n);
  const x0 = cx - w / 2, x1 = cx + w / 2, top = GY - n * fh;
  const fc = E.opt('facade', cz.facade).color, trim = E.opt('trim', cz.trim).color;
  rr(c, x0, top, w, GY - top, 2, fc);
  c.fillStyle = shade(fc, -0.12); c.fillRect(x1 - 10, top, 10, GY - top);
  rr(c, x0 - 4, top - 6, w + 8, 6, 2, trim);
  const r = rng(n * 31 + w);
  if (fh < 14) { // glass curtain wall
    const glass = E.opt('glass', cz.glass || 'blue').color;
    for (let x = x0 + 6; x < x1 - 12; x += 12) for (let y = top + 4; y < GY - 20; y += fh) { rr(c, x, y, 9, fh - 2, 1, glass); if (cz.time === 'night' && r() > 0.45) { const xx = x, yy = y; glow.push(cc => rr(cc, xx, yy, 9, fh - 2, 1, 'rgba(255,214,120,0.85)')); } }
  } else {
    const cols = Math.max(2, Math.floor(w / 34));
    for (let f = 0; f < n; f++) for (let i = 0; i < cols; i++) {
      const wx = x0 + ((i + 0.5) * (w - 10)) / cols - 8, wy = top + f * fh + 4;
      if (f === n - 1 && i === Math.floor(cols / 2)) continue;
      windowAt(c, wx, wy, 16, fh - 9, cz, glow, cz.time === 'night' && r() > 0.4);
      if (f < n - 1 && f > 0) { c.strokeStyle = trim; c.lineWidth = 1.2; c.beginPath(); c.moveTo(wx - 5, wy + fh - 7); c.lineTo(wx + 21, wy + fh - 7); for (let k = 0; k <= 26; k += 5) { c.moveTo(wx - 5 + k, wy + fh - 7); c.lineTo(wx - 5 + k, wy + fh - 13); } c.stroke(); }
    }
  }
  door(c, cx - 11, GY - 28, 22, 28, cz);
  if (t.rooftop) { lights(c, { lights: 'string' }, x0, x1, top - 30, glow); for (const x of [x0 + 20, x1 - 40]) { c.fillStyle = '#6e6e73'; c.fillRect(x + 10, top - 26, 2, 20); poly(c, [[x - 4, top - 22], [x + 11, top - 34], [x + 26, top - 22]], '#ff922b'); } }
  if (t.spire) { poly(c, [[cx - 10, top - 6], [cx + 10, top - 6], [cx, top - 40]], trim); c.fillStyle = '#9aa0a6'; c.fillRect(cx - 1, top - 70, 2, 32); glow.push(cc => { cc.save(); cc.shadowColor = '#ff4d4d'; cc.shadowBlur = 10; circ(cc, cx, top - 70, 2.5, '#ff4d4d'); cc.restore(); }); }
  sign(c, cx - 50, GY - 52, 100, name, cz, glow);
  flag(c, x0 + 12, top - 6, cz);
  return { x0, x1, top };
}

function drawShop(c, t, cz, cx, glow, name) {
  const n = t.storeys || 1, w = t.width, gH = 62, uH = 44;
  const x0 = cx - w / 2, x1 = cx + w / 2, top = GY - gH - (n - 1) * uH;
  const fc = E.opt('facade', cz.facade).color, glass = E.opt('glass', cz.glass || 'clear').color;
  rr(c, x0, top, w, GY - top, 2, fc);
  const r = rng(w + n);
  for (let s = 0; s < n - 1; s++) { const cols = Math.max(2, Math.floor(w / 42)); for (let i = 0; i < cols; i++) windowAt(c, x0 + ((i + 0.5) * w) / cols - 9, top + s * uH + 10, 18, 24, cz, glow, cz.time === 'night' && r() > 0.3); }
  // storefront
  const sy = GY - gH + 26;
  rr(c, x0 + 8, sy, w - 16, gH - 26, 2, shade(fc, -0.18));
  const panes = Math.max(2, Math.floor((w - 60) / 46));
  for (let i = 0; i < panes; i++) { const px = x0 + 14 + i * ((w - 28) / panes), pw = (w - 28) / panes - 8; if (Math.abs(px + pw / 2 - cx) < 20) continue; rr(c, px, sy + 6, pw, gH - 38, 2, glass, E.opt('trim', cz.trim).color, 2); if (cz.time === 'night') glow.push(cc => rr(cc, px, sy + 6, pw, gH - 38, 2, 'rgba(255,214,140,0.8)')); }
  door(c, cx - 12, GY - 34, 24, 34, cz);
  awning(c, x0 + 10, sy - 2, w - 20, cz);
  sign(c, cx - Math.min(80, w / 2 - 12), GY - gH + 2, Math.min(160, w - 24), name, cz, glow);
  const roofTop = cz.roof && cz.roof !== 'flat' ? roofShape(c, cz, x0, x1, top, glow) : (rr(c, x0 - 3, top - 6, w + 6, 6, 2, E.opt('trim', cz.trim).color), top - 6);
  flag(c, x1 - 14, roofTop, cz);
  return { x0, x1, top: roofTop };
}

function drawStadium(c, t, cz, cx, glow, name) {
  const w = t.width, x0 = cx - w / 2, x1 = cx + w / 2, top = GY - 110;
  const fc = E.opt('facade', cz.facade).color, trim = E.opt('trim', cz.trim).color;
  for (const fx of [x0 + 10, x1 - 10]) { c.fillStyle = '#8e8e93'; c.fillRect(fx - 2, top - 70, 4, 180); rr(c, fx - 14, top - 84, 28, 14, 2, '#d0d0d5'); glow.push(cc => { const g = cc.createRadialGradient(fx, top - 77, 0, fx, top - 77, 60); g.addColorStop(0, 'rgba(255,255,230,0.8)'); g.addColorStop(1, 'rgba(255,255,230,0)'); cc.fillStyle = g; cc.fillRect(fx - 60, top - 137, 120, 120); }); }
  c.beginPath(); c.moveTo(x0, GY); c.lineTo(x0 + 16, top + 10); c.quadraticCurveTo(cx, top - 26, x1 - 16, top + 10); c.lineTo(x1, GY); c.closePath(); c.fillStyle = fc; c.fill();
  c.strokeStyle = trim; c.lineWidth = 5; c.beginPath(); c.moveTo(x0 + 12, top + 14); c.quadraticCurveTo(cx, top - 22, x1 - 12, top + 14); c.stroke();
  const glass = E.opt('glass', cz.glass || 'clear').color;
  for (let i = 0; i < 9; i++) { const ax = x0 + 30 + i * ((w - 60) / 8) - 12; c.beginPath(); c.moveTo(ax, GY); c.lineTo(ax, GY - 34); c.arc(ax + 12, GY - 34, 12, Math.PI, 0); c.lineTo(ax + 24, GY); c.closePath(); c.fillStyle = glass; c.fill(); c.strokeStyle = trim; c.lineWidth = 2; c.stroke(); }
  sign(c, cx - 80, top + 24, 160, name, cz, glow);
  flag(c, cx, top - 14, cz);
  return { x0, x1, top };
}

function drawYacht(c, t, cz, cx, glow, name) {
  const w = t.width, x0 = cx - w / 2, x1 = cx + w / 2, wl = GY + 6;
  const fc = E.opt('facade', cz.facade).color, trim = E.opt('trim', cz.trim).color, glass = E.opt('glass', cz.glass || 'dark').color;
  poly(c, [[x0, wl - 34], [x1 + 20, wl - 40], [x1 - 20, wl + 6], [x0 + 20, wl + 6]], fc);
  c.fillStyle = trim; c.fillRect(x0 + 8, wl - 16, w - 10, 4);
  poly(c, [[x0 + 40, wl - 34], [x1 - 30, wl - 38], [x1 - 60, wl - 62], [x0 + 60, wl - 60]], shade(fc, 0.05));
  rr(c, x0 + 70, wl - 56, w - 150, 14, 4, glass);
  poly(c, [[x0 + 90, wl - 60], [x1 - 80, wl - 62], [x1 - 100, wl - 82], [x0 + 110, wl - 80]], shade(fc, 0.08));
  rr(c, x0 + 116, wl - 78, w - 230, 12, 4, glass);
  c.fillStyle = '#9aa0a6'; c.fillRect(cx + 10, wl - 110, 3, 30);
  for (let i = 0; i < 8; i++) circ(c, x0 + 40 + i * 30, wl - 24, 3.5, glass);
  if (cz.pool && cz.pool !== 'none') rr(c, x0 + 22, wl - 40, 40, 6, 2, '#5fdcff');
  if (cz.time === 'night') glow.push(cc => { rr(cc, x0 + 70, wl - 56, w - 150, 14, 4, 'rgba(255,214,140,0.85)'); rr(cc, x0 + 116, wl - 78, w - 230, 12, 4, 'rgba(255,214,140,0.85)'); });
  if (cz.lights === 'neon') glow.push(cc => { cc.save(); cc.shadowColor = '#3fd0ff'; cc.shadowBlur = 20; cc.fillStyle = '#7fe6ff'; cc.fillRect(x0 + 20, wl + 4, w - 40, 3); cc.restore(); });
  else lights(c, cz, x0 + 40, x1 - 40, wl - 112, glow);
  sign(c, x0 + 30, wl - 12, 120, name, cz, glow);
  flag(c, x0 + 10, wl - 34, cz);
  return { x0, x1, top: wl - 110 };
}

function drawIsland(c, t, cz, cx, glow, name) {
  c.beginPath(); c.ellipse(cx, GY + 4, 220, 22, 0, Math.PI, 0); c.fillStyle = '#f0dca8'; c.fill();
  c.fillStyle = '#7cc46b'; c.beginPath(); c.ellipse(cx, GY + 2, 190, 14, 0, Math.PI, 0); c.fill();
  const b = drawHouse(c, t, cz, cx - 30, glow, 0.85, name);
  for (const x of [cx - 190, cx - 150, cx + 120, cx + 175]) palm(c, x, GY + 2, 0.9);
  return b;
}

// ---------- render ----------
async function render(p, { owner, tenant } = {}) {
  const t = E.TYPES[p.type], cz = { ...E.defaults(p.type), ...p.custom };
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  const r = rng(p.id * 7 + 3), glow = [];
  const { ground: gcol } = sky(ctx, cz, r);
  const sea = t.family === 'yacht' || t.family === 'island';
  ground(ctx, cz, gcol, sea);
  const name = E.label(p);
  const cx = t.family === 'shop' || t.family === 'stadium' || sea ? W / 2 : W / 2 - 10;
  const draw = { house: drawHouse, tower: drawTower, shop: drawShop, stadium: drawStadium, yacht: drawYacht, island: drawIsland }[t.family];
  const b = t.family === 'house' ? drawHouse(ctx, t, cz, cx, glow, 1, name) : draw(ctx, t, cz, cx, glow, name);
  if (!sea) garden(ctx, cz, b.x0, b.x1, r);
  if (t.family !== 'yacht') lights(ctx, cz, b.x0, b.x1, Math.max(b.top + 20, GY - 120), glow);
  if (!sea || t.family === 'island') terrace(ctx, cz, b.x0, b.x1);
  if (t.family !== 'yacht') pool(ctx, cz, t.family === 'island' ? W / 2 + 70 : Math.max(70, b.x0 - 40), glow);
  if (t.family !== 'yacht') vehicle(ctx, cz, Math.min(W - 50, b.x1 + 40), glow);
  // time of day overlay, then lights on top
  const tint = { night: 'rgba(10,16,48,0.45)', sunset: 'rgba(255,120,60,0.12)', dawn: 'rgba(255,160,200,0.10)' }[cz.time];
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, W, SH); }
  for (const g of glow) g(ctx);

  // info bar
  const cat = E.CATS[t.cat];
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, SH, W, H - SH);
  ctx.fillStyle = '#e5e5ea'; ctx.fillRect(0, SH, W, 1);
  ctx.font = F(800, 16); const valW = ctx.measureText(compact(E.value(p))).width;
  text(ctx, name, 16, SH + 25, F(800, 16), '#1d1d1f', 'left', W - 48 - valW);
  text(ctx, `#${p.id} · ${t.name === name ? cat.label : t.name} · ${owner || 'Proprio inconnu'}${tenant ? ` · loué par ${tenant}` : ''}`, 16, SH + 45, F(500, 11), '#6e6e73', 'left', W - 44 - (ctx.font = F(700, 12), ctx.measureText(`+${compact(E.perHour(p))}/h`).width));
  text(ctx, `${compact(E.value(p))}`, W - 16, SH + 25, F(800, 16), '#1d1d1f', 'right');
  text(ctx, `+${compact(E.perHour(p))}/h`, W - 16, SH + 45, F(700, 12), '#16b364', 'right');
  return new AttachmentBuilder(await c.encode('png'), { name: `property-${p.id}.png` });
}

module.exports = { render };
