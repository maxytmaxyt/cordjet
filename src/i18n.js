'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Zero-dependency Multi-Language Localization (i18n) Engine:
 * - Dot-notation keys, {{var}} and {var} interpolation, pluralization (zero/one/other)
 * - Automatic regional fallback (e.g. de-AT -> de -> en)
 * - Recursive JSON locales directory loader
 * - Discord interaction.locale / guildLocale auto-binding
 * - Missing translation coverage reporter
 */

function getNested(obj, dotKey) {
  const parts = String(dotKey).split('.');
  let cursor = obj;
  for (const part of parts) {
    if (cursor === null || typeof cursor !== 'object' || !Object.prototype.hasOwnProperty.call(cursor, part)) {
      return undefined;
    }
    cursor = cursor[part];
  }
  return cursor;
}

function flattenKeys(obj, prefix = '', out = []) {
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !('one' in v && 'other' in v)) {
      flattenKeys(v, full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function normalizeLocale(locale) {
  return String(locale || '').trim().replace(/_/g, '-').toLowerCase();
}

function interpolate(template, vars = {}) {
  return String(template).replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}|\{\s*([A-Za-z0-9_.-]+)\s*\}/g, (match, doubleKey, singleKey) => {
    const key = doubleKey || singleKey;
    const val = getNested(vars, key);
    return val === undefined || val === null ? match : String(val);
  });
}

class I18n {
  constructor(options = {}) {
    this._defaultLocale = normalizeLocale(options.defaultLocale || 'en');
    this._fallbackLocale = normalizeLocale(options.fallbackLocale || this._defaultLocale);
    this._onMissing = typeof options.onMissing === 'function' ? options.onMissing : null;
    this._bundles = new Map();

    if (options.locales && typeof options.locales === 'object') {
      for (const [loc, messages] of Object.entries(options.locales)) {
        this.addLocale(loc, messages);
      }
    }
  }

  addLocale(locale, messages) {
    const key = normalizeLocale(locale);
    const existing = this._bundles.get(key) || {};
    this._bundles.set(key, deepAssign({}, existing, messages || {}));
    return this;
  }

  loadDirectory(dirPath) {
    const absDir = path.resolve(dirPath);
    if (!fs.existsSync(absDir)) {
      throw new Error(`Locales directory not found: ${absDir}`);
    }
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.json')) {
        const localeName = entry.name.slice(0, -5);
        const content = JSON.parse(fs.readFileSync(path.join(absDir, entry.name), 'utf8'));
        this.addLocale(localeName, content);
      }
    }
    return this;
  }

  getLocales() {
    return Array.from(this._bundles.keys());
  }

  resolveLocale(requested) {
    const norm = normalizeLocale(requested);
    if (norm && this._bundles.has(norm)) return norm;
    const base = norm.split('-')[0];
    if (base && this._bundles.has(base)) return base;
    if (this._bundles.has(this._defaultLocale)) return this._defaultLocale;
    if (this._bundles.has(this._fallbackLocale)) return this._fallbackLocale;
    return this._bundles.keys().next().value || this._defaultLocale;
  }

  t(key, vars = {}, options = {}) {
    const locale = this.resolveLocale(options.locale || this._defaultLocale);
    const candidates = [locale, locale.split('-')[0], this._defaultLocale, this._fallbackLocale];
    let raw;

    for (const cand of candidates) {
      if (!cand || !this._bundles.has(cand)) continue;
      const found = getNested(this._bundles.get(cand), key);
      if (found !== undefined) {
        raw = found;
        break;
      }
    }

    if (raw === undefined) {
      if (this._onMissing) this._onMissing(key, locale);
      return options.defaultValue !== undefined ? interpolate(options.defaultValue, vars) : String(key);
    }

    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const count = Number(vars?.count ?? options.count ?? 0);
      if (count === 0 && raw.zero !== undefined) raw = raw.zero;
      else if (Math.abs(count) === 1 && raw.one !== undefined) raw = raw.one;
      else if (raw.other !== undefined) raw = raw.other;
      else raw = Object.values(raw)[0] ?? key;
    }

    return interpolate(raw, vars);
  }

  has(key, locale) {
    const resolved = this.resolveLocale(locale || this._defaultLocale);
    const bundle = this._bundles.get(resolved);
    return Boolean(bundle && getNested(bundle, key) !== undefined);
  }

  /**
   * Returns a translator bound to a fixed locale.
   */
  forLocale(locale) {
    const resolved = this.resolveLocale(locale);
    const bound = (key, vars, opts) => this.t(key, vars, { ...opts, locale: resolved });
    bound.locale = resolved;
    return bound;
  }

  /**
   * Automatically resolves a Discord interaction's locale (user locale -> guild locale -> default).
   */
  forDiscord(interaction) {
    const preferred = interaction?.locale || interaction?.guildLocale || this._defaultLocale;
    const norm = normalizeLocale(preferred);
    if (this._bundles.has(norm) || this._bundles.has(norm.split('-')[0])) {
      return this.forLocale(preferred);
    }
    if (interaction?.guildLocale) {
      return this.forLocale(interaction.guildLocale);
    }
    return this.forLocale(this._defaultLocale);
  }

  /**
   * Checks translation completeness against a reference locale (default: defaultLocale).
   */
  getCoverageReport(referenceLocale = this._defaultLocale) {
    const ref = this.resolveLocale(referenceLocale);
    const refKeys = flattenKeys(this._bundles.get(ref) || {});
    const report = {};

    for (const [loc, bundle] of this._bundles.entries()) {
      const missing = refKeys.filter((k) => getNested(bundle, k) === undefined);
      report[loc] = {
        total: refKeys.length,
        translated: refKeys.length - missing.length,
        coveragePercent: refKeys.length > 0 ? Number((((refKeys.length - missing.length) / refKeys.length) * 100).toFixed(1)) : 100,
        missing
      };
    }
    return report;
  }
}

function deepAssign(target, ...sources) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const [k, v] of Object.entries(src)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
        target[k] = deepAssign({}, target[k], v);
      } else {
        target[k] = v;
      }
    }
  }
  return target;
}

module.exports = {
  I18n,
  createI18n: (opts) => new I18n(opts),
  normalizeLocale
};
