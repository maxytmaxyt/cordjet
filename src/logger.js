'use strict';

const fs = require('fs');
const path = require('path');
const util = require('util');
const ansi = require('./ansi.js');
const { redactSecrets } = require('./crypto-utils.js');
const { formatBox, formatTable } = require('./cli.js');

/**
 * Structured, secret-safe, multi-transport Logger with child loggers,
 * JSON/pretty/compact formatting, file rotation, timers, spinners, and progress bars.
 */

const LOG_LEVELS = {
  trace: 10,
  debug: 20,
  info: 30,
  success: 35,
  warn: 40,
  error: 50,
  fatal: 60,
  silent: 100
};

const LEVEL_STYLES = {
  trace: { badge: 'TRC', color: 'gray' },
  debug: { badge: 'DBG', color: 'cyan' },
  info: { badge: 'INF', color: 'blue' },
  success: { badge: 'OK ', color: 'green' },
  warn: { badge: 'WRN', color: 'yellow' },
  error: { badge: 'ERR', color: 'red' },
  fatal: { badge: 'FTL', color: 'brightRed' }
};

function serializeMeta(meta, shouldRedact) {
  if (meta === undefined || meta === null) return undefined;
  const seen = new WeakSet();

  const normalize = (value) => {
    if (value instanceof Error) {
      return {
        name: value.name,
        message: shouldRedact ? redactSecrets(value.message) : value.message,
        code: value.code,
        stack: value.stack ? (shouldRedact ? redactSecrets(value.stack) : value.stack) : undefined
      };
    }
    if (typeof value === 'bigint') {
      return value.toString();
    }
    if (typeof value === 'string') {
      return shouldRedact ? redactSecrets(value) : value;
    }
    if (value && typeof value === 'object') {
      if (seen.has(value)) return '[Circular]';
      seen.add(value);
      if (Array.isArray(value)) {
        return value.map(normalize);
      }
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (/token|secret|password|apikey|api_key|authorization|cookie/i.test(k) && shouldRedact) {
          out[k] = '[REDACTED]';
        } else {
          out[k] = normalize(v);
        }
      }
      return out;
    }
    return value;
  };

  return normalize(meta);
}

/**
 * Creates a rotating file transport for the logger.
 */
function createFileTransport(options = {}) {
  const dir = options.dir || path.join(process.cwd(), 'logs');
  const filename = options.filename || 'app.log';
  const maxSizeBytes = options.maxSizeBytes || 5 * 1024 * 1024;
  const maxFiles = options.maxFiles || 5;
  const format = options.format || 'json';
  const fullPath = path.join(dir, filename);

  function rotateIfNeeded() {
    if (!fs.existsSync(fullPath)) return;
    const stat = fs.statSync(fullPath);
    if (stat.size < maxSizeBytes) return;

    for (let i = maxFiles - 1; i >= 1; i -= 1) {
      const older = `${fullPath}.${i}`;
      const newer = `${fullPath}.${i + 1}`;
      if (fs.existsSync(older)) {
        if (i + 1 > maxFiles) {
          fs.unlinkSync(older);
        } else {
          fs.renameSync(older, newer);
        }
      }
    }
    fs.renameSync(fullPath, `${fullPath}.1`);
  }

  return (entry) => {
    try {
      fs.mkdirSync(dir, { recursive: true });
      rotateIfNeeded();
      const line = format === 'json'
        ? JSON.stringify(entry)
        : `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.context}] ${entry.message}${entry.meta ? ` ${JSON.stringify(entry.meta)}` : ''}`;
      fs.appendFileSync(fullPath, `${line}\n`, 'utf8');
    } catch {
      // Never crash the host application on file log failure
    }
  };
}

function getDefaultLevel() {
  const envLevel = String(process.env.LOG_LEVEL || '').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(LOG_LEVELS, envLevel)) {
    return envLevel;
  }
  return 'info';
}

function createLogger(options = {}) {
  const state = {
    level: options.level && LOG_LEVELS[options.level] !== undefined ? options.level : getDefaultLevel(),
    format: options.format || (process.env.LOG_FORMAT === 'json' ? 'json' : 'pretty'),
    defaultContext: options.context || 'BOT',
    baseMeta: options.meta ? { ...options.meta } : null,
    redact: options.redact !== false,
    colors: typeof options.colors === 'boolean' ? options.colors : undefined,
    transports: Array.isArray(options.transports) ? options.transports.slice() : [],
    output: options.output || console,
    historyLimit: typeof options.historyLimit === 'number' ? options.historyLimit : 200,
    history: options._sharedHistory || [],
    timers: new Map()
  };

  function getTimestamp(date = new Date()) {
    return date.toLocaleTimeString('en-GB', { hour12: false });
  }

  function resolveColorEnabled() {
    if (typeof state.colors === 'boolean') return state.colors;
    return ansi.supportsColor();
  }

  function formatEntry(entry) {
    if (state.format === 'json') {
      return JSON.stringify(entry);
    }

    const useColor = resolveColorEnabled();
    const style = LEVEL_STYLES[entry.level] || LEVEL_STYLES.info;
    const colorFn = ansi[style.color] || ansi.white;
    const timePart = useColor ? ansi.dim(`[${entry.time}]`, true) : `[${entry.time}]`;
    const contextPart = useColor
      ? ansi.bold(colorFn(`[${entry.context}]`, true), true)
      : `[${entry.context}]`;

    let metaSuffix = '';
    if (entry.meta !== undefined) {
      const rendered = typeof entry.meta === 'string'
        ? entry.meta
        : util.inspect(entry.meta, { depth: 4, colors: useColor, compact: true, breakLength: 120 });
      metaSuffix = ` ${useColor ? ansi.dim(rendered, true) : rendered}`;
    }

    if (state.format === 'compact') {
      return `${timePart} ${style.badge} ${contextPart} ${entry.message}${metaSuffix}`;
    }

    return `${timePart} ${contextPart} ${entry.message}${metaSuffix}`;
  }

  function emit(level, message, context, meta) {
    const threshold = LOG_LEVELS[state.level] ?? LOG_LEVELS.info;
    const levelValue = LOG_LEVELS[level] ?? LOG_LEVELS.info;

    const resolvedContext = typeof context === 'string' && context.length > 0
      ? context
      : (level === 'success' ? 'SYSTEM' : level === 'warn' ? 'WARN' : level === 'error' || level === 'fatal' ? 'ERROR' : state.defaultContext);

    // Allow passing meta as second arg when context is omitted: logger.info('msg', { id: 1 })
    let resolvedMeta = meta;
    let finalContext = resolvedContext;
    if (context && typeof context === 'object' && meta === undefined) {
      resolvedMeta = context;
      finalContext = state.defaultContext;
    }

    const mergedMeta = state.baseMeta
      ? (resolvedMeta && typeof resolvedMeta === 'object' && !Array.isArray(resolvedMeta)
        ? { ...state.baseMeta, ...resolvedMeta }
        : (resolvedMeta !== undefined ? { ...state.baseMeta, data: resolvedMeta } : { ...state.baseMeta }))
      : resolvedMeta;

    const rawMessage = message instanceof Error
      ? (message.stack || message.message)
      : (typeof message === 'string' ? message : util.inspect(message, { depth: 4 }));

    const safeMessage = state.redact ? redactSecrets(rawMessage) : rawMessage;
    const safeMeta = serializeMeta(mergedMeta, state.redact);
    const now = new Date();

    const entry = {
      timestamp: now.toISOString(),
      time: getTimestamp(now),
      level,
      context: finalContext,
      message: safeMessage,
      ...(safeMeta !== undefined ? { meta: safeMeta } : {})
    };

    if (state.historyLimit > 0) {
      state.history.push(entry);
      if (state.history.length > state.historyLimit) {
        state.history.splice(0, state.history.length - state.historyLimit);
      }
    }

    if (levelValue < threshold) {
      return entry;
    }

    const formatted = formatEntry(entry);
    if (level === 'error' || level === 'fatal') {
      state.output.error(formatted);
    } else if (level === 'warn') {
      state.output.warn(formatted);
    } else {
      state.output.log(formatted);
    }

    for (const transport of state.transports) {
      try {
        transport(entry, formatted);
      } catch {
        // Isolate transport failures
      }
    }

    return entry;
  }

  const instance = {
    LOG_LEVELS,
    getTimestamp,

    trace: (message, context, meta) => emit('trace', message, context, meta),
    debug: (message, context, meta) => emit('debug', message, context, meta),
    info: (message, context = state.defaultContext, meta) => emit('info', message, context, meta),
    success: (message, context = 'SYSTEM', meta) => emit('success', message, context, meta),
    warn: (message, context = 'WARN', meta) => emit('warn', message, context, meta),
    error: (message, context = 'ERROR', meta) => emit('error', message, context, meta),
    fatal: (message, context = 'FATAL', meta) => emit('fatal', message, context, meta),

    divider: (width = 50, char = '-') => {
      const line = char.repeat(Math.max(1, width));
      state.output.log(resolveColorEnabled() ? ansi.dim(line, true) : line);
    },

    box: (title, lines, boxOptions = {}) => {
      const rendered = formatBox(lines, { title, color: resolveColorEnabled(), ...boxOptions });
      state.output.log(rendered);
      return rendered;
    },

    table: (rows, tableOptions = {}) => {
      const rendered = formatTable(rows, { color: resolveColorEnabled(), ...tableOptions });
      state.output.log(rendered);
      return rendered;
    },

    banner: (title, subtitle) => {
      const lines = [title];
      if (subtitle) lines.push(ansi.dim(subtitle, resolveColorEnabled()));
      const rendered = formatBox(lines, { style: 'double', borderColor: 'magenta', color: resolveColorEnabled() });
      state.output.log(rendered);
      return rendered;
    },

    time: (label) => {
      state.timers.set(String(label), process.hrtime.bigint());
    },

    timeEnd: (label, context = state.defaultContext) => {
      const key = String(label);
      const start = state.timers.get(key);
      if (start === undefined) {
        emit('warn', `Timer "${key}" does not exist.`, context);
        return null;
      }
      state.timers.delete(key);
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
      emit('info', `${key} completed in ${elapsedMs.toFixed(2)}ms`, context, { durationMs: Number(elapsedMs.toFixed(3)) });
      return elapsedMs;
    },

    async measure(label, fn, context = state.defaultContext) {
      const start = process.hrtime.bigint();
      try {
        const result = await fn();
        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        emit('debug', `${label} finished in ${elapsedMs.toFixed(2)}ms`, context, { durationMs: Number(elapsedMs.toFixed(3)) });
        return result;
      } catch (err) {
        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        emit('error', `${label} failed after ${elapsedMs.toFixed(2)}ms: ${err.message}`, context, { err, durationMs: Number(elapsedMs.toFixed(3)) });
        throw err;
      }
    },

    spinner(text, spinnerOptions = {}) {
      const frames = spinnerOptions.frames || ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
      const stream = spinnerOptions.stream || process.stdout;
      const isTTY = Boolean(stream && stream.isTTY);
      let currentText = String(text || '');
      let frameIndex = 0;
      let timer = null;
      let stopped = false;

      const render = () => {
        if (!isTTY || stopped) return;
        const frame = ansi.cyan(frames[frameIndex % frames.length], resolveColorEnabled());
        frameIndex += 1;
        stream.write(`\r\x1b[2K${frame} ${currentText}`);
      };

      if (isTTY) {
        render();
        timer = setInterval(render, spinnerOptions.intervalMs || 80);
        if (typeof timer.unref === 'function') timer.unref();
      } else {
        emit('info', currentText, spinnerOptions.context || state.defaultContext);
      }

      const stopWith = (level, finalText) => {
        if (stopped) return;
        stopped = true;
        if (timer) clearInterval(timer);
        if (isTTY) stream.write('\r\x1b[2K');
        emit(level, finalText || currentText, spinnerOptions.context || state.defaultContext);
      };

      return {
        update(nextText) {
          currentText = String(nextText);
          if (isTTY && !stopped) render();
        },
        succeed(finalText) {
          stopWith('success', finalText);
        },
        fail(finalText) {
          stopWith('error', finalText);
        },
        warn(finalText) {
          stopWith('warn', finalText);
        },
        stop() {
          if (stopped) return;
          stopped = true;
          if (timer) clearInterval(timer);
          if (isTTY) stream.write('\r\x1b[2K');
        }
      };
    },

    progressBar(total, barOptions = {}) {
      const width = barOptions.width || 28;
      const label = barOptions.label || 'Progress';
      const stream = barOptions.stream || process.stdout;
      const isTTY = Boolean(stream && stream.isTTY);
      let current = 0;

      const render = (val, note = '') => {
        current = Math.max(0, Math.min(total, val));
        const ratio = total > 0 ? current / total : 1;
        const filled = Math.round(width * ratio);
        const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
        const pct = `${Math.round(ratio * 100)}%`.padStart(4, ' ');
        const line = `${label} [${ansi.cyan(bar, resolveColorEnabled())}] ${pct} (${current}/${total})${note ? ` ${note}` : ''}`;

        if (isTTY) {
          stream.write(`\r\x1b[2K${line}${current >= total ? '\n' : ''}`);
        } else if (current >= total) {
          state.output.log(line);
        }
        return line;
      };

      return {
        update: (val, note) => render(val, note),
        tick: (delta = 1, note) => render(current + delta, note),
        complete: (note = 'Done') => render(total, note)
      };
    },

    setLevel(level) {
      if (!Object.prototype.hasOwnProperty.call(LOG_LEVELS, level)) {
        throw new Error(`Invalid log level "${level}". Valid levels: ${Object.keys(LOG_LEVELS).join(', ')}`);
      }
      state.level = level;
    },

    getLevel() {
      return state.level;
    },

    setFormat(format) {
      if (!['pretty', 'json', 'compact'].includes(format)) {
        throw new Error(`Invalid log format "${format}". Expected "pretty", "json", or "compact".`);
      }
      state.format = format;
    },

    addTransport(transport) {
      if (typeof transport !== 'function') {
        throw new TypeError('Transport must be a function.');
      }
      state.transports.push(transport);
      return () => {
        const idx = state.transports.indexOf(transport);
        if (idx !== -1) state.transports.splice(idx, 1);
      };
    },

    child(context, meta) {
      return createLogger({
        level: state.level,
        format: state.format,
        context: context || state.defaultContext,
        meta: state.baseMeta || meta ? { ...(state.baseMeta || {}), ...(meta || {}) } : null,
        redact: state.redact,
        colors: state.colors,
        transports: state.transports,
        output: state.output,
        historyLimit: state.historyLimit,
        _sharedHistory: state.history
      });
    },

    getHistory(limit) {
      if (typeof limit === 'number' && limit > 0) {
        return state.history.slice(-limit);
      }
      return state.history.slice();
    },

    clearHistory() {
      state.history.length = 0;
    },

    createLogger,
    createFileTransport
  };

  return instance;
}

const defaultLogger = createLogger();

module.exports = defaultLogger;
