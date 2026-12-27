'use strict';

const { createHttpClient } = require('./http.js');
const { resolveColor, validateEmbed, splitMessage, truncate, DISCORD_LIMITS } = require('./discord-utils.js');
const { redactSecrets } = require('./crypto-utils.js');

/**
 * Zero-dependency Discord Webhook Client, Fluent EmbedBuilder, and Logger Transport Adapter.
 */

class EmbedBuilder {
  constructor(initial = {}) {
    this._data = { ...initial };
    if (Array.isArray(initial.fields)) {
      this._data.fields = initial.fields.map((f) => ({ ...f }));
    }
  }

  setTitle(title) {
    this._data.title = truncate(String(title), DISCORD_LIMITS.EMBED_TITLE);
    return this;
  }

  setDescription(description) {
    this._data.description = truncate(String(description), DISCORD_LIMITS.EMBED_DESCRIPTION);
    return this;
  }

  setURL(url) {
    this._data.url = String(url);
    return this;
  }

  setColor(color) {
    this._data.color = resolveColor(color);
    return this;
  }

  setTimestamp(date = new Date()) {
    this._data.timestamp = date instanceof Date ? date.toISOString() : new Date(date).toISOString();
    return this;
  }

  setFooter(textOrObj, iconUrl) {
    if (typeof textOrObj === 'string') {
      this._data.footer = {
        text: truncate(textOrObj, DISCORD_LIMITS.EMBED_FOOTER_TEXT),
        ...(iconUrl ? { icon_url: iconUrl } : {})
      };
    } else if (textOrObj && typeof textOrObj === 'object') {
      this._data.footer = {
        text: truncate(String(textOrObj.text || ''), DISCORD_LIMITS.EMBED_FOOTER_TEXT),
        ...(textOrObj.iconUrl || textOrObj.icon_url ? { icon_url: textOrObj.iconUrl || textOrObj.icon_url } : {})
      };
    }
    return this;
  }

  setAuthor(nameOrObj, iconUrl, url) {
    if (typeof nameOrObj === 'string') {
      this._data.author = {
        name: truncate(nameOrObj, DISCORD_LIMITS.EMBED_AUTHOR_NAME),
        ...(iconUrl ? { icon_url: iconUrl } : {}),
        ...(url ? { url } : {})
      };
    } else if (nameOrObj && typeof nameOrObj === 'object') {
      this._data.author = {
        name: truncate(String(nameOrObj.name || ''), DISCORD_LIMITS.EMBED_AUTHOR_NAME),
        ...(nameOrObj.iconUrl || nameOrObj.icon_url ? { icon_url: nameOrObj.iconUrl || nameOrObj.icon_url } : {}),
        ...(nameOrObj.url ? { url: nameOrObj.url } : {})
      };
    }
    return this;
  }

  setImage(url) {
    this._data.image = { url: String(url) };
    return this;
  }

  setThumbnail(url) {
    this._data.thumbnail = { url: String(url) };
    return this;
  }

  addField(name, value, inline = false) {
    if (!Array.isArray(this._data.fields)) {
      this._data.fields = [];
    }
    if (this._data.fields.length >= DISCORD_LIMITS.EMBED_FIELDS) {
      throw new RangeError(`Discord embeds support at most ${DISCORD_LIMITS.EMBED_FIELDS} fields.`);
    }
    this._data.fields.push({
      name: truncate(String(name), DISCORD_LIMITS.EMBED_FIELD_NAME),
      value: truncate(String(value), DISCORD_LIMITS.EMBED_FIELD_VALUE),
      inline: Boolean(inline)
    });
    return this;
  }

  addFields(...fields) {
    for (const f of fields.flat()) {
      this.addField(f.name, f.value, f.inline);
    }
    return this;
  }

  validate() {
    return validateEmbed(this._data);
  }

  toJSON() {
    return JSON.parse(JSON.stringify(this._data));
  }
}

function parseWebhookUrl(url) {
  const match = String(url || '').trim().match(
    /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/(\d{17,20})\/([A-Za-z0-9_-]+)/i
  );
  if (!match) {
    throw new Error('Invalid Discord Webhook URL.');
  }
  return { id: match[1], token: match[2], url: match[0] };
}

function createWebhookClient(urlOrOptions, extraOptions = {}) {
  const opts = typeof urlOrOptions === 'string'
    ? { url: urlOrOptions, ...extraOptions }
    : { ...(urlOrOptions || {}) };

  const parsed = parseWebhookUrl(opts.url);
  const http = createHttpClient({
    retries: opts.retries ?? 3,
    retryDelayMs: opts.retryDelayMs ?? 500,
    timeoutMs: opts.timeoutMs ?? 15000,
    fetch: opts.fetch
  });

  const defaults = {
    username: opts.username,
    avatar_url: opts.avatarUrl || opts.avatar_url,
    redact: opts.redact !== false
  };

  function normalizePayload(input) {
    const raw = typeof input === 'string' ? { content: input } : { ...(input || {}) };
    const payload = {};

    if (raw.content !== undefined) {
      payload.content = defaults.redact ? redactSecrets(String(raw.content)) : String(raw.content);
    }
    if (raw.username || defaults.username) {
      payload.username = raw.username || defaults.username;
    }
    if (raw.avatarUrl || raw.avatar_url || defaults.avatar_url) {
      payload.avatar_url = raw.avatarUrl || raw.avatar_url || defaults.avatar_url;
    }
    if (raw.tts !== undefined) payload.tts = Boolean(raw.tts);
    if (raw.threadName || raw.thread_name) payload.thread_name = raw.threadName || raw.thread_name;
    if (raw.allowedMentions || raw.allowed_mentions) {
      payload.allowed_mentions = raw.allowedMentions || raw.allowed_mentions;
    }
    if (raw.silent) {
      payload.flags = (raw.flags || 0) | (1 << 12);
    } else if (raw.flags !== undefined) {
      payload.flags = raw.flags;
    }

    if (Array.isArray(raw.embeds)) {
      payload.embeds = raw.embeds.map((e) => {
        const obj = e instanceof EmbedBuilder ? e.toJSON() : { ...e };
        const check = validateEmbed(obj);
        if (!check.valid) {
          throw new Error(`Invalid Discord embed: ${check.errors.join('; ')}`);
        }
        return obj;
      });
    }

    return payload;
  }

  async function send(input, sendOptions = {}) {
    const payload = normalizePayload(input);
    const query = {};
    if (sendOptions.wait !== false) query.wait = 'true';
    if (sendOptions.threadId) query.thread_id = sendOptions.threadId;

    // Auto-split oversized text messages when requested
    if (sendOptions.split && payload.content && payload.content.length > DISCORD_LIMITS.MESSAGE_CONTENT) {
      const chunks = splitMessage(payload.content);
      const responses = [];
      for (let i = 0; i < chunks.length; i += 1) {
        const chunkPayload = {
          ...payload,
          content: chunks[i],
          embeds: i === chunks.length - 1 ? payload.embeds : undefined
        };
        const res = await http.post(parsed.url, chunkPayload, { query });
        responses.push(res.data);
      }
      return responses;
    }

    const res = await http.post(parsed.url, payload, { query });
    return res.data;
  }

  async function sendEmbed(embedOrBuilder, sendOptions = {}) {
    return send({ embeds: [embedOrBuilder] }, sendOptions);
  }

  async function editMessage(messageId, input, editOptions = {}) {
    const payload = normalizePayload(input);
    const query = editOptions.threadId ? { thread_id: editOptions.threadId } : undefined;
    const res = await http.patch(`${parsed.url}/messages/${messageId}`, payload, { query });
    return res.data;
  }

  async function deleteMessage(messageId, deleteOptions = {}) {
    const query = deleteOptions.threadId ? { thread_id: deleteOptions.threadId } : undefined;
    await http.delete(`${parsed.url}/messages/${messageId}`, { query });
    return true;
  }

  return {
    id: parsed.id,
    send,
    sendEmbed,
    editMessage,
    deleteMessage
  };
}

/**
 * Creates a logger transport that forwards log entries >= minLevel to a Discord webhook with batching.
 */
function createWebhookTransport(urlOrClient, options = {}) {
  const client = typeof urlOrClient === 'string'
    ? createWebhookClient(urlOrClient, options)
    : urlOrClient;

  const levelRanks = { trace: 10, debug: 20, info: 30, success: 35, warn: 40, error: 50, fatal: 60 };
  const minRank = levelRanks[options.minLevel || 'warn'] ?? 40;
  const levelColors = {
    info: 'Blurple',
    success: 'Success',
    warn: 'Warning',
    error: 'Error',
    fatal: 'DarkRed'
  };

  const queue = [];
  let timer = null;

  async function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (queue.length === 0) return;

    const batch = queue.splice(0, 10);
    const embeds = batch.map((entry) => {
      const builder = new EmbedBuilder()
        .setTitle(`[${entry.level.toUpperCase()}] ${entry.context}`)
        .setDescription(truncate(entry.message, 3900))
        .setColor(levelColors[entry.level] || 'Info')
        .setTimestamp(entry.timestamp);
      if (entry.meta !== undefined) {
        builder.addField('Metadata', `\`\`\`json\n${truncate(JSON.stringify(entry.meta, null, 2), 990)}\n\`\`\``);
      }
      return builder;
    });

    try {
      await client.send({ embeds }, { wait: false });
    } catch {
      // Never crash host app from webhook logging failures
    }
  }

  const transport = (entry) => {
    const rank = levelRanks[entry.level] ?? 30;
    if (rank < minRank) return;
    queue.push(entry);
    if (queue.length >= (options.batchSize || 5)) {
      flush();
    } else if (!timer) {
      timer = setTimeout(flush, options.flushIntervalMs || 1500);
      if (typeof timer.unref === 'function') timer.unref();
    }
  };

  transport.flush = flush;
  return transport;
}

module.exports = {
  EmbedBuilder,
  parseWebhookUrl,
  createWebhookClient,
  createWebhookTransport
};
