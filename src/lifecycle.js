'use strict';

const logger = require('./logger.js');

/**
 * Graceful Shutdown & Process Lifecycle Manager + Memory Watchdog.
 */

class LifecycleManager {
  constructor(options = {}) {
    this._hooks = [];
    this._timeoutMs = options.timeoutMs ?? 10000;
    this._signals = options.signals || ['SIGINT', 'SIGTERM'];
    this._logger = options.logger || logger;
    this._exitOnComplete = options.exitOnComplete !== false;
    this._shuttingDown = false;
    this._attachedSignals = new Map();
  }

  /**
   * Registers a cleanup hook. Higher priority runs earlier (default: 0).
   */
  onShutdown(name, handler, options = {}) {
    if (typeof handler !== 'function') {
      throw new TypeError(`Shutdown hook "${name}" must be a function.`);
    }
    const entry = {
      name: String(name),
      handler,
      priority: options.priority ?? 0
    };
    this._hooks.push(entry);
    this._hooks.sort((a, b) => b.priority - a.priority);
    return () => {
      const idx = this._hooks.indexOf(entry);
      if (idx !== -1) this._hooks.splice(idx, 1);
    };
  }

  installSignalHandlers() {
    for (const signal of this._signals) {
      if (this._attachedSignals.has(signal)) continue;
      const listener = () => {
        this.shutdown(signal, 0);
      };
      process.on(signal, listener);
      this._attachedSignals.set(signal, listener);
    }
    return this;
  }

  uninstallSignalHandlers() {
    for (const [signal, listener] of this._attachedSignals.entries()) {
      process.removeListener(signal, listener);
    }
    this._attachedSignals.clear();
    return this;
  }

  async shutdown(reason = 'manual', exitCode = 0) {
    if (this._shuttingDown) {
      return { alreadyShuttingDown: true, results: [] };
    }
    this._shuttingDown = true;
    this._logger.warn(`Graceful shutdown initiated (${reason})...`, 'LIFECYCLE');

    const results = [];
    let forceTimer = null;

    if (this._timeoutMs > 0) {
      forceTimer = setTimeout(() => {
        this._logger.error(`Graceful shutdown timed out after ${this._timeoutMs}ms.`, 'LIFECYCLE');
        if (this._exitOnComplete) {
          process.exit(1);
        }
      }, this._timeoutMs);
      if (typeof forceTimer.unref === 'function') forceTimer.unref();
    }

    for (const hook of this._hooks) {
      const start = Date.now();
      try {
        await hook.handler(reason);
        results.push({ name: hook.name, ok: true, durationMs: Date.now() - start });
      } catch (err) {
        results.push({ name: hook.name, ok: false, durationMs: Date.now() - start, error: err.message });
        this._logger.error(`Shutdown hook "${hook.name}" failed: ${err.message}`, 'LIFECYCLE');
      }
    }

    if (forceTimer) clearTimeout(forceTimer);
    this.uninstallSignalHandlers();

    const hadError = results.some((r) => !r.ok);
    const finalCode = hadError && exitCode === 0 ? 1 : exitCode;
    this._logger.success(`Shutdown complete (${results.length} hooks executed).`, 'LIFECYCLE');

    if (this._exitOnComplete) {
      process.exit(finalCode);
    }

    return { alreadyShuttingDown: false, reason, exitCode: finalCode, results };
  }

  isShuttingDown() {
    return this._shuttingDown;
  }
}

/**
 * Periodically checks process heap memory usage and triggers `onWarning` when exceeding `maxHeapMB`.
 */
function watchMemory(options = {}) {
  const maxHeapBytes = (options.maxHeapMB || 512) * 1024 * 1024;
  const intervalMs = options.intervalMs || 15000;
  const onWarning = typeof options.onWarning === 'function'
    ? options.onWarning
    : (info) => logger.warn(`High heap memory usage: ${info.heapUsedMB} MB / limit ${info.limitMB} MB`, 'MEMORY');

  const timer = setInterval(() => {
    const usage = process.memoryUsage();
    if (usage.heapUsed >= maxHeapBytes) {
      onWarning({
        heapUsedBytes: usage.heapUsed,
        heapUsedMB: Number((usage.heapUsed / (1024 * 1024)).toFixed(1)),
        rssMB: Number((usage.rss / (1024 * 1024)).toFixed(1)),
        limitMB: Number((maxHeapBytes / (1024 * 1024)).toFixed(1))
      });
    }
  }, intervalMs);

  if (typeof timer.unref === 'function') timer.unref();

  return {
    stop() {
      clearInterval(timer);
    }
  };
}

module.exports = {
  LifecycleManager,
  createLifecycle: (opts) => new LifecycleManager(opts),
  watchMemory
};
