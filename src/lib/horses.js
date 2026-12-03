// Horses: breeds, coats, drawing, race simulation and the animated race GIF.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
require('./cards'); // registers Inter
const { fmtNum } = require('./util');

const F = (w, s) => `${w} ${s}px Inter`;
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = a => a[Math.floor(Math.random() * a.length)];

// ---------- data ----------
const BREEDS = {
  pony: { name: 'Poney', price: 2500, speed: 35, stamina: 40, cap: 60 },
  quarter: { name: 'Quarter Horse', price: 10000, speed: 52, stamina: 45, cap: 72 },
  mustang: { name: 'Mustang', price: 25000, speed: 58, stamina: 60, cap: 80 },
  arabian: { name: 'Pur-sang arabe', price: 60000, speed: 68, stamina: 75, cap: 88 },
  thoroughbred: { name: 'Pur-sang anglais', price: 150000, speed: 80, stamina: 68, cap: 95 },
  akhalteke: { name: 'Akhal-Téké', price: 400000, speed: 88, stamina: 88, cap: 100 },
};
const COATS = [
  { name: 'Bai', body: '#9a5b2e', mane: '#2e1d14', leg: '#3a2418' },
  { name: 'Alezan', body: '#c4703a', mane: '#8a4220', leg: '#a85a2c' },
  { name: 'Noir', body: '#34303a', mane: '#141216', leg: '#1d1a20' },
  { name: 'Gris', body: '#bfc2ca', mane: '#7d808a', leg: '#8f929c' },
  { name: 'Palomino', body: '#e8bf68', mane: '#fff6df', leg: '#d4a650' },
  { name: 'Blanc', body: '#f5f2eb', mane: '#d6cfc2', leg: '#e2ddd3' },
  { name: 'Isabelle', body: '#cfae7a', mane: '#4a3423', leg: '#4a3423' },
  { name: 'Pie', body: '#f5f2eb', mane: '#5a3a26', leg: '#5a3a26', spots: '#7a4a2c' },
  { name: 'Appaloosa', body: '#ece6da', mane: '#3b3640', leg: '#6b6470', dots: '#3b3640' },
];
const SILKS = ['#ff6b9a', '#4dabf7', '#ffc145', '#51cf66', '#9775fa', '#ff922b', '#15aabf', '#fa5252', '#364fc7', '#94d82d'];
const NPC_NAMES = ['Comet', 'Biscuit', 'Thunder Road', 'Lucky Star', 'Midnight', 'Pepper', 'Blue Moon', 'Rocket', 'Sundance', 'Maple', 'Storm Chaser', 'Velvet', 'Ginger Snap', 'Nova', 'Wild Card', 'Old Faithful', 'Flash', 'Marble', 'Cinnamon', 'Northwind'];

function newHorse(breedKey, name) {
  const b = BREEDS[breedKey];
  return {
    breed: breedKey, name: name || pickOne(NPC_NAMES), coat: Math.floor(Math.random() * COATS.length), silk: pickOne(SILKS),
    speed: b.speed, stamina: b.stamina, races: 0, wins: 0, earned: 0, trained: 0, bought: Date.now(),
  };
}
function npcField(n, exclude = [], lo = 48, hi = 78) {
  const names = NPC_NAMES.filter(x => !exclude.includes(x)).sort(() => Math.random() - 0.5);
  const silks = SILKS.filter(x => !exclude.includes(x)).sort(() => Math.random() - 0.5);
  return Array.from({ length: n }, (_, i) => ({
    name: names[i], coat: Math.floor(Math.random() * COATS.length), silk: silks[i],
    speed: Math.round(rnd(lo, hi)), stamina: Math.round(rnd(lo, hi)), npc: true,
  }));
}

// ---------- simulation ----------
/** Returns { frames: number[][] (progress 0..1 per lane), order: lane indexes by finish } */
function simulate(field) {
  const pos = field.map(() => 0), done = field.map(() => null), frames = [];
  let step = 0, leaderStep = null;
  while (done.some(d => d === null) && step < 400) {
    step++;
    field.forEach((h, i) => {
      if (done[i] !== null && pos[i] > 104) return;
      let v = 1.9 + h.speed * 0.0028 + Math.random() * 1.4;
      if (pos[i] > 55) v *= 0.93 + h.stamina * 0.0008;
      if (Math.random() < 0.06) v += 1.6;
      pos[i] += v;
      if (pos[i] >= 100 && done[i] === null) done[i] = step * 1000 - (pos[i] - 100) * 10;
    });
    if (leaderStep === null && done.some(d => d !== null)) leaderStep = step;
    if (leaderStep === null || step <= leaderStep + 7) frames.push(pos.map(p => Math.min(p, 104) / 100));
  }
  const order = field.map((_, i) => i).sort((a, b) => done[a] - done[b]);
  return { frames, order };
}

// ---------- drawing ----------
/** Side view horse facing right. (x, y) = nose tip at ground line. phase drives the gallop. */
function drawHorse(ctx, h, x, y, phase, s = 1) {
  const coat = COATS[h.coat] || COATS[0];
  ctx.save();
  ctx.translate(x - 54 * s, y + Math.sin(phase * 2) * 1.2 * s);
  ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // shadow
  ctx.fillStyle = 'rgba(40,70,30,0.16)';
  ctx.beginPath(); ctx.ellipse(26, 1, 22, 3, 0, 0, Math.PI * 2); ctx.fill();

  const leg = (hx, hy, off, back) => {
    const a = Math.sin(phase + off) * 0.55;
    const kx = hx + Math.sin(a) * 8, ky = hy + Math.cos(a) * 8;
    const b = a + (back ? -0.5 : 0.6) * (0.5 + 0.5 * Math.sin(phase + off + 1));
    const fx = kx + Math.sin(b) * 8.5, fy = ky + Math.cos(b) * 8.5;
    ctx.strokeStyle = coat.leg; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, Math.min(fy, 0)); ctx.stroke();
    ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.arc(fx, Math.min(fy, 0), 1.9, 0, Math.PI * 2); ctx.fill();
  };
  // far legs (darker, behind body)
  ctx.globalAlpha = 0.7; leg(16, -16, Math.PI, true); leg(40, -16, 0.4, false); ctx.globalAlpha = 1;

  // tail
  ctx.strokeStyle = coat.mane; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(12, -27);
  ctx.quadraticCurveTo(2, -26 + Math.sin(phase) * 2, -2, -14 + Math.sin(phase * 1.3) * 3); ctx.stroke();

  // body
  ctx.fillStyle = coat.body;
  ctx.beginPath(); ctx.ellipse(29, -23, 19, 10.5, 0, 0, Math.PI * 2); ctx.fill();
  // neck
  ctx.beginPath();
  ctx.moveTo(38, -31); ctx.lineTo(47, -43); ctx.lineTo(53, -40); ctx.lineTo(47, -22); ctx.closePath(); ctx.fill();
  // head
  ctx.save(); ctx.translate(51, -40); ctx.rotate(0.55);
  ctx.beginPath(); ctx.ellipse(4, 0, 9, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(10, 1, 4, 3.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // ear
  ctx.beginPath(); ctx.moveTo(47, -45); ctx.lineTo(48, -50); ctx.lineTo(50, -45); ctx.fill();
  // markings
  if (coat.spots) {
    ctx.fillStyle = coat.spots;
    ctx.beginPath(); ctx.ellipse(22, -26, 7, 5.5, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(36, -21, 5, 4, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  if (coat.dots) {
    ctx.fillStyle = coat.dots;
    for (const [dx, dy] of [[14, -25], [18, -21], [21, -28], [16, -30], [24, -23], [12, -21]]) { ctx.beginPath(); ctx.arc(dx, dy, 1.3, 0, Math.PI * 2); ctx.fill(); }
  }
  // mane
  ctx.strokeStyle = coat.mane; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(39, -32); ctx.quadraticCurveTo(42, -40 + Math.sin(phase) * 1.5, 47, -45); ctx.stroke();
  // eye
  ctx.fillStyle = '#1b1714'; ctx.beginPath(); ctx.arc(51.5, -41.5, 1, 0, Math.PI * 2); ctx.fill();

  // near legs
  leg(19, -17, Math.PI + 0.7, true); leg(42, -17, 1.2, false);

  // saddle cloth + jockey
  ctx.fillStyle = h.silk;
  ctx.beginPath(); ctx.roundRect(23, -33, 13, 8, 2); ctx.fill();
  ctx.save(); ctx.translate(32, -34); ctx.rotate(0.5);
  ctx.beginPath(); ctx.roundRect(-3, -12, 7, 12, 3); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f1c9a5'; ctx.beginPath(); ctx.arc(40, -46, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = h.silk; ctx.beginPath(); ctx.arc(40, -47, 3.4, Math.PI, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f1c9a5'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(38, -40); ctx.lineTo(46, -37); ctx.stroke();

  ctx.restore();
}

function text(ctx, s, x, y, font, color, align = 'left', maxW) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  s = String(s);
  if (maxW) while (ctx.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -2) + '…';
  ctx.fillText(s, x, y);
}

const RW = 480, HEAD = 46, LANE = 40, X0 = 92, X1 = 452;
const laneTop = i => HEAD + i * LANE;

function track(field, title, sub) {
  const H = HEAD + field.length * LANE + 8;
  const c = createCanvas(RW, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, RW, H);
  g.addColorStop(0, '#e9f8d9'); g.addColorStop(1, '#fff3d4');
  x.fillStyle = g; x.fillRect(0, 0, RW, H);
  text(x, title, 16, 28, F(800, 18), '#1d1d1f');
  if (sub) text(x, sub, RW - 16, 28, F(600, 12), '#6e6e73', 'right', 260);
  field.forEach((h, i) => {
    const y = laneTop(i);
    x.fillStyle = i % 2 ? '#c9eaa8' : '#d6f0ba'; x.fillRect(0, y, RW, LANE);
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(0, y, RW, 1.5);
    x.fillStyle = h.silk; x.beginPath(); x.arc(16, y + 15, 9, 0, Math.PI * 2); x.fill();
    text(x, i + 1, 16, y + 19, F(800, 11), '#fff', 'center');
    text(x, h.name, 30, y + 19, F(700, 11), '#2b3a24', 'left', 60);
    text(x, h.owner || (h.npc ? 'Maison' : ''), 30, y + 32, F(500, 9), '#5d6e55', 'left', 60);
  });
  // start + finish
  x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(X0 - 2, HEAD, 2, field.length * LANE);
  for (let yy = HEAD, k = 0; yy < HEAD + field.length * LANE; yy += 6, k++) {
    x.fillStyle = k % 2 ? '#1d1d1f' : '#ffffff'; x.fillRect(X1, yy, 4, 6);
    x.fillStyle = k % 2 ? '#ffffff' : '#1d1d1f'; x.fillRect(X1 + 4, yy, 4, 6);
  }
  return c;
}

function drawFrame(ctx, bg, field, prog, phaseBase) {
  ctx.drawImage(bg, 0, 0);
  field.forEach((h, i) => {
    const nose = X0 + 48 + prog[i] * (X1 - X0 - 48);
    drawHorse(ctx, h, nose, laneTop(i) + LANE - 4, phaseBase + i * 1.7, 0.72);
  });
}

function banner(ctx, field, winner, line, H) {
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(0, HEAD, RW, H - HEAD);
  const w = 300, h = 66, x = (RW - w) / 2, y = HEAD + (H - HEAD - h) / 2;
  ctx.shadowColor = 'rgba(40,60,30,0.18)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = winner.silk; ctx.beginPath(); ctx.arc(x + 32, y + h / 2, 16, 0, Math.PI * 2); ctx.fill();
  text(ctx, field.indexOf(winner) + 1, x + 32, y + h / 2 + 6, F(800, 16), '#fff', 'center');
  text(ctx, `${winner.name} gagne`, x + 58, y + 29, F(800, 17), '#1d1d1f', 'left', w - 70);
  text(ctx, line, x + 58, y + 48, F(500, 12), '#6e6e73', 'left', w - 70);
}

/** Animated race. Returns { file, order, ms } (ms = playback length before the result frame). */
async function raceGif(field, { title = 'Course hippique', sub = '', line = '' } = {}) {
  const { frames, order } = simulate(field);
  const bg = track(field, title, sub);
  const H = bg.height;
  const c = createCanvas(RW, H), ctx = c.getContext('2d');

  // One shared palette, built from a busy frame so every coat and silk is in it.
  drawFrame(ctx, bg, field, frames[Math.floor(frames.length / 2)], 0);
  const sample = ctx.getImageData(0, 0, RW, H).data;
  const palette = quantize(sample, 256);
  const gif = GIFEncoder();
  const add = (delay) => gif.writeFrame(applyPalette(ctx.getImageData(0, 0, RW, H).data, palette), RW, H, { palette, delay, repeat: -1 });

  drawFrame(ctx, bg, field, field.map(() => 0), 0); add(700);
  frames.forEach((p, f) => { drawFrame(ctx, bg, field, p, f * 1.25); add(70); });
  const last = frames[frames.length - 1];
  drawFrame(ctx, bg, field, last, frames.length * 1.25);
  banner(ctx, field, field[order[0]], (typeof line === 'function' ? line(order) : line) || `Couloir ${order[0] + 1}`, H);
  add(4000);
  gif.finish();
  return { file: new AttachmentBuilder(Buffer.from(gif.bytes()), { name: 'race.gif' }), order, ms: 700 + frames.length * 70 };
}

/** Static card for one horse (+horse). */
async function horseCard(h, ownerName) {
  const W = 450, H = 250, c = createCanvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#e9f8d9'); g.addColorStop(1, '#fff0d6');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const rg = x.createRadialGradient(110, 130, 0, 110, 130, 140);
  rg.addColorStop(0, h.silk + '55'); rg.addColorStop(1, h.silk + '00');
  x.fillStyle = rg; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.ellipse(110, 196, 92, 12, 0, 0, Math.PI * 2); x.fill();
  drawHorse(x, h, 196, 196, 0.9, 2.35);

  const b = BREEDS[h.breed] || { name: 'Cheval', cap: 100 };
  const coat = COATS[h.coat] || COATS[0];
  text(x, h.name, 236, 44, F(800, 22), '#1d1d1f', 'left', 200);
  text(x, `${b.name} ${coat.name.toLowerCase()}`, 236, 64, F(500, 12), '#6e6e73', 'left', 200);
  if (ownerName) text(x, `Proprio : ${ownerName}`, 236, 80, F(500, 11), '#8e8e93', 'left', 200);
  const bar = (label, v, y, col) => {
    text(x, label, 236, y, F(600, 11), '#3a3a3c');
    text(x, `${v}/${b.cap}`, 432, y, F(700, 11), '#1d1d1f', 'right');
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.roundRect(236, y + 6, 196, 8, 4); x.fill();
    x.fillStyle = col; x.beginPath(); x.roundRect(236, y + 6, Math.max(8, 196 * v / 100), 8, 4); x.fill();
  };
  bar('Vitesse', h.speed, 112, '#4dabf7');
  bar('Endurance', h.stamina, 144, '#51cf66');
  const stat = (k, v, cx) => { text(x, v, cx, 204, F(800, 16), '#1d1d1f', 'center'); text(x, k, cx, 220, F(500, 10), '#6e6e73', 'center'); };
  x.fillStyle = 'rgba(255,255,255,0.75)'; x.beginPath(); x.roundRect(236, 180, 196, 50, 14); x.fill();
  stat('Courses', h.races, 268); stat('Victoires', h.wins, 334); stat('Gagné', fmtNum(h.earned), 400);
  return new AttachmentBuilder(await c.encode('png'), { name: 'horse.png' });
}

module.exports = { BREEDS, COATS, SILKS, newHorse, npcField, simulate, raceGif, horseCard, drawHorse };
