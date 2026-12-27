'use strict';

const ansi = require('./ansi.js');

/**
 * CLI Argument Parser, Quote-Aware Tokenizer, Unicode Tables, Boxes, and Tree Renderers.
 */

const BOX_STYLES = {
  rounded: { tl: '╭', tr: '╮', bl: '╰', br: '╯', h: '─', v: '│' },
  single: { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│' },
  double: { tl: '╔', tr: '╗', bl: '╚', br: '╝', h: '═', v: '║' },
  heavy: { tl: '┏', tr: '┓', bl: '┗', br: '┛', h: '━', v: '┃' },
  ascii: { tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|' }
};

/**
 * Splits a command line string into tokens while respecting single/double quotes and backslash escapes.
 * @param {string} line
 * @returns {string[]}
 */
function tokenizeCommand(line) {
  const input = String(line || '');
  const tokens = [];
  let current = '';
  let quote = null;
  let escaped = false;
  let tokenStarted = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (escaped) {
      current += ch;
      escaped = false;
      tokenStarted = true;
      continue;
    }

    if (ch === '\\' && quote !== "'") {
      escaped = true;
      tokenStarted = true;
      continue;
    }

    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      tokenStarted = true;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      tokenStarted = true;
      continue;
    }

    if (/\s/.test(ch)) {
      if (tokenStarted) {
        tokens.push(current);
        current = '';
        tokenStarted = false;
      }
      continue;
    }

    current += ch;
    tokenStarted = true;
  }

  if (escaped) {
    current += '\\';
  }
  if (tokenStarted) {
    tokens.push(current);
  }

  return tokens;
}

/**
 * Parses CLI argv arrays into `{ positionals, flags, rest }`.
 * Supports `--flag`, `--flag=value`, `--flag value`, `--no-flag`, `-abc`, `-p 8080`, and `--`.
 */
function parseArgv(argv = process.argv.slice(2), spec = {}) {
  const aliases = spec.aliases || {};
  const booleans = new Set(spec.booleans || []);
  const defaults = spec.defaults || {};

  const flags = { ...defaults };
  const positionals = [];
  const rest = [];

  const setFlag = (name, value) => {
    const canonical = aliases[name] || name;
    if (Object.prototype.hasOwnProperty.call(flags, canonical) && flags[canonical] !== defaults[canonical]) {
      if (Array.isArray(flags[canonical])) {
        flags[canonical].push(value);
      } else {
        flags[canonical] = [flags[canonical], value];
      }
    } else {
      flags[canonical] = value;
    }
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = String(argv[i]);

    if (arg === '--') {
      rest.push(...argv.slice(i + 1));
      break;
    }

    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      if (eqIdx !== -1) {
        const key = arg.slice(2, eqIdx);
        const val = arg.slice(eqIdx + 1);
        setFlag(key, val);
        continue;
      }

      const rawKey = arg.slice(2);
      if (rawKey.startsWith('no-') && rawKey.length > 3) {
        setFlag(rawKey.slice(3), false);
        continue;
      }

      const canonical = aliases[rawKey] || rawKey;
      const next = argv[i + 1];
      if (booleans.has(canonical) || next === undefined || String(next).startsWith('-')) {
        setFlag(canonical, true);
      } else {
        setFlag(canonical, next);
        i += 1;
      }
      continue;
    }

    if (arg.startsWith('-') && arg.length > 1) {
      const shorts = arg.slice(1);
      if (shorts.length > 1 && !shorts.includes('=')) {
        for (const ch of shorts) {
          setFlag(ch, true);
        }
        continue;
      }

      const eqIdx = shorts.indexOf('=');
      if (eqIdx !== -1) {
        setFlag(shorts.slice(0, eqIdx), shorts.slice(eqIdx + 1));
        continue;
      }

      const canonical = aliases[shorts] || shorts;
      const next = argv[i + 1];
      if (booleans.has(canonical) || next === undefined || String(next).startsWith('-')) {
        setFlag(canonical, true);
      } else {
        setFlag(canonical, next);
        i += 1;
      }
      continue;
    }

    positionals.push(arg);
  }

  return { positionals, flags, rest };
}

function padVisible(text, width, align = 'left') {
  const str = String(text ?? '');
  const len = ansi.visibleLength(str);
  if (len >= width) return str;
  const diff = width - len;
  if (align === 'right') {
    return ' '.repeat(diff) + str;
  }
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    return ' '.repeat(left) + str + ' '.repeat(diff - left);
  }
  return str + ' '.repeat(diff);
}

/**
 * Renders an array of objects or arrays as a clean ANSI-aware Unicode table.
 */
function formatTable(rows, options = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return options.emptyMessage || '(empty)';
  }

  const isArrayRows = Array.isArray(rows[0]);
  const columns = options.columns || (isArrayRows
    ? rows[0].map((_, idx) => ({ key: idx, header: `Col ${idx + 1}` }))
    : Object.keys(rows[0]).map((key) => ({ key, header: key })));

  const normalizedCols = columns.map((col) => (typeof col === 'string'
    ? { key: col, header: col, align: 'left' }
    : { key: col.key, header: col.header ?? String(col.key), align: col.align || 'left', maxWidth: col.maxWidth }));

  const truncateCell = (value, maxWidth) => {
    const str = String(value ?? '');
    if (!maxWidth || ansi.visibleLength(str) <= maxWidth) return str;
    const stripped = ansi.stripAnsi(str);
    return `${stripped.slice(0, Math.max(1, maxWidth - 1))}…`;
  };

  const matrix = rows.map((row) =>
    normalizedCols.map((col) => {
      const raw = isArrayRows ? row[col.key] : row[col.key];
      return truncateCell(raw === undefined || raw === null ? '' : raw, col.maxWidth);
    })
  );

  const widths = normalizedCols.map((col, colIdx) => {
    let maxW = ansi.visibleLength(col.header);
    for (const row of matrix) {
      const len = ansi.visibleLength(row[colIdx]);
      if (len > maxW) maxW = len;
    }
    return maxW;
  });

  const useColor = typeof options.color === 'boolean' ? options.color : ansi.supportsColor();
  const border = options.ascii
    ? { tl: '+', tm: '+', tr: '+', ml: '+', mm: '+', mr: '+', bl: '+', bm: '+', br: '+', h: '-', v: '|' }
    : { tl: '┌', tm: '┬', tr: '┐', ml: '├', mm: '┼', mr: '┤', bl: '└', bm: '┴', br: '┘', h: '─', v: '│' };

  const dimBorder = (s) => (useColor ? ansi.dim(s, true) : s);
  const makeSep = (l, m, r) => dimBorder(l + widths.map((w) => border.h.repeat(w + 2)).join(m) + r);

  const lines = [makeSep(border.tl, border.tm, border.tr)];

  const headerCells = normalizedCols.map((col, i) => {
    const padded = padVisible(col.header, widths[i], col.align);
    return useColor ? ansi.bold(ansi.cyan(padded, true), true) : padded;
  });
  lines.push(`${dimBorder(border.v)} ${headerCells.join(` ${dimBorder(border.v)} `)} ${dimBorder(border.v)}`);
  lines.push(makeSep(border.ml, border.mm, border.mr));

  for (const row of matrix) {
    const cells = row.map((cell, i) => padVisible(cell, widths[i], normalizedCols[i].align));
    lines.push(`${dimBorder(border.v)} ${cells.join(` ${dimBorder(border.v)} `)} ${dimBorder(border.v)}`);
  }

  lines.push(makeSep(border.bl, border.bm, border.br));
  return lines.join('\n');
}

/**
 * Wraps text or lines inside a styled Unicode box.
 */
function formatBox(content, options = {}) {
  const style = BOX_STYLES[options.style] || BOX_STYLES.rounded;
  const paddingX = typeof options.paddingX === 'number' ? options.paddingX : 2;
  const useColor = typeof options.color === 'boolean' ? options.color : ansi.supportsColor();
  const borderColor = options.borderColor && typeof ansi[options.borderColor] === 'function'
    ? ansi[options.borderColor]
    : (s) => ansi.cyan(s, useColor);

  const rawLines = Array.isArray(content) ? content : String(content ?? '').split('\n');
  const title = options.title ? String(options.title) : '';

  let innerWidth = title ? ansi.visibleLength(title) + 2 : 0;
  for (const line of rawLines) {
    const w = ansi.visibleLength(line);
    if (w > innerWidth) innerWidth = w;
  }
  if (typeof options.minWidth === 'number') {
    innerWidth = Math.max(innerWidth, options.minWidth);
  }

  const totalInner = innerWidth + paddingX * 2;
  const paint = (s) => (useColor ? borderColor(s, true) : s);

  let topBar;
  if (title) {
    const titleChunk = ` ${useColor ? ansi.bold(title, true) : title} `;
    const titleVis = ansi.visibleLength(title) + 2;
    const rightFill = Math.max(0, totalInner - titleVis - 1);
    topBar = `${paint(style.tl + style.h)}${titleChunk}${paint(style.h.repeat(rightFill) + style.tr)}`;
  } else {
    topBar = paint(style.tl + style.h.repeat(totalInner) + style.tr);
  }

  const padStr = ' '.repeat(paddingX);
  const bodyLines = rawLines.map((line) => {
    const padded = padVisible(line, innerWidth, options.align || 'left');
    return `${paint(style.v)}${padStr}${padded}${padStr}${paint(style.v)}`;
  });

  const bottomBar = paint(style.bl + style.h.repeat(totalInner) + style.br);
  return [topBar, ...bodyLines, bottomBar].join('\n');
}

/**
 * Renders nested objects or tree nodes as a readable Unicode tree.
 */
function formatTree(data, options = {}) {
  const lines = [];
  const rootLabel = options.root;

  if (rootLabel) {
    lines.push(String(rootLabel));
  }

  function walk(node, prefix) {
    if (node === null || typeof node !== 'object') {
      return;
    }
    const entries = Array.isArray(node)
      ? node.map((v, i) => [String(i), v])
      : Object.entries(node);

    entries.forEach(([key, value], index) => {
      const isLast = index === entries.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const nextPrefix = prefix + (isLast ? '    ' : '│   ');

      if (value !== null && typeof value === 'object') {
        lines.push(`${prefix}${connector}${key}`);
        walk(value, nextPrefix);
      } else {
        lines.push(`${prefix}${connector}${key}: ${value}`);
      }
    });
  }

  walk(data, '');
  return lines.join('\n');
}

/**
 * Formats key-value pairs cleanly aligned.
 */
function formatKeyValue(entries, options = {}) {
  const pairs = Array.isArray(entries) ? entries : Object.entries(entries || {});
  if (pairs.length === 0) return '';
  const useColor = typeof options.color === 'boolean' ? options.color : ansi.supportsColor();
  const maxKey = pairs.reduce((max, [k]) => Math.max(max, ansi.visibleLength(String(k))), 0);
  const separator = options.separator || ' : ';

  return pairs
    .map(([k, v]) => {
      const keyPadded = padVisible(String(k), maxKey, 'left');
      const styledKey = useColor ? ansi.bold(ansi.cyan(keyPadded, true), true) : keyPadded;
      return `${styledKey}${separator}${v}`;
    })
    .join('\n');
}

module.exports = {
  ansi,
  stripAnsi: ansi.stripAnsi,
  visibleLength: ansi.visibleLength,
  tokenizeCommand,
  parseArgv,
  formatTable,
  formatBox,
  formatTree,
  formatKeyValue
};
