'use strict';

/**
 * Zero-Dependency Support Ticket Lifecycle Manager + Discord Dark-Mode HTML & Markdown Transcript Generator.
 */

function createMemoryAdapter() {
  const map = new Map();
  return {
    get(k, d) { return map.has(k) ? structuredClone(map.get(k)) : d; },
    set(k, v) { map.set(k, structuredClone(v)); }
  };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class TicketManager {
  constructor(options = {}) {
    this._adapter = options.store || createMemoryAdapter();
    this._namespace = options.namespace || 'tickets';
    this._maxOpenPerUser = options.maxOpenPerUser ?? 3;
  }

  _key(guildId) {
    return `${this._namespace}.${guildId}`;
  }

  _load(guildId) {
    return this._adapter.get(this._key(guildId), { nextNumber: 1, tickets: [] });
  }

  _save(guildId, data) {
    this._adapter.set(this._key(guildId), data);
  }

  open(spec) {
    if (!spec || !spec.guildId || !spec.userId) {
      throw new TypeError('TicketManager.open() requires { guildId, userId }.');
    }
    const data = this._load(spec.guildId);
    const openByUser = data.tickets.filter((t) => t.userId === String(spec.userId) && t.status !== 'closed');
    if (this._maxOpenPerUser > 0 && openByUser.length >= this._maxOpenPerUser) {
      return {
        ok: false,
        error: `Maximum of ${this._maxOpenPerUser} open ticket(s) per user reached.`,
        openTickets: openByUser
      };
    }

    const num = data.nextNumber;
    const slug = `ticket-${String(num).padStart(4, '0')}`;
    const ticket = {
      id: slug,
      number: num,
      guildId: String(spec.guildId),
      channelId: spec.channelId ? String(spec.channelId) : null,
      userId: String(spec.userId),
      category: String(spec.category || 'general'),
      subject: String(spec.subject || 'Support Request'),
      priority: ['low', 'normal', 'high', 'urgent'].includes(spec.priority) ? spec.priority : 'normal',
      status: 'open',
      claimedBy: null,
      participants: [String(spec.userId)],
      createdAt: new Date().toISOString(),
      closedAt: null,
      closedBy: null,
      closeReason: null,
      meta: spec.meta || null
    };

    data.nextNumber += 1;
    data.tickets.push(ticket);
    this._save(spec.guildId, data);

    return { ok: true, ticket };
  }

  get(guildId, idOrChannelId) {
    const data = this._load(guildId);
    const target = String(idOrChannelId);
    return data.tickets.find((t) => t.id === target || t.channelId === target || String(t.number) === target) || null;
  }

  claim(guildId, idOrChannelId, staffId) {
    const data = this._load(guildId);
    const target = String(idOrChannelId);
    const ticket = data.tickets.find((t) => t.id === target || t.channelId === target);
    if (!ticket || ticket.status === 'closed') return null;
    ticket.claimedBy = String(staffId);
    ticket.status = 'claimed';
    if (!ticket.participants.includes(String(staffId))) ticket.participants.push(String(staffId));
    this._save(guildId, data);
    return ticket;
  }

  unclaim(guildId, idOrChannelId) {
    const data = this._load(guildId);
    const target = String(idOrChannelId);
    const ticket = data.tickets.find((t) => t.id === target || t.channelId === target);
    if (!ticket || ticket.status === 'closed') return null;
    ticket.claimedBy = null;
    ticket.status = 'open';
    this._save(guildId, data);
    return ticket;
  }

  addParticipant(guildId, idOrChannelId, userId) {
    const data = this._load(guildId);
    const target = String(idOrChannelId);
    const ticket = data.tickets.find((t) => t.id === target || t.channelId === target);
    if (!ticket) return null;
    const uid = String(userId);
    if (!ticket.participants.includes(uid)) ticket.participants.push(uid);
    this._save(guildId, data);
    return ticket;
  }

  close(guildId, idOrChannelId, closedBy = 'system', reason = 'Resolved') {
    const data = this._load(guildId);
    const target = String(idOrChannelId);
    const ticket = data.tickets.find((t) => t.id === target || t.channelId === target);
    if (!ticket) return null;
    ticket.status = 'closed';
    ticket.closedAt = new Date().toISOString();
    ticket.closedBy = String(closedBy);
    ticket.closeReason = String(reason);
    this._save(guildId, data);
    return ticket;
  }

  list(guildId, filter = {}) {
    const data = this._load(guildId);
    return data.tickets.filter((t) => {
      if (filter.status && t.status !== filter.status) return false;
      if (filter.userId && t.userId !== String(filter.userId)) return false;
      if (filter.category && t.category !== filter.category) return false;
      if (filter.openOnly && t.status === 'closed') return false;
      return true;
    });
  }

  stats(guildId) {
    const data = this._load(guildId);
    return {
      total: data.tickets.length,
      open: data.tickets.filter((t) => t.status === 'open').length,
      claimed: data.tickets.filter((t) => t.status === 'claimed').length,
      closed: data.tickets.filter((t) => t.status === 'closed').length
    };
  }
}

/**
 * Generates a self-contained, XSS-safe Discord Dark-Mode HTML or Markdown transcript from messages.
 */
function generateTranscript(messages, options = {}) {
  const list = Array.from(messages || []);
  const format = options.format === 'markdown' || options.format === 'md' ? 'markdown' : 'html';
  const title = options.title || 'Ticket Transcript';
  const guildName = options.guildName || 'Discord Server';
  const channelName = options.channelName || 'ticket';

  if (format === 'markdown') {
    const lines = [
      `# ${title}`,
      `> Server: **${guildName}** | Channel: \`#${channelName}\` | Messages: ${list.length}`,
      ''
    ];
    for (const msg of list) {
      const author = msg.author?.tag || msg.author?.username || msg.author || 'Unknown';
      const ts = msg.createdAt ? new Date(msg.createdAt).toISOString() : (msg.timestamp || '');
      lines.push(`**[${ts}] ${author}:**`);
      if (msg.content) lines.push(msg.content);
      if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          lines.push(`- Attachment: ${att.url || att.name || att}`);
        }
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  const rowsHtml = list.map((msg) => {
    const authorName = escapeHtml(msg.author?.globalName || msg.author?.username || msg.author?.tag || msg.author || 'Unknown');
    const isBot = Boolean(msg.author?.bot);
    const ts = msg.createdAt ? new Date(msg.createdAt).toLocaleString('en-GB', { hour12: false }) : escapeHtml(msg.timestamp || '');
    const content = escapeHtml(msg.content || '').replace(/\n/g, '<br/>');

    const embedsHtml = Array.isArray(msg.embeds) && msg.embeds.length > 0
      ? msg.embeds.map((e) => `<div class="embed">${e.title ? `<div class="embed-title">${escapeHtml(e.title)}</div>` : ''}${e.description ? `<div>${escapeHtml(e.description).replace(/\n/g, '<br/>')}</div>` : ''}</div>`).join('')
      : '';

    const attachHtml = Array.isArray(msg.attachments) && msg.attachments.length > 0
      ? `<div class="attachments">${msg.attachments.map((a) => {
          const url = escapeHtml(a.url || String(a));
          const name = escapeHtml(a.name || url);
          return `<a href="${url}" target="_blank" rel="noopener noreferrer">📎 ${name}</a>`;
        }).join(' ')}</div>`
      : '';

    return `<div class="msg"><div class="meta"><span class="author">${authorName}</span>${isBot ? '<span class="bot">APP</span>' : ''}<span class="ts">${ts}</span></div><div class="body">${content}</div>${embedsHtml}${attachHtml}</div>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; background: #1e1f22; color: #dbdee1; font-family: system-ui, -apple-system, sans-serif; line-height: 1.5; }
  header { background: #2b2d31; padding: 18px 24px; border-bottom: 1px solid #3f4147; }
  header h1 { margin: 0 0 4px; font-size: 20px; color: #fff; }
  header .sub { color: #949ba4; font-size: 13px; }
  main { max-width: 920px; margin: 16px auto; padding: 0 18px 40px; }
  .msg { padding: 10px 14px; border-radius: 8px; margin-bottom: 6px; background: #2b2d31; }
  .meta { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
  .author { font-weight: 600; color: #f2f3f5; }
  .bot { background: #5865f2; color: #fff; font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 4px; }
  .ts { color: #949ba4; font-size: 12px; }
  .body { white-space: pre-wrap; word-break: break-word; }
  .embed { margin-top: 8px; padding: 10px 12px; background: #232428; border-left: 4px solid #5865f2; border-radius: 4px; }
  .embed-title { font-weight: 600; color: #fff; margin-bottom: 4px; }
  .attachments { margin-top: 8px; font-size: 13px; }
  .attachments a { color: #00a8fc; text-decoration: none; margin-right: 10px; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <div class="sub">${escapeHtml(guildName)} · #${escapeHtml(channelName)} · ${list.length} message(s)</div>
  </header>
  <main>
${rowsHtml || '<p class="sub">No messages recorded.</p>'}
  </main>
</body>
</html>
`;
}

module.exports = {
  TicketManager,
  createTicketManager: (opts) => new TicketManager(opts),
  generateTranscript
};
