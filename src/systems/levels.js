const { config, members, activity } = require('../lib/db');
const { levelFromXp, rand, template, embed } = require('../lib/util');

const lastXp = new Map();
const voiceJoin = new Map(); // guild:user -> timestamp of last tick

async function applyRewards(member, level, lv) {
  const entries = Object.entries(lv.rewards).map(([l, r]) => [parseInt(l), r]).sort((a, b) => a[0] - b[0]);
  const earned = entries.filter(([l]) => l <= level);
  if (!earned.length) return;
  const top = earned.at(-1)[1];
  for (const [, roleId] of earned) {
    if (!lv.stack && roleId !== top) { if (member.roles.cache.has(roleId)) await member.roles.remove(roleId).catch(() => {}); continue; }
    if (!member.roles.cache.has(roleId)) await member.roles.add(roleId).catch(() => {});
  }
}

async function addXp(member, amount, channel) {
  const g = member.guild.id;
  const cfg = config.get(g);
  const lv = cfg.levels;
  const mult = Math.max(1, ...member.roles.cache.map(r => lv.multipliers[r.id] || 1));
  amount = Math.round(amount * mult);
  const row = members.get(g, member.id);
  const before = levelFromXp(row.xp).level;
  const xp = row.xp + amount;
  const after = levelFromXp(xp).level;
  members.set(g, member.id, { xp, level: after });
  if (after > before) {
    await applyRewards(member, after, lv);
    const target = lv.channel === 'dm' ? null : (lv.channel ? member.guild.channels.cache.get(lv.channel) : channel);
    const text = template(lv.message, member, { level: after });
    if (lv.channel === 'dm') member.send({ embeds: [embed(text)] }).catch(() => {});
    else if (target && lv.channel !== 'off') target.send({ content: text, allowedMentions: { users: [member.id] } }).catch(() => {});
  }
}

function init(client) {
  client.levels = { addXp, applyRewards };
  client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot || !message.member) return;
    const g = message.guild.id;
    members.add(g, message.author.id, 'messages', 1);
    activity.track(g, message.author.id, 1, 0);
    const lv = config.get(g).levels;
    if (!lv.enabled || lv.noXpChannels.includes(message.channel.id) || lv.noXpRoles.some(r => message.member.roles.cache.has(r))) return;
    const key = `${g}:${message.author.id}`;
    if (Date.now() - (lastXp.get(key) || 0) < lv.cooldown * 1000) return;
    lastXp.set(key, Date.now());
    addXp(message.member, rand(lv.min, lv.max), message.channel);
  });

  const eligible = s => s.channelId && !s.member?.user.bot && s.channelId !== s.guild.afkChannelId;
  client.on('voiceStateUpdate', (o, n) => {
    const key = `${n.guild.id}:${n.id}`;
    if (eligible(o) && voiceJoin.has(key)) flush(o.member, key);
    if (eligible(n)) voiceJoin.set(key, Date.now()); else voiceJoin.delete(key);
  });
  function flush(member, key) {
    const start = voiceJoin.get(key);
    if (!start || !member) return;
    const sec = Math.floor((Date.now() - start) / 1000);
    voiceJoin.set(key, Date.now());
    if (sec <= 0) return;
    members.add(member.guild.id, member.id, 'voice', sec);
    activity.track(member.guild.id, member.id, 0, sec);
  }
  // every minute: flush voice time and give voice XP to members not alone/deafened
  setInterval(() => {
    for (const guild of client.guilds.cache.values()) {
      const lv = config.get(guild.id).levels;
      for (const state of guild.voiceStates.cache.values()) {
        if (!eligible(state)) continue;
        const key = `${guild.id}:${state.id}`;
        if (!voiceJoin.has(key)) { voiceJoin.set(key, Date.now()); continue; }
        flush(state.member, key);
        const humans = state.channel?.members.filter(m => !m.user.bot).size || 0;
        if (lv.enabled && lv.voiceXp && humans >= 2 && !state.selfDeaf && !state.serverDeaf) addXp(state.member, lv.voiceXp, null);
      }
    }
  }, 60000);
  setInterval(() => {
    const now = Date.now();
    const maxCd = Math.max(120, [...client.guilds.cache.values()].reduce((m, gl) => Math.max(m, config.get(gl.id).levels.cooldown || 0), 0));
    const cutoff = now - maxCd * 1000;
    for (const [key, at] of lastXp) if (at < cutoff) lastXp.delete(key);
  }, 300000).unref();
  client.on('botReady', () => {
    for (const guild of client.guilds.cache.values()) for (const s of guild.voiceStates.cache.values()) if (eligible(s)) voiceJoin.set(`${guild.id}:${s.id}`, Date.now());
  });
  client.flushVoice = (member) => { const key = `${member.guild.id}:${member.id}`; if (voiceJoin.has(key)) flush(member, key); };
}

module.exports = { init, addXp, applyRewards };
