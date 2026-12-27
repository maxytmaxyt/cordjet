'use strict';

/**
 * Async Event Bus with Wildcard Subscriptions (*, **), Middleware Pipeline,
 * waitFor() Promises, Error Isolation, and Event Replay History.
 */

function compilePattern(pattern) {
  if (pattern === '*' || pattern === '**') {
    return () => true;
  }
  const escaped = String(pattern)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\*\\\*/g, '.*')
    .replace(/\\\*/g, '[^.:/]+');
  const regex = new RegExp(`^${escaped}$`);
  return (eventName) => regex.test(eventName);
}

class EventBus {
  constructor(options = {}) {
    this._listeners = [];
    this._middlewares = [];
    this._history = [];
    this._historyLimit = typeof options.historyLimit === 'number' ? options.historyLimit : 100;
    this._onError = typeof options.onError === 'function' ? options.onError : null;
  }

  use(middleware) {
    if (typeof middleware !== 'function') {
      throw new TypeError('Middleware must be a function.');
    }
    this._middlewares.push(middleware);
    return () => {
      const idx = this._middlewares.indexOf(middleware);
      if (idx !== -1) this._middlewares.splice(idx, 1);
    };
  }

  on(pattern, handler, options = {}) {
    if (typeof handler !== 'function') {
      throw new TypeError('Event handler must be a function.');
    }
    const entry = {
      pattern: String(pattern),
      match: compilePattern(pattern),
      handler,
      once: Boolean(options.once),
      priority: options.priority ?? 0
    };
    this._listeners.push(entry);
    this._listeners.sort((a, b) => b.priority - a.priority);

    return () => this.off(pattern, handler);
  }

  once(pattern, handler, options = {}) {
    return this.on(pattern, handler, { ...options, once: true });
  }

  off(pattern, handler) {
    this._listeners = this._listeners.filter((entry) => {
      if (pattern && entry.pattern !== String(pattern)) return true;
      if (handler && entry.handler !== handler) return true;
      return false;
    });
  }

  /**
   * Emits an event asynchronously, running middlewares first and awaiting all matching listeners.
   */
  async emit(eventName, payload, options = {}) {
    const event = String(eventName);
    const sequential = options.sequential === true;
    const context = {
      event,
      payload,
      timestamp: new Date().toISOString(),
      cancelled: false,
      cancel() { this.cancelled = true; }
    };

    // Run middleware chain
    let mwIndex = 0;
    const runMiddleware = async () => {
      if (context.cancelled || mwIndex >= this._middlewares.length) return;
      const mw = this._middlewares[mwIndex];
      mwIndex += 1;
      await mw(context, runMiddleware);
    };
    await runMiddleware();

    if (context.cancelled) {
      return { event, handled: 0, errors: [], cancelled: true };
    }

    if (this._historyLimit > 0) {
      this._history.push({ event, payload: context.payload, timestamp: context.timestamp });
      if (this._history.length > this._historyLimit) {
        this._history.splice(0, this._history.length - this._historyLimit);
      }
    }

    const matched = this._listeners.filter((entry) => entry.match(event));
    const toRemove = new Set();
    const errors = [];

    const invoke = async (entry) => {
      if (entry.once) toRemove.add(entry);
      try {
        await entry.handler(context.payload, context);
      } catch (err) {
        errors.push(err);
        if (this._onError) {
          this._onError(err, event, context.payload);
        }
      }
    };

    if (sequential) {
      for (const entry of matched) {
        await invoke(entry);
      }
    } else {
      await Promise.all(matched.map(invoke));
    }

    if (toRemove.size > 0) {
      this._listeners = this._listeners.filter((e) => !toRemove.has(e));
    }

    return { event, handled: matched.length, errors, cancelled: false };
  }

  /**
   * Returns a Promise resolving with the next matching event payload (with optional filter & timeout).
   */
  waitFor(pattern, options = {}) {
    const timeoutMs = options.timeoutMs ?? 0;
    const filter = typeof options.filter === 'function' ? options.filter : null;

    return new Promise((resolve, reject) => {
      let timer = null;
      const unsubscribe = this.on(pattern, (payload, ctx) => {
        if (filter && !filter(payload, ctx)) return;
        if (timer) clearTimeout(timer);
        unsubscribe();
        resolve(payload);
      });

      if (timeoutMs > 0) {
        timer = setTimeout(() => {
          unsubscribe();
          reject(new Error(`Timed out waiting for event "${pattern}" after ${timeoutMs}ms`));
        }, timeoutMs);
        if (typeof timer.unref === 'function') timer.unref();
      }
    });
  }

  getHistory(limit) {
    if (typeof limit === 'number' && limit > 0) {
      return this._history.slice(-limit);
    }
    return this._history.slice();
  }

  clearHistory() {
    this._history.length = 0;
  }

  listenerCount(pattern) {
    if (!pattern) return this._listeners.length;
    return this._listeners.filter((e) => e.pattern === String(pattern)).length;
  }

  clear() {
    this._listeners.length = 0;
    this._middlewares.length = 0;
    this._history.length = 0;
  }
}

module.exports = {
  EventBus,
  createEventBus: (opts) => new EventBus(opts)
};
