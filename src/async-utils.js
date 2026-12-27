'use strict';

/**
 * Production Async Resilience & Concurrency Patterns:
 * retry (exponential backoff + jitter + AbortSignal), withTimeout, CircuitBreaker,
 * sleep, debounce, throttle, batch, mapConcurrent, AsyncQueue, createDeferred, safeTry.
 */

class TimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TimeoutError';
    this.code = 'ETIMEDOUT';
  }
}

class CircuitOpenError extends Error {
  constructor(message, nextAttemptAt) {
    super(message);
    this.name = 'CircuitOpenError';
    this.code = 'ECIRCUITOPEN';
    this.nextAttemptAt = nextAttemptAt;
  }
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      reject(signal.reason || new Error('Aborted'));
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || new Error('Aborted'));
    };

    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

async function withTimeout(promiseOrFn, timeoutMs, message) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(message || `Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
  });

  try {
    const target = typeof promiseOrFn === 'function' ? Promise.resolve().then(promiseOrFn) : Promise.resolve(promiseOrFn);
    return await Promise.race([target, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retries an async function with exponential backoff, optional full jitter, and AbortSignal support.
 */
async function retry(fn, options = {}) {
  const retries = options.retries ?? 3;
  const minDelayMs = options.minDelayMs ?? 200;
  const maxDelayMs = options.maxDelayMs ?? 15000;
  const factor = options.factor ?? 2;
  const jitter = options.jitter !== false;
  const shouldRetry = typeof options.shouldRetry === 'function' ? options.shouldRetry : () => true;
  const onRetry = typeof options.onRetry === 'function' ? options.onRetry : null;
  const signal = options.signal;

  let attempt = 0;
  while (true) {
    if (signal && signal.aborted) {
      throw signal.reason || new Error('Aborted');
    }
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !shouldRetry(err, attempt)) {
        throw err;
      }
      const rawDelay = Math.min(maxDelayMs, minDelayMs * (factor ** attempt));
      const delayMs = jitter ? Math.round(rawDelay * (0.5 + Math.random() * 0.5)) : Math.round(rawDelay);
      attempt += 1;
      if (onRetry) {
        await onRetry(err, attempt, delayMs);
      }
      await sleep(delayMs, signal);
    }
  }
}

/**
 * Circuit Breaker protecting flaky downstream APIs (Closed -> Open -> Half-Open).
 */
class CircuitBreaker {
  constructor(options = {}) {
    this._failureThreshold = options.failureThreshold ?? 5;
    this._resetTimeoutMs = options.resetTimeoutMs ?? 30000;
    this._halfOpenSuccesses = options.halfOpenSuccesses ?? 2;
    this._onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : null;

    this._state = 'CLOSED';
    this._failures = 0;
    this._successes = 0;
    this._openedAt = null;
    this._totalCalls = 0;
    this._totalFailures = 0;
  }

  get state() {
    if (this._state === 'OPEN' && Date.now() - this._openedAt >= this._resetTimeoutMs) {
      this._transition('HALF_OPEN');
    }
    return this._state;
  }

  _transition(next) {
    const prev = this._state;
    if (prev === next) return;
    this._state = next;
    if (next === 'OPEN') {
      this._openedAt = Date.now();
      this._successes = 0;
    } else if (next === 'CLOSED') {
      this._failures = 0;
      this._successes = 0;
      this._openedAt = null;
    } else if (next === 'HALF_OPEN') {
      this._successes = 0;
    }
    if (this._onStateChange) {
      this._onStateChange({ from: prev, to: next });
    }
  }

  async execute(fn) {
    const current = this.state;
    if (current === 'OPEN') {
      throw new CircuitOpenError(
        `Circuit breaker is OPEN; retry after ${new Date(this._openedAt + this._resetTimeoutMs).toISOString()}`,
        this._openedAt + this._resetTimeoutMs
      );
    }

    this._totalCalls += 1;
    try {
      const result = await fn();
      if (this._state === 'HALF_OPEN') {
        this._successes += 1;
        if (this._successes >= this._halfOpenSuccesses) {
          this._transition('CLOSED');
        }
      } else {
        this._failures = 0;
      }
      return result;
    } catch (err) {
      this._totalFailures += 1;
      this._failures += 1;
      if (this._state === 'HALF_OPEN' || this._failures >= this._failureThreshold) {
        this._transition('OPEN');
      }
      throw err;
    }
  }

  reset() {
    this._transition('CLOSED');
  }

  stats() {
    return {
      state: this.state,
      failures: this._failures,
      totalCalls: this._totalCalls,
      totalFailures: this._totalFailures
    };
  }
}

function debounce(fn, waitMs, options = {}) {
  const leading = options.leading === true;
  let timer = null;
  let lastArgs = null;
  let lastThis = null;

  function debounced(...args) {
    lastArgs = args;
    lastThis = this;
    const callNow = leading && !timer;

    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (!leading && lastArgs) {
        const a = lastArgs;
        const t = lastThis;
        lastArgs = null;
        lastThis = null;
        fn.apply(t, a);
      }
    }, waitMs);

    if (callNow) {
      const a = lastArgs;
      const t = lastThis;
      lastArgs = null;
      lastThis = null;
      return fn.apply(t, a);
    }
    return undefined;
  }

  debounced.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    lastArgs = null;
    lastThis = null;
  };

  debounced.flush = () => {
    if (timer && lastArgs) {
      clearTimeout(timer);
      timer = null;
      const a = lastArgs;
      const t = lastThis;
      lastArgs = null;
      lastThis = null;
      return fn.apply(t, a);
    }
    return undefined;
  };

  return debounced;
}

function throttle(fn, intervalMs) {
  let lastRun = 0;
  let timer = null;
  let pendingArgs = null;
  let pendingThis = null;

  function throttled(...args) {
    const now = Date.now();
    const remaining = intervalMs - (now - lastRun);
    if (remaining <= 0) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      lastRun = now;
      return fn.apply(this, args);
    }
    pendingArgs = args;
    pendingThis = this;
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        lastRun = Date.now();
        if (pendingArgs) {
          const a = pendingArgs;
          const t = pendingThis;
          pendingArgs = null;
          pendingThis = null;
          fn.apply(t, a);
        }
      }, remaining);
    }
    return undefined;
  }

  throttled.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingArgs = null;
    pendingThis = null;
  };

  return throttled;
}

async function mapConcurrent(items, concurrency, mapper) {
  const list = Array.from(items);
  const results = new Array(list.length);
  const limit = Math.max(1, Math.min(concurrency || 4, list.length || 1));
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < list.length) {
      const idx = nextIndex;
      nextIndex += 1;
      results[idx] = await mapper(list[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

async function batch(items, batchSize, handler, options = {}) {
  const list = Array.from(items);
  const size = Math.max(1, batchSize || 10);
  const delayMs = options.delayBetweenBatchesMs || 0;
  const results = [];

  for (let i = 0; i < list.length; i += size) {
    const chunk = list.slice(i, i + size);
    const out = await handler(chunk, Math.floor(i / size));
    results.push(out);
    if (delayMs > 0 && i + size < list.length) {
      await sleep(delayMs);
    }
  }
  return results;
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Priority Async Job Queue with concurrency limit, pause/resume, and drain().
 */
class AsyncQueue {
  constructor(options = {}) {
    this._concurrency = Math.max(1, options.concurrency || 2);
    this._paused = Boolean(options.paused);
    this._running = 0;
    this._queue = [];
    this._drainWaiters = [];
  }

  add(taskFn, options = {}) {
    const priority = options.priority ?? 0;
    return new Promise((resolve, reject) => {
      const item = { taskFn, priority, resolve, reject };
      // Higher priority runs first; maintain FIFO within same priority
      const idx = this._queue.findIndex((entry) => entry.priority < priority);
      if (idx === -1) this._queue.push(item);
      else this._queue.splice(idx, 0, item);
      this._pump();
    });
  }

  _pump() {
    while (!this._paused && this._running < this._concurrency && this._queue.length > 0) {
      const item = this._queue.shift();
      this._running += 1;
      Promise.resolve()
        .then(() => item.taskFn())
        .then(item.resolve, item.reject)
        .finally(() => {
          this._running -= 1;
          this._pump();
          if (this._running === 0 && this._queue.length === 0) {
            const waiters = this._drainWaiters.splice(0);
            for (const w of waiters) w();
          }
        });
    }
  }

  pause() {
    this._paused = true;
  }

  resume() {
    this._paused = false;
    this._pump();
  }

  onIdle() {
    if (this._running === 0 && this._queue.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this._drainWaiters.push(resolve));
  }

  get size() {
    return this._queue.length;
  }

  get activeCount() {
    return this._running;
  }
}

function safeTry(fn) {
  try {
    return [null, fn()];
  } catch (err) {
    return [err, null];
  }
}

async function safeTryAsync(fnOrPromise) {
  try {
    const value = typeof fnOrPromise === 'function' ? await fnOrPromise() : await fnOrPromise;
    return [null, value];
  } catch (err) {
    return [err, null];
  }
}

module.exports = {
  TimeoutError,
  CircuitOpenError,
  sleep,
  withTimeout,
  retry,
  CircuitBreaker,
  debounce,
  throttle,
  mapConcurrent,
  batch,
  createDeferred,
  AsyncQueue,
  createAsyncQueue: (opts) => new AsyncQueue(opts),
  safeTry,
  safeTryAsync
};
