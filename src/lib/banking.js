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

const OPEN_BONUS = 500;

/** Opens (or switches) an account. The first account ever gets a 500 € welcome bonus; closing and reopening doesn't pay again. */
function open(g, u, key) {
  const no = String(Math.floor(1e10 + Math.random() * 9e10));
  let bonus = 0;
  members.data(g, u, d => {
    const had = d.bankAcc;
    d.bankAcc = { key, no: had?.no || no, opened: had?.opened || Date.now() };
    if (!had && !d.bankBonus) { bonus = OPEN_BONUS; d.bankBonus = true; }
    d.bankLog = [{ k: had ? 'move' : 'open', a: bonus, t: Date.now() }, ...(d.bankLog || [])].slice(0, 10);
  });
  if (bonus) members.add(g, u, 'bank', bonus);
  return { ...account(g, u), bonus };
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

// ---------- interactive panel (+bal, +cashapp, +revolut...) ----------
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { fmtNum } = require('./util');
// Discord buttons only come in 4 colours: pick the closest one per bank.
const STYLE = { cashapp: ButtonStyle.Success, creditagricole: ButtonStyle.Success, caissedepargne: ButtonStyle.Danger, revolut: ButtonStyle.Primary, hellobank: ButtonStyle.Primary };

async function homeFile(ctx, member, key) {
  const { homeCard } = require('./walletCards');
  const { activity } = require('./db');
  const { levelFromXp } = require('./util');
  ctx.client?.flushVoice?.(member);
  const r = members.get(ctx.guild.id, member.id), lv = levelFromXp(r.xp);
  return homeCard({
    user: member.user || member, wallet: r.wallet, bank: r.bank, currency: ctx.cfg.economy.currency,
    level: lv.level, levelPct: Math.round((lv.current / lv.needed) * 100),
    messages: r.messages, weekMessages: activity.sum(ctx.guild.id, member.id, 7).messages, voiceHours: (r.voice / 3600).toFixed(1),
    rank: members.rank(ctx.guild.id, member.id, 'networth'), total: ctx.guild.memberCount, rep: r.data.rep || 0, streak: r.data.streak || 0, theme: key,
  });
}

/** Move money between cash and bank. Returns an error string, or null on success. */
function move(g, u, kind, raw) {
  const { parseAmount } = require('../commands/economy');
  const r = members.get(g, u);
  const a = parseAmount(String(raw || '').trim(), kind === 'dep' ? r.wallet : r.bank);
  if (!a || a < 1 || isNaN(a)) return 'Montant invalide.';
  if (kind === 'dep' && a > r.wallet) return 'T\'as pas autant de cash.';
  if (kind === 'wd' && a > r.bank) return 'T\'as pas autant à la banque.';
  members.set(g, u, kind === 'dep' ? { wallet: r.wallet - a, bank: r.bank + a } : { wallet: r.wallet + a, bank: r.bank - a });
  log(g, u, kind, kind === 'dep' ? a : -a);
  return { a };
}

/** Sends the bank screen with Déposer / Retirer / Informations buttons. page: 'bank' | 'home'. */
async function panel(ctx, member, page = 'bank') {
  const g = ctx.guild.id, acc = account(g, member.id), key = acc.key, mine = member.id === ctx.author.id, cur = ctx.cfg.economy.currency;
  const style = STYLE[key] || ButtonStyle.Primary;
  const row = () => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('dep').setLabel('Déposer').setStyle(style).setDisabled(!mine),
    new ButtonBuilder().setCustomId('wd').setLabel('Retirer').setStyle(style).setDisabled(!mine),
    page === 'bank'
      ? new ButtonBuilder().setCustomId('info').setLabel('Informations').setStyle(ButtonStyle.Secondary)
      : new ButtonBuilder().setCustomId('back').setLabel('Mon compte').setStyle(ButtonStyle.Secondary),
  );
  const file = () => (page === 'bank' ? card(ctx, member) : homeFile(ctx, member, key));
  const msg = await ctx.send({ files: [await file()], components: [row()] });
  if (!msg) return;
  const col = msg.createMessageComponentCollector({ filter: i => i.user.id === ctx.author.id, time: 300000 });
  col.on('collect', async i => {
    if (i.customId === 'info' || i.customId === 'back') {
      page = i.customId === 'info' ? 'home' : 'bank';
      await i.deferUpdate();
      return msg.edit({ files: [await file()], attachments: [], components: [row()] }).catch(() => {});
    }
    if (!account(g, ctx.author.id)) return i.reply({ content: 'T\'as plus de compte.', flags: 64 });
    const kind = i.customId, r = members.get(g, ctx.author.id);
    const modal = new ModalBuilder().setCustomId(`m-${kind}-${i.id}`).setTitle(kind === 'dep' ? 'Déposer à la banque' : 'Retirer de la banque')
      .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('a').setLabel('Montant (ou "tout")').setStyle(TextInputStyle.Short).setRequired(true)
        .setPlaceholder(kind === 'dep' ? `Cash dispo : ${fmtNum(r.wallet)} ${cur}` : `En banque : ${fmtNum(r.bank)} ${cur}`)));
    await i.showModal(modal);
    const sub = await i.awaitModalSubmit({ filter: x => x.customId === `m-${kind}-${i.id}` && x.user.id === ctx.author.id, time: 120000 }).catch(() => null);
    if (!sub) return;
    const res = move(g, ctx.author.id, kind, sub.fields.getTextInputValue('a'));
    if (typeof res === 'string') return sub.reply({ content: res, flags: 64 });
    await sub.deferUpdate();
    page = 'bank';
    msg.edit({ content: `${kind === 'dep' ? 'Déposé' : 'Retiré'} : **${fmtNum(res.a)} ${cur}**`, files: [await file()], attachments: [], components: [row()] }).catch(() => {});
  });
  col.on('end', () => msg.edit({ components: [] }).catch(() => {}));
}

module.exports = { BANKS, findBank, account, open, close, log, card, homeFile, move, panel };
