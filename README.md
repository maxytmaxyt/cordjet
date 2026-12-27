# max-private-npm-package

> **All-in-One Zero-Dependency Rapid Discord Bot, Vite 8 Web Dashboard & Pterodactyl Toolkit (v2.2.0)**
> 25 Module + `max-tools` CLI · Discord.js v14.29+ & Components V2 · Vite 8 + Pterodactyl Single-Port Ready · Discord OAuth2 + PKCE S256 · Node 22/24/26 LTS · 0 Runtime-Dependencies

[![Node.js](https://img.shields.io/badge/node-%3E%3D22.0.0%20LTS-brightgreen.svg)](https://nodejs.org)
[![Discord.js](https://img.shields.io/badge/discord.js-14.29%2B%20%26%20Components%20V2-5865F2.svg)](https://discord.js.org)
[![Vite 8 + Pterodactyl](https://img.shields.io/badge/Pterodactyl%20%2B%20Vite%208-Single--Port%20All--in--One-646CFF.svg)](#pterodactyl--vite-8-web-dashboard-in-einem-prozess)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

---

## Pterodactyl + Vite 8 Web Dashboard in EINEM Prozess (1 Port!)

Auf einem **Pterodactyl-Server** hast du genau **1 Container, 1 Startup-Command und 1 Port (`SERVER_PORT`)**. Normalerweise brauchst du Express, Passport, Redis, Socket.io, Nginx und 2 Prozesse — mit `discord-auth` & `dashboard` läuft **alles in einem einzigen Node-Prozess ohne externe Dependencies**:

- **Ein Befehl erstellt dein fertiges Bot + Vite-8-Dashboard-Projekt:**
```bash
npx max-tools init-dashboard mein-bot-dashboard
cd mein-bot-dashboard && cp .env.example .env
npm install
npm run dev                     # Lokal: Bot + API + Vite 8 HMR gleichzeitig!
npm run build && npm start      # Pterodactyl: baut Vite -> dist/ & startet alles auf SERVER_PORT!
```

### Alles auf einem Port (`0.0.0.0:$SERVER_PORT`) — ~25 Zeilen Code:
```js
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');
const { store, discordBot, discordAuth, dashboard } = require('max-private-npm-package');

const db = store.createStore('./data/bot.json');
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const bot = discordBot.createBot({
  client,
  store: db,
  locale: 'de',
  commandsDir: path.join(__dirname, 'commands'),
  autoDeploy: true
});

// Zero-Dep Discord OAuth2 + PKCE S256 + AES-256-GCM HttpOnly Sessions + gecachte Guilds
const auth = discordAuth.createDiscordAuth({
  clientId: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  redirectUri: process.env.DISCORD_REDIRECT_URI,
  sessionSecret: process.env.SESSION_SECRET
});

// Liefert gebautes Vite dist/ (Gzip + SPA Fallback), /auth/*, /api/stats, /api/guilds,
// /api/guilds/:id/settings (+ Audit-Log & MANAGE_GUILD Guard), Live-SSE /api/events & /health!
const web = dashboard.createDashboardServer({
  client,
  bot,
  auth,
  store: db,
  distDir: path.join(__dirname, 'dashboard', 'dist')
});

// Startet Bot + Web-Dashboard gemeinsam mit automatischer Pterodactyl SERVER_PORT-Erkennung
dashboard.startBotWithDashboard({ bot, dashboard: web, token: process.env.DISCORD_TOKEN });
```

---

## Discord-Bots 10x schneller bauen (80–90 % weniger Code!)

```bash
npx max-tools init-bot mein-bot
```

| Aufgabe | Standard `discord.js` + Express | Mit diesem Toolkit |
| --- | --- | --- |
| Bot + Vite Dashboard auf Pterodactyl | ~400 Zeilen + Express/Passport/Nginx | **~25 Zeilen** (`createDashboardServer` + `startBotWithDashboard`) |
| Discord OAuth2 + PKCE + Sessions + Guild-Filter | ~250 Zeilen + Redis/Passport | **1 Aufruf** (`createDiscordAuth`) |
| Live Bot-Stats ans Dashboard | Socket.io Setup (~100 Zeilen) | **Eingebautes Live-SSE (`/api/events`)** |
| Slash Command + Optionen + Guards | ~55 Zeilen | **~10 Zeilen** (`defineCommand`) |
| REST Command Deploy + Diff-Check | ~80 Zeilen | **1 Aufruf** (`deployCommands` / `autoDeploy`) |
| `interactionCreate` + Cooldowns + Permissions | ~180 Zeilen | **1 Aufruf** (`createBot`) |
| Button-Pagination / Confirm / Modal | je ~70–120 Zeilen | **1 Zeile** (`ctx.paginateItems`, `ctx.confirm`, `ctx.promptModal`) |
| Discord Components V2 Karte | ~50 Zeilen rohes JSON | **5 Zeilen** (`ui.v2Message([ui.container(...)])`) |

---

## Installation

```bash
npm install max-private-npm-package
# oder direkt von GitHub:
npm install github:maxytmaxyt/max-private-npm-package
```

---

## Alle 25 Module im Überblick

### Web Dashboard, Auth & Pterodactyl
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`dashboard`** | `/dashboard` | All-in-One **Pterodactyl (`SERVER_PORT`) + Vite 8 SPA** Server (Gzip, Immutable Assets, SPA Fallback), Mini-Router, `/api/stats`, `/api/guilds`, Settings-API + **Audit-Log**, **Live-SSE (`/api/events`)**, CSRF/RateLimit, `/health` & `/metrics` |
| **`discordAuth`** | `/discord-auth` | Zero-Dep **Discord OAuth2 + PKCE (S256)**, CSRF `state`, **AES-256-GCM HttpOnly Sessions**, Auto-Token-Refresh, Rate-Limit-sicher gecachte Guilds, `filterManageableGuilds()` & `canManageGuild()` IDOR-Schutz |

### Rapid Discord Bot Toolkit
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`discordBot`** | `/discord-bot` | `defineCommand`, `defineEvent`, `createBot`, Zero-Dep REST v10 `deployCommands` (SHA-256 Diff-Cache) & rekursiver CJS/ESM Auto-Loader |
| **`discordComponents`** | `/discord-components` | **Discord Components V2** (`container`, `section`, `text`, `thumbnail`, `gallery`, `separator`, `file`, `v2Message`), Buttons/Selects, 2026 **Modal Labels (`type: 18`)**, `encodeCustomId` & `ComponentRouter` |
| **`discordInteractions`** | `/discord-interactions` | 1-Zeilen `smartReply`, `replySuccess`/`Error`/`Warn`/`Info`, `confirm()`, `paginate()`, `paginateItems()`, `promptModal()` & `selectPrompt()` |
| **`discordError`** | `/discord-errors` | **170+ Discord REST Codes**, Gateway Close Codes (`4000–4014`), HTTP Codes, rekursiver **`50035` Form-Error-Parser**, DE/EN Fix-Hints, `attachClient(client)`, Stats & Throttling |
| **`discordUtils`** | `/discord-utils` | Snowflakes, BigInt-Permissions, Markdown & `<t:...:R>` Timestamps, Code-Block-sicheres `splitMessage`, `validateEmbed`, CDN-URLs, Farben & Token-Inspector |
| **`webhook`** | `/webhook` | Discord Webhook Client mit automatischem `429 Retry-After`, `EmbedBuilder`, Auto-Split, Edit/Delete & Logger-Transport |
| **`cooldown`** | `/cooldown` | `CooldownManager` (mit Owner-Bypass), Sliding-Window `RateLimiter` & `ConcurrencyLimiter` (Semaphore) |

### Core Logging, Terminal, Monitoring & Storage
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`logger`** | `/logger` | Strukturierter Logger mit Levels, JSON/Pretty/Compact, Child-Loggern, Auto-Secret-Redaction, File-Rotation, Spinner, Progressbar, Box, Table & History |
| **`terminal`** | `/terminal` | Interaktive Dev-Konsole mit Built-in Commands (`status`, `memory`, `env`, `logs`, `errors`, `checks`), Custom-Commands, Tab-Autocomplete & Security-Filter |
| **`runtimeChecks`** | `/runtime-checks` | Synchrone & asynchrone Preflight-Checks (Node, Exports, `.env`, Speicher, Pfade, Ports, DNS, Secret-Hygiene, Custom Plugins, ANSI/JSON/Markdown) |
| **`health`** | `/health` | `SystemMonitor` (CPU, RAM, Event-Loop-Lag), `HealthRegistry`, `MetricsRegistry` (JSON & Prometheus) & HTTP-Server |
| **`lifecycle`** | `/lifecycle` | Priorisierter Graceful-Shutdown-Manager (`SIGINT`/`SIGTERM`, Timeout-Guard) & `watchMemory`-Watchdog |
| **`env`** | `/env` | `.env`-Parser (Multiline, `${VAR}` Interpolation), typisierter Schema-Validator (`validateEnv`) & `.env.example`-Generator |
| **`cache`** | `/cache` | O(1) LRU + TTL Cache mit Stampede-Schutz (`getOrSet`), Prefix/Tag-Invalidierung, Stats & `memoize` |
| **`store`** | `/store` | Absturzsichere atomare JSON-Datenbank (Tempfile + `fsync` + `rename`), `.bak`-Recovery, Dot-Paths, Namespaces & optionale AES-256-GCM-Verschlüsselung |
| **`asyncUtils`** | `/async-utils` | `retry` (Exponential Backoff + Jitter + `AbortSignal`), `withTimeout`, `CircuitBreaker`, `AsyncQueue`, `mapConcurrent`, `batch`, `debounce`, `throttle`, `safeTry` |
| **`scheduler`** | `/scheduler` | 5-Feld Cron-Parser (`*/5`, `MON-FRI`, `@daily`, `getNextRuns`) + `Scheduler` für Cron-, Intervall- & One-Shot-Jobs |
| **`cryptoUtils`** | `/crypto-utils` | AES-256-GCM `encrypt`/`decrypt`, gesalzener `scrypt`-Passwort-Hash, Timing-Safe HMAC, signierte Ablauf-Tokens, `randomId`, `uuid`, `redactSecrets` |
| **`validator`** | `/validator` | Komponierbarer Schema-Validator im Zod-Stil (`v.string().email()`, `v.object()`, `v.array()`, `.snowflake()`, `.refine()`, `.transform()`, `.safeParse()`) |
| **`events`** | `/events` | Async Wildcard `EventBus` (`bot.*`, `discord.**`), Middleware-Pipeline, `waitFor()` & Replay-History |
| **`time`** | `/time` | DE/EN `parseDuration('2 Std 30 Min')`, `formatDuration`, `formatRelativeTime`, `formatBytes` & `Stopwatch` |
| **`http`** | `/http` | Zero-Dep `fetch`-Client mit Timeouts, Auto-Retry, `Retry-After`, Query-Builder, Interceptors & `HttpError` |
| **`cli`** | `/cli` | `parseArgv`, Quote-bewusster `tokenizeCommand`, ANSI-Styler (`rgb`/`hex`), Unicode `formatTable`, `formatBox`, `formatTree` & `formatKeyValue` |

---

## CLI: `max-tools`

```bash
npx max-tools init-dashboard mein-panel  # All-in-One Pterodactyl Bot + Vite 8 Dashboard + OAuth2
npx max-tools init-bot mein-bot          # Fertiges 2026 Discord-Bot-Projekt (Components V2)
npx max-tools check --strict             # Runtime-Diagnose
npx max-tools discord-error 50013 -l de  # Discord API & Gateway Fehler erklären
npx max-tools snowflake 175928847299117063
npx max-tools permissions 2147485696
npx max-tools cron "0 9 * * MON-FRI" --count 5
npx max-tools sysinfo
npx max-tools token --bytes 32           # Sicheres SESSION_SECRET generieren
npx max-tools terminal
```

## Entwicklung & Tests

```bash
npm test            # CJS + ESM + Types + alle Unit-Tests + Runtime-Checks
npm run build:esm   # ESM-Wrapper aus src/ neu generieren
npm run pack:dry-run
```

## Lizenz

MIT © Max
