// Roleplay actions with GIFs from nekos.best (free public API, no key).
const { kv } = require('../lib/db');
const { embed } = require('../lib/util');

// [command, api endpoint, text with target, text without target]
const ACTIONS = [
  ['hug', 'hug', 'fait un câlin à', 'veut un câlin', 'Faire un câlin à quelqu\'un.'], ['pat', 'pat', 'tapote la tête de', 'veut des papouilles', 'Tapoter la tête de quelqu\'un.'], ['slap', 'slap', 'met une gifle à', 'gifle le vide', 'Gifler quelqu\'un.'],
  ['kiss', 'kiss', 'embrasse', 'envoie un bisou', 'Embrasser quelqu\'un.'], ['poke', 'poke', 'poke', 'poke dans le vide', 'Poker quelqu\'un.'], ['bite', 'bite', 'mord', 'mord dans le vide', 'Mordre quelqu\'un.'],
  ['cuddle', 'cuddle', 'fait des câlins à', 'veut des câlins', 'Câliner quelqu\'un.'], ['highfive', 'highfive', 'tape dans la main de', 'lève la main', 'Taper dans la main de quelqu\'un.'], ['wave', 'wave', 'fait coucou à', 'fait coucou', 'Faire coucou à quelqu\'un.'],
  ['punch', 'punch', 'met une patate à', 'balance une patate', 'Frapper quelqu\'un.'], ['tickle', 'tickle', 'chatouille', 'est chatouilleux', 'Chatouiller quelqu\'un.'], ['feed', 'feed', 'donne à manger à', 'a la dalle', 'Nourrir quelqu\'un.'],
  ['handhold', 'handhold', 'tient la main de', 'veut tenir la main de quelqu\'un', 'Tenir la main de quelqu\'un.'], ['handshake', 'handshake', 'serre la main de', 'tend la main', 'Serrer la main de quelqu\'un.'],
  ['peck', 'peck', 'fait un petit bisou à', 'fait un petit bisou', 'Petit bisou à quelqu\'un.'], ['shoot', 'shoot', 'tire sur', 'tire en l\'air', 'Tirer sur quelqu\'un.'], ['stare', 'stare', 'fixe', 'fixe le vide', 'Fixer quelqu\'un.'],
  ['yeet', 'yeet', 'balance', 'balance un truc', 'Balancer quelqu\'un.'], ['bonk', 'kick', 'bonk', 'bonk', 'Bonk quelqu\'un.'], ['nom', 'nom', 'grignote', 'grignote', 'Grignoter quelqu\'un.'],
  ['baka', 'baka', 'traite de baka :', 'dit baka', 'Traiter quelqu\'un de baka.'], ['wink', 'wink', 'fait un clin d\'œil à', 'fait un clin d\'œil', 'Faire un clin d\'œil.'], ['smug', 'smug', 'regarde de haut', 'fait le malin', 'Faire le malin.'],
  ['blush', 'blush', 'rougit devant', 'rougit', 'Rougir.'], ['cry', 'cry', 'pleure à cause de', 'pleure', 'Pleurer.'], ['dance', 'dance', 'danse avec', 'danse', 'Danser.'],
  ['laugh', 'laugh', 'se moque de', 'rigole', 'Rigoler.'], ['smile', 'smile', 'sourit à', 'sourit', 'Sourire.'], ['pout', 'pout', 'boude', 'boude', 'Bouder.'],
  ['shrug', 'shrug', 'hausse les épaules face à', 'hausse les épaules', 'Hausser les épaules.'], ['sleep', 'sleep', 's\'endort sur', 'va dormir', 'Dormir.'], ['think', 'think', 'pense à', 'réfléchit', 'Réfléchir.'],
  ['thumbsup', 'thumbsup', 'lève le pouce pour', 'lève le pouce', 'Lever le pouce.'], ['yawn', 'yawn', 'bâille devant', 'bâille', 'Bâiller.'], ['facepalm', 'facepalm', 'se tape le front à cause de', 'se tape le front', 'Facepalm.'],
  ['happy', 'happy', 'est content grâce à', 'est content', 'Être content.'], ['bored', 'bored', 's\'ennuie avec', 's\'ennuie', 'S\'ennuyer.'], ['nod', 'nod', 'hoche la tête vers', 'hoche la tête', 'Hocher la tête.'],
  ['nope', 'nope', 'dit non à', 'dit non', 'Dire non.'], ['lurk', 'lurk', 'se cache derrière', 'observe dans l\'ombre', 'Observer dans l\'ombre.'], ['angry', 'angry', 'est vénère contre', 'est vénère', 'Être vénère.'],
  ['run', 'run', 'fuit', 's\'enfuit', 'Fuir.'], ['salute', 'salute', 'salue', 'salue', 'Saluer.'], ['tableflip', 'tableflip', 'retourne une table sur', 'retourne une table', 'Retourner une table.'],
];

async function gif(type) {
  try {
    const r = await fetch(`https://nekos.best/api/v2/${type}`, { signal: AbortSignal.timeout(5000) });
    return (await r.json()).results?.[0]?.url || null;
  } catch { return null; }
}

module.exports = ACTIONS.map(([name, api, withT, alone, desc]) => ({
  name, usage: '[membre|réponse]', description: desc, cooldown: 2,
  async run(ctx) {
    const t = await ctx.target();
    const self = ctx.member.displayName;
    let text = t && t.id !== ctx.author.id ? `**${self}** ${withT} **${t.displayName}**` : `**${self}** ${alone}`;
    if (t && t.id !== ctx.author.id) {
      const key = `${ctx.guild.id}:${[ctx.author.id, t.id].sort().join(':')}:${name}`;
      const n = kv.get('actions', key, 0) + 1; kv.set('actions', key, n);
      text += `\n-# ${n} fois entre vous deux`;
    }
    ctx.send(embed(text, { image: (await gif(api)) || undefined }));
  },
}));
