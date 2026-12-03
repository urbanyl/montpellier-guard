// Bank accounts: a member must open one (+createaccount) before using the bank.
const { members } = require('./db');
const { BANKS, bankCard } = require('./bankCards');

const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES = {
  revolut: ['revolut', 'revo', 'rev'],
  cashapp: ['cashapp', 'cash', 'ca$h'],
  creditagricole: ['creditagricole', 'credit', 'agricole', 'ca'],
  caissedepargne: ['caissedepargne', 'caisse', 'epargne', 'ce'],
  hellobank: ['hellobank', 'hello', 'hb', 'bnp'],
};
function findBank(q) {
  q = norm(q);
  if (!q) return null;
  return Object.keys(ALIASES).find(k => ALIASES[k].includes(q) || k.startsWith(q)) || null;
}
const account = (g, u) => members.get(g, u).data.bankAcc || null;

function open(g, u, key) {
  const no = String(Math.floor(1e10 + Math.random() * 9e10));
  members.data(g, u, d => {
    const had = d.bankAcc;
    d.bankAcc = { key, no: had?.no || no, opened: had?.opened || Date.now() };
    d.bankLog = [{ k: had ? 'move' : 'open', a: 0, t: Date.now() }, ...(d.bankLog || [])].slice(0, 10);
  });
  return account(g, u);
}
function close(g, u) { members.data(g, u, d => { delete d.bankAcc; delete d.bankLog; }); }
function log(g, u, k, a) { members.data(g, u, d => { d.bankLog = [{ k, a, t: Date.now() }, ...(d.bankLog || [])].slice(0, 10); }); }

async function card(ctx, member) {
  const r = members.get(ctx.guild.id, member.id), acc = r.data.bankAcc;
  if (acc.key === 'cashapp') { // Cash App keeps the original +cashapp wallet screen
    const { walletCard } = require('./walletCards');
    const rank = members.rank(ctx.guild.id, member.id, 'networth');
    const above = rank > 1 ? members.top(ctx.guild.id, 'networth', 1, rank - 2)[0] : null;
    return walletCard({ user: member.user || member, wallet: r.wallet, bank: r.bank, rank, away: above ? above.score - (r.wallet + r.bank) : 0, currency: ctx.cfg.economy.currency });
  }
  let banner = null;
  if (acc.key === 'creditagricole') { // banners are only sent when the user is fetched
    const u = await (member.user || member).fetch?.(true).catch(() => null);
    banner = u?.bannerURL?.({ extension: 'png', size: 1024 }) || null;
  }
  return bankCard({ banner, bank: acc.key, user: member.user || member, name: member.displayName, balance: r.bank, wallet: r.wallet, log: r.data.bankLog || [], no: acc.no, currency: ctx.cfg.economy.currency });
}

module.exports = { BANKS, findBank, account, open, close, log, card };
