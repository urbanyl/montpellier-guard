// Animated European roulette for +roulette: the wheel spins, the ball drops into the drawn pocket,
// then the betting table lights up the winning number and the player's bet.
const { createCanvas } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
require('./cards'); // registers Inter

const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const W = 760, H = 380, CX = 188, CY = 190, R = 160;
const RED = '#e5194f', BLK = '#161b33', GRN = '#14b86a', GOLD = '#ffd27a';
const F = (w, s) => `${w} ${s}px Inter`;
const colOf = n => (n === 0 ? GRN : REDS.has(n) ? RED : BLK);

let bgc, wheelc;
function background() {
  if (bgc) return bgc;
  bgc = createCanvas(W, H); const x = bgc.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141a3a'); g.addColorStop(1, '#1d2a66');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // wheel bowl
  x.beginPath(); x.arc(CX, CY, R + 14, 0, Math.PI * 2); x.fillStyle = '#26305e'; x.fill();
  x.beginPath(); x.arc(CX, CY, R + 6, 0, Math.PI * 2); x.fillStyle = '#10142c'; x.fill();
  return bgc;
}
// the rotating part, drawn once and blitted with a rotation each frame
function wheel() {
  if (wheelc) return wheelc;
  const S = R * 2 + 4; wheelc = createCanvas(S, S); const x = wheelc.getContext('2d'), c = S / 2;
  const n = ORDER.length, s = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + (i - 0.5) * s, a1 = a0 + s, num = ORDER[i];
    x.beginPath(); x.arc(c, c, R, a0, a1); x.arc(c, c, R - 34, a1, a0, true); x.closePath();
    x.fillStyle = colOf(num); x.fill(); x.strokeStyle = '#0b0e20'; x.lineWidth = 1.5; x.stroke();
    // pocket
    x.beginPath(); x.arc(c, c, R - 34, a0, a1); x.arc(c, c, R - 54, a1, a0, true); x.closePath();
    x.fillStyle = num === 0 ? '#0e7a47' : REDS.has(num) ? '#9e1037' : '#0c1024'; x.fill(); x.stroke();
    const am = a0 + s / 2;
    x.save(); x.translate(c + Math.cos(am) * (R - 17), c + Math.sin(am) * (R - 17)); x.rotate(am + Math.PI / 2);
    x.font = F(800, 13); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(num), 0, 1);
    x.restore();
  }
  // cone + turret
  const g = x.createRadialGradient(c, c, 10, c, c, R - 54); g.addColorStop(0, '#2c3770'); g.addColorStop(1, '#151a3a');
  x.beginPath(); x.arc(c, c, R - 54, 0, Math.PI * 2); x.fillStyle = g; x.fill();
  x.beginPath(); x.arc(c, c, 34, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = 10; x.stroke();
  x.strokeStyle = GOLD; x.lineWidth = 5; x.lineCap = 'round';
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b]) => {
    x.beginPath(); x.moveTo(c, c); x.lineTo(c + a * 62, c + b * 62); x.stroke();
    x.beginPath(); x.arc(c + a * 62, c + b * 62, 6, 0, Math.PI * 2); x.fillStyle = GOLD; x.fill();
  });
  x.beginPath(); x.arc(c, c, 13, 0, Math.PI * 2); x.fillStyle = GOLD; x.fill();
  return wheelc;
}

// betting table
const TX = 372, TY = 52, ZW = 34, CW = 25, CH = 46, GAP = 2;
function cellOf(n) { const col = Math.floor((n - 1) / 3), row = 2 - ((n - 1) % 3); return [TX + ZW + GAP + col * (CW + GAP), TY + row * (CH + GAP)]; }
const OUT = [['low', '1-18'], ['even', 'PAIR'], ['red', ''], ['black', ''], ['odd', 'IMPAIR'], ['high', '19-36']];
function rect(x, X, Y, w, h, r, fill, stroke, lw = 2) { x.beginPath(); x.roundRect(X, Y, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw; x.stroke(); } }
function diamond(x, cx, cy, fill, stroke) { x.beginPath(); x.moveTo(cx - 16, cy); x.lineTo(cx, cy - 9); x.lineTo(cx + 16, cy); x.lineTo(cx, cy + 9); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); }

function table(x, choice, win) {
  const lit = (on, color) => (on ? color : null);
  // zero
  rect(x, TX, TY, ZW, CH * 3 + GAP * 2, 8, win === 0 ? GRN : '#0f1430', lit(choice === 'green' || choice === '0', '#fff'), choice === 'green' || choice === '0' ? 3 : 2);
  x.font = F(800, 16); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText('0', TX + ZW / 2, TY + CH * 1.5 + GAP);
  for (let n = 1; n <= 36; n++) {
    const [X, Y] = cellOf(n), picked = choice === String(n);
    rect(x, X, Y, CW, CH, 4, REDS.has(n) ? RED : '#0f1430', picked ? '#fff' : null, 3);
    x.font = F(700, 13); x.fillStyle = '#fff'; x.fillText(String(n), X + CW / 2, Y + CH / 2 + 1);
  }
  const oy = TY + 3 * (CH + GAP) + 6, ow = (12 * (CW + GAP) - GAP - 5 * GAP) / 6;
  OUT.forEach(([k, l], i) => {
    const X = TX + ZW + GAP + i * (ow + GAP), on = choice === k;
    rect(x, X, oy, ow, 40, 6, '#0f1430', on ? '#fff' : 'rgba(255,255,255,0.12)', on ? 3 : 1.5);
    if (k === 'red') diamond(x, X + ow / 2, oy + 20, RED, RED);
    else if (k === 'black') diamond(x, X + ow / 2, oy + 20, null, '#fff');
    else { x.font = F(700, 12); x.fillStyle = '#fff'; x.fillText(l, X + ow / 2, oy + 21); }
  });
  if (win != null) { // glow the drawn number
    const [X, Y] = win === 0 ? [TX, TY] : cellOf(win), w = win === 0 ? ZW : CW, h = win === 0 ? CH * 3 + GAP * 2 : CH;
    x.shadowColor = GOLD; x.shadowBlur = 16; rect(x, X - 2, Y - 2, w + 4, h + 4, 6, null, GOLD, 3); x.shadowBlur = 0;
  }
}

function frame(x, theta, ball, br, choice, res) {
  x.drawImage(background(), 0, 0);
  const wc = wheel();
  x.save(); x.translate(CX, CY); x.rotate(theta); x.drawImage(wc, -wc.width / 2, -wc.height / 2); x.restore();
  // ball
  const bx = CX + Math.cos(ball) * br, by = CY + Math.sin(ball) * br;
  const g = x.createRadialGradient(bx - 2, by - 2, 1, bx, by, 7); g.addColorStop(0, '#fff'); g.addColorStop(1, '#b9c0d8');
  x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 6; x.beginPath(); x.arc(bx, by, 6.5, 0, Math.PI * 2); x.fillStyle = g; x.fill(); x.shadowBlur = 0;
  table(x, choice, res ? res.n : null);
  // result banner
  const by2 = 300;
  if (!res) { x.font = F(700, 16); x.fillStyle = 'rgba(255,255,255,0.65)'; x.textAlign = 'center'; x.fillText('Rien ne va plus...', TX + 180, by2 + 22); return; }
  rect(x, TX, by2, 360, 52, 12, 'rgba(255,255,255,0.06)', res.win ? '#16d17a' : '#ff4d6d', 2);
  rect(x, TX + 10, by2 + 8, 36, 36, 18, colOf(res.n), '#fff', 2);
  x.font = F(800, 15); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(String(res.n), TX + 28, by2 + 27);
  x.textAlign = 'left'; x.font = F(800, 19); x.fillStyle = res.win ? '#16d17a' : res.tie ? '#fff' : '#ff4d6d';
  x.fillText(res.text, TX + 58, by2 + 27, 290);
}

/** n: drawn number, choice: red|black|green|odd|even|low|high|"0".."36", res: { win, tie, text } */
function rouletteGif({ n, choice, win, tie, text }) {
  const s = (Math.PI * 2) / ORDER.length, idx = ORDER.indexOf(n);
  const t0 = Math.random() * Math.PI * 2, t1 = t0 + Math.PI * 2 * 1.5; // wheel turns clockwise
  const land = -Math.PI / 2 + (Math.random() - 0.5) * 0.9; // where on screen the ball settles
  const b1 = land, b0 = b1 + Math.PI * 2 * 3.5; // ball runs the other way
  const thetaEnd = land + Math.PI / 2 - idx * s; // rotate wheel so pocket idx sits under the ball
  const tStart = thetaEnd - (t1 - t0);
  const SC = 0.66, OW = Math.round(W * SC), OH = Math.round(H * SC);
  const c = createCanvas(OW, OH), x = c.getContext('2d'); x.scale(SC, SC);
  const frames = [], delays = [], N = 26;
  for (let f = 0; f <= N; f++) {
    const t = f / N, e = 1 - (1 - t) ** 3;
    const drop = Math.max(0, (t - 0.6) / 0.4), br = R - 8 - (R - 8 - (R - 44)) * (drop * drop * (3 - 2 * drop));
    const bounce = drop > 0 && drop < 1 ? Math.sin(drop * Math.PI * 3) * 5 * (1 - drop) : 0;
    frame(x, tStart + (thetaEnd - tStart) * e, b0 + (b1 - b0) * e, br + bounce, choice, null);
    frames.push(x.getImageData(0, 0, OW, OH).data); delays.push(f < N * 0.55 ? 45 : 45 + (f - N * 0.55) * 12);
  }
  frame(x, thetaEnd, b1, R - 44, choice, { n, win, tie, text });
  frames.push(x.getImageData(0, 0, OW, OH).data); delays.push(60000);
  const picks = [0, 9, 19, frames.length - 1], sample = new Uint8ClampedArray(OW * OH * 4 * picks.length);
  picks.forEach((p, i) => sample.set(frames[p], i * OW * OH * 4));
  const palette = quantize(sample, 64), gif = GIFEncoder();
  frames.forEach((fr, i) => gif.writeFrame(applyPalette(fr, palette), OW, OH, { palette, delay: delays[i], repeat: -1 }));
  gif.finish();
  return { file: new AttachmentBuilder(Buffer.from(gif.bytes()), { name: 'roulette.gif' }), ms: delays.slice(0, -1).reduce((a, b) => a + b, 0) };
}

module.exports = { rouletteGif };
