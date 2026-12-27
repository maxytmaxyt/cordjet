'use strict';

const fs = require('fs');
const path = require('path');
const { maskSecret } = require('./crypto-utils.js');
const { isValidSnowflake } = require('./discord-utils.js');

/**
 * Zero-dependency .env parser, type-safe schema validator, and .env.example generator.
 */

class EnvValidationError extends Error {
  constructor(errors) {
    const lines = errors.map((e) => `  - ${e.key}: ${e.message}`);
    super(`Environment validation failed (${errors.length} error${errors.length === 1 ? '' : 's'}):\n${lines.join('\n')}`);
    this.name = 'EnvValidationError';
    this.errors = errors;
  }
}

/**
 * Parses .env file content supporting quotes, multiline values, comments, export prefix, and ${VAR} interpolation.
 */
function parseEnv(content, existingEnv = process.env) {
  const result = {};
  const lines = String(content || '').replace(/\r\n?/g, '\n').split('\n');

  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('export ')) {
      line = line.slice(7).trim();
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let rawVal = line.slice(eqIdx + 1).trim();

    if (rawVal.startsWith('"') || rawVal.startsWith("'")) {
      const quote = rawVal[0];
      let val = rawVal.slice(1);
      let closed = false;
      let buf = '';

      while (!closed) {
        let escaped = false;
        for (let j = 0; j < val.length; j += 1) {
          const ch = val[j];
          if (escaped) {
            if (quote === '"') {
              if (ch === 'n') buf += '\n';
              else if (ch === 'r') buf += '\r';
              else if (ch === 't') buf += '\t';
              else buf += ch;
            } else {
              buf += `\\${ch}`;
            }
            escaped = false;
            continue;
          }
          if (ch === '\\' && quote === '"') {
            escaped = true;
            continue;
          }
          if (ch === quote) {
            closed = true;
            break;
          }
          buf += ch;
        }
        if (!closed) {
          i += 1;
          if (i >= lines.length) break;
          buf += '\n';
          val = lines[i];
        }
      }

      result[key] = quote === '"' ? interpolate(buf, result, existingEnv) : buf;
    } else {
      // Strip inline comment preceded by whitespace
      const commentIdx = rawVal.search(/\s+#/);
      if (commentIdx !== -1) {
        rawVal = rawVal.slice(0, commentIdx).trim();
      }
      result[key] = interpolate(rawVal, result, existingEnv);
    }
  }

  return result;
}

function interpolate(str, parsedSoFar, existingEnv) {
  return str.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_, name, fallback) => {
    if (Object.prototype.hasOwnProperty.call(parsedSoFar, name)) return parsedSoFar[name];
    if (existingEnv && existingEnv[name] !== undefined) return existingEnv[name];
    return fallback !== undefined ? fallback : '';
  });
}

/**
 * Loads one or more .env files into `target` (default: `process.env`).
 */
function loadEnvFile(filePath = '.env', options = {}) {
  const resolved = path.resolve(options.cwd || process.cwd(), filePath);
  const target = options.target || process.env;
  const override = options.override === true;

  if (!fs.existsSync(resolved)) {
    if (options.required) {
      throw new Error(`Required env file not found: ${resolved}`);
    }
    return { loaded: false, path: resolved, values: {} };
  }

  const content = fs.readFileSync(resolved, 'utf8');
  const parsed = parseEnv(content, target);
  const applied = {};

  for (const [k, v] of Object.entries(parsed)) {
    if (override || target[k] === undefined) {
      target[k] = v;
      applied[k] = v;
    }
  }

  return { loaded: true, path: resolved, values: parsed, applied };
}

function makeField(type, parser, baseMeta = {}) {
  return {
    _isEnvField: true,
    type,
    parser,
    meta: { required: true, secret: false, ...baseMeta },
    optional() {
      return makeField(this.type, this.parser, { ...this.meta, required: false });
    },
    default(val) {
      return makeField(this.type, this.parser, { ...this.meta, required: false, hasDefault: true, defaultValue: val });
    },
    secret(flag = true) {
      return makeField(this.type, this.parser, { ...this.meta, secret: Boolean(flag) });
    },
    describe(description) {
      return makeField(this.type, this.parser, { ...this.meta, description: String(description) });
    },
    example(exampleVal) {
      return makeField(this.type, this.parser, { ...this.meta, example: String(exampleVal) });
    }
  };
}

const fieldBuilders = {
  string(opts = {}) {
    return makeField('string', (raw) => {
      const val = opts.trim ? raw.trim() : raw;
      if (opts.minLength !== undefined && val.length < opts.minLength) {
        throw new Error(`must be at least ${opts.minLength} characters`);
      }
      if (opts.maxLength !== undefined && val.length > opts.maxLength) {
        throw new Error(`must be at most ${opts.maxLength} characters`);
      }
      if (opts.regex && !opts.regex.test(val)) {
        throw new Error(`does not match pattern ${opts.regex}`);
      }
      return val;
    });
  },
  number(opts = {}) {
    return makeField('number', (raw) => {
      const num = Number(raw);
      if (!Number.isFinite(num)) throw new Error(`must be a valid number (got "${raw}")`);
      if (opts.min !== undefined && num < opts.min) throw new Error(`must be >= ${opts.min}`);
      if (opts.max !== undefined && num > opts.max) throw new Error(`must be <= ${opts.max}`);
      return num;
    });
  },
  int(opts = {}) {
    return makeField('int', (raw) => {
      if (!/^[+-]?\d+$/.test(raw.trim())) throw new Error(`must be an integer (got "${raw}")`);
      const num = Number.parseInt(raw, 10);
      if (opts.min !== undefined && num < opts.min) throw new Error(`must be >= ${opts.min}`);
      if (opts.max !== undefined && num > opts.max) throw new Error(`must be <= ${opts.max}`);
      return num;
    });
  },
  port() {
    return fieldBuilders.int({ min: 1, max: 65535 });
  },
  bool() {
    return makeField('boolean', (raw) => {
      const norm = raw.trim().toLowerCase();
      if (['true', '1', 'yes', 'y', 'on'].includes(norm)) return true;
      if (['false', '0', 'no', 'n', 'off'].includes(norm)) return false;
      throw new Error(`must be a boolean (true/false/1/0/yes/no), got "${raw}"`);
    });
  },
  url(opts = {}) {
    return makeField('url', (raw) => {
      let parsed;
      try {
        parsed = new URL(raw.trim());
      } catch {
        throw new Error(`must be a valid URL`);
      }
      if (opts.protocols && !opts.protocols.includes(parsed.protocol)) {
        throw new Error(`URL protocol must be one of: ${opts.protocols.join(', ')}`);
      }
      return parsed.toString();
    });
  },
  json() {
    return makeField('json', (raw) => {
      try {
        return JSON.parse(raw);
      } catch (err) {
        throw new Error(`must be valid JSON (${err.message})`);
      }
    });
  },
  enum(values) {
    const allowed = Array.isArray(values) ? values : [];
    return makeField(`enum(${allowed.join('|')})`, (raw) => {
      if (!allowed.includes(raw)) {
        throw new Error(`must be one of [${allowed.join(', ')}], got "${raw}"`);
      }
      return raw;
    });
  },
  list(separator = ',') {
    return makeField('list', (raw) =>
      raw
        .split(separator)
        .map((s) => s.trim())
        .filter(Boolean)
    );
  },
  snowflake() {
    return makeField('snowflake', (raw) => {
      const trimmed = raw.trim();
      if (!isValidSnowflake(trimmed)) {
        throw new Error('must be a valid Discord Snowflake ID (17-20 digits)');
      }
      return trimmed;
    });
  },
  discordToken() {
    return makeField('discordToken', (raw) => {
      const trimmed = raw.trim().replace(/^Bot\s+/i, '');
      const parts = trimmed.split('.');
      if (parts.length !== 3 || parts[0].length < 18 || parts[1].length < 6 || parts[2].length < 20) {
        throw new Error('does not match Discord Bot Token format');
      }
      return trimmed;
    }, { secret: true });
  }
};

/**
 * Validates `source` (default `process.env`) against a typed schema.
 */
function validateEnv(schema, source = process.env) {
  const result = {};
  const errors = [];

  for (const [key, spec] of Object.entries(schema || {})) {
    if (!spec || !spec._isEnvField) {
      throw new TypeError(`Invalid schema field for "${key}". Use env.string(), env.number(), etc.`);
    }

    const raw = source ? source[key] : undefined;
    const isEmpty = raw === undefined || raw === null || String(raw).trim() === '';

    if (isEmpty) {
      if (spec.meta.hasDefault) {
        result[key] = typeof spec.meta.defaultValue === 'function'
          ? spec.meta.defaultValue()
          : spec.meta.defaultValue;
      } else if (!spec.meta.required) {
        result[key] = undefined;
      } else {
        errors.push({
          key,
          message: `is required (${spec.type})${spec.meta.description ? ` — ${spec.meta.description}` : ''}`
        });
      }
      continue;
    }

    try {
      result[key] = spec.parser(String(raw));
    } catch (err) {
      errors.push({
        key,
        message: spec.meta.secret ? err.message.replace(String(raw), maskSecret(String(raw))) : err.message
      });
    }
  }

  if (errors.length > 0) {
    throw new EnvValidationError(errors);
  }

  return Object.freeze(result);
}

/**
 * Generates a ready-to-commit `.env.example` document directly from a schema.
 */
function generateEnvExample(schema) {
  const lines = ['# Auto-generated environment template'];
  for (const [key, spec] of Object.entries(schema || {})) {
    if (!spec || !spec._isEnvField) continue;
    const parts = [];
    if (spec.meta.description) parts.push(spec.meta.description);
    parts.push(`type: ${spec.type}`);
    parts.push(spec.meta.required ? 'required' : 'optional');
    lines.push(`# ${parts.join(' | ')}`);

    let placeholder = '';
    if (spec.meta.example !== undefined) {
      placeholder = spec.meta.example;
    } else if (spec.meta.hasDefault && !spec.meta.secret) {
      placeholder = String(spec.meta.defaultValue);
    } else if (spec.meta.secret) {
      placeholder = `your_${key.toLowerCase()}_here`;
    }
    lines.push(`${key}=${placeholder}`);
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

module.exports = {
  EnvValidationError,
  parseEnv,
  loadEnvFile,
  validateEnv,
  generateEnvExample,
  ...fieldBuilders
};
