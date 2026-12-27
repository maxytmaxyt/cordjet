'use strict';

const { parseDuration, formatDuration } = require('./time.js');

/**
 * Command Cooldown Manager, Sliding-Window & Token-Bucket Rate Limiter, and Concurrency Semaphore.
 */

class CooldownManager {
  constructor(options = {}) {
    this._defaultDurationMs = parseDuration(options.defaultDurationMs ?? 3000);
    this._bypassIds = new Set(options.bypassIds || []);
    this._entries = new Map();
  }

  _makeKey(scope, id) {
    return id === undefined ? String(scope) : `${scope}:${id}`;
  }

  addBypass(id) {
    this._bypassIds.add(String(id));
    return this;
  }

  removeBypass(id) {
    this._bypassIds.delete(String(id));
    return this;
  }

  /**
   * Checks & optionally consumes a cooldown.
   * Returns `{ allowed, remainingMs, expiresAt, retryAfterFormatted }`.
   */
  check(scope, id, options = {}) {
    const now = Date.now();
    const userId = id === undefined ? String(scope) : String(id);
    if (this._bypassIds.has(userId)) {
      return { allowed: true, remainingMs: 0, expiresAt: null, bypassed: true, retryAfterFormatted: '0s' };
    }

    const key = this._makeKey(scope, id);
    const expiresAt = this._entries.get(key);

    if (expiresAt && expiresAt > now) {
      const remainingMs = expiresAt - now;
      return {
        allowed: false,
        remainingMs,
        expiresAt,
        bypassed: false,
        retryAfterFormatted: formatDuration(remainingMs, { locale: options.locale || 'en', maxUnits: 2 })
      };
    }

    if (options.consume !== false) {
      const durationMs = options.durationMs !== undefined
        ? parseDuration(options.durationMs)
        : this._defaultDurationMs;
      this._entries.set(key, now + durationMs);
    }

    return { allowed: true, remainingMs: 0, expiresAt: null, bypassed: false, retryAfterFormatted: '0s' };
  }

  consume(scope, id, durationMs) {
    return this.check(scope, id, { durationMs, consume: true });
  }

  remaining(scope, id) {
    const key = this._makeKey(scope, id);
    const expiresAt = this._entries.get(key);
    if (!expiresAt) return 0;
    const rem = expiresAt - Date.now();
    if (rem <= 0) {
      this._entries.delete(key);
      return 0;
    }
    return rem;
  }

  reset(scope, id) {
    if (scope === undefined) {
      this._entries.clear();
      return;
    }
    this._entries.delete(this._makeKey(scope, id));
  }

  prune() {
    const now = Date.now();
    let removed = 0;
    for (const [k, exp] of this._entries.entries()) {
      if (exp <= now) {
        this._entries.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  get size() {
    this.prune();
    return this._entries.size;
  }
}

/**
 * Sliding-window Rate Limiter supporting weighted costs and per-key tracking.
 */
class RateLimiter {
  constructor(options = {}) {
    this._limit = options.limit ?? 10;
    this._windowMs = parseDuration(options.windowMs ?? 60000);
    this._buckets = new Map();
  }

  _pruneKey(key, now) {
    const timestamps = this._buckets.get(key);
    if (!timestamps) return [];
    const cutoff = now - this._windowMs;
    const active = timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      this._buckets.delete(key);
    } else {
      this._buckets.set(key, active);
    }
    return active;
  }

  consume(key = 'global', cost = 1) {
    const now = Date.now();
    const active = this._pruneKey(key, now);

    if (active.length + cost > this._limit) {
      const oldest = active[0] || now;
      const retryAfterMs = Math.max(1, oldest + this._windowMs - now);
      return {
        allowed: false,
        remaining: Math.max(0, this._limit - active.length),
        limit: this._limit,
        retryAfterMs,
        resetAt: oldest + this._windowMs
      };
    }

    for (let i = 0; i < cost; i += 1) {
      active.push(now);
    }
    this._buckets.set(key, active);

    return {
      allowed: true,
      remaining: Math.max(0, this._limit - active.length),
      limit: this._limit,
      retryAfterMs: 0,
      resetAt: active[0] + this._windowMs
    };
  }

  check(key = 'global') {
    const now = Date.now();
    const active = this._pruneKey(key, now);
    const remaining = Math.max(0, this._limit - active.length);
    const resetAt = active.length > 0 ? active[0] + this._windowMs : now;
    return {
      allowed: remaining > 0,
      remaining,
      limit: this._limit,
      retryAfterMs: remaining > 0 ? 0 : Math.max(1, resetAt - now),
      resetAt
    };
  }

  reset(key) {
    if (key === undefined) {
      this._buckets.clear();
    } else {
      this._buckets.delete(key);
    }
  }
}

/**
 * Limits the number of concurrently running async operations (Semaphore / p-limit style).
 */
class ConcurrencyLimiter {
  constructor(maxConcurrent = 5) {
    if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) {
      throw new RangeError('maxConcurrent must be an integer >= 1.');
    }
    this._max = maxConcurrent;
    this._active = 0;
    this._queue = [];
  }

  async run(fn) {
    if (this._active >= this._max) {
      await new Promise((resolve) => this._queue.push(resolve));
    }
    this._active += 1;
    try {
      return await fn();
    } finally {
      this._active -= 1;
      const next = this._queue.shift();
      if (next) next();
    }
  }

  get activeCount() {
    return this._active;
  }

  get pendingCount() {
    return this._queue.length;
  }
}

module.exports = {
  CooldownManager,
  RateLimiter,
  ConcurrencyLimiter,
  createCooldownManager: (opts) => new CooldownManager(opts),
  createRateLimiter: (opts) => new RateLimiter(opts),
  createSemaphore: (max) => new ConcurrencyLimiter(max)
};
