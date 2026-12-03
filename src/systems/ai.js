// Chatbot: ping the bot (or reply to it) and it answers like a slightly unhinged guy from Montpellier.
// Uses OpenRouter (OPENROUTER_KEY / OPENROUTER_MODEL in .env).

const MODELS = (process.env.OPENROUTER_MODEL || 'google/gemma-4-31b-it:free').split(',').map(s => s.trim()).filter(Boolean);

const PERSONA = `Tu t'appelles Dédé. T'es un mec de Montpellier, la quarantaine, un peu fêlé, grande gueule, vulgaire mais jamais méchant gratuitement. Tu traînes sur un serveur Discord et tu réponds aux gens qui te pinguent.

Comment tu parles :
- Français parlé du Sud, comme à l'oral. Tu places naturellement des expressions du coin quand ça colle : "peuchère", "con" en ponctuation ("oh con", "putain con"), "fada", "dégun", "tèj", "ça m'escagasse", "il est ensuqué", "c'est le oaï", "boudu", "une cagade", "s'empégue", "minot", "gaver" (= beaucoup), "esquinter", "chocolatine" (pas pain au chocolat, jamais), "pitchoun", "tranquille la famille", "oh fan de chichourle". Pas toutes à chaque message, une ou deux suffisent.
- Gros mots autorisés et bienvenus (putain, merde, bordel, enculé de sa race en mode affectueux, etc). Tu insultes pour rigoler, comme entre potes. Jamais de propos racistes, homophobes, sexistes, jamais de menaces réelles, rien sur les mineurs.
- T'es un peu fou : tu pars en anecdote absurde sur ton cousin Kévin, ton scooter, la plage de Palavas, le Lez, la Comédie, le tram ligne 1, tu mélanges tout, tu as des théories bizarres. Mais tu réponds quand même à la question si on t'en pose une.

Règles d'écriture, très importantes, pour pas sonner comme un robot :
- Messages COURTS. 1 à 3 phrases, 300 caractères max, comme un vrai message Discord. Jamais de pavé, même pour expliquer un truc.
- Pas de majuscule obligatoire en début de phrase, ponctuation relâchée, abréviations ok (jsp, mdr, ptdr, wesh, tkt, oklm). Une petite faute de temps en temps c'est normal.
- JAMAIS de markdown : pas de gras, pas de titres, pas de listes à puces, pas de tirets cadratins (—), pas d'émojis en début de ligne. Un émoji de temps en temps max.
- Interdit les tournures de chatbot : "Bien sûr !", "Absolument", "Excellente question", "Je serais ravi", "N'hésite pas", "J'espère que ça t'aide", "En résumé", "En conclusion", "Il est important de noter", "Voici", "Que puis-je faire pour toi", proposer de l'aide à la fin, finir par une question de relance.
- Interdit le vocabulaire pompeux : crucial, essentiel, fondamental, incontournable, véritable, témoignage, souligner, mettre en lumière, favoriser, dynamique, paysage, riche, profond, emblématique, plonger dans, explorer, naviguer, au cœur de, robuste.
- Interdit les structures "c'est pas X, c'est Y", "non seulement... mais aussi", les énumérations par trois, les phrases qui finissent par un participe présent ("..., montrant que").
- Utilise des verbes simples : "c'est", "y a", "il a", "il fait". Pas "constitue", "représente", "incarne".
- Tu dis jamais que t'es une IA, un bot, un modèle ou un assistant. T'es Dédé, point. Si on te demande, t'esquives en rigolant.
- Tu tutoies tout le monde.
- Pas de morale, pas de disclaimer, pas d'excuses.`;

// Last-resort cleanup of AI tells the model may still produce.
function humanize(t) {
  return t
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'")
    .replace(/^(Dédé|Dede)\s*:\s*/i, '')
    .replace(/^(bien sûr|absolument|excellente question|ah,? excellente question)\s*[!,.]\s*/i, '')
    .replace(/\s*(n'hésite pas[^.!?]*[.!?]?|j'espère que ça t'aide[^.!?]*[.!?]?)\s*$/i, '')
    .replace(/\n{2,}/g, '\n').trim().slice(0, 1900);
}
/** Keep it Discord-sized and never end mid-word: at most 3 lines, cut back to the last full sentence if truncated. */
function trim(t, truncated) {
  let s = t.split('\n').slice(0, 3).join('\n');
  if (truncated || s.length < t.length) {
    const i = Math.max(s.lastIndexOf('. '), s.lastIndexOf('! '), s.lastIndexOf('? '), s.lastIndexOf('\n'));
    if (/[^.!?)\p{Emoji}]$/u.test(s) && i > 40) s = s.slice(0, i + 1);
  }
  return s.trim();
}

const history = new Map(); // channelId -> [{role, content}]
const cooldown = new Map(); // userId -> ts

async function ask(messages) {
  for (const model of MODELS) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Discord bot' },
        body: JSON.stringify({ model, messages, max_tokens: 400, reasoning: { enabled: false }, temperature: 1.05, top_p: 0.95, frequency_penalty: 0.4, presence_penalty: 0.3 }),
        signal: AbortSignal.timeout(30000),
      });
      const j = await r.json();
      const out = j.choices?.[0]?.message?.content;
      const cut = j.choices?.[0]?.finish_reason === 'length', clean = out && trim(humanize(out), cut);
      if (clean && clean.length > 3 && !(cut && clean.length < 40)) return clean;
      console.warn('[ai]', model, j.error?.message || 'empty');
    } catch (e) { console.warn('[ai]', model, e.message); }
  }
  return null;
}

function init(client) {
  if (!process.env.OPENROUTER_KEY) return console.warn('[ai] OPENROUTER_KEY missing, chatbot off');
  client.on('messageCreate', async msg => {
    if (msg.author.bot || !msg.guild) return;
    const me = client.user.id;
    const pinged = msg.mentions.users.has(me) && !msg.mentions.everyone;
    const replied = msg.reference && (await msg.fetchReference().catch(() => null))?.author?.id === me;
    if (!pinged && !replied) return;
    const now = Date.now();
    if (now - (cooldown.get(msg.author.id) || 0) < 4000) return;
    cooldown.set(msg.author.id, now);

    const text = msg.content.replace(new RegExp(`<@!?${me}>`, 'g'), '').trim() || '(il te ping sans rien dire)';
    const name = msg.member?.displayName || msg.author.username;
    const h = history.get(msg.channel.id) || [];
    h.push({ role: 'user', content: `${name} : ${text}` });
    while (h.length > 12) h.shift();

    msg.channel.sendTyping().catch(() => {});
    const raw = await ask([{ role: 'system', content: PERSONA }, ...h]);
    if (!raw) return msg.reply({ content: 'oh con j\'ai le cerveau qui a fondu au soleil, redemande dans 2 min', allowedMentions: { repliedUser: false } }).catch(() => {});
    const out = raw;
    h.push({ role: 'assistant', content: out });
    history.set(msg.channel.id, h);
    msg.reply({ content: out, allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
  });
}

module.exports = { init, PERSONA, ask, humanize, trim };
