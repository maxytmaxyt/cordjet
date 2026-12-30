'use strict';

const { escapeMarkdown, timestamp, userMention, channelMention } = require('./discord-utils.js');

/**
 * Safe Zero-Dependency Template & Discord Placeholder Engine (No `eval`, prototype-pollution-safe):
 * - Supports `{user.mention}` and `{{user.name | upper | truncate:20}}`
 * - Built-in conditionals `{#if flag}...{#else}...{/if}` and loops `{#each items}...{/each}`
 * - Built-in filters + custom filter registration
 * - Discord placeholder context builder + admin template validator
 */

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

function safeGet(obj, pathStr) {
  if (!pathStr || obj === null || obj === undefined) return undefined;
  const parts = String(pathStr).trim().split('.');
  let cursor = obj;
  for (const part of parts) {
    if (FORBIDDEN_SEGMENTS.has(part)) return undefined;
    if (cursor === null || typeof cursor !== 'object' || !Object.prototype.hasOwnProperty.call(cursor, part)) {
      return undefined;
    }
    cursor = cursor[part];
  }
  return cursor;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const DEFAULT_FILTERS = {
  upper: (v) => String(v ?? '').toUpperCase(),
  lower: (v) => String(v ?? '').toLowerCase(),
  trim: (v) => String(v ?? '').trim(),
  capitalize: (v) => {
    const s = String(v ?? '');
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  },
  truncate: (v, arg) => {
    const max = Number.parseInt(arg, 10) || 50;
    const s = String(v ?? '');
    return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
  },
  default: (v, fallback = '') => (v === undefined || v === null || v === '' ? fallback : v),
  escapeMarkdown: (v) => escapeMarkdown(v),
  escapeHtml: (v) => escapeHtml(v),
  number: (v, locale = 'en-US') => {
    const n = Number(v);
    return Number.isFinite(n) ? n.toLocaleString(locale) : String(v ?? '');
  },
  json: (v) => JSON.stringify(v),
  length: (v) => (Array.isArray(v) || typeof v === 'string' ? v.length : 0)
};

function createTemplateEngine(options = {}) {
  const filters = { ...DEFAULT_FILTERS, ...(options.filters || {}) };

  function registerFilter(name, fn) {
    if (typeof fn !== 'function') throw new TypeError('Filter must be a function.');
    filters[String(name)] = fn;
    return engine;
  }

  function evaluateExpr(rawExpr, context) {
    const parts = rawExpr.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) return '';
    const keyPath = parts[0];
    let val = keyPath === '.' ? context : safeGet(context, keyPath);

    for (let i = 1; i < parts.length; i += 1) {
      const colonIdx = parts[i].indexOf(':');
      const filterName = colonIdx === -1 ? parts[i] : parts[i].slice(0, colonIdx).trim();
      const filterArg = colonIdx === -1 ? undefined : parts[i].slice(colonIdx + 1).trim();
      const fn = filters[filterName];
      if (typeof fn === 'function') {
        val = fn(val, filterArg);
      }
    }

    return val === undefined || val === null ? '' : String(val);
  }

  function renderBlocks(template, context) {
    let out = String(template ?? '');

    // Process {#each list}...{/each}
    const eachRegex = /\{\{#each\s+([A-Za-z0-9_.-]+)\s*\}\}([\s\S]*?)\{\{\/each\}\}|\{#each\s+([A-Za-z0-9_.-]+)\s*\}([\s\S]*?)\{\/each\}/g;
    out = out.replace(eachRegex, (_, doubleKey, doubleBody, singleKey, singleBody) => {
      const key = doubleKey || singleKey;
      const body = doubleKey ? doubleBody : singleBody;
      const items = safeGet(context, key);
      if (!Array.isArray(items) || items.length === 0) return '';
      return items.map((item, index) => {
        const itemCtx = item && typeof item === 'object' && !Array.isArray(item)
          ? { ...context, ...item, item, index, number: index + 1 }
          : { ...context, item, index, number: index + 1 };
        return render(body, itemCtx);
      }).join('');
    });

    // Process {#if cond}...{#else}...{/if}
    const ifRegex = /\{\{#if\s+(!?[A-Za-z0-9_.-]+)\s*\}\}([\s\S]*?)\{\{\/if\}\}|\{#if\s+(!?[A-Za-z0-9_.-]+)\s*\}([\s\S]*?)\{\/if\}/g;
    out = out.replace(ifRegex, (_, dCond, dBody, sCond, sBody) => {
      const rawCond = dCond || sCond;
      const body = dCond ? dBody : sBody;
      const negate = rawCond.startsWith('!');
      const key = negate ? rawCond.slice(1) : rawCond;
      const truthy = Boolean(safeGet(context, key));
      const matched = negate ? !truthy : truthy;
      const [thenPart, elsePart = ''] = body.split(/\{\{#else\}\}|\{#else\}/);
      return renderBlocks(matched ? thenPart : elsePart, context);
    });

    return out;
  }

  function render(template, context = {}, renderOpts = {}) {
    const withBlocks = renderBlocks(template, context);
    const keepUnknown = renderOpts.keepUnknown === true;

    return withBlocks.replace(/\{\{\s*([^#/{}][^{}]*?)\s*\}\}|\{\s*([^#/{}][^{}]*?)\s*\}/g, (match, doubleExpr, singleExpr) => {
      const expr = (doubleExpr || singleExpr || '').trim();
      const firstPath = expr.split('|')[0].trim();
      if (!expr.includes('|') && firstPath !== '.' && safeGet(context, firstPath) === undefined && keepUnknown) {
        return match;
      }
      return evaluateExpr(expr, context);
    });
  }

  function extractVariables(template) {
    const vars = new Set();
    const regex = /\{\{?\s*(?:#if\s+!?|#each\s+)?([A-Za-z_][A-Za-z0-9_.-]*)(?:\s*\|[^}]+)?\s*\}?\}/g;
    let m;
    while ((m = regex.exec(String(template || ''))) !== null) {
      if (!['else', 'if', 'each'].includes(m[1])) {
        vars.add(m[1]);
      }
    }
    return Array.from(vars);
  }

  function validateTemplate(template, allowedVariables = null) {
    const str = String(template || '');
    const errors = [];
    const ifOpen = (str.match(/\{\{?#if\b/g) || []).length;
    const ifClose = (str.match(/\{\{?\/if\}\}?/g) || []).length;
    if (ifOpen !== ifClose) errors.push(`Unbalanced #if blocks (${ifOpen} open vs ${ifClose} close).`);

    const eachOpen = (str.match(/\{\{?#each\b/g) || []).length;
    const eachClose = (str.match(/\{\{?\/each\}\}?/g) || []).length;
    if (eachOpen !== eachClose) errors.push(`Unbalanced #each blocks (${eachOpen} open vs ${eachClose} close).`);

    const variables = extractVariables(str);
    if (Array.isArray(allowedVariables)) {
      const allowedSet = new Set(allowedVariables);
      for (const v of variables) {
        if (!allowedSet.has(v)) {
          errors.push(`Disallowed placeholder variable "${v}".`);
        }
      }
    }

    return { valid: errors.length === 0, variables, errors };
  }

  const engine = {
    registerFilter,
    render,
    extractVariables,
    validateTemplate
  };
  return engine;
}

/**
 * Builds a standard Discord placeholder object (`user`, `guild`, `channel`, `now`) for welcome/levelup/ticket templates.
 */
function buildDiscordPlaceholders({ user, member, guild, channel, extra } = {}) {
  const u = user || member?.user || null;
  const now = new Date();
  return {
    user: u ? {
      id: u.id,
      username: u.username,
      name: member?.displayName || u.globalName || u.username,
      tag: u.tag || u.username,
      mention: userMention(u.id)
    } : null,
    guild: guild ? {
      id: guild.id,
      name: guild.name,
      memberCount: guild.memberCount ?? 0
    } : null,
    channel: channel ? {
      id: channel.id,
      name: channel.name || '',
      mention: channelMention(channel.id)
    } : null,
    now: {
      iso: now.toISOString(),
      unix: Math.floor(now.getTime() / 1000),
      relative: timestamp(now, 'R'),
      formatted: timestamp(now, 'f')
    },
    ...(extra || {})
  };
}

const defaultEngine = createTemplateEngine();

module.exports = {
  createTemplateEngine,
  renderTemplate: defaultEngine.render,
  extractVariables: defaultEngine.extractVariables,
  validateTemplate: defaultEngine.validateTemplate,
  buildDiscordPlaceholders
};
