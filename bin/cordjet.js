#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const pkg = require('../package.json');
const tools = require('../src/index.js');

const { parseArgv, formatTable, formatBox, formatKeyValue, ansi } = tools.cli;

function printHelp() {
  console.log(formatBox([
    `${ansi.bold(`cordjet v${pkg.version}`)} — Rapid Discord Bot & Node.js CLI Toolkit`,
    '',
    'Commands:',
    '  init-bot [dir] [--lang de|en]           Scaffold a modern 2026 Discord Bot (discord.js 14.29+)',
    '  init-dashboard [dir] [--lang de|en]     Scaffold All-in-One Bot + Vite 8 Dashboard (Pterodactyl Ready!)',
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
    '  backup <paths...> [--out ./backups]     Create a gzipped SHA-256 verified backup (.cjbak)',
    '  restore <archive> [--to ./restored]     Verify & restore a .cjbak backup archive',
    '  diff <fileA> <fileB>                    Show clean line-by-line diff of two files',
    '  badge <label> <value> [--color 57F287]  Generate a crisp SVG status badge',
    '  terminal                                Launch the interactive dev terminal'
  ], { title: 'CORDJET CLI', borderColor: 'cyan' }));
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

function scaffoldDashboard(targetDir, locale = 'de') {
  const dir = path.resolve(process.cwd(), targetDir || 'my-bot-dashboard');
  const appName = path.basename(dir).toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'my-bot-dashboard';

  fs.mkdirSync(path.join(dir, 'commands'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'events'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'dashboard', 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });

  const rootPkg = {
    name: appName,
    version: '1.0.0',
    private: true,
    main: 'index.js',
    scripts: {
      start: 'node index.js',
      build: 'vite build dashboard',
      'start:pterodactyl': 'npm run build && node index.js',
      dev: 'node scripts/dev.js'
    },
    dependencies: {
      'discord.js': '^14.29.0',
      [pkg.name]: `^${pkg.version}`
    },
    devDependencies: {
      vite: '^8.4.6'
    },
    engines: {
      node: '>=22.0.0'
    }
  };

  const envExample = [
    '# Discord Bot & OAuth2 Credentials (https://discord.com/developers/applications)',
    'DISCORD_TOKEN=your_bot_token_here',
    'DISCORD_CLIENT_ID=your_application_client_id',
    'DISCORD_CLIENT_SECRET=your_oauth2_client_secret',
    '# OAuth2 Callback URL (add this EXACT URL under OAuth2 -> Redirects in Discord Developer Portal!)',
    'DISCORD_REDIRECT_URI=http://localhost:3000/auth/callback',
    '# Strong random secret for AES-256-GCM encrypted session cookies (generate with: npx cordjet token)',
    'SESSION_SECRET=change_me_to_a_long_random_secret_string',
    '# Optional: Dev guild for instant slash command sync',
    'DEV_GUILD_ID=',
    '# Port: Pterodactyl automatically injects SERVER_PORT!',
    'PORT=3000',
    ''
  ].join('\n');

  const indexJs = `'use strict';

const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');
const {
  env,
  store,
  discordBot,
  discordAuth,
  dashboard,
  validator,
  logger
} = require('${pkg.name}');

env.loadEnvFile();
const config = env.validateEnv({
  DISCORD_TOKEN: env.discordToken(),
  DISCORD_CLIENT_ID: env.snowflake(),
  DISCORD_CLIENT_SECRET: env.string({ minLength: 10 }).secret(),
  DISCORD_REDIRECT_URI: env.url().optional(),
  SESSION_SECRET: env.string({ minLength: 16 }).secret(),
  DEV_GUILD_ID: env.snowflake().optional()
});

// Crash-safe atomic JSON database shared live between Bot and Web Dashboard!
const db = store.createStore(path.join(__dirname, 'data', 'dashboard.json'), {
  defaults: { guilds: {}, audit: {} }
});

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const bot = discordBot.createBot({
  client,
  store: db,
  locale: '${locale}',
  commandsDir: path.join(__dirname, 'commands'),
  eventsDir: path.join(__dirname, 'events'),
  autoDeploy: true,
  deployOptions: {
    clientId: config.DISCORD_CLIENT_ID,
    guildId: config.DEV_GUILD_ID,
    cacheFile: path.join(__dirname, 'data', '.command-deploy-cache.json')
  }
});

// Zero-dep Discord OAuth2 + PKCE S256 + AES-256-GCM HttpOnly Sessions
const auth = discordAuth.createDiscordAuth({
  clientId: config.DISCORD_CLIENT_ID,
  clientSecret: config.DISCORD_CLIENT_SECRET,
  redirectUri: config.DISCORD_REDIRECT_URI,
  sessionSecret: config.SESSION_SECRET
});

// Validate incoming guild settings from Web Dashboard
const { v } = validator;
const GuildSettingsSchema = v.object({
  prefix: v.string().trim().min(1).max(5).default('!'),
  welcomeMessage: v.string().max(300).default('Willkommen auf dem Server!'),
  welcomeChannelId: v.string().optional(),
  modLogsEnabled: v.boolean().default(false)
});

// All-in-One Server: Vite dist/ SPA + REST API + Discord OAuth2 + Live SSE + Health on ONE single Pterodactyl port!
const web = dashboard.createDashboardServer({
  title: '${appName}',
  client,
  bot,
  auth,
  store: db,
  distDir: path.join(__dirname, 'dashboard', 'dist'),
  validateSettings: (body) => GuildSettingsSchema.parse(body)
});

// Single-process launcher for Pterodactyl Panel (binds automatically to SERVER_PORT / PORT)
dashboard.startBotWithDashboard({
  bot,
  dashboard: web,
  token: config.DISCORD_TOKEN
}).catch((err) => {
  logger.fatal(err, 'BOOT');
  process.exit(1);
});
`;

  const devRunnerJs = `'use strict';

const { spawn } = require('child_process');

// Zero-dependency dual dev runner: starts Bot+API (port 3000) and Vite 8 HMR (port 5173) together
const children = [
  spawn(process.execPath, ['--watch', 'index.js'], { stdio: 'inherit' }),
  spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'dashboard'], { stdio: 'inherit' })
];

function shutdown() {
  for (const child of children) child.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
`;

  const pingCmd = `'use strict';

const { discordBot, discordComponents: ui } = require('${pkg.name}');

module.exports = discordBot.defineCommand({
  name: 'ping',
  description: '${locale === 'de' ? 'Zeigt Latenz und Live-Dashboard-Status' : 'Shows latency and live dashboard status'}',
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

  const settingsCmd = `'use strict';

const { discordBot, discordComponents: ui } = require('${pkg.name}');

module.exports = discordBot.defineCommand({
  name: 'settings',
  description: '${locale === 'de' ? 'Zeigt die im Web-Dashboard gespeicherten Server-Einstellungen' : 'Displays server settings configured via the web dashboard'}',
  guildOnly: true,
  async run(ctx) {
    const cfg = ctx.store.get(\`guilds.\${ctx.guild.id}\`, {
      prefix: '!',
      welcomeMessage: 'Willkommen auf dem Server!',
      modLogsEnabled: false
    });
    await ctx.reply(ui.v2Message([
      ui.container([
        ui.text(\`### ⚙️ Einstellungen für **\${ctx.guild.name}**\`),
        ui.separator(),
        ui.text(\`Prefix: \\\`\${cfg.prefix}\\\`\\nMod-Logs: **\${cfg.modLogsEnabled ? 'Aktiv' : 'Aus'}**\\nWillkommen: \${cfg.welcomeMessage}\`)
      ], { color: 'Green' })
    ], { ephemeral: true }));
  }
});
`;

  const readyEvent = `'use strict';

const { discordBot } = require('${pkg.name}');

module.exports = discordBot.defineEvent({
  name: 'clientReady',
  once: true,
  run(client, { logger }) {
    logger.success(\`Bot online als \${client.user.tag} auf \${client.guilds.cache.size} Server(n).\`, 'DISCORD');
  }
});
`;

  const viteConfig = tools.dashboard.generateViteConfig({ apiPort: 3000, outDir: 'dist' });

  const indexHtml = `<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${appName} — Discord Bot Dashboard</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`;

  const styleCss = `:root {
  color-scheme: dark;
  --bg: #0f1117;
  --card: #181b25;
  --border: #2a2f42;
  --text: #eef1f7;
  --muted: #9aa3ba;
  --accent: #5865f2;
  --success: #57f287;
}
* { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }
body { margin: 0; background: var(--bg); color: var(--text); min-height: 100vh; }
.wrap { max-width: 1040px; margin: 0 auto; padding: 28px 20px; }
header { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 24px; }
.btn { background: var(--accent); color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 600; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 8px; }
.btn.secondary { background: #262b3d; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin-bottom: 24px; }
.card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px; }
.label { color: var(--muted); font-size: 13px; margin-bottom: 6px; }
.value { font-size: 24px; font-weight: 700; }
.guilds { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.guild-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
input, textarea { width: 100%; background: #10131b; color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 10px; margin: 6px 0 14px; }
.badge { font-size: 12px; padding: 3px 8px; border-radius: 999px; background: rgba(87,242,135,.15); color: var(--success); }
`;

  const mainJs = `import './style.css';

const state = { user: null, stats: null, guilds: [], selectedGuild: null, settings: null, audit: [] };
const app = document.querySelector('#app');

async function api(path, options) {
  const res = await fetch(path, { credentials: 'include', ...options });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

function render() {
  const s = state.stats;
  app.innerHTML = \`
    <div class="wrap">
      <header>
        <div>
          <h1 style="margin:0">${appName}</h1>
          <div class="label">\${s ? \`\${s.bot.tag} · \${s.hosting.provider.toUpperCase()} Single-Port Mode\` : 'Verbinde...'}</div>
        </div>
        <div>
          \${state.user
            ? \`<span style="margin-right:12px">👤 \${state.user.globalName}</span><a class="btn secondary" href="/auth/logout">Logout</a>\`
            : \`<a class="btn" href="/auth/login">Mit Discord einloggen</a>\`}
        </div>
      </header>

      <div class="grid">
        <div class="card"><div class="label">Status</div><div class="value">\${s?.bot.online ? '🟢 Online' : '🔴 Offline'}</div></div>
        <div class="card"><div class="label">Server</div><div class="value">\${s?.bot.guilds ?? '-'}</div></div>
        <div class="card"><div class="label">Gateway Ping</div><div class="value">\${s?.bot.pingMs ?? '-'} ms</div></div>
        <div class="card"><div class="label">RAM (Heap)</div><div class="value">\${s?.system.memory.heapUsedFormatted ?? '-'}</div></div>
      </div>

      \${!state.user ? \`
        <div class="card">
          <h3>Discord OAuth2 Login</h3>
          <p class="label">Melde dich mit deinem Discord-Account an, um deine Server in Echtzeit zu verwalten.</p>
          <a class="btn" href="/auth/login">Jetzt mit Discord anmelden</a>
        </div>
      \` : state.selectedGuild ? \`
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
            <h2 style="margin:0">⚙️ \${state.selectedGuild.name}</h2>
            <button class="btn secondary" id="backBtn">← Zurück</button>
          </div>
          <form id="settingsForm">
            <label class="label">Prefix</label>
            <input name="prefix" value="\${state.settings?.prefix || '!'}" maxlength="5" required />
            <label class="label">Willkommensnachricht</label>
            <textarea name="welcomeMessage" rows="3">\${state.settings?.welcomeMessage || ''}</textarea>
            <label style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
              <input type="checkbox" name="modLogsEnabled" style="width:auto;margin:0" \${state.settings?.modLogsEnabled ? 'checked' : ''} />
              Mod-Logs aktivieren
            </label>
            <button class="btn" type="submit">Speichern</button>
            <span id="saveMsg" style="margin-left:12px" class="label"></span>
          </form>
          \${state.audit.length ? \`
            <hr style="border-color:var(--border);margin:20px 0" />
            <h4>Letzte Änderungen (Audit Log)</h4>
            \${state.audit.slice(0, 5).map(a => \`<div class="label">\${new Date(a.timestamp).toLocaleString()} — <b>\${a.username}</b>: \${a.action}</div>\`).join('')}
          \` : ''}
        </div>
      \` : \`
        <h2>Deine verwaltbaren Server (\${state.guilds.length})</h2>
        <div class="guilds">
          \${state.guilds.map(g => \`
            <div class="card guild-row">
              <div>
                <div style="font-weight:600">\${g.name}</div>
                <div class="label">\${g.botInGuild ? '<span class="badge">Bot aktiv</span>' : 'Noch nicht eingeladen'}</div>
              </div>
              \${g.botInGuild
                ? \`<button class="btn" data-manage="\${g.id}">Verwalten</button>\`
                : \`<a class="btn secondary" href="\${g.inviteUrl}" target="_blank">Einladen</a>\`}
            </div>
          \`).join('')}
        </div>
      \`}
    </div>
  \`;

  document.querySelectorAll('[data-manage]').forEach((btn) => {
    btn.addEventListener('click', () => openGuild(btn.dataset.manage));
  });
  document.querySelector('#backBtn')?.addEventListener('click', () => {
    state.selectedGuild = null;
    render();
  });
  document.querySelector('#settingsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      prefix: fd.get('prefix'),
      welcomeMessage: fd.get('welcomeMessage'),
      modLogsEnabled: fd.get('modLogsEnabled') === 'on'
    };
    const res = await api(\`/api/guilds/\${state.selectedGuild.id}/settings\`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    state.settings = res.settings;
    state.audit.unshift(res.audit);
    render();
    const msg = document.querySelector('#saveMsg');
    if (msg) msg.textContent = '✅ Gespeichert!';
  });
}

async function openGuild(guildId) {
  const data = await api(\`/api/guilds/\${guildId}\`);
  const audit = await api(\`/api/guilds/\${guildId}/audit\`);
  state.selectedGuild = state.guilds.find((g) => g.id === guildId) || data.guild;
  state.settings = data.settings;
  state.audit = audit.entries || [];
  render();
}

async function boot() {
  const me = await api('/auth/me');
  state.user = me.authenticated ? me.user : null;
  state.stats = await api('/api/stats');
  if (state.user) {
    const g = await api('/api/guilds');
    state.guilds = g.guilds || [];
  }
  render();

  // Real-time SSE live stats & settings updates (zero Socket.io needed!)
  const sse = new EventSource('/api/events');
  sse.addEventListener('stats', (e) => {
    state.stats = JSON.parse(e.data);
    if (!state.selectedGuild) render();
  });
}

boot();
`;

  const pterodactylGuide = `# Pterodactyl Deployment Guide (All-in-One: Bot + Vite Dashboard)

Dieses Projekt läuft **komplett in einem einzigen Container, einem Prozess und auf einem einzigen Pterodactyl-Port (\`SERVER_PORT\`)**.

## 1. Dateien auf den Pterodactyl-Server laden
- Lade das Projekt per SFTP oder Git in deinen Pterodactyl-Server hoch.
- Wähle ein **Node.js 22+ Egg** (Node 22 / 24 / 26 LTS).

## 2. Startup Command setzen
\`\`\`bash
npm install && npm run build && npm start
\`\`\`
*(Oder einmalig \`npm run build\` ausführen und danach nur \`node index.js\` starten.)*

## 3. Umgebungsvariablen (\`.env\` oder Pterodactyl Startup-Variablen)
- \`DISCORD_TOKEN\`: Dein Bot-Token
- \`DISCORD_CLIENT_ID\`: Deine Discord Application Client ID
- \`DISCORD_CLIENT_SECRET\`: Dein OAuth2 Client Secret
- \`DISCORD_REDIRECT_URI\`: \`http://<DEINE-SERVER-IP>:<DEIN-PTERODACTYL-PORT>/auth/callback\` (oder deine Domain mit \`https://\`)
- \`SESSION_SECRET\`: Langes Zufalls-Secret (\`npx cordjet token\`)

> **Wichtig:** Trage exakt deine \`DISCORD_REDIRECT_URI\` im Discord Developer Portal unter **OAuth2 → Redirects** ein!
> \`SERVER_PORT\` wird von Pterodactyl automatisch gesetzt — der Server bindet automatisch auf \`0.0.0.0:$SERVER_PORT\`.
`;

  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(rootPkg, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, '.env.example'), envExample);
  fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n.env\ndashboard/dist/\ndata/\n');
  fs.writeFileSync(path.join(dir, 'index.js'), indexJs);
  fs.writeFileSync(path.join(dir, 'PTERODACTYL.md'), pterodactylGuide);
  fs.writeFileSync(path.join(dir, 'scripts', 'dev.js'), devRunnerJs);
  fs.writeFileSync(path.join(dir, 'commands', 'ping.js'), pingCmd);
  fs.writeFileSync(path.join(dir, 'commands', 'settings.js'), settingsCmd);
  fs.writeFileSync(path.join(dir, 'events', 'ready.js'), readyEvent);
  fs.writeFileSync(path.join(dir, 'dashboard', 'vite.config.js'), viteConfig);
  fs.writeFileSync(path.join(dir, 'dashboard', 'index.html'), indexHtml);
  fs.writeFileSync(path.join(dir, 'dashboard', 'src', 'style.css'), styleCss);
  fs.writeFileSync(path.join(dir, 'dashboard', 'src', 'main.js'), mainJs);

  return {
    dir,
    appName,
    files: [
      'package.json',
      '.env.example',
      '.gitignore',
      'index.js',
      'PTERODACTYL.md',
      'scripts/dev.js',
      'commands/ping.js',
      'commands/settings.js',
      'events/ready.js',
      'dashboard/vite.config.js',
      'dashboard/index.html',
      'dashboard/src/style.css',
      'dashboard/src/main.js'
    ]
  };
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

    case 'init-dashboard': {
      const created = scaffoldDashboard(positionals[1], flags.lang === 'en' ? 'en' : 'de');
      if (flags.json) {
        console.log(JSON.stringify(created, null, 2));
      } else {
        console.log(formatBox([
          `All-in-One Bot + Vite 8 Dashboard created at: ${created.dir}`,
          '',
          'Files generated:',
          ...created.files.map((f) => `  ✓ ${f}`),
          '',
          'Local Dev (Bot + Vite HMR):',
          `  cd ${path.basename(created.dir)} && cp .env.example .env && npm install && npm run dev`,
          '',
          'Pterodactyl Production (Single Process, Single SERVER_PORT):',
          '  npm install && npm run build && npm start'
        ], { title: 'PTERODACTYL BOT + VITE DASHBOARD SCAFFOLDED', borderColor: 'magenta' }));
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
        console.error('Usage: cordjet discord-error <code> | search <query>');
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
        console.error('Usage: cordjet snowflake <id>');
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
        console.error('Usage: cordjet permissions <bitfield>');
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
        console.error('Usage: cordjet cron "<min hour dom month dow>" [--count 5]');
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
        console.error('Usage: cordjet hash <text> [--alg sha256]');
        process.exitCode = 1;
        return;
      }
      console.log(tools.cryptoUtils.hash(text, flags.alg || 'sha256'));
      break;
    }

    case 'backup': {
      const sources = positionals.slice(1);
      if (sources.length === 0) {
        console.error('Usage: cordjet backup <paths...> [--out ./backups] [--prefix backup] [--key <secret>] [--keep 7]');
        process.exitCode = 1;
        return;
      }
      const res = tools.backup.createBackup({
        sources,
        outputDir: flags.out || './backups',
        prefix: flags.prefix || 'backup',
        encryptKey: flags.key || undefined,
        retentionCount: flags.keep ? Number.parseInt(flags.keep, 10) : undefined
      });
      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(formatBox(formatKeyValue({
          Archive: res.archivePath,
          Files: res.fileCount,
          Compressed: res.compressedFormatted,
          Encrypted: res.encrypted ? 'Yes (AES-256-GCM)' : 'No'
        }), { title: 'BACKUP CREATED', borderColor: 'green' }));
      }
      break;
    }

    case 'restore': {
      const archive = positionals[1];
      if (!archive) {
        console.error('Usage: cordjet restore <archive.cjbak> [--to ./restored] [--key <secret>]');
        process.exitCode = 1;
        return;
      }
      const res = tools.backup.restoreBackup(archive, {
        targetDir: flags.to || './restored',
        encryptKey: flags.key || undefined
      });
      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(formatBox([
          `Restored ${res.restored.length} file(s) to ${res.targetDir}`,
          ...res.restored.slice(0, 15).map((f) => `  ✓ ${f}`)
        ], { title: 'BACKUP RESTORED', borderColor: 'cyan' }));
      }
      break;
    }

    case 'diff': {
      const [fileA, fileB] = positionals.slice(1);
      if (!fileA || !fileB) {
        console.error('Usage: cordjet diff <fileA> <fileB>');
        process.exitCode = 1;
        return;
      }
      const a = fs.readFileSync(path.resolve(fileA), 'utf8');
      const b = fs.readFileSync(path.resolve(fileB), 'utf8');
      console.log(tools.text.formatDiff(a, b));
      break;
    }

    case 'badge': {
      const [label, value] = positionals.slice(1);
      if (!label || !value) {
        console.error('Usage: cordjet badge <label> <value> [--color 57F287]');
        process.exitCode = 1;
        return;
      }
      console.log(tools.cards.renderBadge({ label, value, color: flags.color || '#57F287' }));
      break;
    }

    case 'terminal': {
      tools.terminal.initTerminal();
      break;
    }

    default:
      console.error(`Unknown command: "${command}". Run "cordjet --help" for usage.`);
      process.exitCode = 1;
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
}
