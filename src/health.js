'use strict';

const os = require('os');
const http = require('http');
const { formatBytes, formatDuration } = require('./time.js');
const { withTimeout } = require('./async-utils.js');

/**
 * Production System Monitor, Health Check Registry, Metrics Registry (JSON + Prometheus),
 * and Zero-Dependency Built-In Health HTTP Server.
 */

class SystemMonitor {
  constructor(options = {}) {
    this._startedAt = Date.now();
    this._lastEventLoopLagMs = 0;
    this._lagTimer = null;
    if (options.trackEventLoopLag !== false) {
      this.startEventLoopTracker(options.lagIntervalMs || 1000);
    }
  }

  startEventLoopTracker(intervalMs = 1000) {
    if (this._lagTimer) return;
    let expected = Date.now() + intervalMs;
    this._lagTimer = setInterval(() => {
      const now = Date.now();
      this._lastEventLoopLagMs = Math.max(0, now - expected);
      expected = now + intervalMs;
    }, intervalMs);
    if (typeof this._lagTimer.unref === 'function') this._lagTimer.unref();
  }

  stop() {
    if (this._lagTimer) {
      clearInterval(this._lagTimer);
      this._lagTimer = null;
    }
  }

  getSnapshot() {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const uptimeMs = Math.round(process.uptime() * 1000);
    const load = os.loadavg();

    return {
      timestamp: new Date().toISOString(),
      pid: process.pid,
      nodeVersion: process.version,
      platform: `${process.platform}/${process.arch}`,
      hostname: os.hostname(),
      cpuCount: os.cpus().length,
      loadAvg: load.map((v) => Number(v.toFixed(2))),
      uptimeMs,
      uptimeFormatted: formatDuration(uptimeMs),
      eventLoopLagMs: this._lastEventLoopLagMs,
      memory: {
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
        rssFormatted: formatBytes(mem.rss),
        heapUsedFormatted: formatBytes(mem.heapUsed),
        heapTotalFormatted: formatBytes(mem.heapTotal),
        heapUsagePercent: mem.heapTotal > 0 ? Number(((mem.heapUsed / mem.heapTotal) * 100).toFixed(1)) : 0,
        systemTotalBytes: totalMem,
        systemFreeBytes: freeMem,
        systemFreeFormatted: formatBytes(freeMem),
        systemTotalFormatted: formatBytes(totalMem)
      }
    };
  }
}

class HealthRegistry {
  constructor() {
    this._checks = new Map();
  }

  addCheck(name, checkFn, options = {}) {
    if (typeof checkFn !== 'function') {
      throw new TypeError(`Health check "${name}" must be a function.`);
    }
    this._checks.set(String(name), {
      name: String(name),
      fn: checkFn,
      timeoutMs: options.timeoutMs ?? 5000,
      critical: options.critical !== false
    });
    return this;
  }

  removeCheck(name) {
    return this._checks.delete(String(name));
  }

  async evaluate() {
    const started = Date.now();
    const results = {};
    let overallStatus = 'healthy';

    const entries = Array.from(this._checks.values());
    await Promise.all(
      entries.map(async (entry) => {
        const checkStart = Date.now();
        try {
          const outcome = await withTimeout(() => entry.fn(), entry.timeoutMs, `Health check "${entry.name}" timed out`);
          const ok = outcome === undefined ? true : (typeof outcome === 'boolean' ? outcome : outcome.ok !== false);
          const status = ok ? 'pass' : (entry.critical ? 'fail' : 'degraded');
          results[entry.name] = {
            status,
            durationMs: Date.now() - checkStart,
            details: typeof outcome === 'object' && outcome !== null ? outcome.details : undefined
          };
          if (status === 'fail') overallStatus = 'unhealthy';
          else if (status === 'degraded' && overallStatus === 'healthy') overallStatus = 'degraded';
        } catch (err) {
          const status = entry.critical ? 'fail' : 'degraded';
          results[entry.name] = {
            status,
            durationMs: Date.now() - checkStart,
            error: err.message
          };
          if (status === 'fail') overallStatus = 'unhealthy';
          else if (overallStatus === 'healthy') overallStatus = 'degraded';
        }
      })
    );

    return {
      status: overallStatus,
      ok: overallStatus !== 'unhealthy',
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - started,
      checks: results
    };
  }
}

class MetricsRegistry {
  constructor(prefix = 'app') {
    this._prefix = String(prefix).replace(/[^a-zA-Z0-9_]/g, '_');
    this._counters = new Map();
    this._gauges = new Map();
    this._histograms = new Map();
  }

  _fullName(name) {
    const clean = String(name).replace(/[^a-zA-Z0-9_]/g, '_');
    return this._prefix ? `${this._prefix}_${clean}` : clean;
  }

  inc(name, delta = 1, help = '') {
    const key = this._fullName(name);
    const existing = this._counters.get(key) || { value: 0, help };
    existing.value += delta;
    if (help) existing.help = help;
    this._counters.set(key, existing);
    return existing.value;
  }

  gauge(name, value, help = '') {
    const key = this._fullName(name);
    this._gauges.set(key, { value: Number(value), help });
    return Number(value);
  }

  observe(name, value, help = '') {
    const key = this._fullName(name);
    const entry = this._histograms.get(key) || { count: 0, sum: 0, min: Infinity, max: -Infinity, help };
    const num = Number(value);
    entry.count += 1;
    entry.sum += num;
    if (num < entry.min) entry.min = num;
    if (num > entry.max) entry.max = num;
    if (help) entry.help = help;
    this._histograms.set(key, entry);
    return entry;
  }

  toJSON() {
    const histograms = {};
    for (const [k, h] of this._histograms.entries()) {
      histograms[k] = {
        count: h.count,
        sum: h.sum,
        avg: h.count > 0 ? Number((h.sum / h.count).toFixed(3)) : 0,
        min: h.count > 0 ? h.min : 0,
        max: h.count > 0 ? h.max : 0
      };
    }
    return {
      counters: Object.fromEntries(Array.from(this._counters.entries()).map(([k, v]) => [k, v.value])),
      gauges: Object.fromEntries(Array.from(this._gauges.entries()).map(([k, v]) => [k, v.value])),
      histograms
    };
  }

  toPrometheus() {
    const lines = [];
    for (const [k, v] of this._counters.entries()) {
      if (v.help) lines.push(`# HELP ${k} ${v.help}`);
      lines.push(`# TYPE ${k} counter`);
      lines.push(`${k} ${v.value}`);
    }
    for (const [k, v] of this._gauges.entries()) {
      if (v.help) lines.push(`# HELP ${k} ${v.help}`);
      lines.push(`# TYPE ${k} gauge`);
      lines.push(`${k} ${v.value}`);
    }
    for (const [k, h] of this._histograms.entries()) {
      if (h.help) lines.push(`# HELP ${k} ${h.help}`);
      lines.push(`# TYPE ${k} summary`);
      lines.push(`${k}_count ${h.count}`);
      lines.push(`${k}_sum ${h.sum}`);
    }
    return `${lines.join('\n')}\n`;
  }
}

/**
 * Starts a lightweight HTTP health & metrics server (`/health`, `/live`, `/ready`, `/metrics`).
 */
function createHealthServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = options.port ?? 0;
  const registry = options.registry || new HealthRegistry();
  const metrics = options.metrics || new MetricsRegistry();
  const monitor = options.monitor || new SystemMonitor({ trackEventLoopLag: false });

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    try {
      if (urlPath === '/live' || urlPath === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'alive', uptimeMs: Math.round(process.uptime() * 1000) }));
        return;
      }

      if (urlPath === '/health' || urlPath === '/ready') {
        const report = await registry.evaluate();
        const snapshot = monitor.getSnapshot();
        res.writeHead(report.ok ? 200 : 503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ...report, system: snapshot }));
        return;
      }

      if (urlPath === '/metrics') {
        const accept = String(req.headers.accept || '');
        if (accept.includes('application/json') || (req.url || '').includes('format=json')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(metrics.toJSON()));
        } else {
          res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
          res.end(metrics.toPrometheus());
        }
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not Found', endpoints: ['/health', '/live', '/ready', '/metrics'] }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
  });

  return {
    server,
    registry,
    metrics,
    monitor,
    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          const addr = server.address();
          resolve({
            host: addr.address,
            port: addr.port,
            url: `http://${addr.address}:${addr.port}`
          });
        });
      });
    },
    stop() {
      monitor.stop();
      return new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
      });
    }
  };
}

module.exports = {
  SystemMonitor,
  HealthRegistry,
  MetricsRegistry,
  createSystemMonitor: (opts) => new SystemMonitor(opts),
  createHealthRegistry: () => new HealthRegistry(),
  createMetricsRegistry: (prefix) => new MetricsRegistry(prefix),
  createHealthServer
};
