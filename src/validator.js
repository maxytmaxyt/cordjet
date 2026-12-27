'use strict';

const { isValidSnowflake } = require('./discord-utils.js');

/**
 * Lightweight, zero-dependency, Zod-inspired Composable Schema Validator.
 */

class ValidationError extends Error {
  constructor(issues) {
    const formatted = issues.map((i) => `${i.path || '(root)'}: ${i.message}`).join('; ');
    super(`Validation failed: ${formatted}`);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class Schema {
  constructor(validateFn) {
    this._validate = validateFn;
    this._optional = false;
    this._nullable = false;
    this._hasDefault = false;
    this._defaultVal = undefined;
    this._refinements = [];
    this._transforms = [];
  }

  _clone() {
    const next = new Schema(this._validate);
    next._optional = this._optional;
    next._nullable = this._nullable;
    next._hasDefault = this._hasDefault;
    next._defaultVal = this._defaultVal;
    next._refinements = this._refinements.slice();
    next._transforms = this._transforms.slice();
    return next;
  }

  optional() {
    const next = this._clone();
    next._optional = true;
    return next;
  }

  nullable() {
    const next = this._clone();
    next._nullable = true;
    return next;
  }

  default(val) {
    const next = this._clone();
    next._hasDefault = true;
    next._defaultVal = val;
    return next;
  }

  refine(predicate, message = 'Custom validation failed') {
    const next = this._clone();
    next._refinements.push({ predicate, message });
    return next;
  }

  transform(fn) {
    const next = this._clone();
    next._transforms.push(fn);
    return next;
  }

  _run(input, pathStr) {
    if (input === undefined) {
      if (this._hasDefault) {
        const val = typeof this._defaultVal === 'function' ? this._defaultVal() : this._defaultVal;
        return { success: true, data: val, issues: [] };
      }
      if (this._optional) {
        return { success: true, data: undefined, issues: [] };
      }
      return { success: false, issues: [{ path: pathStr, message: 'Required value is missing' }] };
    }

    if (input === null) {
      if (this._nullable) {
        return { success: true, data: null, issues: [] };
      }
      return { success: false, issues: [{ path: pathStr, message: 'Value cannot be null' }] };
    }

    const base = this._validate(input, pathStr);
    if (!base.success) return base;

    let value = base.data;
    for (const { predicate, message } of this._refinements) {
      if (!predicate(value)) {
        return { success: false, issues: [{ path: pathStr, message }] };
      }
    }
    for (const fn of this._transforms) {
      value = fn(value);
    }

    return { success: true, data: value, issues: [] };
  }

  safeParse(input) {
    const res = this._run(input, '');
    if (res.success) {
      return { success: true, data: res.data };
    }
    return { success: false, error: new ValidationError(res.issues), issues: res.issues };
  }

  parse(input) {
    const res = this.safeParse(input);
    if (!res.success) {
      throw res.error;
    }
    return res.data;
  }
}

function attachStringMethods(schema, checks = []) {
  const rebuild = (nextChecks) => {
    const s = new Schema((input, pathStr) => {
      if (typeof input !== 'string') {
        return { success: false, issues: [{ path: pathStr, message: `Expected string, received ${typeof input}` }] };
      }
      let val = input;
      for (const chk of nextChecks) {
        if (chk.transform) {
          val = chk.transform(val);
        } else if (!chk.test(val)) {
          return { success: false, issues: [{ path: pathStr, message: chk.message }] };
        }
      }
      return { success: true, data: val, issues: [] };
    });
    s._optional = schema._optional;
    s._nullable = schema._nullable;
    s._hasDefault = schema._hasDefault;
    s._defaultVal = schema._defaultVal;
    s._refinements = schema._refinements.slice();
    s._transforms = schema._transforms.slice();
    return attachStringMethods(s, nextChecks);
  };

  schema.trim = () => rebuild([...checks, { transform: (s) => s.trim() }]);
  schema.lowercase = () => rebuild([...checks, { transform: (s) => s.toLowerCase() }]);
  schema.uppercase = () => rebuild([...checks, { transform: (s) => s.toUpperCase() }]);
  schema.min = (n, msg) => rebuild([...checks, { test: (s) => s.length >= n, message: msg || `Must be at least ${n} characters` }]);
  schema.max = (n, msg) => rebuild([...checks, { test: (s) => s.length <= n, message: msg || `Must be at most ${n} characters` }]);
  schema.length = (n, msg) => rebuild([...checks, { test: (s) => s.length === n, message: msg || `Must be exactly ${n} characters` }]);
  schema.nonempty = (msg) => schema.min(1, msg || 'Cannot be empty');
  schema.regex = (re, msg) => rebuild([...checks, { test: (s) => re.test(s), message: msg || `Must match ${re}` }]);
  schema.email = (msg) => rebuild([...checks, { test: (s) => EMAIL_REGEX.test(s), message: msg || 'Must be a valid email address' }]);
  schema.uuid = (msg) => rebuild([...checks, { test: (s) => UUID_REGEX.test(s), message: msg || 'Must be a valid UUID' }]);
  schema.snowflake = (msg) => rebuild([...checks, { test: (s) => isValidSnowflake(s), message: msg || 'Must be a valid Discord Snowflake ID' }]);
  schema.url = (msg) => rebuild([...checks, {
    test: (s) => { try { new URL(s); return true; } catch { return false; } },
    message: msg || 'Must be a valid URL'
  }]);

  return schema;
}

function attachNumberMethods(schema, checks = []) {
  const rebuild = (nextChecks) => {
    const s = new Schema((input, pathStr) => {
      if (typeof input !== 'number' || Number.isNaN(input)) {
        return { success: false, issues: [{ path: pathStr, message: `Expected number, received ${typeof input}` }] };
      }
      for (const chk of nextChecks) {
        if (!chk.test(input)) {
          return { success: false, issues: [{ path: pathStr, message: chk.message }] };
        }
      }
      return { success: true, data: input, issues: [] };
    });
    s._optional = schema._optional;
    s._nullable = schema._nullable;
    s._hasDefault = schema._hasDefault;
    s._defaultVal = schema._defaultVal;
    s._refinements = schema._refinements.slice();
    s._transforms = schema._transforms.slice();
    return attachNumberMethods(s, nextChecks);
  };

  schema.min = (n, msg) => rebuild([...checks, { test: (x) => x >= n, message: msg || `Must be >= ${n}` }]);
  schema.max = (n, msg) => rebuild([...checks, { test: (x) => x <= n, message: msg || `Must be <= ${n}` }]);
  schema.int = (msg) => rebuild([...checks, { test: (x) => Number.isInteger(x), message: msg || 'Must be an integer' }]);
  schema.finite = (msg) => rebuild([...checks, { test: (x) => Number.isFinite(x), message: msg || 'Must be finite' }]);
  schema.positive = (msg) => rebuild([...checks, { test: (x) => x > 0, message: msg || 'Must be positive' }]);
  schema.nonnegative = (msg) => rebuild([...checks, { test: (x) => x >= 0, message: msg || 'Must be >= 0' }]);
  return schema;
}

function attachArrayMethods(schema, itemSchema, checks = []) {
  const rebuild = (nextChecks) => {
    const s = new Schema((input, pathStr) => {
      if (!Array.isArray(input)) {
        return { success: false, issues: [{ path: pathStr, message: `Expected array, received ${typeof input}` }] };
      }
      for (const chk of nextChecks) {
        if (!chk.test(input)) {
          return { success: false, issues: [{ path: pathStr, message: chk.message }] };
        }
      }
      const issues = [];
      const out = [];
      for (let i = 0; i < input.length; i += 1) {
        const res = itemSchema._run(input[i], `${pathStr}[${i}]`);
        if (!res.success) issues.push(...res.issues);
        else out.push(res.data);
      }
      if (issues.length > 0) return { success: false, issues };
      return { success: true, data: out, issues: [] };
    });
    s._optional = schema._optional;
    s._nullable = schema._nullable;
    s._hasDefault = schema._hasDefault;
    s._defaultVal = schema._defaultVal;
    s._refinements = schema._refinements.slice();
    s._transforms = schema._transforms.slice();
    return attachArrayMethods(s, itemSchema, nextChecks);
  };

  schema.min = (n, msg) => rebuild([...checks, { test: (arr) => arr.length >= n, message: msg || `Must contain at least ${n} item(s)` }]);
  schema.max = (n, msg) => rebuild([...checks, { test: (arr) => arr.length <= n, message: msg || `Must contain at most ${n} item(s)` }]);
  schema.nonempty = (msg) => schema.min(1, msg || 'Array cannot be empty');
  return schema;
}

const v = {
  string() {
    const base = new Schema((input, pathStr) => (
      typeof input === 'string'
        ? { success: true, data: input, issues: [] }
        : { success: false, issues: [{ path: pathStr, message: `Expected string, received ${typeof input}` }] }
    ));
    return attachStringMethods(base, []);
  },

  number() {
    const base = new Schema((input, pathStr) => (
      typeof input === 'number' && !Number.isNaN(input)
        ? { success: true, data: input, issues: [] }
        : { success: false, issues: [{ path: pathStr, message: `Expected number, received ${typeof input}` }] }
    ));
    return attachNumberMethods(base, []);
  },

  boolean() {
    return new Schema((input, pathStr) => (
      typeof input === 'boolean'
        ? { success: true, data: input, issues: [] }
        : { success: false, issues: [{ path: pathStr, message: `Expected boolean, received ${typeof input}` }] }
    ));
  },

  date() {
    return new Schema((input, pathStr) => {
      const d = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(d.getTime())) {
        return { success: false, issues: [{ path: pathStr, message: 'Expected valid Date' }] };
      }
      return { success: true, data: d, issues: [] };
    });
  },

  literal(expected) {
    return new Schema((input, pathStr) => (
      input === expected
        ? { success: true, data: input, issues: [] }
        : { success: false, issues: [{ path: pathStr, message: `Expected literal ${JSON.stringify(expected)}` }] }
    ));
  },

  enum(values) {
    const allowed = Array.from(values);
    return new Schema((input, pathStr) => (
      allowed.includes(input)
        ? { success: true, data: input, issues: [] }
        : { success: false, issues: [{ path: pathStr, message: `Expected one of [${allowed.map((x) => JSON.stringify(x)).join(', ')}]` }] }
    ));
  },

  any() {
    return new Schema((input) => ({ success: true, data: input, issues: [] }));
  },

  array(itemSchema) {
    const base = new Schema((input, pathStr) => {
      if (!Array.isArray(input)) {
        return { success: false, issues: [{ path: pathStr, message: `Expected array, received ${typeof input}` }] };
      }
      const issues = [];
      const out = [];
      for (let i = 0; i < input.length; i += 1) {
        const res = itemSchema._run(input[i], `${pathStr}[${i}]`);
        if (!res.success) issues.push(...res.issues);
        else out.push(res.data);
      }
      if (issues.length > 0) return { success: false, issues };
      return { success: true, data: out, issues: [] };
    });
    return attachArrayMethods(base, itemSchema, []);
  },

  object(shape, options = {}) {
    const strict = options.strict === true;
    const passthrough = options.passthrough === true;
    const keys = Object.keys(shape);

    return new Schema((input, pathStr) => {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { success: false, issues: [{ path: pathStr, message: `Expected object, received ${Array.isArray(input) ? 'array' : typeof input}` }] };
      }

      const issues = [];
      const out = passthrough ? { ...input } : {};

      if (strict) {
        for (const k of Object.keys(input)) {
          if (!Object.prototype.hasOwnProperty.call(shape, k)) {
            const p = pathStr ? `${pathStr}.${k}` : k;
            issues.push({ path: p, message: `Unrecognized key "${k}"` });
          }
        }
      }

      for (const key of keys) {
        const fieldSchema = shape[key];
        const fieldPath = pathStr ? `${pathStr}.${key}` : key;
        const res = fieldSchema._run(input[key], fieldPath);
        if (!res.success) {
          issues.push(...res.issues);
        } else if (res.data !== undefined) {
          out[key] = res.data;
        }
      }

      if (issues.length > 0) return { success: false, issues };
      return { success: true, data: out, issues: [] };
    });
  },

  record(valueSchema) {
    return new Schema((input, pathStr) => {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { success: false, issues: [{ path: pathStr, message: 'Expected record object' }] };
      }
      const issues = [];
      const out = {};
      for (const [key, val] of Object.entries(input)) {
        const res = valueSchema._run(val, pathStr ? `${pathStr}.${key}` : key);
        if (!res.success) issues.push(...res.issues);
        else out[key] = res.data;
      }
      if (issues.length > 0) return { success: false, issues };
      return { success: true, data: out, issues: [] };
    });
  },

  union(schemas) {
    return new Schema((input, pathStr) => {
      for (const schema of schemas) {
        const res = schema._run(input, pathStr);
        if (res.success) return res;
      }
      return { success: false, issues: [{ path: pathStr, message: 'Value did not match any schema in union' }] };
    });
  }
};

module.exports = {
  v,
  Schema,
  ValidationError
};
