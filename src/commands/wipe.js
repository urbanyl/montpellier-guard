// Full game reset: money, properties, horses, items, boosts, cooldowns. Stats (levels, messages, voice, casino stats, rep, invites) are kept.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { db, members } = require('../lib/db');
const { embed, fmtNum, compact } = require('../lib/util');
const E = require('../lib/estate');

// members.data keys that are game progress (everything else in data is a stat or profile info and stays).
const GAME_KEYS = ['bankLog', 'inv', 'home', 'horse', 'bar', 'pochon', 'streak', 'lastDaily'];

function wipeMember(g, u, start) {
  members.set(g, u, { wallet: start, bank: 0 });
  members.data(g, u, d => { for (const k of GAME_KEYS) delete d[k]; });
  for (const p of E.ownedBy(g, u)) E.remove(g, p.id);
  // leases this member held in other people's homes
  for (const p of E.all(g)) if (p.tenant?.id === u) { p.tenant = null; E.save(g, p); }
  db.prepare("DELETE FROM kv WHERE scope LIKE 'cd:%' AND key = ?").run(`${g}:${u}`);
}

function wipeServer(g, start) {
  members.resetField(g, 'wallet', start);
  members.resetField(g, 'bank');
  const rows = db.prepare('SELECT user_id, data FROM members WHERE guild_id = ?').all(g);
  const upd = db.prepare('UPDATE members SET data = ? WHERE guild_id = ? AND user_id = ?');
  for (const r of rows) {
    const d = JSON.parse(r.data || '{}');
    if (GAME_KEYS.some(k => k in d)) { for (const k of GAME_KEYS) delete d[k]; upd.run(JSON.stringify(d), g, r.user_id); }
  }
  db.prepare('DELETE FROM kv WHERE scope = ?').run(`estate:${g}`);
  db.prepare("DELETE FROM kv WHERE scope = 'estate-seq' AND key = ?").run(g);
  db.prepare("DELETE FROM kv WHERE scope LIKE 'cd:%' AND key LIKE ?").run(`${g}:%`);
}

function summary(g, u) {
  const where = u ? 'AND user_id = ?' : '';
  const args = u ? [g, u] : [g];
  const money = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(CAST(wallet AS REAL) + bank), 0) total FROM members WHERE guild_id = ? ${where}`).get(...args);
  const horses = db.prepare(`SELECT COUNT(*) n FROM members WHERE guild_id = ? ${where} AND json_extract(data, '$.horse') IS NOT NULL`).get(...args).n;
  const props = u ? E.ownedBy(g, u) : E.all(g);
  return { members: money.n, money: money.total, props: props.length, value: props.reduce((a, p) => a + E.value(p), 0), horses };
}

module.exports = [
  {
    name: 'wipe', aliases: ['resetall', 'resetgame', 'fullreset', 'resetserver'], category: 'economy', usage: '<membre|réponse|tout>', perms: ['Administrator'],
    description: 'Remet à zéro toute la progression du jeu (argent, propriétés, chevaux, objets, boosts, temps de recharge) d\'un membre ou de tout le monde. Les niveaux et les stats sont gardés.',
    async run(ctx) {
      const g = ctx.guild.id, start = ctx.cfg.economy.start || 0, cur = ctx.cfg.economy.currency;
      const all = /^(all|everyone|tous|tout|server)$/i.test(ctx.args[0] || '');
      const user = all ? null : await ctx.targetUser();
      if (!all && !user) return ctx.usage();
      const s = summary(g, user?.id);
      const who = all ? `**${fmtNum(s.members)}** membres` : `**${user.username}**`;
      const msg = await ctx.send({
        embeds: [embed(
          `Reset complet pour ${who}. Ça efface :\n` +
          `· **${compact(s.money)} ${cur}** en cash et en banque (retour à ${fmtNum(start)} ${cur})\n` +
          `· **${fmtNum(s.props)}** propriétés d\'une valeur de ${compact(s.value)} ${cur}, maisons et locations\n` +
          `· **${fmtNum(s.horses)}** chevaux\n` +
          '· Objets, ardoise du bar, boosts pochon, série du daily et temps de recharge\n\n' +
          'Gardé : niveaux, XP, messages, vocal, stats casino, réputation, invitations, mariage.\n**C\'est irréversible.**',
          { title: all ? 'Wipe de tout le serveur' : 'Wipe d\'un membre' },
        )],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('yes').setLabel(all ? 'Wipe tout le monde' : 'Wipe').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('no').setLabel('Annuler').setStyle(ButtonStyle.Secondary))],
      });
      const i = await msg?.awaitMessageComponent({ filter: x => x.user.id === ctx.author.id, time: 30000 }).catch(() => null);
      if (!i || i.customId === 'no') return msg?.edit({ embeds: [embed('Annulé. Rien n\'a été reset.')], components: [] });
      if (all) wipeServer(g, start); else wipeMember(g, user.id, start);
      i.update({ embeds: [embed(`${all ? 'Le serveur a été reset' : `**${user.username}** a été reset`}. ${fmtNum(s.props)} propriétés et ${fmtNum(s.horses)} chevaux supprimés, ${all ? 'tout le monde repart' : 'repart'} avec ${fmtNum(start)} ${cur}.`, { title: 'Wipe terminé' })], components: [] });
    },
  },
];
