'use strict';

const { parseDuration } = require('./time.js');

/**
 * Lightweight Zero-Dependency Cron & Interval Job Scheduler.
 * Full 5-field cron parser (*, *\/n, ranges, lists, MON-FRI, JAN-DEC, @presets),
 * next-run forecasting, overlap prevention, manual triggers, and graceful shutdown.
 */

const CRON_PRESETS = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *'
};

const MONTH_NAMES = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
};

const DAY_NAMES = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6
};

function parseCronField(field, min, max, nameMap) {
  const values = new Set();
  const normalized = String(field).toLowerCase().replace(/[a-z]{3}/g, (m) => {
    if (nameMap && nameMap[m] !== undefined) return String(nameMap[m]);
    return m;
  });

  const segments = normalized.split(',');
  for (const segment of segments) {
    const [rangePart, stepPart] = segment.split('/');
    const step = stepPart !== undefined ? Number.parseInt(stepPart, 10) : 1;
    if (!Number.isInteger(step) || step <= 0) {
      throw new Error(`Invalid cron step "${stepPart}" in field "${field}"`);
    }

    let start;
    let end;
    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const [rawStart, rawEnd] = rangePart.split('-');
      start = Number.parseInt(rawStart, 10);
      end = Number.parseInt(rawEnd, 10);
    } else {
      start = Number.parseInt(rangePart, 10);
      end = stepPart !== undefined ? max : start;
    }

    if (!Number.isInteger(start) || !Number.isInteger(end) || start < min || end > max || start > end) {
      throw new Error(`Invalid cron range "${segment}" (expected ${min}-${max})`);
    }

    for (let v = start; v <= end; v += step) {
      values.add(max === 7 && v === 7 ? 0 : v);
    }
  }

  return values;
}

function parseCron(expression) {
  const trimmed = String(expression || '').trim();
  const expanded = CRON_PRESETS[trimmed.toLowerCase()] || trimmed;
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Cron expression must have 5 fields (min hour dom month dow), got "${expression}"`);
  }

  return {
    expression: trimmed,
    expanded,
    minutes: parseCronField(parts[0], 0, 59),
    hours: parseCronField(parts[1], 0, 23),
    daysOfMonth: parseCronField(parts[2], 1, 31),
    months: parseCronField(parts[3], 1, 12, MONTH_NAMES),
    daysOfWeek: parseCronField(parts[4], 0, 7, DAY_NAMES),
    domWildcard: parts[2] === '*',
    dowWildcard: parts[4] === '*'
  };
}

function matchesCron(parsed, date) {
  if (!parsed.months.has(date.getMonth() + 1)) return false;
  if (!parsed.hours.has(date.getHours())) return false;
  if (!parsed.minutes.has(date.getMinutes())) return false;

  const domMatch = parsed.daysOfMonth.has(date.getDate());
  const dowMatch = parsed.daysOfWeek.has(date.getDay());

  if (parsed.domWildcard && parsed.dowWildcard) return true;
  if (parsed.domWildcard) return dowMatch;
  if (parsed.dowWildcard) return domMatch;
  return domMatch || dowMatch;
}

/**
 * Computes the next Date matching a 5-field cron expression after `fromDate`.
 */
function getNextRun(expression, fromDate = new Date()) {
  const parsed = typeof expression === 'string' ? parseCron(expression) : expression;
  const cursor = new Date(fromDate instanceof Date ? fromDate.getTime() : new Date(fromDate).getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxIterations = 366 * 24 * 60; // Up to 1 year ahead
  for (let i = 0; i < maxIterations; i += 1) {
    if (!parsed.months.has(cursor.getMonth() + 1)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    if (matchesCron(parsed, cursor)) {
      return new Date(cursor.getTime());
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  throw new Error(`Could not find next execution date for cron "${parsed.expression}" within 1 year.`);
}

function getNextRuns(expression, count = 5, fromDate = new Date()) {
  const parsed = parseCron(expression);
  const runs = [];
  let cursor = fromDate;
  for (let i = 0; i < count; i += 1) {
    const next = getNextRun(parsed, cursor);
    runs.push(next);
    cursor = next;
  }
  return runs;
}

class Scheduler {
  constructor(options = {}) {
    this._jobs = new Map();
    this._onError = typeof options.onError === 'function' ? options.onError : null;
  }

  _register(name, job) {
    if (this._jobs.has(name)) {
      this.remove(name);
    }
    this._jobs.set(name, job);
    return job;
  }

  async _executeJob(job) {
    if (job.paused) return;
    if (job.preventOverlap && job.running) {
      job.skippedRuns += 1;
      return;
    }
    job.running = true;
    job.lastRunAt = new Date();
    const start = Date.now();
    try {
      await job.handler({ name: job.name, runCount: job.runCount + 1 });
      job.runCount += 1;
      job.lastError = null;
    } catch (err) {
      job.errorCount += 1;
      job.lastError = err;
      if (typeof job.onError === 'function') {
        job.onError(err, job.name);
      } else if (this._onError) {
        this._onError(err, job.name);
      }
    } finally {
      job.lastDurationMs = Date.now() - start;
      job.running = false;
    }
  }

  every(name, interval, handler, options = {}) {
    const intervalMs = parseDuration(interval);
    if (intervalMs <= 0) {
      throw new RangeError('Interval must be > 0ms.');
    }

    const job = {
      name,
      type: 'interval',
      schedule: `${intervalMs}ms`,
      handler,
      preventOverlap: options.preventOverlap !== false,
      onError: options.onError || null,
      paused: false,
      running: false,
      runCount: 0,
      errorCount: 0,
      skippedRuns: 0,
      lastRunAt: null,
      lastDurationMs: null,
      lastError: null,
      timer: null
    };

    const tick = () => {
      if (!job.paused) this._executeJob(job);
    };

    job.timer = setInterval(tick, intervalMs);
    if (options.unref !== false && typeof job.timer.unref === 'function') {
      job.timer.unref();
    }

    this._register(name, job);

    if (options.runImmediately) {
      this._executeJob(job);
    }

    return job;
  }

  in(name, delay, handler, options = {}) {
    const delayMs = parseDuration(delay);
    const job = {
      name,
      type: 'once',
      schedule: `in ${delayMs}ms`,
      handler,
      preventOverlap: true,
      onError: options.onError || null,
      paused: false,
      running: false,
      runCount: 0,
      errorCount: 0,
      skippedRuns: 0,
      lastRunAt: null,
      lastDurationMs: null,
      lastError: null,
      timer: null
    };

    job.timer = setTimeout(async () => {
      await this._executeJob(job);
      this._jobs.delete(name);
    }, Math.max(0, delayMs));

    if (options.unref !== false && typeof job.timer.unref === 'function') {
      job.timer.unref();
    }

    return this._register(name, job);
  }

  cron(name, expression, handler, options = {}) {
    const parsed = parseCron(expression);
    const job = {
      name,
      type: 'cron',
      schedule: expression,
      parsedCron: parsed,
      handler,
      preventOverlap: options.preventOverlap !== false,
      onError: options.onError || null,
      paused: false,
      running: false,
      runCount: 0,
      errorCount: 0,
      skippedRuns: 0,
      lastRunAt: null,
      lastDurationMs: null,
      lastError: null,
      nextRunAt: null,
      timer: null
    };

    const scheduleNext = () => {
      if (!this._jobs.has(name)) return;
      const next = getNextRun(parsed, new Date());
      job.nextRunAt = next;
      const waitMs = Math.max(100, next.getTime() - Date.now());
      // Cap single setTimeout to 24h to avoid 32-bit signed int overflow
      const stepMs = Math.min(waitMs, 24 * 60 * 60 * 1000);
      job.timer = setTimeout(async () => {
        if (Date.now() + 50 >= next.getTime()) {
          if (!job.paused) {
            await this._executeJob(job);
          }
          scheduleNext();
        } else {
          scheduleNext();
        }
      }, stepMs);
      if (options.unref !== false && typeof job.timer.unref === 'function') {
        job.timer.unref();
      }
    };

    this._register(name, job);
    scheduleNext();
    return job;
  }

  async runNow(name) {
    const job = this._jobs.get(name);
    if (!job) throw new Error(`Scheduled job "${name}" not found.`);
    await this._executeJob(job);
  }

  pause(name) {
    const job = this._jobs.get(name);
    if (job) job.paused = true;
  }

  resume(name) {
    const job = this._jobs.get(name);
    if (job) job.paused = false;
  }

  remove(name) {
    const job = this._jobs.get(name);
    if (!job) return false;
    if (job.timer) {
      clearInterval(job.timer);
      clearTimeout(job.timer);
      job.timer = null;
    }
    return this._jobs.delete(name);
  }

  list() {
    return Array.from(this._jobs.values()).map((j) => ({
      name: j.name,
      type: j.type,
      schedule: j.schedule,
      paused: j.paused,
      running: j.running,
      runCount: j.runCount,
      errorCount: j.errorCount,
      skippedRuns: j.skippedRuns,
      lastRunAt: j.lastRunAt,
      lastDurationMs: j.lastDurationMs,
      nextRunAt: j.nextRunAt || null
    }));
  }

  stopAll() {
    for (const name of Array.from(this._jobs.keys())) {
      this.remove(name);
    }
  }
}

module.exports = {
  CRON_PRESETS,
  parseCron,
  matchesCron,
  getNextRun,
  getNextRuns,
  Scheduler,
  createScheduler: (opts) => new Scheduler(opts)
};
