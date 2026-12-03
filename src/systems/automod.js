const { PermissionFlagsBits: P } = require('discord.js');
const { config, kv } = require('../lib/db');
const { sendLog, modCase } = require('../lib/modlog');
const { embed, C } = require('../lib/util');

const spam = new Map(); // guild:user -> timestamps
const dupes = new Map(); // guild:user -> {content, n}
const strikes = new Map(); // guild:user -> {n, at}
const wordCache = new Map();

function getWordRegexes(guildId, words) {
  const wordsKey = words.join('\u0000');
  const cached = wordCache.get(guildId);
  if (cached && cached.wordsRef === words && cached.wordsKey === wordsKey) return cached.regexes;
  const regexes = words.map(w => new RegExp(`(^|\\W)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\W)`, 'i'));
  wordCache.set(guildId, { wordsRef: words, wordsKey, regexes });
  return regexes;
}

setInterval(() => {
  const cutoff = Date.now() - 600000;
  for (const [k, list] of spam) {
    if (!list.length || list[list.length - 1] < cutoff) spam.delete(k);
  }
  for (const [k, d] of dupes) {
    if (!d.at || d.at < cutoff) dupes.delete(k);
  }
  for (const [k, s] of strikes) {
    if (s.at < cutoff) strikes.delete(k);
  }
}, 300000).unref();

const INVITE = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|discord\.me)\/[\w-]+/i;
const LINK = /https?:\/\/([^\s/]+)/gi;
const ZALGO = /[̀-ͯ҉]{3,}/;
const EMOJI = /<a?:\w+:\d+>|\p{Extended_Pictographic}/gu;

function exempt(message, am) {
  const m = message.member;
  if (!m) return true;
  if (m.id === message.guild.ownerId || m.permissions.has(P.ManageMessages) || m.permissions.has(P.Administrator)) return true;
  if (am.ignoredChannels.includes(message.channel.id) || am.ignoredChannels.includes(message.channel.parentId)) return true;
  if (am.ignoredRoles.some(r => m.roles.cache.has(r))) return true;
  return false;
}

function detect(message, am) {
  const c = message.content || '';
  const key = `${message.guild.id}:${message.author.id}`;
  if (am.spam) {
    const now = Date.now();
    const list = (spam.get(key) || []).filter(t => now - t < am.spamWindow * 1000);
    list.push(now); spam.set(key, list);
    if (list.length > am.spamLimit) return 'Message spam';
    const d = dupes.get(key);
    if (c && d?.content === c) { d.n++; d.at = Date.now(); if (d.n >= 4) return 'Repeated messages'; } else dupes.set(key, { content: c, n: 1, at: Date.now() });
  }
  if (am.invites && INVITE.test(c)) return 'Discord invite';
  if (am.links) {
    const hosts = [...c.matchAll(LINK)].map(x => x[1].toLowerCase());
    if (hosts.some(h => !am.allowedLinks.some(a => h === a || h.endsWith('.' + a)))) return 'Link';
  }
  if (am.mentions && (message.mentions.users.size + message.mentions.roles.size) >= am.mentionLimit) return 'Mass mention';
  if (am.caps && c.length >= 12) {
    const letters = c.replace(/[^a-z]/gi, '');
    if (letters.length >= 10 && (letters.replace(/[^A-Z]/g, '').length / letters.length) * 100 >= am.capsPercent) return 'Excessive caps';
  }
  if (am.emojis && (c.match(EMOJI) || []).length > am.emojiLimit) return 'Emoji spam';
  if (am.zalgo && ZALGO.test(c)) return 'Zalgo text';
  if (am.newlines && c.split('\n').length > am.newlineLimit) return 'Too many lines';
  if (am.badwords && am.words.length) {
    const norm = c.toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4]/g, 'a').replace(/[5$]/g, 's');
    const regexes = getWordRegexes(message.guild.id, am.words);
    if (regexes.find(re => re.test(norm))) return 'Blocked word';
  }
  return null;
}

async function punish(message, reason, am) {
  const { guild, member, author } = message;
  await message.delete().catch(() => {});
  const key = `${guild.id}:${author.id}`;
  const s = strikes.get(key);
  const n = s && Date.now() - s.at < 600000 ? s.n + 1 : 1;
  strikes.set(key, { n, at: Date.now() });
  const warn = await message.channel.send({ content: `<@${author.id}>`, embeds: [embed(`Your message was removed: **${reason}**.`)], allowedMentions: { users: [author.id] } }).catch(() => null);
  if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
  sendLog(guild, 'automod', embed(null, {
    author: { name: `Automod · ${reason}`, iconURL: author.displayAvatarURL() },
    fields: [['User', `<@${author.id}> \`${author.id}\``], ['Channel', `<#${message.channel.id}>`], ['Strike', `${n}/${am.strikes}`], ['Content', (message.content || '—').slice(0, 1000), false]], timestamp: true,
  }));
  if (n >= am.strikes) {
    strikes.delete(key);
    const r = `Automod: ${am.strikes} strikes (${reason})`;
    if (am.strikeAction === 'timeout') await member.timeout(am.strikeDuration * 1000, r).catch(() => {});
    if (am.strikeAction === 'kick') await member.kick(r).catch(() => {});
    if (am.strikeAction === 'ban') await member.ban({ reason: r }).catch(() => {});
    await modCase(guild, { user: author, mod: message.client.user, type: am.strikeAction === 'timeout' ? 'timeout' : am.strikeAction, reason: r, duration: am.strikeAction === 'timeout' ? am.strikeDuration * 1000 : null });
  }
}

function init(client) {
  client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;
    const am = config.get(message.guild.id).automod;
    if (!am.enabled || exempt(message, am)) return;
    const reason = detect(message, am);
    if (reason) punish(message, reason, am);
  });
  client.on('messageUpdate', async (_, message) => {
    if (!message.guild || message.author?.bot || message.partial) return;
    const am = config.get(message.guild.id).automod;
    if (!am.enabled || exempt(message, am)) return;
    const reason = detect({ ...message, content: message.content, mentions: message.mentions, guild: message.guild, author: message.author, channel: message.channel, member: message.member }, { ...am, spam: false });
    if (reason) punish(message, reason, am);
  });
  // ghost ping detection
  client.on('messageDelete', async message => {
    if (!message.guild || message.author?.bot || message.partial) return;
    const am = config.get(message.guild.id).automod;
    if (!am.enabled || !am.ghostping) return;
    const pinged = message.mentions.users.filter(u => !u.bot && u.id !== message.author.id);
    if (pinged.size && Date.now() - message.createdTimestamp < 60000) {
      message.channel.send({ embeds: [embed(`**Ghost ping** by <@${message.author.id}>\n${message.content.slice(0, 500)}`, { color: C.black })] }).catch(() => {});
    }
  });
}

module.exports = { init, detect };
