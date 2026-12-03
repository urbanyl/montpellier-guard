const { embed, ok, fail } = require('./util');

const ID_RE = /^<@!?(\d{17,20})>$|^(\d{17,20})$/;
const ROLE_RE = /^<@&(\d{17,20})>$|^(\d{17,20})$/;
const CHAN_RE = /^<#(\d{17,20})>$|^(\d{17,20})$/;

class Context {
  constructor(client, message, args, cfg, prefix, command) {
    Object.assign(this, { client, message, args, cfg, prefix, command });
    this.guild = message.guild;
    this.member = message.member;
    this.author = message.author;
    this.channel = message.channel;
    this.replied = null;
  }
  async init() {
    if (this.message.reference?.messageId) {
      this.replied = await this.message.fetchReference().catch(() => null);
    }
    return this;
  }
  send(payload) {
    if (typeof payload === 'string') payload = { content: payload };
    else if (payload?.data || payload?.toJSON) payload = { embeds: [payload] };
    return this.message.reply({ allowedMentions: { repliedUser: false, parse: [] }, ...payload }).catch(() => this.channel.send(payload).catch(() => null));
  }
  ok(t) { return this.send(ok(t)); }
  fail(t) { return this.send(fail(t)); }
  embed(d, o) { return this.send(embed(d, o)); }
  usage() { return this.fail(`Utilisation : \`${this.prefix}${this.command.name}${this.command.usage ? ' ' + this.command.usage : ''}\``); }
  rest(from = 0) { return this.args.slice(from).join(' ').trim(); }

  async findMember(q) {
    if (!q) return null;
    const m = q.match(ID_RE);
    if (m) return this.guild.members.fetch(m[1] || m[2]).catch(() => null);
    const lower = q.toLowerCase();
    const cache = this.guild.members.cache;
    return cache.find(x => x.user.username.toLowerCase() === lower || x.displayName.toLowerCase() === lower || x.user.tag.toLowerCase() === lower)
      || cache.find(x => x.user.username.toLowerCase().startsWith(lower) || x.displayName.toLowerCase().startsWith(lower)) || null;
  }
  /** Target from first arg, else from the replied message. Consumes the arg if used. */
  async target({ self = false } = {}) {
    if (this.args[0]) {
      const m = await this.findMember(this.args[0]);
      if (m) { this.args.shift(); return m; }
    }
    if (this.replied) {
      const m = this.replied.member || await this.guild.members.fetch(this.replied.author.id).catch(() => null);
      if (m) return m;
    }
    return self ? this.member : null;
  }
  async targetUser({ self = false } = {}) {
    if (this.args[0]) {
      const m = this.args[0].match(ID_RE);
      if (m) { const u = await this.client.users.fetch(m[1] || m[2]).catch(() => null); if (u) { this.args.shift(); return u; } }
      const mem = await this.findMember(this.args[0]);
      if (mem) { this.args.shift(); return mem.user; }
    }
    if (this.replied) return this.replied.author;
    return self ? this.author : null;
  }
  findRole(q) {
    if (!q) return null;
    const m = q.match(ROLE_RE);
    if (m) return this.guild.roles.cache.get(m[1] || m[2]) || null;
    const l = q.toLowerCase();
    return this.guild.roles.cache.find(r => r.name.toLowerCase() === l) || this.guild.roles.cache.find(r => r.name.toLowerCase().includes(l)) || null;
  }
  findChannel(q) {
    if (!q) return null;
    const m = q.match(CHAN_RE);
    if (m) return this.guild.channels.cache.get(m[1] || m[2]) || null;
    const l = q.toLowerCase().replace(/^#/, '');
    return this.guild.channels.cache.find(c => c.name.toLowerCase() === l) || null;
  }
}

module.exports = Context;
