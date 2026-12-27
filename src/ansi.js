'use strict';

/**
 * Zero-dependency ANSI color and styling helper with automatic TTY/NO_COLOR support.
 */

const ANSI_PATTERN = /\x1b\[[0-9;]*[A-Za-z]/g;

function supportsColor(stream = process.stdout) {
  if (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== '') {
    return false;
  }
  if (process.env.FORCE_COLOR !== undefined) {
    return process.env.FORCE_COLOR !== '0' && process.env.FORCE_COLOR.toLowerCase() !== 'false';
  }
  if (process.env.TERM === 'dumb') {
    return false;
  }
  if (stream && typeof stream.isTTY === 'boolean') {
    return stream.isTTY;
  }
  return Boolean(process.stdout && process.stdout.isTTY);
}

function stripAnsi(input) {
  return String(input ?? '').replace(ANSI_PATTERN, '');
}

function visibleLength(input) {
  return [...stripAnsi(input)].length;
}

function wrap(open, close) {
  return (text, forceColor) => {
    const str = String(text ?? '');
    const enabled = typeof forceColor === 'boolean' ? forceColor : supportsColor();
    if (!enabled) return str;
    return `\x1b[${open}m${str}\x1b[${close}m`;
  };
}

const codes = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',
  inverse: '\x1b[7m',
  strikethrough: '\x1b[9m',
  black: '\x1b[30m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  brightRed: '\x1b[91m',
  brightGreen: '\x1b[92m',
  brightYellow: '\x1b[93m',
  brightBlue: '\x1b[94m',
  brightMagenta: '\x1b[95m',
  brightCyan: '\x1b[96m',
  brightWhite: '\x1b[97m',
  bgBlack: '\x1b[40m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
  bgMagenta: '\x1b[45m',
  bgCyan: '\x1b[46m',
  bgWhite: '\x1b[47m'
};

function rgb(r, g, b, text, forceColor) {
  const str = String(text ?? '');
  const enabled = typeof forceColor === 'boolean' ? forceColor : supportsColor();
  if (!enabled) return str;
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
  return `\x1b[38;2;${clamp(r)};${clamp(g)};${clamp(b)}m${str}\x1b[39m`;
}

function hex(hexColor, text, forceColor) {
  const cleaned = String(hexColor || '').replace(/^#/, '');
  let full = cleaned;
  if (cleaned.length === 3) {
    full = cleaned.split('').map((ch) => ch + ch).join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return String(text ?? '');
  }
  const intVal = Number.parseInt(full, 16);
  const r = (intVal >> 16) & 255;
  const g = (intVal >> 8) & 255;
  const b = intVal & 255;
  return rgb(r, g, b, text, forceColor);
}

const ansi = {
  codes,
  supportsColor,
  strip: stripAnsi,
  stripAnsi,
  visibleLength,
  bold: wrap(1, 22),
  dim: wrap(2, 22),
  italic: wrap(3, 23),
  underline: wrap(4, 24),
  inverse: wrap(7, 27),
  strikethrough: wrap(9, 29),
  black: wrap(30, 39),
  red: wrap(31, 39),
  green: wrap(32, 39),
  yellow: wrap(33, 39),
  blue: wrap(34, 39),
  magenta: wrap(35, 39),
  cyan: wrap(36, 39),
  white: wrap(37, 39),
  gray: wrap(90, 39),
  brightRed: wrap(91, 39),
  brightGreen: wrap(92, 39),
  brightYellow: wrap(93, 39),
  brightBlue: wrap(94, 39),
  brightMagenta: wrap(95, 39),
  brightCyan: wrap(96, 39),
  brightWhite: wrap(97, 39),
  bgBlack: wrap(40, 49),
  bgRed: wrap(41, 49),
  bgGreen: wrap(42, 49),
  bgYellow: wrap(43, 49),
  bgBlue: wrap(44, 49),
  bgMagenta: wrap(45, 49),
  bgCyan: wrap(46, 49),
  bgWhite: wrap(47, 49),
  rgb,
  hex
};

module.exports = ansi;
