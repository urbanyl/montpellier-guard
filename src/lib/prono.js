// +prono: bet on another member's next casino game. Win -> x2, loss -> lost, tie -> refunded.
const { members } = require('./db');
const { fmtNum } = require('./util');

const pending = new Map(); // `${g}:${target}` -> [{ uid, a, cur, ch }]
const games = new Map();   // `${g}:${target}` -> { stake, paid, list, timer, ch }
const EXPIRE = 15 * 60 * 1000, SETTLE = 3 * 60 * 1000;

function add(g, target, uid, a, cur, ch) {
  const k = `${g}:${target}`, list = pending.get(k) || [];
  const e = { uid, a, cur, ch };
  list.push(e); pending.set(k, list);
  // refund if the player doesn't play in time
  e.timer = setTimeout(() => {
    const l = pending.get(k); if (!l || !l.includes(e)) return;
    l.splice(l.indexOf(e), 1); if (!l.length) pending.delete(k);
    members.add(g, uid, 'wallet', a);
    ch?.send(`<@${uid}> ton prono sur <@${target}> a expiré (il a pas joué). **${fmtNum(a)} ${cur}** remboursés.`).catch(() => {});
  }, EXPIRE);
}
const has = (g, target, uid) => (pending.get(`${g}:${target}`) || []).some(e => e.uid === uid);

function settle(k) {
  const game = games.get(k); if (!game) return;
  games.delete(k); clearTimeout(game.timer);
  const [g, target] = k.split(':'), net = game.paid - game.stake;
  const lines = game.list.map(e => {
    if (net > 0) { members.add(g, e.uid, 'wallet', e.a * 2); return `<@${e.uid}> touche **${fmtNum(e.a * 2)} ${e.cur}** (x2)`; }
    if (net === 0) { members.add(g, e.uid, 'wallet', e.a); return `<@${e.uid}> est remboursé`; }
    return `<@${e.uid}> perd **${fmtNum(e.a)} ${e.cur}**`;
  });
  game.ch?.send(`**Prono** · <@${target}> a ${net > 0 ? 'gagné' : net < 0 ? 'perdu' : 'fait égalité'} sa partie.\n${lines.join('\n')}`).catch(() => {});
}

/** Called when a player places a casino bet. */
function start(ctx, stake) {
  const k = `${ctx.guild.id}:${ctx.author.id}`;
  if (games.has(k)) settle(k); // previous game is over
  const list = pending.get(k); if (!list) return;
  pending.delete(k); list.forEach(e => clearTimeout(e.timer));
  games.set(k, { stake, paid: 0, list, ch: ctx.channel, timer: setTimeout(() => settle(k), SETTLE) });
}
function stake(ctx, n) { const g = games.get(`${ctx.guild.id}:${ctx.author.id}`); if (g) g.stake += n; }
function paid(ctx, n) { const g = games.get(`${ctx.guild.id}:${ctx.author.id}`); if (g) { g.paid += n; clearTimeout(g.timer); g.timer = setTimeout(() => settle(`${ctx.guild.id}:${ctx.author.id}`), 4000); } }

/** Called when a game shows its final result: settle right away. */
function done(ctx) { const k = `${ctx.guild.id}:${ctx.author.id}`; if (games.has(k)) setTimeout(() => settle(k), 0); }

module.exports = { add, has, start, stake, paid, done };
