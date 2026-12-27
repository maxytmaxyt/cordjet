#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');
const tools = require('../src/index.js');

const { parseArgv, formatTable, formatBox, formatKeyValue, ansi } = tools.cli;

function printHelp() {
  console.log(formatBox([
    `${ansi.bold(`max-tools v${pkg.version}`)} — Rapid Discord Bot & Node.js CLI Toolkit`,
    '',
    'Commands:',
    '  init-bot [dir] [--lang de|en]           Scaffold a modern 2026 Discord Bot (discord.js 14.29+)',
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
  ], { title: 'MAX-TOOLS CLI', borderColor: 'cyan' }));
}

function scaffoldBot(targetDir, locale = 'de') {
  const dir = path.resolve(process.cwd(), targetDir || 'my-discord-bot');
  const botName = path.basename(dir).toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'my-discord-bot';

  fs.mkdirSync(path.join(dir, 'commands'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'events'), { recursive: true });

  const botPkg = {
    name: botName,
    version: '1.0.0',
    private: true,
    main: 'index.js',
    scripts: {
      start: 'node index.js',
      dev: 'node --watch index.js',
      deploy: 'node deploy.js'
    },
    dependencies: {
      'discord.js': '^14.29.0',
      [pkg.name]: `^${pkg.version}`
    },
    engines: {
      node: '>=22.0.0'
    }
  };

  const envExample = [
    '# Discord Bot Credentials (https://discord.com/developers/applications)',
    'DISCORD_TOKEN=your_bot_token_here',
    'DISCORD_CLIENT_ID=your_application_client_id',
    '# Optional: instant guild slash command sync during development',
    'DEV_GUILD_ID=',
    'LOG_LEVEL=info',
    ''
  ].join('\n');

  const indexJs = `'use strict';

const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');
const { env, discordBot, logger } = require('${pkg.name}');

env.loadEnvFile();
const config = env.validateEnv({
  DISCORD_TOKEN: env.discordToken(),
  DISCORD_CLIENT_ID: env.snowflake(),
  DEV_GUILD_ID: env.snowflake().optional()
});

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const bot = discordBot.createBot({
  client,
  locale: '${locale}',
  commandsDir: path.join(__dirname, 'commands'),
  eventsDir: path.join(__dirname, 'events'),
  autoDeploy: true,
  deployOptions: {
    clientId: config.DISCORD_CLIENT_ID,
    guildId: config.DEV_GUILD_ID,
    cacheFile: path.join(__dirname, '.command-deploy-cache.json')
  }
});

bot.start(config.DISCORD_TOKEN).catch((err) => {
  logger.fatal(err, 'BOOT');
  process.exit(1);
});
`;

  const pingCmd = `'use strict';

const { discordBot, discordComponents: ui } = require('${pkg.name}');

module.exports = discordBot.defineCommand({
  name: 'ping',
  description: '${locale === 'de' ? 'Zeigt die aktuelle Bot-Latenz im modernen Components-V2-Design' : 'Shows current bot latency using Discord Components V2'}',
  cooldown: '3s',
  async run(ctx) {
    const ping = Math.max(0, Math.round(ctx.client.ws.ping));
    await ctx.reply(ui.v2Message([
      ui.container([
        ui.text('### 🏓 Pong!'),
        ui.separator(),
        ui.text(\`Gateway Ping: **\${ping}ms** · Node **\${process.version}**\`)
      ], { color: 'Blurple' })
    ], { ephemeral: true }));
  }
});
`;

  const demoCmd = `'use strict';

const { discordBot } = require('${pkg.name}');

module.exports = discordBot.defineCommand({
  name: 'demo',
  description: '${locale === 'de' ? 'Demonstriert 1-Zeilen Confirm, Pagination & Modals' : 'Demonstrates 1-line Confirm, Pagination & Modals'}',
  subcommands: {
    confirm: {
      description: '${locale === 'de' ? 'Testet einen 1-Zeilen Bestätigungsdialog' : 'Tests a 1-line confirmation dialog'}',
      async run(ctx) {
        const ok = await ctx.confirm('${locale === 'de' ? 'Möchtest du die Demo-Aktion ausführen?' : 'Do you want to run the demo action?'}', { danger: true });
        if (ok) await ctx.success('${locale === 'de' ? 'Bestätigt!' : 'Confirmed!'}', { ephemeral: true });
        else await ctx.info('${locale === 'de' ? 'Abgebrochen.' : 'Cancelled.'}', { ephemeral: true });
      }
    },
    pages: {
      description: '${locale === 'de' ? 'Testet 1-Zeilen Button-Pagination' : 'Tests 1-line button pagination'}',
      async run(ctx) {
        const items = Array.from({ length: 24 }, (_, i) => \`Demo-Eintrag #\${i + 1}\`);
        await ctx.paginateItems(items, { title: 'Demo Liste', perPage: 6 });
      }
    },
    feedback: {
      description: '${locale === 'de' ? 'Testet ein 1-Zeilen Modal-Formular' : 'Tests a 1-line modal form'}',
      async run(ctx) {
        const res = await ctx.promptModal({
          title: 'Feedback',
          fields: [
            { id: 'topic', label: '${locale === 'de' ? 'Thema' : 'Topic'}', style: 'short', required: true },
            { id: 'details', label: '${locale === 'de' ? 'Nachricht' : 'Message'}', style: 'paragraph', required: true }
          ]
        });
        if (res.submitted) {
          await res.submission.reply({ content: \`✅ **\${res.values.topic}**: \${res.values.details}\`, flags: 64 });
        }
      }
    }
  }
});
`;

  const readyEvent = `'use strict';

const { discordBot } = require('${pkg.name}');

module.exports = discordBot.defineEvent({
  name: 'clientReady',
  once: true,
  run(client, { logger }) {
    logger.success(\`Eingeloggt als \${client.user.tag} auf \${client.guilds.cache.size} Server(n)!\`, 'READY');
  }
});
`;

  const deployJs = `'use strict';

const path = require('path');
const { env, discordBot, logger } = require('${pkg.name}');

env.loadEnvFile();
const config = env.validateEnv({
  DISCORD_TOKEN: env.discordToken(),
  DISCORD_CLIENT_ID: env.snowflake(),
  DEV_GUILD_ID: env.snowflake().optional()
});

(async () => {
  const commands = await discordBot.loadCommandsFromDir(path.join(__dirname, 'commands'));
  const res = await discordBot.deployCommands({
    token: config.DISCORD_TOKEN,
    clientId: config.DISCORD_CLIENT_ID,
    guildId: config.DEV_GUILD_ID,
    commands,
    force: true
  });
  logger.success(\`Deployed \${res.count} slash command(s) successfully.\`, 'DEPLOY');
})();
`;

  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(botPkg, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, '.env.example'), envExample);
  fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n.env\n.command-deploy-cache.json\n');
  fs.writeFileSync(path.join(dir, 'index.js'), indexJs);
  fs.writeFileSync(path.join(dir, 'deploy.js'), deployJs);
  fs.writeFileSync(path.join(dir, 'commands', 'ping.js'), pingCmd);
  fs.writeFileSync(path.join(dir, 'commands', 'demo.js'), demoCmd);
  fs.writeFileSync(path.join(dir, 'events', 'ready.js'), readyEvent);

  return { dir, botName, files: ['package.json', '.env.example', '.gitignore', 'index.js', 'deploy.js', 'commands/ping.js', 'commands/demo.js', 'events/ready.js'] };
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
    case 'init-bot': {
      const created = scaffoldBot(positionals[1], flags.lang === 'en' ? 'en' : 'de');
      if (flags.json) {
        console.log(JSON.stringify(created, null, 2));
      } else {
        console.log(formatBox([
          `Bot project created at: ${created.dir}`,
          '',
          'Files generated:',
          ...created.files.map((f) => `  ✓ ${f}`),
          '',
          'Next steps:',
          `  cd ${path.basename(created.dir)}`,
          '  cp .env.example .env',
          '  npm install && npm run dev'
        ], { title: 'RAPID DISCORD BOT SCAFFOLDED', borderColor: 'green' }));
      }
      break;
    }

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
