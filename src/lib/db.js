const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const dir = path.join(__dirname, '..', '..', 'data');
fs.mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(path.join(dir, 'montpellier.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;
PRAGMA cache_size = -8000;
PRAGMA temp_store = MEMORY;
PRAGMA mmap_size = 134217728;
CREATE TABLE IF NOT EXISTS config (guild_id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS members (
  guild_id TEXT, user_id TEXT,
  xp INTEGER DEFAULT 0, level INTEGER DEFAULT 0,
  messages INTEGER DEFAULT 0, voice INTEGER DEFAULT 0,
  wallet INTEGER DEFAULT 0, bank INTEGER DEFAULT 0,
  data TEXT DEFAULT '{}',
  PRIMARY KEY (guild_id, user_id));
CREATE TABLE IF NOT EXISTS daily (
  guild_id TEXT, user_id TEXT, day TEXT,
  messages INTEGER DEFAULT 0, voice INTEGER DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, day));
CREATE TABLE IF NOT EXISTS cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, num INTEGER, user_id TEXT, mod_id TEXT,
  type TEXT, reason TEXT, created INTEGER, expires INTEGER, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS kv (scope TEXT, key TEXT, value TEXT, PRIMARY KEY (scope, key));
CREATE INDEX IF NOT EXISTS idx_cases ON cases(guild_id, user_id);
CREATE INDEX IF NOT EXISTS idx_daily ON daily(guild_id, day);
`);

const prepCache = new Map();
function prep(sql) {
  let s = prepCache.get(sql);
  if (!s) { s = db.prepare(sql); prepCache.set(sql, s); }
  return s;
}

const DEFAULT_CONFIG = {
  prefix: process.env.PREFIX || '+',
  logs: { mod: null, message: null, member: null, voice: null, server: null, automod: null },
  muteRole: null, jailRole: null,
  automod: {
    enabled: false, spam: true, links: false, invites: true, caps: false, mentions: true,
    emojis: false, zalgo: false, badwords: true, newlines: false, ghostping: false,
    words: [], allowedLinks: ['tenor.com', 'giphy.com'], ignoredChannels: [], ignoredRoles: [],
    action: 'delete', spamLimit: 6, spamWindow: 5, mentionLimit: 5, capsPercent: 70, emojiLimit: 10, newlineLimit: 15,
    strikes: 3, strikeAction: 'timeout', strikeDuration: 600,
  },
  antinuke: {
    enabled: false, whitelist: [], punishment: 'strip', limit: 3, window: 10,
    channels: true, roles: true, bans: true, kicks: true, webhooks: true, bots: true, guild: true, everyone: true,
  },
  antiraid: { enabled: false, joinLimit: 10, joinWindow: 10, action: 'lock', minAge: 0, ageAction: 'kick', raidmode: false },
  verify: { enabled: false, role: null, channel: null },
  levels: {
    enabled: true, min: 15, max: 25, cooldown: 60, voiceXp: 5, channel: null,
    message: 'GG {user}, tu passes niveau **{level}** !', rewards: {}, stack: true, noXpChannels: [], noXpRoles: [], multipliers: {},
  },
  economy: { currency: '€', start: 500, workMin: 100, workMax: 400, crimeMin: 200, crimeMax: 900, crimeFail: 45, robFail: 55, maxBet: 0, shop: [], income: {} },
  welcome: { channel: null, message: 'Bienvenue {user} sur **{server}** ! Tu es le membre n°{count}.', image: true, dm: null },
  goodbye: { channel: null, message: '**{tag}** a quitté le serveur.' },
  autoroles: [], botroles: [],
  suggestions: null, starboard: { channel: null, threshold: 3, emoji: '⭐' },
  counting: { channel: null, current: 0, last: null },
  tickets: { category: null, staff: [], log: null, count: 0 },
  modRoles: [], adminRoles: [],
  disabled: [],
};

const cfgCache = new Map();
function merge(def, val) {
  if (Array.isArray(def)) return Array.isArray(val) ? val : def;
  if (def && typeof def === 'object') {
    const out = {};
    for (const k of new Set([...Object.keys(def), ...Object.keys(val || {})])) out[k] = k in def ? merge(def[k], val?.[k]) : val[k];
    return out;
  }
  return val === undefined ? def : val;
}
const stmt = {
  getCfg: db.prepare('SELECT data FROM config WHERE guild_id = ?'),
  setCfg: db.prepare('INSERT INTO config (guild_id, data) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET data = excluded.data'),
  getMem: db.prepare('SELECT * FROM members WHERE guild_id = ? AND user_id = ?'),
  insMem: db.prepare('INSERT OR IGNORE INTO members (guild_id, user_id, wallet) VALUES (?, ?, ?)'),
  daily: db.prepare(`INSERT INTO daily (guild_id, user_id, day, messages, voice) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(guild_id, user_id, day) DO UPDATE SET messages = messages + excluded.messages, voice = voice + excluded.voice`),
  kvGet: db.prepare('SELECT value FROM kv WHERE scope = ? AND key = ?'),
  kvSet: db.prepare('INSERT INTO kv (scope, key, value) VALUES (?, ?, ?) ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value'),
  kvDel: db.prepare('DELETE FROM kv WHERE scope = ? AND key = ?'),
  kvAll: db.prepare('SELECT key, value FROM kv WHERE scope = ?'),
};

const config = {
  get(guildId) {
    if (cfgCache.has(guildId)) return cfgCache.get(guildId);
    const row = stmt.getCfg.get(guildId);
    const c = merge(DEFAULT_CONFIG, row ? JSON.parse(row.data) : {});
    cfgCache.set(guildId, c);
    return c;
  },
  save(guildId) { stmt.setCfg.run(guildId, JSON.stringify(config.get(guildId))); },
  update(guildId, fn) { const c = config.get(guildId); fn(c); config.save(guildId); return c; },
  reset(guildId) { cfgCache.delete(guildId); stmt.setCfg.run(guildId, '{}'); },
};

// Balances above this break reads (JS numbers lose precision past 2^53), so money is capped.
const MAX_MONEY = 4e15;
const MONEY = new Set(['wallet', 'bank']);
const MEMBER_FIELDS = new Set(['xp', 'level', 'messages', 'voice', 'wallet', 'bank']);
const clampMoney = n => Math.max(-MAX_MONEY, Math.min(MAX_MONEY, Math.trunc(Number(n) || 0)));
db.prepare('UPDATE members SET wallet = MIN(MAX(wallet, ?), ?), bank = MIN(MAX(bank, ?), ?) WHERE ABS(wallet) > ? OR ABS(bank) > ?').run(-MAX_MONEY, MAX_MONEY, -MAX_MONEY, MAX_MONEY, MAX_MONEY, MAX_MONEY);

const members = {
  get(guildId, userId) {
    let row = stmt.getMem.get(guildId, userId);
    if (!row) { stmt.insMem.run(guildId, userId, config.get(guildId).economy.start); row = stmt.getMem.get(guildId, userId); }
    row.data = JSON.parse(row.data || '{}');
    return row;
  },
  set(guildId, userId, fields) {
    members.get(guildId, userId);
    const keys = Object.keys(fields);
    const vals = keys.map(k => (k === 'data' ? JSON.stringify(fields[k]) : MONEY.has(k) ? clampMoney(fields[k]) : fields[k]));
    prep(`UPDATE members SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE guild_id = ? AND user_id = ?`).run(...vals, guildId, userId);
  },
  add(guildId, userId, field, amount) {
    if (!MEMBER_FIELDS.has(field)) throw new Error(`Invalid member field: ${field}`);
    const start = config.get(guildId).economy.start;
    if (MONEY.has(field)) {
      const amt = clampMoney(amount);
      const wallet = field === 'wallet' ? clampMoney(Number(start) + amt) : start;
      const bank = field === 'bank' ? amt : 0;
      prep(`INSERT INTO members (guild_id, user_id, wallet, bank) VALUES (?, ?, ?, ?) ON CONFLICT(guild_id, user_id) DO UPDATE SET ${field} = MIN(MAX(${field} + ?, ?), ?)`).run(guildId, userId, wallet, bank, amt, -MAX_MONEY, MAX_MONEY);
    } else {
      prep(`INSERT INTO members (guild_id, user_id, wallet, ${field}) VALUES (?, ?, ?, ?) ON CONFLICT(guild_id, user_id) DO UPDATE SET ${field} = ${field} + excluded.${field}`).run(guildId, userId, start, amount);
    }
  },
  data(guildId, userId, fn) { const m = members.get(guildId, userId); fn(m.data); members.set(guildId, userId, { data: m.data }); return m.data; },
  top(guildId, field, limit = 10, offset = 0) {
    const expr = field === 'networth' ? '(wallet + bank)' : field;
    return prep(`SELECT *, ${expr} AS score FROM members WHERE guild_id = ? AND ${expr} > 0 ORDER BY ${expr} DESC LIMIT ? OFFSET ?`).all(guildId, limit, offset);
  },
  rank(guildId, userId, field) {
    const expr = field === 'networth' ? '(wallet + bank)' : field;
    const me = prep(`SELECT ${expr} AS v FROM members WHERE guild_id = ? AND user_id = ?`).get(guildId, userId);
    if (!me) return 0;
    return prep(`SELECT COUNT(*) AS c FROM members WHERE guild_id = ? AND ${expr} > ?`).get(guildId, me.v).c + 1;
  },
  count(guildId) { return prep('SELECT COUNT(*) AS c FROM members WHERE guild_id = ?').get(guildId).c; },
  resetField(guildId, field, value = 0) { prep(`UPDATE members SET ${field} = ? WHERE guild_id = ?`).run(MONEY.has(field) ? clampMoney(value) : value, guildId); },
  resetUser(guildId, userId) { prep('DELETE FROM members WHERE guild_id = ? AND user_id = ?').run(guildId, userId); },
};

const today = (d = new Date()) => d.toISOString().slice(0, 10);
const activity = {
  track(guildId, userId, messages = 0, voice = 0) { stmt.daily.run(guildId, userId, today(), messages, voice); },
  user(guildId, userId, days = 14) {
    const since = today(new Date(Date.now() - (days - 1) * 864e5));
    return prep('SELECT day, messages, voice FROM daily WHERE guild_id = ? AND user_id = ? AND day >= ? ORDER BY day').all(guildId, userId, since);
  },
  guild(guildId, days = 14) {
    const since = today(new Date(Date.now() - (days - 1) * 864e5));
    return prep('SELECT day, SUM(messages) AS messages, SUM(voice) AS voice, COUNT(DISTINCT user_id) AS users FROM daily WHERE guild_id = ? AND day >= ? GROUP BY day ORDER BY day').all(guildId, since);
  },
  sum(guildId, userId, days) {
    const since = today(new Date(Date.now() - (days - 1) * 864e5));
    return prep('SELECT COALESCE(SUM(messages),0) AS messages, COALESCE(SUM(voice),0) AS voice FROM daily WHERE guild_id = ? AND user_id = ? AND day >= ?').get(guildId, userId, since);
  },
  topRange(guildId, field, days, limit = 10) {
    const since = today(new Date(Date.now() - (days - 1) * 864e5));
    return prep(`SELECT user_id, SUM(${field}) AS score FROM daily WHERE guild_id = ? AND day >= ? GROUP BY user_id HAVING score > 0 ORDER BY score DESC LIMIT ?`).all(guildId, since, limit);
  },
};

const cases = {
  add(guildId, userId, modId, type, reason, expires = null) {
    const num = (prep('SELECT MAX(num) AS n FROM cases WHERE guild_id = ?').get(guildId).n || 0) + 1;
    prep('INSERT INTO cases (guild_id, num, user_id, mod_id, type, reason, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(guildId, num, userId, modId, type, reason || 'No reason provided', Date.now(), expires);
    return num;
  },
  get(guildId, num) { return prep('SELECT * FROM cases WHERE guild_id = ? AND num = ?').get(guildId, num); },
  user(guildId, userId, type) {
    return type
      ? prep('SELECT * FROM cases WHERE guild_id = ? AND user_id = ? AND type = ? AND active = 1 ORDER BY num DESC').all(guildId, userId, type)
      : prep('SELECT * FROM cases WHERE guild_id = ? AND user_id = ? ORDER BY num DESC').all(guildId, userId);
  },
  byMod(guildId, modId) { return prep('SELECT type, COUNT(*) AS c FROM cases WHERE guild_id = ? AND mod_id = ? GROUP BY type').all(guildId, modId); },
  recent(guildId, limit = 10) { return prep('SELECT * FROM cases WHERE guild_id = ? ORDER BY num DESC LIMIT ?').all(guildId, limit); },
  setReason(guildId, num, reason) { return prep('UPDATE cases SET reason = ? WHERE guild_id = ? AND num = ?').run(reason, guildId, num).changes; },
  deactivate(guildId, num) { return prep('UPDATE cases SET active = 0 WHERE guild_id = ? AND num = ?').run(guildId, num).changes; },
  clear(guildId, userId, type) { return prep('UPDATE cases SET active = 0 WHERE guild_id = ? AND user_id = ? AND type = ?').run(guildId, userId, type).changes; },
  expiring() { return prep("SELECT * FROM cases WHERE active = 1 AND expires IS NOT NULL AND expires <= ? AND type IN ('tempban','jail')").all(Date.now()); },
};

const kv = {
  get(scope, key, def = null) { const r = stmt.kvGet.get(scope, key); return r ? JSON.parse(r.value) : def; },
  set(scope, key, value) { stmt.kvSet.run(scope, key, JSON.stringify(value)); return value; },
  del(scope, key) { return stmt.kvDel.run(scope, key).changes; },
  all(scope) { return stmt.kvAll.all(scope).map(r => ({ key: r.key, value: JSON.parse(r.value) })); },
};

module.exports = { db, config, members, activity, cases, kv, today, DEFAULT_CONFIG };
