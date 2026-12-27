'use strict';

const { redactSecrets } = require('./crypto-utils.js');

/**
 * Comprehensive Discord Developer Utilities:
 * Snowflakes, Markdown & Timestamps, Permissions Bitfields, Limits,
 * Code-Block-Aware Message Splitting, Embed Validation, CDN URLs, Colors & Parsers.
 */

const DISCORD_EPOCH = 1420070400000n;

const DISCORD_LIMITS = Object.freeze({
  MESSAGE_CONTENT: 2000,
  NITRO_MESSAGE_CONTENT: 4000,
  EMBED_TITLE: 256,
  EMBED_DESCRIPTION: 4096,
  EMBED_FIELDS: 25,
  EMBED_FIELD_NAME: 256,
  EMBED_FIELD_VALUE: 1024,
  EMBED_FOOTER_TEXT: 2048,
  EMBED_AUTHOR_NAME: 256,
  EMBED_TOTAL_CHARS: 6000,
  EMBEDS_PER_MESSAGE: 10,
  SELECT_OPTIONS: 25,
  ACTION_ROWS: 5,
  BUTTONS_PER_ROW: 5,
  AUTOCOMPLETE_CHOICES: 25,
  MODAL_COMPONENTS: 5,
  USERNAME_MAX: 32,
  NICKNAME_MAX: 32,
  CHANNEL_NAME_MAX: 100,
  CHANNEL_TOPIC_MAX: 1024,
  BULK_DELETE_MIN: 2,
  BULK_DELETE_MAX: 100,
  BULK_DELETE_MAX_AGE_MS: 14 * 24 * 60 * 60 * 1000
});

const COLORS = Object.freeze({
  Default: 0x000000,
  White: 0xffffff,
  Aqua: 0x1abc9c,
  Green: 0x57f287,
  Blue: 0x3498db,
  Yellow: 0xfee75c,
  Purple: 0x9b59b6,
  LuminousVividPink: 0xe91e63,
  Fuchsia: 0xeb459e,
  Gold: 0xf1c40f,
  Orange: 0xe67e22,
  Red: 0xed4245,
  Grey: 0x95a5a6,
  Navy: 0x34495e,
  DarkAqua: 0x11806a,
  DarkGreen: 0x1f8b4c,
  DarkBlue: 0x206694,
  DarkPurple: 0x71368a,
  DarkVividPink: 0xad1457,
  DarkGold: 0xc27c0e,
  DarkOrange: 0xa84300,
  DarkRed: 0x992d22,
  DarkGrey: 0x979c9f,
  DarkerGrey: 0x7f8c8d,
  LightGrey: 0xbcc0c0,
  DarkNavy: 0x2c3e50,
  Blurple: 0x5865f2,
  Greyple: 0x99aab5,
  DarkButNotBlack: 0x2c2f33,
  NotQuiteBlack: 0x23272a,
  Success: 0x57f287,
  Warning: 0xfee75c,
  Error: 0xed4245,
  Info: 0x5865f2
});

const PERMISSIONS = Object.freeze({
  CREATE_INSTANT_INVITE: 1n << 0n,
  KICK_MEMBERS: 1n << 1n,
  BAN_MEMBERS: 1n << 2n,
  ADMINISTRATOR: 1n << 3n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW_AUDIT_LOG: 1n << 7n,
  PRIORITY_SPEAKER: 1n << 8n,
  STREAM: 1n << 9n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  SEND_TTS_MESSAGES: 1n << 12n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MENTION_EVERYONE: 1n << 17n,
  USE_EXTERNAL_EMOJIS: 1n << 18n,
  VIEW_GUILD_INSIGHTS: 1n << 19n,
  CONNECT: 1n << 20n,
  SPEAK: 1n << 21n,
  MUTE_MEMBERS: 1n << 22n,
  DEAFEN_MEMBERS: 1n << 23n,
  MOVE_MEMBERS: 1n << 24n,
  USE_VAD: 1n << 25n,
  CHANGE_NICKNAME: 1n << 26n,
  MANAGE_NICKNAMES: 1n << 27n,
  MANAGE_ROLES: 1n << 28n,
  MANAGE_WEBHOOKS: 1n << 29n,
  MANAGE_GUILD_EXPRESSIONS: 1n << 30n,
  USE_APPLICATION_COMMANDS: 1n << 31n,
  REQUEST_TO_SPEAK: 1n << 32n,
  MANAGE_EVENTS: 1n << 33n,
  MANAGE_THREADS: 1n << 34n,
  CREATE_PUBLIC_THREADS: 1n << 35n,
  CREATE_PRIVATE_THREADS: 1n << 36n,
  USE_EXTERNAL_STICKERS: 1n << 37n,
  SEND_MESSAGES_IN_THREADS: 1n << 38n,
  USE_EMBEDDED_ACTIVITIES: 1n << 39n,
  MODERATE_MEMBERS: 1n << 40n,
  VIEW_CREATOR_MONETIZATION_ANALYTICS: 1n << 41n,
  USE_SOUNDBOARD: 1n << 42n,
  CREATE_GUILD_EXPRESSIONS: 1n << 43n,
  CREATE_EVENTS: 1n << 44n,
  USE_EXTERNAL_SOUNDS: 1n << 45n,
  SEND_VOICE_MESSAGES: 1n << 46n,
  SEND_POLLS: 1n << 49n,
  USE_EXTERNAL_APPS: 1n << 50n
});

const SNOWFLAKE_REGEX = /^\d{17,20}$/;

function isValidSnowflake(id) {
  if (typeof id === 'bigint') {
    return id >= 0n && id <= ((1n << 64n) - 1n);
  }
  if (typeof id !== 'string') return false;
  if (!SNOWFLAKE_REGEX.test(id)) return false;
  try {
    const val = BigInt(id);
    return val >= 0n && val <= ((1n << 64n) - 1n);
  } catch {
    return false;
  }
}

/**
 * Decodes a Discord Snowflake ID into timestamp, Date, workerId, processId, increment, and ageMs.
 */
function parseSnowflake(id) {
  const str = String(id).trim();
  if (!isValidSnowflake(str)) {
    throw new Error(`Invalid Discord Snowflake: "${id}"`);
  }
  const value = BigInt(str);
  const timestamp = Number((value >> 22n) + DISCORD_EPOCH);
  const workerId = Number((value & 0x3e0000n) >> 17n);
  const processId = Number((value & 0x1f000n) >> 12n);
  const increment = Number(value & 0xfffn);

  return {
    id: str,
    timestamp,
    date: new Date(timestamp),
    iso: new Date(timestamp).toISOString(),
    workerId,
    processId,
    increment,
    ageMs: Math.max(0, Date.now() - timestamp)
  };
}

/**
 * Generates a Discord Snowflake string for a given Date or timestamp (useful for tests/pagination).
 */
function createSnowflake(date = Date.now(), options = {}) {
  const ms = date instanceof Date ? date.getTime() : Number(date);
  if (!Number.isFinite(ms)) {
    throw new TypeError(`Invalid date/timestamp: ${date}`);
  }
  const offset = BigInt(Math.max(0, Math.floor(ms))) - DISCORD_EPOCH;
  if (offset < 0n) {
    throw new RangeError('Timestamp cannot be before Discord epoch (2015-01-01T00:00:00.000Z).');
  }
  const workerId = BigInt((options.workerId || 0) & 0x1f);
  const processId = BigInt((options.processId || 0) & 0x1f);
  const increment = BigInt((options.increment || 0) & 0xfff);

  return ((offset << 22n) | (workerId << 17n) | (processId << 12n) | increment).toString();
}

function compareSnowflakes(a, b) {
  const left = BigInt(String(a));
  const right = BigInt(String(b));
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

// --- Permissions Helpers ---

function resolvePermissionBit(perm) {
  if (typeof perm === 'bigint') return perm;
  if (typeof perm === 'number') return BigInt(perm);
  if (typeof perm === 'string') {
    const trimmed = perm.trim();
    if (/^\d+$/.test(trimmed)) return BigInt(trimmed);
    const key = trimmed.toUpperCase().replace(/[\s-]+/g, '_');
    if (PERMISSIONS[key] !== undefined) return PERMISSIONS[key];
  }
  throw new Error(`Unknown Discord permission: "${perm}"`);
}

function combinePermissions(...perms) {
  return perms.flat().reduce((acc, perm) => acc | resolvePermissionBit(perm), 0n);
}

function removePermissions(bitfield, ...perms) {
  const base = resolvePermissionBit(bitfield);
  const mask = combinePermissions(...perms);
  return base & ~mask;
}

function hasPermission(bitfield, permission, options = {}) {
  const checkAdmin = options.checkAdmin !== false;
  const bits = resolvePermissionBit(bitfield);
  if (checkAdmin && (bits & PERMISSIONS.ADMINISTRATOR) === PERMISSIONS.ADMINISTRATOR) {
    return true;
  }
  const required = resolvePermissionBit(permission);
  return (bits & required) === required;
}

function missingPermissions(bitfield, requiredPerms, options = {}) {
  const list = Array.isArray(requiredPerms) ? requiredPerms : [requiredPerms];
  return list.filter((perm) => !hasPermission(bitfield, perm, options));
}

function listPermissions(bitfield) {
  const bits = resolvePermissionBit(bitfield);
  const names = [];
  for (const [name, flag] of Object.entries(PERMISSIONS)) {
    if ((bits & flag) === flag) {
      names.push(name);
    }
  }
  return names;
}

// --- Markdown & Formatting ---

/**
 * Formats a Discord dynamic timestamp `<t:unix:style>`.
 * Styles: `t` (short time), `T` (long time), `d` (short date), `D` (long date),
 * `f` (short date/time), `F` (long date/time), `R` (relative).
 */
function timestamp(date = Date.now(), style = 'f') {
  const ms = date instanceof Date ? date.getTime() : Number(date);
  const unix = Math.floor(ms / 1000);
  return style ? `<t:${unix}:${style}>` : `<t:${unix}>`;
}

const userMention = (id) => `<@${id}>`;
const channelMention = (id) => `<#${id}>`;
const roleMention = (id) => `<@&${id}>`;
const commandMention = (name, id) => `</${name}:${id}>`;
const customEmoji = (name, id, animated = false) => `<${animated ? 'a' : ''}:${name}:${id}>`;
const inlineCode = (text) => `\`${String(text ?? '').replace(/`/g, '\u200b`')}\``;
const codeBlock = (code, language = '') => {
  const safe = String(code ?? '').replace(/```/g, '``\u200b`');
  return `\`\`\`${language}\n${safe}\n\`\`\``;
};
const spoiler = (text) => `||${String(text ?? '')}||`;
const quote = (text) => String(text ?? '').split('\n').map((l) => `> ${l}`).join('\n');
const blockQuote = (text) => `>>> ${String(text ?? '')}`;
const maskedLink = (label, url, suppressEmbed = false) => `[${label}](${suppressEmbed ? `<${url}>` : url})`;

function escapeMarkdown(text) {
  return String(text ?? '').replace(/([\\*_~`|>#-])/g, '\\$1');
}

function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/^```\w*\n?|\n?```$/g, ''))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__|\*|_|~~|\|\|)(.*?)\1/g, '$2')
    .replace(/^>\s?/gm, '');
}

// --- Color Resolution ---

function resolveColor(color) {
  if (typeof color === 'number') {
    if (!Number.isInteger(color) || color < 0 || color > 0xffffff) {
      throw new RangeError(`Color integer must be between 0 and 0xffffff, got ${color}`);
    }
    return color;
  }
  if (Array.isArray(color) && color.length === 3) {
    const [r, g, b] = color.map((n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0))));
    return (r << 16) + (g << 8) + b;
  }
  if (typeof color === 'string') {
    const trimmed = color.trim();
    if (trimmed.toLowerCase() === 'random') {
      return Math.floor(Math.random() * (0xffffff + 1));
    }
    const namedKey = Object.keys(COLORS).find((k) => k.toLowerCase() === trimmed.toLowerCase());
    if (namedKey) return COLORS[namedKey];
    const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
    if (hexMatch) {
      let hexStr = hexMatch[1];
      if (hexStr.length === 3) {
        hexStr = hexStr.split('').map((c) => c + c).join('');
      }
      return Number.parseInt(hexStr, 16);
    }
  }
  throw new TypeError(`Cannot resolve Discord color: ${JSON.stringify(color)}`);
}

// --- Message Splitting & Truncation ---

function truncate(text, maxLength = DISCORD_LIMITS.MESSAGE_CONTENT, ellipsis = '…') {
  const str = String(text ?? '');
  if (str.length <= maxLength) return str;
  return str.slice(0, Math.max(0, maxLength - ellipsis.length)) + ellipsis;
}

/**
 * Splits long text into Discord-safe chunks (<= maxLength), preserving code blocks across splits.
 */
function splitMessage(text, options = {}) {
  const maxLength = options.maxLength || DISCORD_LIMITS.MESSAGE_CONTENT;
  const prepend = options.prepend || '';
  const append = options.append || '';
  const splitChar = options.char || '\n';
  const input = String(text ?? '');

  if (input.length + prepend.length + append.length <= maxLength) {
    return [prepend + input + append];
  }

  const effectiveMax = maxLength - prepend.length - append.length;
  if (effectiveMax <= 10) {
    throw new RangeError('maxLength is too small for the given prepend/append strings.');
  }

  const lines = input.split(splitChar);
  const chunks = [];
  let current = '';
  let openCodeBlockLang = null;

  const updateCodeFenceState = (segment) => {
    const fenceRegex = /```(\w*)/g;
    let match;
    while ((match = fenceRegex.exec(segment)) !== null) {
      if (openCodeBlockLang === null) {
        openCodeBlockLang = match[1] || '';
      } else {
        openCodeBlockLang = null;
      }
    }
  };

  const flushChunk = () => {
    if (!current) return;
    let chunkText = current;
    const reopenLang = openCodeBlockLang;
    if (reopenLang !== null) {
      chunkText += '\n```';
    }
    chunks.push(prepend + chunkText + append);
    current = reopenLang !== null ? `\`\`\`${reopenLang}\n` : '';
  };

  for (const line of lines) {
    const reserveClose = openCodeBlockLang !== null ? 4 : 0;
    const addition = current ? (current.endsWith('\n') ? line : splitChar + line) : line;

    if (current.length + addition.length + reserveClose <= effectiveMax) {
      current += addition;
      updateCodeFenceState(line);
      continue;
    }

    if (current && current !== `\`\`\`${openCodeBlockLang}\n`) {
      flushChunk();
    }

    // Handle single line longer than effectiveMax
    let remaining = line;
    while (remaining.length + current.length + (openCodeBlockLang !== null ? 4 : 0) > effectiveMax) {
      const budget = effectiveMax - current.length - (openCodeBlockLang !== null ? 4 : 0);
      let cut = remaining.lastIndexOf(' ', budget);
      if (cut < Math.floor(budget * 0.5)) cut = budget;
      const piece = remaining.slice(0, cut);
      current += piece;
      updateCodeFenceState(piece);
      flushChunk();
      remaining = remaining.slice(cut).trimStart();
    }

    if (remaining) {
      current += remaining;
      updateCodeFenceState(remaining);
    }
  }

  if (current) {
    chunks.push(prepend + current + append);
  }

  return chunks;
}

// --- Embed Validator (prevents 50035 BEFORE sending!) ---

function validateEmbed(embed) {
  const errors = [];
  if (!embed || typeof embed !== 'object') {
    return { valid: false, errors: ['Embed must be an object.'], totalChars: 0 };
  }

  let totalChars = 0;

  if (embed.title !== undefined) {
    const title = String(embed.title);
    totalChars += title.length;
    if (title.length > DISCORD_LIMITS.EMBED_TITLE) {
      errors.push(`title exceeds ${DISCORD_LIMITS.EMBED_TITLE} chars (${title.length}).`);
    }
  }

  if (embed.description !== undefined) {
    const desc = String(embed.description);
    totalChars += desc.length;
    if (desc.length > DISCORD_LIMITS.EMBED_DESCRIPTION) {
      errors.push(`description exceeds ${DISCORD_LIMITS.EMBED_DESCRIPTION} chars (${desc.length}).`);
    }
  }

  if (embed.author && embed.author.name !== undefined) {
    const name = String(embed.author.name);
    totalChars += name.length;
    if (name.length > DISCORD_LIMITS.EMBED_AUTHOR_NAME) {
      errors.push(`author.name exceeds ${DISCORD_LIMITS.EMBED_AUTHOR_NAME} chars (${name.length}).`);
    }
  }

  if (embed.footer && embed.footer.text !== undefined) {
    const text = String(embed.footer.text);
    totalChars += text.length;
    if (text.length > DISCORD_LIMITS.EMBED_FOOTER_TEXT) {
      errors.push(`footer.text exceeds ${DISCORD_LIMITS.EMBED_FOOTER_TEXT} chars (${text.length}).`);
    }
  }

  if (Array.isArray(embed.fields)) {
    if (embed.fields.length > DISCORD_LIMITS.EMBED_FIELDS) {
      errors.push(`fields count exceeds ${DISCORD_LIMITS.EMBED_FIELDS} (${embed.fields.length}).`);
    }
    embed.fields.forEach((field, idx) => {
      if (!field || typeof field !== 'object') {
        errors.push(`fields[${idx}] must be an object.`);
        return;
      }
      const name = String(field.name ?? '');
      const value = String(field.value ?? '');
      if (!name.trim()) errors.push(`fields[${idx}].name cannot be empty.`);
      if (!value.trim()) errors.push(`fields[${idx}].value cannot be empty.`);
      if (name.length > DISCORD_LIMITS.EMBED_FIELD_NAME) {
        errors.push(`fields[${idx}].name exceeds ${DISCORD_LIMITS.EMBED_FIELD_NAME} chars (${name.length}).`);
      }
      if (value.length > DISCORD_LIMITS.EMBED_FIELD_VALUE) {
        errors.push(`fields[${idx}].value exceeds ${DISCORD_LIMITS.EMBED_FIELD_VALUE} chars (${value.length}).`);
      }
      totalChars += name.length + value.length;
    });
  }

  if (totalChars > DISCORD_LIMITS.EMBED_TOTAL_CHARS) {
    errors.push(`Total embed character count exceeds ${DISCORD_LIMITS.EMBED_TOTAL_CHARS} (${totalChars}).`);
  }

  if (embed.color !== undefined && (typeof embed.color !== 'number' || embed.color < 0 || embed.color > 0xffffff)) {
    errors.push(`color must be an integer between 0 and 16777215.`);
  }

  return { valid: errors.length === 0, errors, totalChars };
}

// --- Parsers & CDN Helpers ---

function parseInvite(input) {
  const str = String(input || '').trim();
  const match = str.match(/(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]+)/i);
  if (match) return match[1];
  if (/^[A-Za-z0-9-]{2,32}$/.test(str)) return str;
  return null;
}

function parseMessageUrl(url) {
  const match = String(url || '').trim().match(
    /^https?:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/channels\/(@me|\d{17,20})\/(\d{17,20})\/(\d{17,20})/i
  );
  if (!match) return null;
  return {
    guildId: match[1] === '@me' ? null : match[1],
    isDM: match[1] === '@me',
    channelId: match[2],
    messageId: match[3]
  };
}

/**
 * Safely inspects a Discord Bot Token locally (extracts Bot User ID & checks format) without returning the raw secret.
 */
function inspectBotToken(token) {
  const str = String(token || '').trim().replace(/^Bot\s+/i, '');
  const parts = str.split('.');
  if (parts.length !== 3) {
    return { valid: false, botUserId: null, reason: 'Token must have 3 dot-separated segments.' };
  }
  try {
    const decodedId = Buffer.from(parts[0], 'base64').toString('utf8');
    if (!isValidSnowflake(decodedId)) {
      return { valid: false, botUserId: null, reason: 'First segment does not decode to a valid Discord Snowflake.' };
    }
    const snowflake = parseSnowflake(decodedId);
    return {
      valid: parts[1].length >= 6 && parts[2].length >= 20,
      botUserId: decodedId,
      botCreatedAt: snowflake.iso,
      reason: null
    };
  } catch {
    return { valid: false, botUserId: null, reason: 'Invalid base64 prefix.' };
  }
}

const CDN_BASE = 'https://cdn.discordapp.com';

const cdnUrl = {
  avatar(userId, hash, options = {}) {
    const size = options.size || 256;
    if (!hash) {
      const index = Number((BigInt(userId) >> 22n) % 6n);
      return `${CDN_BASE}/embed/avatars/${index}.png`;
    }
    const ext = options.format || (hash.startsWith('a_') ? 'gif' : 'webp');
    return `${CDN_BASE}/avatars/${userId}/${hash}.${ext}?size=${size}`;
  },
  guildIcon(guildId, hash, options = {}) {
    if (!hash) return null;
    const size = options.size || 256;
    const ext = options.format || (hash.startsWith('a_') ? 'gif' : 'webp');
    return `${CDN_BASE}/icons/${guildId}/${hash}.${ext}?size=${size}`;
  },
  banner(id, hash, options = {}) {
    if (!hash) return null;
    const size = options.size || 600;
    const ext = options.format || (hash.startsWith('a_') ? 'gif' : 'webp');
    return `${CDN_BASE}/banners/${id}/${hash}.${ext}?size=${size}`;
  },
  emoji(emojiId, animated = false, options = {}) {
    const size = options.size || 128;
    const ext = options.format || (animated ? 'gif' : 'webp');
    return `${CDN_BASE}/emojis/${emojiId}.${ext}?size=${size}`;
  }
};

module.exports = {
  DISCORD_EPOCH,
  DISCORD_LIMITS,
  COLORS,
  PERMISSIONS,
  isValidSnowflake,
  parseSnowflake,
  createSnowflake,
  compareSnowflakes,
  resolvePermissionBit,
  combinePermissions,
  removePermissions,
  hasPermission,
  missingPermissions,
  listPermissions,
  timestamp,
  userMention,
  channelMention,
  roleMention,
  commandMention,
  customEmoji,
  inlineCode,
  codeBlock,
  spoiler,
  quote,
  blockQuote,
  maskedLink,
  escapeMarkdown,
  stripMarkdown,
  resolveColor,
  truncate,
  splitMessage,
  validateEmbed,
  parseInvite,
  parseMessageUrl,
  inspectBotToken,
  redactTokens: redactSecrets,
  cdnUrl
};
