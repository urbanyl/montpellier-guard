// Per-player casino stats, stored in members.data.casino.
// wager() is called when a bet leaves the wallet, payout() when winnings come back.
const { db, members } = require('./db');

const empty = () => ({ games: 0, wagered: 0, paid: 0, wins: 0, best: 0, bestGame: null, by: {} });

function wager(g, u, game, amount, newGame = true) {
  if (!amount) return;
  members.data(g, u, d => {
    const s = d.casino || (d.casino = empty());
    s.wagered += amount;
    if (newGame) { s.games++; s.by[game] = (s.by[game] || 0) + 1; }
  });
}

function payout(g, u, game, amount, stake = 0) {
  amount = Math.floor(amount);
  if (amount <= 0) return;
  members.data(g, u, d => {
    const s = d.casino || (d.casino = empty());
    s.paid += amount;
    const net = amount - stake;
    if (net > 0) s.wins++;
    if (net > s.best) { s.best = net; s.bestGame = game; }
  });
}

function get(g, u) { return members.get(g, u).data.casino || empty(); }

const SORTS = {
  profit: { label: 'Bénéfice net', expr: "COALESCE(json_extract(data, '$.casino.paid'), 0) - COALESCE(json_extract(data, '$.casino.wagered'), 0)" },
  wagered: { label: 'Total misé', expr: "COALESCE(json_extract(data, '$.casino.wagered'), 0)" },
  biggest: { label: 'Plus gros gain', expr: "COALESCE(json_extract(data, '$.casino.best'), 0)" },
  games: { label: 'Parties jouées', expr: "COALESCE(json_extract(data, '$.casino.games'), 0)" },
  wins: { label: 'Parties gagnées', expr: "COALESCE(json_extract(data, '$.casino.wins'), 0)" },
};

function top(g, sort, limit = 10) {
  const s = SORTS[sort] || SORTS.profit;
  return db.prepare(`SELECT user_id, ${s.expr} AS score, data FROM members WHERE guild_id = ? AND json_extract(data, '$.casino.games') > 0 ORDER BY score DESC LIMIT ?`).all(g, limit)
    .map(r => ({ id: r.user_id, score: r.score, casino: JSON.parse(r.data).casino }));
}

function totals(g) {
  return db.prepare(`SELECT COUNT(*) AS players, COALESCE(SUM(json_extract(data, '$.casino.games')), 0) AS games, COALESCE(SUM(json_extract(data, '$.casino.wagered')), 0) AS wagered, COALESCE(SUM(json_extract(data, '$.casino.paid')), 0) AS paid FROM members WHERE guild_id = ? AND json_extract(data, '$.casino.games') > 0`).get(g);
}

module.exports = { wager, payout, get, top, totals, SORTS };
