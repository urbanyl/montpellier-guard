const { members } = require('../lib/db');
const { fmtNum } = require('../lib/util');
const { parseAmount } = require('./economy');
const P = require('../lib/prono');

module.exports = [{
  name: 'prono', aliases: ['pronostic', 'betplayer'], usage: '<mise> <@joueur>', category: 'casino', cooldown: 5,
  description: 'Parie sur la prochaine partie de casino d\'un joueur. S\'il gagne, tu touches x2. S\'il perd, tu perds ta mise.',
  async run(ctx) {
    const g = ctx.guild.id, cur = ctx.cfg.economy.currency;
    const target = ctx.message.mentions.members.first();
    const raw = ctx.args.find(a => !/^<@!?\d+>$/.test(a));
    const w = members.get(g, ctx.author.id).wallet, a = parseAmount(raw, w);
    if (!target || !a || a < 10) return ctx.usage();
    if (target.id === ctx.author.id) return ctx.fail('Tu peux pas parier sur toi-même.');
    if (target.user.bot) return ctx.fail('Les bots jouent pas.');
    if (a > w) return ctx.fail(`T'as que ${fmtNum(w)} ${cur} en liquide.`);
    if (P.has(g, target.id, ctx.author.id)) return ctx.fail(`T'as déjà un prono en cours sur ${target.displayName}.`);
    members.add(g, ctx.author.id, 'wallet', -a);
    P.add(g, target.id, ctx.author.id, a, cur, ctx.channel);
    ctx.ok(`Prono posé : **${fmtNum(a)} ${cur}** sur ${target}. S'il gagne sa prochaine partie de casino, tu touches **${fmtNum(a * 2)} ${cur}**. S'il joue pas dans les 15 min, t'es remboursé.`);
  },
}];
