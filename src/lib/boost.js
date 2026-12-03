// Temporary earnings boosts (bought with +pochon). Applies to work-type income only, never to casino games.
const { members } = require('./db');

const STRAINS = {
  amnesia: { name: 'Amnesia Haze', price: 4000, pct: 25, min: 60, line: 'T’as oublié pourquoi t’es venu, mais tu te sens productif.' },
  kush: { name: 'OG Kush', price: 8000, pct: 40, min: 60, line: 'Calme, concentré, et bizarrement bon au taf.' },
  purple: { name: 'Purple Haze', price: 12000, pct: 60, min: 45, line: 'Tout est violet. Même tes bénéfices.' },
  gorilla: { name: 'Gorilla Glue', price: 18000, pct: 80, min: 30, line: 'T’es collé au charbon. Tu peux plus quitter le canapé, mais tu bosses.' },
  montpellier: { name: 'Montpellier Kush', price: 40000, pct: 150, min: 20, line: 'Cultivée quelque part derrière Antigone. Ton cerveau est devenu la Bourse.' },
};

function active(guildId, userId) {
  const p = members.get(guildId, userId).data.pochon;
  const key = p?.key === 'offshore' ? 'montpellier' : p?.key; // bags bought before the rename
  if (!p || p.until <= Date.now() || !STRAINS[key]) return null;
  return { ...STRAINS[key], key, until: p.until };
}

/** Pay an income amount with the active boost. Returns { a, note }. */
function earn(ctx, a) {
  const b = active(ctx.guild.id, ctx.author.id);
  const home = require('./estate').homeBonus(ctx.guild.id, ctx.author.id);
  const pct = (b ? b.pct : 0) + home;
  const total = pct ? Math.floor(a * (1 + pct / 100)) : a;
  members.add(ctx.guild.id, ctx.author.id, 'wallet', total);
  const notes = [b && `+${b.pct}% ${b.name}`, home && `+${home}% maison`].filter(Boolean);
  return { a: total, note: notes.length ? ` *(${notes.join(', ')})*` : '' };
}

module.exports = { STRAINS, active, earn };
