'use strict';

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { encrypt, decrypt } = require('./crypto-utils.js');

/**
 * Crash-Safe Atomic JSON Persistent Key-Value Store:
 * - Atomic write (tmp file + rename) prevents corruption on crash
 * - Automatic .bak backup & fallback recovery
 * - Dot-path access (e.g. "guilds.123.prefix")
 * - Optional AES-256-GCM encryption at rest
 * - Change events & scoped namespaces
 */

function isDangerousKey(segment) {
  return segment === '__proto__' || segment === 'constructor' || segment === 'prototype';
}

function parsePath(keyPath) {
  const parts = Array.isArray(keyPath) ? keyPath.map(String) : String(keyPath).split('.').filter(Boolean);
  for (const part of parts) {
    if (isDangerousKey(part)) {
      throw new Error(`Forbidden key segment: "${part}"`);
    }
  }
  return parts;
}

function getByPath(obj, parts) {
  let cursor = obj;
  for (const part of parts) {
    if (cursor === null || typeof cursor !== 'object' || !Object.prototype.hasOwnProperty.call(cursor, part)) {
      return undefined;
    }
    cursor = cursor[part];
  }
  return cursor;
}

function setByPath(obj, parts, value) {
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (cursor[part] === null || typeof cursor[part] !== 'object' || Array.isArray(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part];
  }
  cursor[parts[parts.length - 1]] = value;
}

function deleteByPath(obj, parts) {
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (cursor === null || typeof cursor !== 'object' || !Object.prototype.hasOwnProperty.call(cursor, part)) {
      return false;
    }
    cursor = cursor[part];
  }
  const leaf = parts[parts.length - 1];
  if (cursor && typeof cursor === 'object' && Object.prototype.hasOwnProperty.call(cursor, leaf)) {
    delete cursor[leaf];
    return true;
  }
  return false;
}

class JsonStore extends EventEmitter {
  constructor(filePath, options = {}) {
    super();
    if (!filePath || typeof filePath !== 'string') {
      throw new TypeError('JsonStore requires a valid file path.');
    }
    this.filePath = path.resolve(filePath);
    this.backupPath = `${this.filePath}.bak`;
    this._pretty = options.pretty !== false;
    this._backup = options.backup !== false;
    this._autoSave = options.autoSave !== false;
    this._encryptKey = options.encryptKey || null;
    this._defaults = options.defaults ? structuredClone(options.defaults) : {};
    this._data = {};

    this.reload();
  }

  _deserialize(rawText) {
    const text = this._encryptKey ? decrypt(rawText.trim(), this._encryptKey) : rawText;
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Store root must be a JSON object.');
    }
    return parsed;
  }

  _serialize(data) {
    const json = this._pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    return this._encryptKey ? encrypt(json, this._encryptKey) : `${json}\n`;
  }

  reload() {
    const tryLoad = (targetPath) => {
      if (!fs.existsSync(targetPath)) return null;
      const content = fs.readFileSync(targetPath, 'utf8');
      return this._deserialize(content);
    };

    try {
      const loaded = tryLoad(this.filePath);
      if (loaded !== null) {
        this._data = { ...structuredClone(this._defaults), ...loaded };
        return this;
      }
    } catch (primaryErr) {
      if (this._backup) {
        try {
          const recovered = tryLoad(this.backupPath);
          if (recovered !== null) {
            this._data = { ...structuredClone(this._defaults), ...recovered };
            this.emit('recovered', { primaryError: primaryErr, backupPath: this.backupPath });
            return this;
          }
        } catch {
          // Fall through to throw primary error
        }
      }
      throw new Error(`Failed to load JsonStore "${this.filePath}": ${primaryErr.message}`);
    }

    this._data = structuredClone(this._defaults);
    return this;
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });

    const payload = this._serialize(this._data);
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;

    const fd = fs.openSync(tmpPath, 'w', 0o600);
    try {
      fs.writeSync(fd, payload, 0, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    if (this._backup && fs.existsSync(this.filePath)) {
      try {
        fs.copyFileSync(this.filePath, this.backupPath);
      } catch {
        // Backup best-effort
      }
    }

    fs.renameSync(tmpPath, this.filePath);
    this.emit('save', { filePath: this.filePath });
    return this;
  }

  get(keyPath, defaultValue) {
    const parts = parsePath(keyPath);
    if (parts.length === 0) return structuredClone(this._data);
    const val = getByPath(this._data, parts);
    return val === undefined ? defaultValue : structuredClone(val);
  }

  has(keyPath) {
    const parts = parsePath(keyPath);
    if (parts.length === 0) return true;
    return getByPath(this._data, parts) !== undefined;
  }

  set(keyPath, value) {
    const parts = parsePath(keyPath);
    if (parts.length === 0) {
      throw new Error('Cannot set root with empty path.');
    }
    const previous = this.get(parts);
    setByPath(this._data, parts, structuredClone(value));
    if (this._autoSave) this.save();
    this.emit('change', { path: parts.join('.'), previous, value: structuredClone(value) });
    return this;
  }

  update(keyPath, updater, defaultValue) {
    const current = this.get(keyPath, defaultValue);
    const next = updater(current);
    return this.set(keyPath, next);
  }

  increment(keyPath, delta = 1) {
    const current = Number(this.get(keyPath, 0)) || 0;
    const next = current + delta;
    this.set(keyPath, next);
    return next;
  }

  push(keyPath, ...items) {
    const current = this.get(keyPath, []);
    if (!Array.isArray(current)) {
      throw new TypeError(`Value at "${keyPath}" is not an array.`);
    }
    current.push(...items);
    this.set(keyPath, current);
    return current.length;
  }

  delete(keyPath) {
    const parts = parsePath(keyPath);
    if (parts.length === 0) return false;
    const previous = this.get(parts);
    const removed = deleteByPath(this._data, parts);
    if (removed) {
      if (this._autoSave) this.save();
      this.emit('change', { path: parts.join('.'), previous, value: undefined, deleted: true });
    }
    return removed;
  }

  clear() {
    this._data = structuredClone(this._defaults);
    if (this._autoSave) this.save();
    this.emit('clear');
    return this;
  }

  all() {
    return structuredClone(this._data);
  }

  namespace(prefix) {
    const p = String(prefix).replace(/^\.+|\.+$/g, '');
    const qualify = (k) => (k ? `${p}.${k}` : p);
    return {
      get: (k, def) => this.get(qualify(k), def),
      has: (k) => this.has(qualify(k)),
      set: (k, v) => this.set(qualify(k), v),
      update: (k, fn, def) => this.update(qualify(k), fn, def),
      increment: (k, d) => this.increment(qualify(k), d),
      push: (k, ...items) => this.push(qualify(k), ...items),
      delete: (k) => this.delete(qualify(k))
    };
  }
}

function createStore(filePath, options) {
  return new JsonStore(filePath, options);
}

module.exports = {
  JsonStore,
  createStore
};
