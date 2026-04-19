const fs = require('fs');
const path = require('path');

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

    if (current > minimum) {
      return 1;
    }

    if (current < minimum) {
      return -1;
    }
  }

  return 0;
}

function readPackageMetadata(rootDir) {
  const packagePath = path.join(rootDir, 'package.json');
  return JSON.parse(fs.readFileSync(packagePath, 'utf8'));
}

function normalizeMinimumNodeVersion(engineRange) {
  const match = String(engineRange || '').match(/(\d+\.\d+\.\d+|\d+\.\d+|\d+)/);
  return match ? match[1] : '14.17.0';
}

function createCheckRecorder(checks, strict) {
  return {
    pass(name, message, details) {
      checks.push({ name, status: 'pass', message, details });
    },
    warn(name, message, details) {
      checks.push({ name, status: strict ? 'fail' : 'warn', message, details });
    },
    fail(name, message, details) {
      checks.push({ name, status: 'fail', message, details });
    }
  };
}

function formatRuntimeReport(report) {
  const icons = {
    pass: '✓',
    warn: '!',
    fail: '✗'
  };

  const lines = [
    '',
    `> Runtime checks for ${report.package.name}@${report.package.version}`,
    ''
  ];

  for (const check of report.checks) {
    lines.push(`${icons[check.status]} ${check.name}: ${check.message}`);

    if (check.details) {
      lines.push(`  ${check.details}`);
    }
  }

  lines.push('');
  lines.push(report.ok ? `BUILD SUCCESSFUL in ${report.durationMs}ms` : `BUILD FAILED in ${report.durationMs}ms`);
  lines.push('');

  return lines.join('\n');
}

function printRuntimeReport(report, output = console) {
  const text = formatRuntimeReport(report);

  if (report.ok) {
    output.log(text);
    return;
  }

  output.error(text);
}

function runRuntimeChecks(options = {}) {
  const startedAt = Date.now();
  const rootDir = options.rootDir || __dirname;
  const strict = options.strict === true;
  const checks = [];
  const record = createCheckRecorder(checks, strict);
  const packageMetadata = readPackageMetadata(rootDir);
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
  const missingExportPaths = requiredExportPaths.filter((exportPath) => !packageMetadata.exports || !packageMetadata.exports[exportPath]);

  if (missingExportPaths.length === 0) {
    record.pass('Package exports', 'Root and subpath exports are configured');
  } else {
    record.fail('Package exports', `Missing exports: ${missingExportPaths.join(', ')}`);
  }

  const requiredFiles = [
    'index.js',
    'index.mjs',
    'index.d.ts',
    'logger.js',
    'logger.mjs',
    'logger.d.ts',
    'discord-errors.js',
    'discord-errors.mjs',
    'discord-errors.d.ts',
    'terminal.js',
    'terminal.mjs',
    'terminal.d.ts',
    'runtime-checks.js',
    'runtime-checks.mjs',
    'runtime-checks.d.ts'
  ];
  const missingFiles = requiredFiles.filter((file) => !fs.existsSync(path.join(rootDir, file)));

  if (missingFiles.length === 0) {
    record.pass('Package files', 'All runtime, ESM and type files are present');
  } else {
    record.fail('Package files', `Missing files: ${missingFiles.join(', ')}`);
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
    record.pass('Platform', `${process.platform}/${process.arch}`);
  } else {
    record.fail('Platform', 'Platform information is unavailable');
  }

  const durationMs = Date.now() - startedAt;
  const report = {
    ok: checks.every((check) => check.status !== 'fail'),
    strict,
    startedAt: new Date(startedAt).toISOString(),
    durationMs,
    package: {
      name: packageMetadata.name,
      version: packageMetadata.version
    },
    checks
  };

  if (options.print !== false) {
    printRuntimeReport(report, options.output || console);
  }

  if (!report.ok && options.throwOnFailure !== false) {
    throw new RuntimeCheckError(report);
  }

  return report;
}

module.exports = {
  RuntimeCheckError,
  runRuntimeChecks,
  formatRuntimeReport,
  printRuntimeReport
};