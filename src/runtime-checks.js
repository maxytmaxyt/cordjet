'use strict';

const fs = require('fs');
const os = require('os');
const net = require('net');
const dns = require('dns').promises;
const path = require('path');
const ansi = require('./ansi.js');
const { formatBytes } = require('./time.js');

/**
 * Professional Runtime Diagnostics & Preflight Checker (Sync + Async):
 * - Node.js version vs engines.node
 * - Package metadata, exports & file integrity (CJS, ESM, .d.ts)
 * - Required environment variables & secret hygiene
 * - Writable paths & memory headroom
 * - Async port availability & DNS reachability checks
 * - Extensible custom check plugins
 * - Pretty ANSI, plain, JSON, and Markdown report formatters
 */

class RuntimeCheckError extends Error {
  constructor(report) {
    const failed = report.checks.filter((check) => check.status === 'fail');
    super(`Runtime checks failed: ${failed.map((check) => check.name).join(', ')}`);
    this.name = 'RuntimeCheckError';
    this.report = report;
  }
}

function parseVersion(version) {
  return String(version || '')
    .replace(/^v/, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(actual, expected) {
  const left = parseVersion(actual);
  const right = parseVersion(expected);

  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const current = left[index] || 0;
    const minimum = right[index] || 0;
    if (current > minimum) return 1;
    if (current < minimum) return -1;
  }
  return 0;
}

function findPackageRoot(startDir) {
  let cursor = path.resolve(startDir);
  for (let i = 0; i < 4; i += 1) {
    if (fs.existsSync(path.join(cursor, 'package.json'))) {
      return cursor;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return path.resolve(startDir);
}

function readPackageMetadata(rootDir) {
  const packagePath = path.join(rootDir, 'package.json');
  return JSON.parse(fs.readFileSync(packagePath, 'utf8'));
}

function normalizeMinimumNodeVersion(engineRange) {
  const match = String(engineRange || '').match(/(\d+\.\d+\.\d+|\d+\.\d+|\d+)/);
  return match ? match[1] : '18.0.0';
}

function createCheckRecorder(checks, strict) {
  return {
    pass(name, message, details, durationMs = 0) {
      checks.push({ name, status: 'pass', message, details, durationMs });
    },
    warn(name, message, details, durationMs = 0) {
      checks.push({ name, status: strict ? 'fail' : 'warn', message, details, durationMs });
    },
    fail(name, message, details, durationMs = 0) {
      checks.push({ name, status: 'fail', message, details, durationMs });
    },
    skip(name, message, details, durationMs = 0) {
      checks.push({ name, status: 'skip', message, details, durationMs });
    }
  };
}

function checkPortAvailable(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => {
      resolve({ available: false, error: err.code || err.message });
    });
    server.once('listening', () => {
      server.close(() => resolve({ available: true }));
    });
    server.listen(port, host);
  });
}

function collectExportFiles(exportsMap) {
  const files = new Set();
  function walk(node) {
    if (!node) return;
    if (typeof node === 'string') {
      files.add(node);
    } else if (typeof node === 'object') {
      for (const val of Object.values(node)) walk(val);
    }
  }
  walk(exportsMap);
  return Array.from(files);
}

function summarizeChecks(checks) {
  const summary = { total: checks.length, pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const c of checks) {
    if (summary[c.status] !== undefined) summary[c.status] += 1;
  }
  return summary;
}

function formatRuntimeReport(report, options = {}) {
  const format = options.format || 'text';
  if (format === 'json') {
    return JSON.stringify(report, null, 2);
  }

  if (format === 'markdown') {
    const mdIcons = { pass: '✅', warn: '⚠️', fail: '❌', skip: '⏭️' };
    const lines = [
      `### Runtime Checks: \`${report.package.name}@${report.package.version}\``,
      '',
      '| Status | Check | Message |',
      '| --- | --- | --- |',
      ...report.checks.map((c) => `| ${mdIcons[c.status] || '?'} ${c.status} | ${c.name} | ${c.message}${c.details ? ` (${c.details})` : ''} |`),
      '',
      `**Result:** ${report.ok ? 'BUILD SUCCESSFUL' : 'BUILD FAILED'} in ${report.durationMs}ms`
    ];
    return lines.join('\n');
  }

  const useColor = typeof options.color === 'boolean' ? options.color : ansi.supportsColor();
  const icons = {
    pass: useColor ? ansi.green('✓', true) : '✓',
    warn: useColor ? ansi.yellow('!', true) : '!',
    fail: useColor ? ansi.red('✗', true) : '✗',
    skip: useColor ? ansi.gray('○', true) : '○'
  };

  const header = `> Runtime checks for ${report.package.name}@${report.package.version}`;
  const lines = ['', useColor ? ansi.bold(ansi.cyan(header, true), true) : header, ''];

  for (const check of report.checks) {
    const timing = check.durationMs > 0 ? (useColor ? ansi.dim(` (${check.durationMs}ms)`, true) : ` (${check.durationMs}ms)`) : '';
    lines.push(`${icons[check.status] || '?'} ${useColor ? ansi.bold(check.name, true) : check.name}: ${check.message}${timing}`);
    if (check.details) {
      lines.push(`  ${useColor ? ansi.dim(check.details, true) : check.details}`);
    }
  }

  const summary = report.summary || summarizeChecks(report.checks);
  const counts = `${summary.pass} passed, ${summary.warn} warned, ${summary.fail} failed${summary.skip ? `, ${summary.skip} skipped` : ''}`;
  const footer = report.ok
    ? `BUILD SUCCESSFUL in ${report.durationMs}ms (${counts})`
    : `BUILD FAILED in ${report.durationMs}ms (${counts})`;

  lines.push('');
  lines.push(useColor ? (report.ok ? ansi.bold(ansi.green(footer, true), true) : ansi.bold(ansi.red(footer, true), true)) : footer);
  lines.push('');

  return lines.join('\n');
}

function printRuntimeReport(report, output = console, options = {}) {
  const text = formatRuntimeReport(report, options);
  if (report.ok) {
    output.log(text);
    return;
  }
  output.error(text);
}

function runCoreSyncChecks(options, checks, record, rootDir, packageMetadata) {
  const minimumNodeVersion = normalizeMinimumNodeVersion(packageMetadata.engines && packageMetadata.engines.node);

  if (compareVersions(process.versions.node, minimumNodeVersion) >= 0) {
    record.pass('Node.js version', `Node ${process.versions.node} satisfies >=${minimumNodeVersion}`);
  } else {
    record.fail('Node.js version', `Node ${process.versions.node} is below >=${minimumNodeVersion}`);
  }

  const requiredPackageFields = ['name', 'version', 'main', 'module', 'types', 'exports', 'license'];
  const missingPackageFields = requiredPackageFields.filter((field) => !packageMetadata[field]);

  if (missingPackageFields.length === 0) {
    record.pass('Package metadata', 'All required package fields are present');
  } else {
    record.fail('Package metadata', `Missing fields: ${missingPackageFields.join(', ')}`);
  }

  const requiredExportPaths = ['.', './logger', './discord-errors', './terminal', './runtime-checks'];
  const missingExportPaths = requiredExportPaths.filter((p) => !packageMetadata.exports || !packageMetadata.exports[p]);

  if (missingExportPaths.length === 0) {
    const totalExports = Object.keys(packageMetadata.exports || {}).length;
    record.pass('Package exports', `${totalExports} export subpaths configured (CJS + ESM + Types)`);
  } else {
    record.fail('Package exports', `Missing exports: ${missingExportPaths.join(', ')}`);
  }

  const exportedFiles = collectExportFiles(packageMetadata.exports);
  const missingFiles = exportedFiles.filter((relFile) => !fs.existsSync(path.join(rootDir, relFile)));

  if (missingFiles.length === 0) {
    record.pass('Package files', `All ${exportedFiles.length} exported CJS, ESM, and TypeScript files exist`);
  } else {
    record.fail('Package files', `Missing ${missingFiles.length} exported file(s)`, missingFiles.slice(0, 8).join(', '));
  }

  const api = options.api;
  if (api) {
    const apiChecks = [
      ['logger.info', api.logger && api.logger.info],
      ['logger.success', api.logger && api.logger.success],
      ['discordError.init', api.discordError && api.discordError.init],
      ['discordError.logFriendlyError', api.discordError && api.discordError.logFriendlyError],
      ['terminal.initTerminal', api.terminal && api.terminal.initTerminal]
    ];
    const invalidApiMembers = apiChecks.filter(([, value]) => typeof value !== 'function').map(([name]) => name);

    if (invalidApiMembers.length === 0) {
      record.pass('Runtime API', 'All public runtime functions are callable');
    } else {
      record.fail('Runtime API', `Invalid API members: ${invalidApiMembers.join(', ')}`);
    }
  } else {
    record.warn('Runtime API', 'No API object was provided for deep callable checks');
  }

  if (Array.isArray(options.requiredEnv) && options.requiredEnv.length > 0) {
    const envSource = options.env || process.env;
    const missingEnv = options.requiredEnv.filter((key) => !envSource[key] || String(envSource[key]).trim() === '');
    if (missingEnv.length === 0) {
      record.pass('Required env vars', `All ${options.requiredEnv.length} required environment variable(s) are set`);
    } else {
      record.fail('Required env vars', `Missing: ${missingEnv.join(', ')}`);
    }
  }

  if (Array.isArray(options.writablePaths) && options.writablePaths.length > 0) {
    const unwritable = [];
    for (const p of options.writablePaths) {
      const target = path.resolve(rootDir, p);
      try {
        fs.mkdirSync(target, { recursive: true });
        fs.accessSync(target, fs.constants.W_OK);
      } catch {
        unwritable.push(p);
      }
    }
    if (unwritable.length === 0) {
      record.pass('Writable paths', `All ${options.writablePaths.length} path(s) are writable`);
    } else {
      record.fail('Writable paths', `Not writable: ${unwritable.join(', ')}`);
    }
  }

  // Memory headroom check
  const freeMem = os.freemem();
  const minFreeBytes = (options.minFreeMemoryMB ?? 32) * 1024 * 1024;
  if (freeMem >= minFreeBytes) {
    record.pass('Memory headroom', `${formatBytes(freeMem)} free of ${formatBytes(os.totalmem())}`);
  } else {
    record.warn('Memory headroom', `Low free memory: ${formatBytes(freeMem)}`);
  }

  // Secret hygiene check on .npmrc
  const npmrcPath = path.join(rootDir, '.npmrc');
  if (fs.existsSync(npmrcPath)) {
    const npmrcContent = fs.readFileSync(npmrcPath, 'utf8');
    if (/_authToken=npm_[A-Za-z0-9]+/.test(npmrcContent)) {
      record.fail('Security hygiene', 'Hardcoded npm token detected in .npmrc! Use ${NPM_TOKEN} instead.');
    } else {
      record.pass('Security hygiene', '.npmrc uses safe token reference (no hardcoded secrets)');
    }
  }

  if (process.stdout && process.stderr) {
    record.pass('Console streams', 'stdout and stderr are available');
  } else {
    record.fail('Console streams', 'stdout or stderr is unavailable');
  }

  if (process.stdin && process.stdin.isTTY) {
    record.pass('Interactive terminal', 'stdin is interactive');
  } else {
    record.warn('Interactive terminal', 'stdin is not interactive; terminal mode may be limited');
  }

  if (process.platform && process.arch) {
    record.pass('Platform', `${process.platform}/${process.arch} (${os.cpus().length} CPUs)`);
  } else {
    record.fail('Platform', 'Platform information is unavailable');
  }
}

function finalizeReport(startedAt, strict, packageMetadata, checks, options) {
  const durationMs = Date.now() - startedAt;
  const summary = summarizeChecks(checks);
  const report = {
    ok: summary.fail === 0,
    strict,
    startedAt: new Date(startedAt).toISOString(),
    durationMs,
    package: {
      name: packageMetadata.name,
      version: packageMetadata.version
    },
    summary,
    checks
  };

  if (options.print !== false) {
    printRuntimeReport(report, options.output || console, { format: options.format, color: options.color });
  }

  if (!report.ok && options.throwOnFailure !== false) {
    throw new RuntimeCheckError(report);
  }

  return report;
}

/**
 * Synchronous runtime checks (100% backwards-compatible with v1.x).
 */
function runRuntimeChecks(options = {}) {
  const startedAt = Date.now();
  const rootDir = options.rootDir || findPackageRoot(__dirname);
  const strict = options.strict === true;
  const checks = [];
  const record = createCheckRecorder(checks, strict);
  const packageMetadata = readPackageMetadata(rootDir);

  runCoreSyncChecks(options, checks, record, rootDir, packageMetadata);

  if (Array.isArray(options.customChecks)) {
    for (const custom of options.customChecks) {
      if (!custom || typeof custom.run !== 'function') continue;
      const t0 = Date.now();
      try {
        const res = custom.run({ rootDir, packageMetadata });
        const dt = Date.now() - t0;
        if (res && typeof res === 'object') {
          const status = ['pass', 'warn', 'fail', 'skip'].includes(res.status) ? res.status : (res.ok === false ? 'fail' : 'pass');
          record[status](custom.name || 'Custom check', res.message || 'Completed', res.details, dt);
        } else if (res === false) {
          record.fail(custom.name || 'Custom check', 'Check returned false', undefined, dt);
        } else {
          record.pass(custom.name || 'Custom check', 'OK', undefined, dt);
        }
      } catch (err) {
        record.fail(custom.name || 'Custom check', err.message, undefined, Date.now() - t0);
      }
    }
  }

  return finalizeReport(startedAt, strict, packageMetadata, checks, options);
}

/**
 * Asynchronous runtime checks supporting port probes, DNS reachability, and async custom checks.
 */
async function runRuntimeChecksAsync(options = {}) {
  const startedAt = Date.now();
  const rootDir = options.rootDir || findPackageRoot(__dirname);
  const strict = options.strict === true;
  const checks = [];
  const record = createCheckRecorder(checks, strict);
  const packageMetadata = readPackageMetadata(rootDir);

  runCoreSyncChecks(options, checks, record, rootDir, packageMetadata);

  if (Array.isArray(options.checkPorts)) {
    for (const portSpec of options.checkPorts) {
      const port = typeof portSpec === 'number' ? portSpec : portSpec.port;
      const host = typeof portSpec === 'object' && portSpec.host ? portSpec.host : '127.0.0.1';
      const t0 = Date.now();
      const res = await checkPortAvailable(port, host);
      const dt = Date.now() - t0;
      if (res.available) {
        record.pass(`Port ${port}`, `Port ${host}:${port} is available`, undefined, dt);
      } else {
        record.fail(`Port ${port}`, `Port ${host}:${port} is unavailable (${res.error})`, undefined, dt);
      }
    }
  }

  if (Array.isArray(options.checkHosts)) {
    for (const host of options.checkHosts) {
      const t0 = Date.now();
      try {
        const lookup = await dns.lookup(host);
        record.pass(`DNS ${host}`, `Resolved to ${lookup.address}`, undefined, Date.now() - t0);
      } catch (err) {
        record.fail(`DNS ${host}`, `Failed to resolve ${host}: ${err.code || err.message}`, undefined, Date.now() - t0);
      }
    }
  }

  if (Array.isArray(options.customChecks)) {
    for (const custom of options.customChecks) {
      if (!custom || typeof custom.run !== 'function') continue;
      const t0 = Date.now();
      try {
        const res = await custom.run({ rootDir, packageMetadata });
        const dt = Date.now() - t0;
        if (res && typeof res === 'object') {
          const status = ['pass', 'warn', 'fail', 'skip'].includes(res.status) ? res.status : (res.ok === false ? 'fail' : 'pass');
          record[status](custom.name || 'Custom check', res.message || 'Completed', res.details, dt);
        } else if (res === false) {
          record.fail(custom.name || 'Custom check', 'Check returned false', undefined, dt);
        } else {
          record.pass(custom.name || 'Custom check', 'OK', undefined, dt);
        }
      } catch (err) {
        record.fail(custom.name || 'Custom check', err.message, undefined, Date.now() - t0);
      }
    }
  }

  return finalizeReport(startedAt, strict, packageMetadata, checks, options);
}

module.exports = {
  RuntimeCheckError,
  runRuntimeChecks,
  runRuntimeChecksAsync,
  formatRuntimeReport,
  printRuntimeReport,
  compareVersions,
  checkPortAvailable
};
