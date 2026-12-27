'use strict';

/**
 * Time, duration parsing/formatting, relative time, byte formatting, and stopwatch utilities.
 * Supports both English and German units/formatting.
 */

const UNIT_MS = {
  ms: 1,
  millisecond: 1,
  milliseconds: 1,
  millisekunde: 1,
  millisekunden: 1,
  s: 1000,
  sec: 1000,
  secs: 1000,
  second: 1000,
  seconds: 1000,
  sek: 1000,
  sekunde: 1000,
  sekunden: 1000,
  m: 60 * 1000,
  min: 60 * 1000,
  mins: 60 * 1000,
  minute: 60 * 1000,
  minutes: 60 * 1000,
  minuten: 60 * 1000,
  h: 60 * 60 * 1000,
  hr: 60 * 60 * 1000,
  hrs: 60 * 60 * 1000,
  hour: 60 * 60 * 1000,
  hours: 60 * 60 * 1000,
  std: 60 * 60 * 1000,
  stunde: 60 * 60 * 1000,
  stunden: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  days: 24 * 60 * 60 * 1000,
  t: 24 * 60 * 60 * 1000,
  tag: 24 * 60 * 60 * 1000,
  tage: 24 * 60 * 60 * 1000,
  tagen: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
  wk: 7 * 24 * 60 * 60 * 1000,
  wks: 7 * 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  weeks: 7 * 24 * 60 * 60 * 1000,
  woche: 7 * 24 * 60 * 60 * 1000,
  wochen: 7 * 24 * 60 * 60 * 1000,
  y: 365 * 24 * 60 * 60 * 1000,
  yr: 365 * 24 * 60 * 60 * 1000,
  yrs: 365 * 24 * 60 * 60 * 1000,
  year: 365 * 24 * 60 * 60 * 1000,
  years: 365 * 24 * 60 * 60 * 1000,
  j: 365 * 24 * 60 * 60 * 1000,
  jahr: 365 * 24 * 60 * 60 * 1000,
  jahre: 365 * 24 * 60 * 60 * 1000,
  jahren: 365 * 24 * 60 * 60 * 1000
};

/**
 * Parses a human-readable duration (e.g. "2d 4h 30m", "1.5 Std", "500ms", or a number in ms) into milliseconds.
 * @param {string|number} input
 * @returns {number}
 */
function parseDuration(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new TypeError(`Invalid duration number: ${input}`);
    }
    return input;
  }

  if (typeof input !== 'string') {
    throw new TypeError(`Duration must be a string or number, received ${typeof input}`);
  }

  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Duration string cannot be empty.');
  }

  if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }

  let sign = 1;
  let body = trimmed;
  if (body.startsWith('-')) {
    sign = -1;
    body = body.slice(1).trim();
  } else if (body.startsWith('+')) {
    body = body.slice(1).trim();
  }

  const tokenRegex = /(\d+(?:[.,]\d+)?)\s*([a-zA-ZäöüÄÖÜ]+)/g;
  let total = 0;
  let matchedLength = 0;
  let match;

  while ((match = tokenRegex.exec(body)) !== null) {
    const rawNum = match[1].replace(',', '.');
    const unit = match[2].toLowerCase();
    const multiplier = UNIT_MS[unit];

    if (!multiplier) {
      throw new Error(`Unknown duration unit: "${match[2]}" in "${input}"`);
    }

    total += Number.parseFloat(rawNum) * multiplier;
    matchedLength += match[0].length;
  }

  const strippedRest = body.replace(tokenRegex, '').replace(/[\s,]+/g, '');
  if (matchedLength === 0 || strippedRest.length > 0) {
    throw new Error(`Invalid duration format: "${input}"`);
  }

  return Math.round(sign * total);
}

const FORMAT_UNITS = [
  { key: 'y', ms: 365 * 24 * 60 * 60 * 1000, en: ['year', 'years'], de: ['Jahr', 'Jahre'], short: { en: 'y', de: 'J' } },
  { key: 'd', ms: 24 * 60 * 60 * 1000, en: ['day', 'days'], de: ['Tag', 'Tage'], short: { en: 'd', de: 'T' } },
  { key: 'h', ms: 60 * 60 * 1000, en: ['hour', 'hours'], de: ['Stunde', 'Stunden'], short: { en: 'h', de: 'Std' } },
  { key: 'm', ms: 60 * 1000, en: ['minute', 'minutes'], de: ['Minute', 'Minuten'], short: { en: 'm', de: 'Min' } },
  { key: 's', ms: 1000, en: ['second', 'seconds'], de: ['Sekunde', 'Sekunden'], short: { en: 's', de: 'Sek' } },
  { key: 'ms', ms: 1, en: ['millisecond', 'milliseconds'], de: ['Millisekunde', 'Millisekunden'], short: { en: 'ms', de: 'ms' } }
];

/**
 * Formats milliseconds into a human-readable string.
 * @param {number} ms
 * @param {{ style?: 'short'|'long'|'compact', locale?: 'en'|'de', maxUnits?: number, includeMs?: boolean }} [options]
 * @returns {string}
 */
function formatDuration(ms, options = {}) {
  const value = Number(ms);
  if (!Number.isFinite(value)) {
    throw new TypeError(`Invalid duration value: ${ms}`);
  }

  const style = options.style || 'short';
  const locale = options.locale === 'de' ? 'de' : 'en';
  const maxUnits = typeof options.maxUnits === 'number' && options.maxUnits > 0 ? options.maxUnits : 3;
  const includeMs = options.includeMs ?? Math.abs(value) < 1000;

  const isNegative = value < 0;
  let remaining = Math.abs(Math.round(value));

  if (remaining === 0) {
    if (style === 'long') {
      return locale === 'de' ? '0 Sekunden' : '0 seconds';
    }
    return includeMs ? '0ms' : (locale === 'de' && style === 'short' ? '0 Sek' : '0s');
  }

  if (style === 'compact') {
    const hours = Math.floor(remaining / 3600000);
    remaining %= 3600000;
    const minutes = Math.floor(remaining / 60000);
    remaining %= 60000;
    const seconds = Math.floor(remaining / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const prefix = isNegative ? '-' : '';
    return hours > 0
      ? `${prefix}${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${prefix}${pad(minutes)}:${pad(seconds)}`;
  }

  const parts = [];
  for (const unit of FORMAT_UNITS) {
    if (unit.key === 'ms' && !includeMs && parts.length > 0) {
      continue;
    }
    if (remaining >= unit.ms) {
      const count = Math.floor(remaining / unit.ms);
      remaining %= unit.ms;

      if (style === 'long') {
        const label = count === 1 ? unit[locale][0] : unit[locale][1];
        parts.push(`${count} ${label}`);
      } else {
        const shortLabel = unit.short[locale];
        const sep = shortLabel.length > 1 && shortLabel !== 'ms' ? ' ' : '';
        parts.push(`${count}${sep}${shortLabel}`);
      }

      if (parts.length >= maxUnits) break;
    }
  }

  if (parts.length === 0) {
    return style === 'long'
      ? (locale === 'de' ? '0 Sekunden' : '0 seconds')
      : '0ms';
  }

  const joiner = style === 'long' ? ', ' : ' ';
  return (isNegative ? '-' : '') + parts.join(joiner);
}

/**
 * Formats a date relative to now (e.g., "5 minutes ago" / "vor 5 Minuten" / "in 2 hours").
 * @param {Date|number|string} target
 * @param {{ locale?: 'en'|'de', now?: Date|number }} [options]
 * @returns {string}
 */
function formatRelativeTime(target, options = {}) {
  const locale = options.locale === 'de' ? 'de' : 'en';
  const nowMs = options.now instanceof Date ? options.now.getTime() : (typeof options.now === 'number' ? options.now : Date.now());
  const targetMs = target instanceof Date ? target.getTime() : new Date(target).getTime();

  if (Number.isNaN(targetMs)) {
    throw new TypeError(`Invalid date: ${target}`);
  }

  const diffMs = targetMs - nowMs;
  const absMs = Math.abs(diffMs);

  if (absMs < 1000) {
    return locale === 'de' ? 'gerade eben' : 'just now';
  }

  const label = formatDuration(absMs, { style: 'long', locale, maxUnits: 1, includeMs: false });

  if (diffMs < 0) {
    return locale === 'de' ? `vor ${label}` : `${label} ago`;
  }
  return locale === 'de' ? `in ${label}` : `in ${label}`;
}

/**
 * Formats a byte count into human-readable units (e.g., "14.2 MiB" or "1.50 GB").
 * @param {number} bytes
 * @param {{ decimals?: number, binary?: boolean }} [options]
 * @returns {string}
 */
function formatBytes(bytes, options = {}) {
  const num = Number(bytes);
  if (!Number.isFinite(num)) {
    throw new TypeError(`Invalid byte value: ${bytes}`);
  }
  const binary = options.binary !== false;
  const decimals = typeof options.decimals === 'number' ? Math.max(0, options.decimals) : 2;
  const base = binary ? 1024 : 1000;
  const units = binary
    ? ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
    : ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs < base) {
    return `${sign}${Math.round(abs)} B`;
  }

  const exponent = Math.min(Math.floor(Math.log(abs) / Math.log(base)), units.length - 1);
  const scaled = abs / (base ** exponent);
  return `${sign}${scaled.toFixed(decimals)} ${units[exponent]}`;
}

/**
 * High-resolution stopwatch using process.hrtime.bigint() with lap support.
 */
class Stopwatch {
  constructor(autoStart = true) {
    this._startNs = null;
    this._elapsedNs = 0n;
    this._running = false;
    this._laps = [];
    if (autoStart) {
      this.start();
    }
  }

  start() {
    if (!this._running) {
      this._startNs = process.hrtime.bigint();
      this._running = true;
    }
    return this;
  }

  stop() {
    if (this._running) {
      this._elapsedNs += process.hrtime.bigint() - this._startNs;
      this._startNs = null;
      this._running = false;
    }
    return this.elapsedMs();
  }

  reset(restart = false) {
    this._startNs = null;
    this._elapsedNs = 0n;
    this._running = false;
    this._laps = [];
    if (restart) this.start();
    return this;
  }

  elapsedNs() {
    if (this._running && this._startNs !== null) {
      return this._elapsedNs + (process.hrtime.bigint() - this._startNs);
    }
    return this._elapsedNs;
  }

  elapsedMs() {
    return Number(this.elapsedNs()) / 1e6;
  }

  lap(label) {
    const totalMs = this.elapsedMs();
    const prevTotal = this._laps.length > 0 ? this._laps[this._laps.length - 1].totalMs : 0;
    const entry = {
      label: label || `lap-${this._laps.length + 1}`,
      deltaMs: Number((totalMs - prevTotal).toFixed(3)),
      totalMs: Number(totalMs.toFixed(3))
    };
    this._laps.push(entry);
    return entry;
  }

  getLaps() {
    return this._laps.slice();
  }

  format(options) {
    const ms = this.elapsedMs();
    if (ms < 1) {
      return `${(ms * 1000).toFixed(1)}µs`;
    }
    if (ms < 1000) {
      return `${ms.toFixed(2)}ms`;
    }
    return formatDuration(ms, options);
  }
}

function createStopwatch(autoStart = true) {
  return new Stopwatch(autoStart);
}

module.exports = {
  UNIT_MS,
  parseDuration,
  formatDuration,
  formatRelativeTime,
  formatBytes,
  Stopwatch,
  createStopwatch
};
