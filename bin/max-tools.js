#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');
const tools = require('../src/index.js');

const { parseArgv, formatTable, formatBox, formatKeyValue, ansi } = tools.cli;

function printHelp() {
  console.log(formatBox([
    `${ansi.bold(`max-tools v${pkg.version}`)} — Developer & Discord Bot CLI Toolkit`,
    '',
    'Commands:',
    '  check [--strict] [--json] [--md]        Run runtime preflight diagnostics',
    '  discord-error <code> [--lang de|en]     Explain a Discord REST/Gateway/HTTP error',
    '  discord-error search <query>            Search 170+ Discord error codes',
    '  snowflake <id>                          Decode a Discord Snowflake ID',
    '  permissions <bitfield>                  Decode a Discord permission bitfield',
    '  sysinfo [--json]                        Show live Node.js & system metrics',
    '  env-check [file]                        Parse & inspect a .env file safely',
    '  cron <expr> [--count 5]                 Preview upcoming Cron schedule runs',
    '  token [--bytes 32] [--uuid]             Generate a secure random token or UUID',
    '  hash <text> [--alg sha256]              Compute cryptographic hash',
    '  terminal                                Launch the interactive dev terminal'
  ], { title: 'MAX-PRIVATE-NPM-PACKAGE', borderColor: 'cyan' }));
}

function main() {
  const { positionals, flags } = parseArgv(process.argv.slice(2), {
    aliases: { h: 'help', v: 'version', l: 'lang', c: 'count', a: 'alg', b: 'bytes' },
    booleans: ['help', 'version', 'strict', 'json', 'md', 'uuid']
  });

  if (flags.version) {
    console.log(pkg.version);
    return;
  }

  const command = positionals[0];
  if (!command || flags.help) {
    printHelp();
    return;
  }

  switch (command) {
    case 'check': {
      const format = flags.json ? 'json' : (flags.md ? 'markdown' : 'text');
      const report = tools.runtimeChecks.runRuntimeChecks({
        api: tools,
        strict: Boolean(flags.strict),
        format,
        throwOnFailure: false
      });
      if (!report.ok) process.exitCode = 1;
      break;
    }

    case 'discord-error':
    case 'error': {
      const sub = positionals[1];
      if (!sub) {
        console.error('Usage: max-tools discord-error <code> | search <query>');
        process.exitCode = 1;
        return;
      }
      if (sub === 'search') {
        const query = positionals.slice(2).join(' ');
        const matches = tools.discordError.searchErrors(query, { limit: Number(flags.count) || 20 });
        if (flags.json) {
          console.log(JSON.stringify(matches, null, 2));
        } else {
          console.log(formatTable(matches.map((m) => ({ Code: m.code, Meaning: m.meaning })), { emptyMessage: `No errors matching "${query}".` }));
        }
        return;
      }
      const diag = tools.discordError.explainError(sub, { locale: flags.lang === 'de' ? 'de' : 'en' });
      if (flags.json) {
        console.log(JSON.stringify(diag, null, 2));
      } else {
        console.log(formatBox(formatKeyValue({
          Code: diag.code,
          Known: diag.known ? 'Yes' : 'No',
          Title: diag.title,
          Category: diag.category,
          Severity: diag.severity,
          Retryable: diag.retryable ? 'Yes' : 'No',
          Meaning: diag.meaning,
          ...(diag.suggestion ? { 'Fix Hint': diag.suggestion } : {}),
          Docs: diag.docsUrl
        }), { title: `Discord Error ${diag.code}`, borderColor: diag.known ? 'yellow' : 'red' }));
      }
      break;
    }

    case 'snowflake': {
      const id = positionals[1];
      if (!id) {
        console.error('Usage: max-tools snowflake <id>');
        process.exitCode = 1;
        return;
      }
      const decoded = tools.discordUtils.parseSnowflake(id);
      if (flags.json) {
        console.log(JSON.stringify(decoded, null, 2));
      } else {
        console.log(formatBox(formatKeyValue({
          Snowflake: decoded.id,
          'Created (UTC)': decoded.iso,
          'Timestamp (ms)': decoded.timestamp,
          Age: tools.time.formatDuration(decoded.ageMs),
          'Worker ID': decoded.workerId,
          'Process ID': decoded.processId,
          Increment: decoded.increment
        }), { title: 'DISCORD SNOWFLAKE', borderColor: 'cyan' }));
      }
      break;
    }

    case 'permissions':
    case 'perms': {
      const bits = positionals[1];
      if (!bits) {
        console.error('Usage: max-tools permissions <bitfield>');
        process.exitCode = 1;
        return;
      }
      const list = tools.discordUtils.listPermissions(bits);
      if (flags.json) {
        console.log(JSON.stringify({ bitfield: bits, count: list.length, permissions: list }, null, 2));
      } else {
        console.log(formatBox(
          list.length > 0 ? list.map((p) => `• ${p}`) : ['(No permissions set)'],
          { title: `PERMISSIONS (${bits}) — ${list.length} flag(s)`, borderColor: 'green' }
        ));
      }
      break;
    }

    case 'sysinfo': {
      const monitor = tools.health.createSystemMonitor({ trackEventLoopLag: false });
      const snap = monitor.getSnapshot();
      if (flags.json) {
        console.log(JSON.stringify(snap, null, 2));
      } else {
        console.log(formatBox(formatKeyValue({
          'Node.js': snap.nodeVersion,
          Platform: `${snap.platform} (${snap.cpuCount} CPUs)`,
          Hostname: snap.hostname,
          PID: snap.pid,
          Uptime: snap.uptimeFormatted,
          'Heap Used': `${snap.memory.heapUsedFormatted} / ${snap.memory.heapTotalFormatted} (${snap.memory.heapUsagePercent}%)`,
          RSS: snap.memory.rssFormatted,
          'System RAM': `${snap.memory.systemFreeFormatted} free / ${snap.memory.systemTotalFormatted} total`
        }), { title: 'SYSTEM DIAGNOSTICS', borderColor: 'magenta' }));
      }
      break;
    }

    case 'env-check': {
      const file = path.resolve(process.cwd(), positionals[1] || '.env');
      if (!fs.existsSync(file)) {
        console.error(`File not found: ${file}`);
        process.exitCode = 1;
        return;
      }
      const parsed = tools.env.parseEnv(fs.readFileSync(file, 'utf8'));
      const rows = Object.entries(parsed).map(([k, v]) => ({
        Key: k,
        Length: v.length,
        Preview: /token|secret|key|pass|auth/i.test(k) ? tools.cryptoUtils.maskSecret(v) : v.slice(0, 48)
      }));
      console.log(formatTable(rows, { emptyMessage: 'No variables found in file.' }));
      break;
    }

    case 'cron': {
      const expr = positionals[1];
      if (!expr) {
        console.error('Usage: max-tools cron "<min hour dom month dow>" [--count 5]');
        process.exitCode = 1;
        return;
      }
      const count = Math.max(1, Math.min(50, Number.parseInt(flags.count || '5', 10) || 5));
      const runs = tools.scheduler.getNextRuns(expr, count);
      if (flags.json) {
        console.log(JSON.stringify({ expression: expr, nextRuns: runs.map((d) => d.toISOString()) }, null, 2));
      } else {
        console.log(formatTable(runs.map((d, idx) => ({
          '#': idx + 1,
          'ISO (UTC)': d.toISOString(),
          Local: d.toLocaleString(),
          Relative: tools.time.formatRelativeTime(d)
        }))));
      }
      break;
    }

    case 'token': {
      if (flags.uuid) {
        console.log(tools.cryptoUtils.uuid());
      } else {
        const bytes = Math.max(8, Math.min(256, Number.parseInt(flags.bytes || '32', 10) || 32));
        console.log(tools.cryptoUtils.randomToken(bytes));
      }
      break;
    }

    case 'hash': {
      const text = positionals.slice(1).join(' ');
      if (!text) {
        console.error('Usage: max-tools hash <text> [--alg sha256]');
        process.exitCode = 1;
        return;
      }
      console.log(tools.cryptoUtils.hash(text, flags.alg || 'sha256'));
      break;
    }

    case 'terminal': {
      tools.terminal.initTerminal();
      break;
    }

    default:
      console.error(`Unknown command: "${command}". Run "max-tools --help" for usage.`);
      process.exitCode = 1;
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
}
