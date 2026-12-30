'use strict';

/**
 * Zero-Dependency Rich Text, Fuzzy Search, Line Diff, German-Aware Slugify,
 * CSV Parser/Serializer, HTML Escaping & Object Utilities.
 */

const GERMAN_MAP = {
  ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss',
  Ä: 'ae', Ö: 'oe', Ü: 'ue'
};

/**
 * Converts text into a clean URL-safe slug (supports German umlauts & Unicode accents).
 */
function slugify(input, options = {}) {
  const separator = options.separator || '-';
  const maxLength = options.maxLength || 0;
  let str = String(input ?? '')
    .replace(/[äöüßÄÖÜ]/g, (ch) => GERMAN_MAP[ch] || ch)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`^\\${separator}+|\\${separator}+$`, 'g'), '');

  if (maxLength > 0 && str.length > maxLength) {
    str = str.slice(0, maxLength).replace(new RegExp(`\\${separator}+$`), '');
  }
  return str;
}

/**
 * Computes Levenshtein edit distance between two strings.
 */
function levenshtein(a, b) {
  const s = String(a ?? '');
  const t = String(b ?? '');
  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  let prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  let curr = new Array(t.length + 1);

  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[t.length];
}

/**
 * Fuzzy search across strings or objects — ideal for "Did you mean?" & slash command autocomplete!
 */
function fuzzySearch(query, items, options = {}) {
  const q = String(query ?? '').trim().toLowerCase();
  const limit = options.limit ?? 10;
  const threshold = options.threshold ?? 0.35;
  const keys = Array.isArray(options.keys) ? options.keys : null;

  if (!q) {
    return Array.from(items || []).slice(0, limit).map((item) => ({ item, score: 1 }));
  }

  const scoreText = (candidate) => {
    const c = String(candidate ?? '').toLowerCase();
    if (!c) return 0;
    if (c === q) return 1;
    if (c.startsWith(q)) return 0.95 - (c.length - q.length) * 0.002;
    if (c.includes(q)) return 0.85 - (c.indexOf(q) * 0.005);

    // Subsequence match bonus
    let qi = 0;
    for (let i = 0; i < c.length && qi < q.length; i += 1) {
      if (c[i] === q[qi]) qi += 1;
    }
    const subseqScore = qi === q.length ? 0.65 * (q.length / c.length) + 0.15 : 0;

    const maxLen = Math.max(q.length, c.length);
    const levScore = 1 - levenshtein(q, c) / maxLen;
    return Math.max(subseqScore, levScore);
  };

  const scored = [];
  for (const item of items || []) {
    let best = 0;
    if (keys && item && typeof item === 'object') {
      for (const k of keys) {
        const s = scoreText(item[k]);
        if (s > best) best = s;
      }
    } else {
      best = scoreText(item);
    }

    if (best >= threshold) {
      scored.push({ item, score: Number(best.toFixed(4)) });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Computes a clean LCS line-by-line diff between two strings (great for Discord edit logs & config diffs!).
 */
function diffLines(oldText, newText) {
  const a = String(oldText ?? '').replace(/\r\n?/g, '\n').split('\n');
  const b = String(newText ?? '').replace(/\r\n?/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const hunks = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      hunks.push({ type: 'same', line: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      hunks.push({ type: 'removed', line: a[i] });
      i += 1;
    } else {
      hunks.push({ type: 'added', line: b[j] });
      j += 1;
    }
  }
  while (i < m) { hunks.push({ type: 'removed', line: a[i] }); i += 1; }
  while (j < n) { hunks.push({ type: 'added', line: b[j] }); j += 1; }

  return hunks;
}

function formatDiff(oldText, newText) {
  return diffLines(oldText, newText)
    .map((h) => `${h.type === 'added' ? '+' : h.type === 'removed' ? '-' : ' '} ${h.line}`)
    .join('\n');
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields & escaped quotes.
 */
function parseCsv(csvText, options = {}) {
  const delimiter = options.delimiter || ',';
  const hasHeaders = options.headers !== false;
  const text = String(csvText ?? '').replace(/\r\n?/g, '\n');

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  if (!hasHeaders || rows.length === 0) return rows;
  const headers = rows[0];
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = r[idx] ?? ''; });
    return obj;
  });
}

function toCsv(rows, options = {}) {
  const list = Array.from(rows || []);
  if (list.length === 0) return '';
  const delimiter = options.delimiter || ',';
  const columns = options.columns || Object.keys(list[0]);

  const escapeCell = (val) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (s.includes(delimiter) || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [columns.map(escapeCell).join(delimiter)];
  for (const r of list) {
    lines.push(columns.map((c) => escapeCell(r[c])).join(delimiter));
  }
  return `${lines.join('\n')}\n`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtml(str) {
  return String(str ?? '').replace(/<[^>]*>/g, '');
}

function wordCount(str) {
  const trimmed = String(str ?? '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function chunkArray(arr, size) {
  const n = Math.max(1, Math.floor(Number(size) || 1));
  const list = Array.from(arr || []);
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

function pick(obj, keys) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const k of keys || []) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
  }
  return out;
}

function omit(obj, keys) {
  const blocked = new Set(keys || []);
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    if (!blocked.has(k)) out[k] = v;
  }
  return out;
}

function deepMerge(target, ...sources) {
  const out = target && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {};
  for (const src of sources) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    for (const [k, v] of Object.entries(src)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
        out[k] = deepMerge(out[k], v);
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

module.exports = {
  slugify,
  levenshtein,
  fuzzySearch,
  diffLines,
  formatDiff,
  parseCsv,
  toCsv,
  escapeHtml,
  stripHtml,
  wordCount,
  chunkArray,
  pick,
  omit,
  deepMerge
};
