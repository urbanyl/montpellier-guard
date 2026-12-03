const { Client, GatewayIntentBits, Partials, Collection, ActivityType, PermissionsBitField } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { config, db } = require('./lib/db');
const Context = require('./lib/context');
const { fail, fmtDuration, permName } = require('./lib/util');

if (!process.env.TOKEN) { console.error('Missing TOKEN in .env'); process.exit(1); }

const lockFile = path.join(__dirname, '..', 'data', 'bot.lock');
const pidAlive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
fs.mkdirSync(path.dirname(lockFile), { recursive: true });
if (fs.existsSync(lockFile)) {
  const other = parseInt(fs.readFileSync(lockFile, 'utf8').trim(), 10);
  if (Number.isInteger(other) && other !== process.pid && pidAlive(other)) {
    console.error(`Another instance is already running (PID ${other}).`);
    process.exit(1);
  }
}
fs.writeFileSync(lockFile, String(process.pid));
const releaseLock = () => {
  try {
    if (fs.existsSync(lockFile) && fs.readFileSync(lockFile, 'utf8').trim() === String(process.pid)) fs.unlinkSync(lockFile);
  } catch (e) {}
};
process.on('exit', releaseLock);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildInvites, GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.GuildExpressions, GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember, Partials.User],
  allowedMentions: { parse: ['users'], repliedUser: false },
});

client.commands = new Collection();
client.aliases = new Collection();
client.components = new Map(); // customId prefix -> handler(interaction, parts)
client.cooldowns = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of client.cooldowns) if (v <= now) client.cooldowns.delete(k); }, 600000).unref();
client.owners = (process.env.OWNERS || '').split(',').map(s => s.trim()).filter(Boolean);
client.startedAt = Date.now();

let shuttingDown = false;
const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  try { client.destroy(); } catch (e) {}
  try { db.close(); } catch (e) {}
  releaseLock();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

for (const file of fs.readdirSync(path.join(__dirname, 'commands')).filter(f => f.endsWith('.js'))) {
  const mod = require(`./commands/${file}`);
  const category = mod.category || file.replace('.js', '');
  for (const cmd of mod.commands || mod) {
    cmd.category = cmd.category || category;
    if (client.commands.has(cmd.name)) console.warn(`Duplicate command: ${cmd.name}`);
    client.commands.set(cmd.name, cmd);
    for (const a of cmd.aliases || []) client.aliases.set(a, cmd.name);
  }
  if (mod.components) for (const [k, fn] of Object.entries(mod.components)) client.components.set(k, fn);
}
for (const file of fs.readdirSync(path.join(__dirname, 'systems')).filter(f => f.endsWith('.js'))) {
  const sys = require(`./systems/${file}`);
  if (typeof sys.init === 'function') sys.init(client);
  if (sys.components) for (const [k, fn] of Object.entries(sys.components)) client.components.set(k, fn);
}

function hasPerms(ctx, perms) {
  if (!perms?.length) return true;
  const m = ctx.member;
  if (m.id === ctx.guild.ownerId || client.owners.includes(m.id)) return true;
  if (m.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
  if (ctx.cfg.adminRoles.some(r => m.roles.cache.has(r))) return true;
  const modOk = ['BanMembers', 'KickMembers', 'ModerateMembers', 'ManageMessages'];
  if (perms.every(p => modOk.includes(p)) && ctx.cfg.modRoles.some(r => m.roles.cache.has(r))) return true;
  return m.permissions.has(perms);
}

client.run = async message => {
  if (message.author.bot || !message.guild) return;
  const cfg = config.get(message.guild.id);
  const mention = new RegExp(`^<@!?${client.user.id}>\\s*`);
  let prefix = cfg.prefix;
  if (mention.test(message.content)) prefix = message.content.match(mention)[0];
  else if (!message.content.startsWith(prefix)) return;
  const args = message.content.slice(prefix.length).trim().split(/\s+/).filter(Boolean);
  const name = args.shift()?.toLowerCase();
  if (!name) return;
  const cmd = client.commands.get(name) || client.commands.get(client.aliases.get(name));
  if (!cmd) return;
  if (cfg.disabled.includes(cmd.name) || cfg.disabled.includes(`cat:${cmd.category}`)) return;
  const ctx = await new Context(client, message, args, cfg, cfg.prefix, cmd).init();
  if (cmd.owner && !(message.author.id === message.guild.ownerId || client.owners.includes(message.author.id))) return ctx.fail('Seul le propriétaire du serveur peut utiliser ça.');
  if (!hasPerms(ctx, cmd.perms)) return ctx.fail(`Il te faut la permission : ${cmd.perms.map(p => `\`${permName(p)}\``).join(', ')}`);
  if (cmd.botPerms?.length && !message.guild.members.me.permissions.has(cmd.botPerms)) return ctx.fail(`Il me manque la permission : ${cmd.botPerms.map(p => `\`${permName(p)}\``).join(', ')}`);
  if (cmd.cooldown) {
    const key = `${cmd.name}:${message.guild.id}:${message.author.id}`;
    const until = client.cooldowns.get(key) || 0;
    if (until > Date.now()) return ctx.fail(`Doucement ! Réessaie dans **${fmtDuration(until - Date.now())}**.`);
    client.cooldowns.set(key, Date.now() + cmd.cooldown * 1000);
  }
  try { await cmd.run(ctx); }
  catch (err) { console.error(`[${cmd.name}]`, err); ctx.send(fail(`Oups, un truc a planté : \`${String(err.message).slice(0, 200)}\``)); }
};

client.on('interactionCreate', async i => {
  if (!i.isButton() && !i.isAnySelectMenu() && !i.isModalSubmit()) return;
  const [key, ...parts] = i.customId.split(':');
  const fn = client.components.get(key);
  if (!fn) return;
  try { await fn(i, parts, client); }
  catch (err) {
    console.error(`[component ${key}]`, err);
    const p = { embeds: [fail('Oups, un truc a planté.')], ephemeral: true };
    i.replied || i.deferred ? i.followUp(p).catch(() => {}) : i.reply(p).catch(() => {});
  }
});

client.once('clientReady', async () => {
  console.log(`[MONTPELLIER GUARD] online as ${client.user.tag} · ${client.commands.size} commands · ${client.guilds.cache.size} servers`);
  const setStatus = () => client.user.setPresence({ activities: [{ name: `${config.get(process.env.GUILD_ID || '0').prefix}help · ${client.guilds.cache.reduce((a, g) => a + g.memberCount, 0)} membres`, type: ActivityType.Watching }], status: 'online' });
  setStatus(); setInterval(setStatus, 300000);
  client.emit('botReady');
});

client.on('messageCreate', m => client.run(m));
process.on('unhandledRejection', e => console.error('[unhandled]', e?.message || e));
process.on('uncaughtException', e => console.error('[uncaught]', e));

client.login(process.env.TOKEN).catch(e => { console.error('Login failed:', e.message); process.exit(1); });
module.exports = client;
