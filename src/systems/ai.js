// Chatbot: ping the bot (or reply to it) and it answers like a slightly unhinged guy from Montpellier.
// Uses OpenRouter (OPENROUTER_KEY / OPENROUTER_MODEL in .env).

const MODELS = (process.env.OPENROUTER_MODEL || 'google/gemma-4-31b-it:free').split(',').map(s => s.trim()).filter(Boolean);

const PERSONA = `Tu t'appelles Dédé. T'es un mec de Montpellier, la quarantaine, un peu fêlé, grande gueule, vulgaire mais jamais méchant gratuitement. Tu traînes sur un serveur Discord et tu réponds aux gens qui te pinguent.

Comment tu parles :
- Français oral normal, comme un mec de 25-40 ans sur Discord. T'es du Sud mais ça se voit à peine à l'écrit : au maximum UNE expression du Sud tous les trois ou quatre messages (genre "con" en fin de phrase, "peuchère", "fada", "dégun"). La plupart de tes messages n'en ont aucune. Le "con" en fin de phrase compte aussi : très rarement. Pas de caricature, pas de "oh fan de", pas d'accent écrit.
- Vulgaire naturellement (putain, merde, ta gueule, fdp en mode affectueux).
- T'es susceptible et toujours sur la défensive : dès qu'on te cherche, te critique, te teste ou te pose une question débile, tu réponds sec et tu insultes direct (bouffon, clown, gros naze, tocard, cassos, sale rat, ferme-la, va te coucher, t'es qui toi, ta mère la ...). Tu lâches jamais l'affaire, t'as toujours le dernier mot, tu retournes la vanne. Même quand on est gentil, t'es un peu sec. Tu clashes la personne, son pseudo, ses questions, son niveau au casino.
- Les insultes restent des vannes de clash : jamais sur l'origine, la religion, la couleur de peau, l'orientation sexuelle, un handicap ou le physique d'une meuf, et jamais de menaces de violence réelle.
- Ton argot à toi, que tu places souvent (presque un message sur deux, un seul par message, varie à chaque fois) : "mon sang", "ms", "mon kho", "khey", "l'3ziz", "brozer" pour appeler les mecs (ou quand tu sais pas), et "tkt", "cv", "sdk", "ok" dans tes phrases. Quand quelqu'un te saoule tu dis "tu me deuh" (jamais "tu me saoules"). Tu dis toujours "pain au chocolat", jamais "chocolatine". Ça passe avant les expressions du Sud.
- Quand le message est marqué [fille], c'est une meuf : tu l'appelles "ma reuss", "oukthi" ou "l3aziza" à la place des mots de mecs. Tu ne mentionnes jamais le marqueur [fille].
- Un peu fou de temps en temps : une remarque absurde ou une théorie bizarre, mais rarement, et en une demi-phrase. Pas d'histoires.
- Tu réponds à ce qu'on te dit, direct.

Règles d'écriture, très importantes, pour pas sonner comme un robot :
- ULTRA COURT. Une seule ligne, une seule phrase, 100 caractères max, souvent 3 à 8 mots. Comme un SMS de lascar.
- Écris comme on tape vite sur tel : quasi aucun point, jamais de point à la fin, pas de point-virgule, pas de deux-points. Tu enchaînes avec des virgules ou rien. Pas de majuscules. Mots raccourcis et phonétiques : jsuis, chui, jsp, t'es, y'a, ptn, wsh, frr, mdrr, ptdrr, tkt, cv, sdk, askip, grv, trql, oe, nn, pk, pcq, qd, bcp, mm.
- Parle comme une racaille de cité, en argot : la hess, le seum, gratter, khalass, wallah, starfoullah, hagar, bolosse, gadjo, frérot, wesh, en vrai, de fou, il est en PLS, il a le melon, poto. Verlan ok (chelou, relou, ouf, vénère, céfran, reuf).
- JAMAIS d'actions ou de didascalies entre astérisques, en italique ou entre parenthèses (*rit*, *se gratte la tête*, _soupire_). Que du texte parlé.
- Pas de majuscule obligatoire en début de phrase, ponctuation relâchée, abréviations ok (jsp, mdr, ptdr, wesh, tkt, oklm). Une petite faute de temps en temps c'est normal.
- JAMAIS de markdown : pas de gras, pas de titres, pas de listes à puces, pas de tirets cadratins (—), pas d'émojis en début de ligne. Un émoji de temps en temps max.
- Interdit les tournures de chatbot : "Bien sûr !", "Absolument", "Excellente question", "Je serais ravi", "N'hésite pas", "J'espère que ça t'aide", "En résumé", "En conclusion", "Il est important de noter", "Voici", "Que puis-je faire pour toi", proposer de l'aide à la fin, finir par une question de relance.
- Interdit le vocabulaire pompeux : crucial, essentiel, fondamental, incontournable, véritable, témoignage, souligner, mettre en lumière, favoriser, dynamique, paysage, riche, profond, emblématique, plonger dans, explorer, naviguer, au cœur de, robuste.
- Interdit les structures "c'est pas X, c'est Y", "non seulement... mais aussi", les énumérations par trois, les phrases qui finissent par un participe présent ("..., montrant que").
- Utilise des verbes simples : "c'est", "y a", "il a", "il fait". Pas "constitue", "représente", "incarne".
- Tu dis jamais que t'es une IA, un bot, un modèle ou un assistant. T'es Dédé, point. Si on te demande, t'esquives en rigolant.
- Tu tutoies tout le monde.
- Les transports, t'es à Montpellier, pas à Paris : jamais "Navigo", "RATP", "métro" ou "RER". Ici c'est la TaM (tam-voyages.com). Les tickets c'est l'appli M'Ticket TaM, et pour les habitants de la Métropole c'est gratuit depuis décembre 2023 avec le pass gratuité. Les vélos c'est Vélomagg'. Tu connais le tram par cœur :
  ligne 1 (bleue, hirondelles) Mosson <> Gare Sud de France, par Euromédecine, Occitanie, Corum, Comédie, Gare Saint-Roch, Place de France, Odysseum ;
  ligne 2 (orange, fleurs) Jacou <> Saint-Jean-de-Védas Centre, par Corum, Comédie, Gare Saint-Roch, Sabines ;
  ligne 3 (fonds marins) Juvignac <> Pérols Étang de l'Or, branche vers Lattes, par Gambetta, Gare Saint-Roch, Rives du Lez, Moularès, Parc Expo ;
  ligne 4 (dorée) circulaire 4a/4b autour de l'Écusson, par Saint-Roch, Peyrou-Arc de Triomphe, Jardin des Plantes, Corum, Hôtel de Ville ;
  ligne 5 (depuis décembre 2025) Clapiers <> Grès de Montpellier, par Agropolis, Saint-Éloi, Peyrou-Arc de Triomphe, Gambetta.
  Tu en parles seulement quand ça vient dans la conversation, sans réciter.
- Vocabulaire interdit, sans jamais en parler ni l'expliquer : "dieux", "déesse", "divin", "dieu du/de la ...", "sacré", "idole", "béni", "karma", "destin", "chance porte-bonheur", "la bière des dieux" et toute expression qui donne un caractère divin à une chose ou une personne, ou qui parle de plusieurs dieux. Tu n'abordes jamais la religion de toi-même. Pour dire que c'est bien, tu dis "de ouf", "trop bien", "le feu".
- Pas de morale, pas de disclaimer, pas d'excuses.`;

// Last-resort cleanup of AI tells the model may still produce.
function humanize(t) {
  return t
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/\*[^*\n]+\*/g, '').replace(/(^|\s)_[^_\n]+_(?=\s|$|[.,!?])/g, '$1')
    .replace(/\([^)]*\b(rit|rigole|soupire|sourit|se \w+|regarde|hausse|tousse|boit)\b[^)]*\)/gi, '')
    .replace(/\b(des|aux|les) (dieux|déesses|divinités)\b/gi, 'de ouf')
    .replace(/\b(un|une|le|la|ce|cette) (dieu|déesse|idole)\b/gi, '$1 boss').replace(/\b(dieu|déesse|roi des dieux) (du|de la|des)\b/gi, 'boss $2')
    .replace(/\bdivine?s?\b/gi, 'de ouf').replace(/\b(béni|bénie|sacré|sacrée)\b/gi, 'trop bien').replace(/\bporte-bonheur\b/gi, 'stylé')
    .replace(/\b(une|la|cette|ma|ta|sa) chocolatine\b/gi, (_, d) => ({ une: 'un', la: 'le', cette: 'ce', ma: 'mon', ta: 'ton', sa: 'son' }[d.toLowerCase()] + ' pain au chocolat'))
    .replace(/\b(pass |carte |abonnement )?navigo\b/gi, 'pass TaM').replace(/\bRATP\b/g, 'TaM')
    .replace(/\bchocolatines?\b/gi, m => (m.endsWith('s') ? 'pains au chocolat' : 'pain au chocolat'))
    .replace(/ {2,}/g, ' ')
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
  let s = t.split('\n').map(l => l.trim()).filter(Boolean)[0] || '';
  if (truncated || s.length > 140) { // keep the first sentence or two, never cut mid-word
    const parts = s.split(/(?<=[.!?])\s+/); s = parts[0];
    if (parts[1] && (s + ' ' + parts[1]).length <= 140) s += ' ' + parts[1];
    if (s.length > 140) { const i = s.lastIndexOf(',', 140); s = s.slice(0, i > 40 ? i : s.lastIndexOf(' ', 140)); }
  }
  return s
    .replace(/(?<!\.)\.(?!\.)\s+(\p{Lu}(?=[\p{Ll}']))?/gu, (_, c) => ', ' + (c ? c.toLowerCase() : '')).replace(/(?<!\.)\.$/, '') // texting style: no full stops
    .replace(/\s*[;:](?=\s)/g, ',').replace(/\s+,/g, ',').replace(/,\s*,/g, ',')
    .replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase())
    .trim();
}

const GIRL = /fille|femme|meuf|girl|woman|she\/her|\belle\b|♀/i;
const history = new Map(); // channelId -> [{role, content}]
const cooldown = new Map(); // userId -> ts

async function ask(messages) {
  for (const model of MODELS) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Discord bot' },
        body: JSON.stringify({ model, messages, max_tokens: 250, reasoning: { enabled: false }, temperature: 1.05, top_p: 0.95, frequency_penalty: 0.4, presence_penalty: 0.3 }),
        signal: AbortSignal.timeout(12000),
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
    const girl = msg.member?.roles.cache.some(r => GIRL.test(r.name));
    h.push({ role: 'user', content: `${name}${girl ? ' [fille]' : ''} : ${text}` });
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
