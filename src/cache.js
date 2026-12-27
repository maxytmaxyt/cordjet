'use strict';

const { parseDuration } = require('./time.js');

/**
 * High-performance O(1) LRU + TTL In-Memory Cache with stampede protection,
 * tag/prefix invalidation, hit/miss statistics, and function memoization.
 */

class Cache {
  constructor(options = {}) {
    this._maxSize = typeof options.maxSize === 'number' && options.maxSize > 0 ? options.maxSize : 1000;
    this._defaultTtlMs = options.defaultTtlMs !== undefined ? parseDuration(options.defaultTtlMs) : 0;
    this._onEvict = typeof options.onEvict === 'function' ? options.onEvict : null;
    this._store = new Map();
    this._inFlight = new Map();
    this._stats = { hits: 0, misses: 0, sets: 0, evictions: 0, expirations: 0 };
    this._cleanupTimer = null;

    if (options.cleanupIntervalMs && options.cleanupIntervalMs > 0) {
      this._cleanupTimer = setInterval(() => this.prune(), parseDuration(options.cleanupIntervalMs));
      if (typeof this._cleanupTimer.unref === 'function') this._cleanupTimer.unref();
    }
  }

  _isExpired(entry, now = Date.now()) {
    return entry.expiresAt !== null && now >= entry.expiresAt;
  }

  _evictEntry(key, entry, reason) {
    this._store.delete(key);
    if (reason === 'expired') this._stats.expirations += 1;
    else this._stats.evictions += 1;
    if (this._onEvict) {
      try {
        this._onEvict(key, entry.value, reason);
      } catch {
        // Isolate eviction listener errors
      }
    }
  }

  set(key, value, options = {}) {
    const opts = typeof options === 'number' || typeof options === 'string'
      ? { ttlMs: parseDuration(options) }
      : options;

    const ttlMs = opts.ttlMs !== undefined ? parseDuration(opts.ttlMs) : this._defaultTtlMs;
    const expiresAt = ttlMs > 0 ? Date.now() + ttlMs : null;
    const tags = Array.isArray(opts.tags) ? new Set(opts.tags) : null;

    if (this._store.has(key)) {
      this._store.delete(key);
    } else if (this._store.size >= this._maxSize) {
      // Evict least-recently-used (first entry in Map)
      const oldestKey = this._store.keys().next().value;
      const oldestEntry = this._store.get(oldestKey);
      this._evictEntry(oldestKey, oldestEntry, 'lru');
    }

    this._store.set(key, { value, expiresAt, tags, createdAt: Date.now() });
    this._stats.sets += 1;
    return this;
  }

  get(key) {
    const entry = this._store.get(key);
    if (!entry) {
      this._stats.misses += 1;
      return undefined;
    }

    if (this._isExpired(entry)) {
      this._evictEntry(key, entry, 'expired');
      this._stats.misses += 1;
      return undefined;
    }

    // Refresh LRU order
    this._store.delete(key);
    this._store.set(key, entry);
    this._stats.hits += 1;
    return entry.value;
  }

  peek(key) {
    const entry = this._store.get(key);
    if (!entry) return undefined;
    if (this._isExpired(entry)) {
      this._evictEntry(key, entry, 'expired');
      return undefined;
    }
    return entry.value;
  }

  has(key) {
    const entry = this._store.get(key);
    if (!entry) return false;
    if (this._isExpired(entry)) {
      this._evictEntry(key, entry, 'expired');
      return false;
    }
    return true;
  }

  ttl(key) {
    const entry = this._store.get(key);
    if (!entry) return -1;
    if (entry.expiresAt === null) return Infinity;
    const remaining = entry.expiresAt - Date.now();
    if (remaining <= 0) {
      this._evictEntry(key, entry, 'expired');
      return -1;
    }
    return remaining;
  }

  touch(key, ttlMs) {
    const entry = this._store.get(key);
    if (!entry || this._isExpired(entry)) return false;
    const ms = ttlMs !== undefined ? parseDuration(ttlMs) : this._defaultTtlMs;
    entry.expiresAt = ms > 0 ? Date.now() + ms : null;
    this._store.delete(key);
    this._store.set(key, entry);
    return true;
  }

  /**
   * Fetches from cache or computes via `loader()` with concurrent stampede protection.
   */
  async getOrSet(key, loader, options = {}) {
    if (this.has(key)) {
      return this.get(key);
    }

    if (this._inFlight.has(key)) {
      return this._inFlight.get(key);
    }

    const promise = Promise.resolve()
      .then(() => loader(key))
      .then((value) => {
        if (value !== undefined || options.cacheUndefined) {
          this.set(key, value, options);
        }
        return value;
      })
      .finally(() => {
        this._inFlight.delete(key);
      });

    this._inFlight.set(key, promise);
    return promise;
  }

  delete(key) {
    return this._store.delete(key);
  }

  deleteByPrefix(prefix) {
    let removed = 0;
    const strPrefix = String(prefix);
    for (const key of Array.from(this._store.keys())) {
      if (String(key).startsWith(strPrefix)) {
        this._store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  deleteByTag(tag) {
    let removed = 0;
    for (const [key, entry] of Array.from(this._store.entries())) {
      if (entry.tags && entry.tags.has(tag)) {
        this._store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  prune() {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of Array.from(this._store.entries())) {
      if (this._isExpired(entry, now)) {
        this._evictEntry(key, entry, 'expired');
        removed += 1;
      }
    }
    return removed;
  }

  clear() {
    this._store.clear();
    this._inFlight.clear();
  }

  destroy() {
    if (this._cleanupTimer) {
      clearInterval(this._cleanupTimer);
      this._cleanupTimer = null;
    }
    this.clear();
  }

  keys() {
    this.prune();
    return Array.from(this._store.keys());
  }

  get size() {
    this.prune();
    return this._store.size;
  }

  stats() {
    const total = this._stats.hits + this._stats.misses;
    return {
      ...this._stats,
      size: this._store.size,
      maxSize: this._maxSize,
      hitRate: total > 0 ? Number((this._stats.hits / total).toFixed(4)) : 0
    };
  }
}

function createCache(options) {
  return new Cache(options);
}

/**
 * Memoizes a sync or async function with LRU + TTL caching.
 */
function memoize(fn, options = {}) {
  const cache = new Cache(options);
  const keyFn = typeof options.key === 'function'
    ? options.key
    : (...args) => JSON.stringify(args);

  const wrapped = (...args) => {
    const k = keyFn(...args);
    if (cache.has(k)) {
      return cache.get(k);
    }
    const result = fn(...args);
    if (result && typeof result.then === 'function') {
      return cache.getOrSet(k, () => result, options);
    }
    cache.set(k, result, options);
    return result;
  };

  wrapped.cache = cache;
  wrapped.clear = () => cache.clear();
  return wrapped;
}

module.exports = {
  Cache,
  createCache,
  memoize
};
