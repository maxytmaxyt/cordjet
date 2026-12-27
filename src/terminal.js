'use strict';

const { spawn } = require('child_process');
const readline = require('readline');
const vm = require('vm');
const ansi = require('./ansi.js');
const logger = require('./logger.js');
const discordError = require('./discord-errors.js');
const runtimeChecks = require('./runtime-checks.js');
const { SystemMonitor } = require('./health.js');
const { maskSecret } = require('./crypto-utils.js');
const { tokenizeCommand, formatTable, formatKeyValue } = require('./cli.js');

/**
 * Enhanced Interactive Developer Terminal:
 * - Built-in dev commands: help, status, memory, env, logs, errors, checks, history, clear, exit
 * - Extensible command registry with aliases & tab autocompletion
 * - Quote-aware argument parsing
 * - Hardened shell security guard with regex blocklist, optional allowlist & command timeout
 * - Non-TTY safe & cleanly stoppable controller handle
 */

const DEFAULT_FORBIDDEN_PATTERNS = [
  /\brm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+|--force|--recursive)/i,
  /\bdel\s+\/[sfq]/i,
  /\b(shutdown|reboot|poweroff|halt|init\s+[06])\b/i,
  /\b(mkfs|fdisk|parted|format\s+[a-z]:)\b/i,
  /\bdd\s+if=/i,
  /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/,
  /\bchmod\s+-R\s+777\s+\//i,
  /\b(curl|wget)\b.*\|\s*(sh|bash|zsh)\b/i
];

function isCommandForbidden(input, patterns, allowlist) {
  if (Array.isArray(allowlist) && allowlist.length > 0) {
    const [cmd] = tokenizeCommand(input);
    if (!allowlist.includes(cmd)) {
      return { blocked: true, reason: `Command "${cmd}" is not in the configured shell allowlist.` };
    }
  }
  for (const pattern of patterns) {
    if (pattern instanceof RegExp ? pattern.test(input) : input.toLowerCase().includes(String(pattern).toLowerCase())) {
      return { blocked: true, reason: `Command matched forbidden security pattern.` };
    }
  }
  return { blocked: false, reason: null };
}

function initTerminal(options = {}) {
  const inputStream = options.input || process.stdin;
  const outputStream = options.output || process.stdout;
  const allowShell = options.allowShell !== false;
  const allowEval = options.allowEval === true;
  const shellTimeoutMs = options.shellTimeoutMs ?? 30000;
  const forbiddenPatterns = [
    ...DEFAULT_FORBIDDEN_PATTERNS,
    ...(options.forbiddenPatterns || [])
  ];
  const shellAllowlist = options.shellAllowlist || null;
  const monitor = new SystemMonitor({ trackEventLoopLag: false });

  const commands = new Map();
  const aliasMap = new Map();
  const history = [];
  let promptStr = options.prompt || (ansi.supportsColor(outputStream) ? '\x1b[35m[TERMINAL] » \x1b[0m' : '[TERMINAL] » ');
  let rl = null;
  let closed = false;
  let controller = null;

  const writeLine = (text = '') => {
    outputStream.write(`${text}\n`);
  };

  function registerCommand(spec) {
    if (!spec || !spec.name || typeof spec.handler !== 'function') {
      throw new TypeError('Command registration requires { name, handler }.');
    }
    const name = String(spec.name).toLowerCase();
    const entry = {
      name,
      aliases: Array.isArray(spec.aliases) ? spec.aliases.map((a) => String(a).toLowerCase()) : [],
      description: spec.description || '',
      usage: spec.usage || name,
      handler: spec.handler
    };
    commands.set(name, entry);
    for (const alias of entry.aliases) {
      aliasMap.set(alias, name);
    }
    return controller;
  }

  function unregisterCommand(name) {
    const key = String(name).toLowerCase();
    const existing = commands.get(key);
    if (!existing) return false;
    for (const alias of existing.aliases) {
      aliasMap.delete(alias);
    }
    return commands.delete(key);
  }

  // Register built-in commands
  registerCommand({
    name: 'help',
    aliases: ['?'],
    description: 'Show available terminal commands',
    usage: 'help [command]',
    handler: (args) => {
      if (args[0]) {
        const canonical = aliasMap.get(args[0].toLowerCase()) || args[0].toLowerCase();
        const cmd = commands.get(canonical);
        if (!cmd) {
          logger.warn(`Unknown command "${args[0]}".`, 'TERMINAL');
          return;
        }
        writeLine(formatKeyValue({
          Command: cmd.name,
          Usage: cmd.usage,
          Aliases: cmd.aliases.join(', ') || '-',
          Description: cmd.description
        }));
        return;
      }

      const rows = Array.from(commands.values()).map((c) => ({
        Command: c.name,
        Aliases: c.aliases.join(', ') || '-',
        Description: c.description
      }));
      writeLine(formatTable(rows));
      if (allowShell) {
        writeLine(ansi.dim('Tip: Any other input is executed as a shell command (protected by security filters).'));
      }
    }
  });

  registerCommand({
    name: 'status',
    aliases: ['sysinfo', 'info'],
    description: 'Show process & system health snapshot',
    handler: () => {
      const snap = monitor.getSnapshot();
      writeLine(formatKeyValue({
        'Node.js': snap.nodeVersion,
        Platform: `${snap.platform} (${snap.cpuCount} CPUs)`,
        PID: snap.pid,
        Uptime: snap.uptimeFormatted,
        'Heap Used': `${snap.memory.heapUsedFormatted} / ${snap.memory.heapTotalFormatted} (${snap.memory.heapUsagePercent}%)`,
        RSS: snap.memory.rssFormatted,
        'System Free': `${snap.memory.systemFreeFormatted} / ${snap.memory.systemTotalFormatted}`
      }));
    }
  });

  registerCommand({
    name: 'memory',
    aliases: ['mem'],
    description: 'Inspect detailed process memory usage',
    handler: () => {
      const snap = monitor.getSnapshot();
      writeLine(formatKeyValue({
        RSS: snap.memory.rssFormatted,
        'Heap Used': snap.memory.heapUsedFormatted,
        'Heap Total': snap.memory.heapTotalFormatted,
        'Heap %': `${snap.memory.heapUsagePercent}%`,
        'System Free': snap.memory.systemFreeFormatted
      }));
    }
  });

  registerCommand({
    name: 'env',
    description: 'Inspect environment variables (secrets automatically masked)',
    usage: 'env [filter]',
    handler: (args) => {
      const filter = (args[0] || '').toLowerCase();
      const entries = Object.entries(process.env)
        .filter(([k]) => !filter || k.toLowerCase().includes(filter))
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(0, 40)
        .map(([k, v]) => ({
          Key: k,
          Value: /token|secret|key|pass|auth|cookie/i.test(k) ? maskSecret(v) : String(v).slice(0, 80)
        }));
      writeLine(formatTable(entries, { emptyMessage: 'No matching environment variables.' }));
    }
  });

  registerCommand({
    name: 'logs',
    description: 'Show recent log history entries',
    usage: 'logs [count]',
    handler: (args) => {
      const count = Math.max(1, Number.parseInt(args[0] || '15', 10) || 15);
      const entries = logger.getHistory(count);
      if (entries.length === 0) {
        writeLine('No log entries recorded yet.');
        return;
      }
      for (const e of entries) {
        writeLine(`[${e.time}] [${e.level.toUpperCase()}] [${e.context}] ${e.message}`);
      }
    }
  });

  registerCommand({
    name: 'errors',
    aliases: ['err'],
    description: 'Lookup a Discord error code or show recent Discord errors',
    usage: 'errors [code|search <query>]',
    handler: (args) => {
      if (args[0] === 'search' && args[1]) {
        const matches = discordError.searchErrors(args.slice(1).join(' '), { limit: 10 });
        writeLine(formatTable(matches.map((m) => ({ Code: m.code, Meaning: m.meaning })), { emptyMessage: 'No matching error codes.' }));
        return;
      }
      if (args[0] && /^\d+$/.test(args[0])) {
        const diag = discordError.explainError(Number(args[0]));
        writeLine(formatKeyValue({
          Code: diag.code,
          Title: diag.title,
          Category: diag.category,
          Retryable: diag.retryable ? 'Yes' : 'No',
          Meaning: diag.meaning,
          ...(diag.suggestion ? { 'Fix Hint': diag.suggestion } : {})
        }));
        return;
      }
      const recent = discordError.getRecentErrors(10);
      if (recent.length === 0) {
        const stats = discordError.getStats();
        writeLine(`No Discord errors logged yet. (${stats.knownErrorCount} REST codes + ${stats.gatewayCloseCodeCount} Gateway codes loaded)`);
        return;
      }
      writeLine(formatTable(recent.map((r) => ({ Time: r.timestamp, Code: r.code, Meaning: r.meaning.slice(0, 60) }))));
    }
  });

  registerCommand({
    name: 'checks',
    description: 'Run runtime environment diagnostics',
    handler: () => {
      runtimeChecks.runRuntimeChecks({ print: true, throwOnFailure: false });
    }
  });

  registerCommand({
    name: 'history',
    description: 'Show entered terminal commands',
    handler: () => {
      if (history.length === 0) {
        writeLine('(history is empty)');
        return;
      }
      history.slice(-25).forEach((cmd, idx) => writeLine(`  ${idx + 1}. ${cmd}`));
    }
  });

  registerCommand({
    name: 'clear',
    aliases: ['cls'],
    description: 'Clear the terminal screen',
    handler: () => {
      outputStream.write('\x1b[2J\x1b[0f');
    }
  });

  registerCommand({
    name: 'exit',
    aliases: ['stop', 'quit'],
    description: 'Close terminal and terminate process',
    handler: async () => {
      logger.warn('Process termination requested.', 'SYSTEM');
      controller.stop();
      if (typeof options.onExit === 'function') {
        await options.onExit();
      } else {
        process.exit(0);
      }
    }
  });

  if (allowEval) {
    registerCommand({
      name: 'eval',
      description: 'Evaluate JavaScript expression (explicitly enabled)',
      usage: 'eval <expression>',
      handler: (args) => {
        const code = args.join(' ');
        if (!code) return;
        const result = vm.runInNewContext(code, { console, process, Buffer, Date, Math, JSON }, { timeout: 2000 });
        writeLine(String(result));
      }
    });
  }

  // Register any user-supplied commands
  if (Array.isArray(options.commands)) {
    for (const cmd of options.commands) registerCommand(cmd);
  }

  function runShellCommand(rawInput) {
    return new Promise((resolve) => {
      const check = isCommandForbidden(rawInput, forbiddenPatterns, shellAllowlist);
      if (check.blocked) {
        logger.error(`Security Alert: Command "${rawInput}" is blocked! (${check.reason})`, 'SECURITY');
        resolve({ ok: false, code: -1, blocked: true });
        return;
      }

      logger.info(`Running: ${rawInput}`, 'SHELL');
      const child = spawn(rawInput, { shell: true });
      let timedOut = false;

      const timer = shellTimeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            child.kill('SIGTERM');
            logger.error(`Shell command timed out after ${shellTimeoutMs}ms`, 'SHELL');
          }, shellTimeoutMs)
        : null;

      child.stdout.on('data', (data) => {
        outputStream.write(`\x1b[32m[OUT]\x1b[0m ${data}`);
      });

      child.stderr.on('data', (data) => {
        outputStream.write(`\x1b[31m[ERR]\x1b[0m ${data}`);
      });

      child.on('close', (code) => {
        if (timer) clearTimeout(timer);
        if (!timedOut) {
          if (code === 0) logger.success(`Finished: ${rawInput}`, 'SHELL');
          else logger.error(`Command failed with exit code ${code}`, 'SHELL');
        }
        resolve({ ok: !timedOut && code === 0, code });
      });

      child.on('error', (err) => {
        if (timer) clearTimeout(timer);
        logger.error(`Failed to start process: ${err.message}`, 'SHELL');
        resolve({ ok: false, code: -1, error: err });
      });
    });
  }

  async function execute(line) {
    const input = String(line || '').trim();
    if (!input) return { handled: false };
    history.push(input);

    const tokens = tokenizeCommand(input);
    const cmdName = (tokens[0] || '').toLowerCase();
    const args = tokens.slice(1);
    const canonical = aliasMap.get(cmdName) || cmdName;

    if (commands.has(canonical)) {
      try {
        await commands.get(canonical).handler(args, { raw: input, controller });
        return { handled: true, builtin: true, command: canonical };
      } catch (err) {
        logger.error(`Command "${canonical}" threw an error: ${err.message}`, 'TERMINAL');
        return { handled: true, builtin: true, command: canonical, error: err };
      }
    }

    if (!allowShell) {
      logger.warn(`Unknown command "${cmdName}". Type "help" for available commands.`, 'TERMINAL');
      return { handled: false };
    }

    const shellRes = await runShellCommand(input);
    return { handled: true, builtin: false, ...shellRes };
  }

  function completer(line) {
    const allNames = [...commands.keys(), ...aliasMap.keys()];
    const hits = allNames.filter((name) => name.startsWith(line.toLowerCase()));
    return [hits.length ? hits : allNames, line];
  }

  controller = {
    registerCommand,
    unregisterCommand,
    execute,
    getHistory: () => history.slice(),
    setPrompt(nextPrompt) {
      promptStr = String(nextPrompt);
      if (rl && !closed) rl.setPrompt(promptStr);
    },
    stop() {
      if (closed) return;
      closed = true;
      monitor.stop();
      if (rl) {
        rl.close();
        rl = null;
      }
    }
  };

  // Start readline only when enabled (allows headless execute() usage in tests/Docker!)
  if (options.attachReadline !== false) {
    if (options.requireTTY && !inputStream.isTTY) {
      logger.warn('Non-interactive stdin detected; terminal prompt disabled.', 'TERMINAL');
      return controller;
    }

    rl = readline.createInterface({
      input: inputStream,
      output: outputStream,
      prompt: promptStr,
      completer
    });

    rl.prompt();

    rl.on('line', async (line) => {
      await execute(line);
      if (rl && !closed) rl.prompt();
    });

    rl.on('close', () => {
      closed = true;
      monitor.stop();
      if (!options.silent) {
        logger.warn('Terminal interface closed.', 'TERMINAL');
      }
    });
  }

  return controller;
}

module.exports = {
  initTerminal,
  isCommandForbidden,
  DEFAULT_FORBIDDEN_PATTERNS
};
