# cordjet

> **All-in-One Zero-Dependency Rapid Discord Bot, Vite 8 Web Dashboard & Pterodactyl Toolkit (v3.1.0)**
> **35 Module** + `cordjet` CLI · Discord.js v14.29+ & Components V2 · Vite 8 + Pterodactyl Single-Port Ready · Discord OAuth2 + PKCE S256 · Node 22/24/26 LTS · **0 Runtime-Dependencies**

[![Node.js](https://img.shields.io/badge/node-%3E%3D22.0.0%20LTS-brightgreen.svg)](https://nodejs.org)
[![Discord.js](https://img.shields.io/badge/discord.js-14.29%2B%20%26%20Components%20V2-5865F2.svg)](https://discord.js.org)
[![Vite 8 + Pterodactyl](https://img.shields.io/badge/Pterodactyl%20%2B%20Vite%208-Single--Port%20All--in--One-646CFF.svg)](#pterodactyl--vite-8-web-dashboard-in-einem-prozess)
[![35 Modules](https://img.shields.io/badge/modules-35%20%280%20deps%29-blue.svg)](#alle-35-module-im-%C3%BCberblick)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

---

## Pterodactyl + Vite 8 Web Dashboard in EINEM Prozess (1 Port!)

```bash
npx cordjet init-dashboard mein-bot-dashboard
cd mein-bot-dashboard && cp .env.example .env
npm install
npm run dev                     # Lokal: Bot + API + Vite 8 HMR gleichzeitig!
npm run build && npm start      # Pterodactyl: baut Vite -> dist/ & startet alles auf SERVER_PORT!
```

```js
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');
const { store, discordBot, discordAuth, dashboard } = require('cordjet');

const db = store.createStore('./data/bot.json');
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const bot = discordBot.createBot({
  client,
  store: db,
  locale: 'de',
  commandsDir: path.join(__dirname, 'commands'),
  autoDeploy: true
});

const auth = discordAuth.createDiscordAuth({
  clientId: process.env.DISCORD_CLIENT_ID,
  clientSecret: process.env.DISCORD_CLIENT_SECRET,
  redirectUri: process.env.DISCORD_REDIRECT_URI,
  sessionSecret: process.env.SESSION_SECRET
});

const web = dashboard.createDashboardServer({
  client,
  bot,
  auth,
  store: db,
  distDir: path.join(__dirname, 'dashboard', 'dist')
});

dashboard.startBotWithDashboard({ bot, dashboard: web, token: process.env.DISCORD_TOKEN });
```

---

## Installation

```bash
npm install cordjet
# oder direkt von GitHub:
npm install github:maxytmaxyt/cordjet
```

---

## Alle 35 Module im Überblick

### Web Dashboard, Auth & Incoming Webhooks
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`dashboard`** | `cordjet/dashboard` | All-in-One **Pterodactyl (`SERVER_PORT`) + Vite 8 SPA** Server (Gzip, Immutable Assets, SPA Fallback), Mini-Router, `/api/stats`, `/api/guilds`, Settings-API + **Audit-Log**, **Live-SSE (`/api/events`)**, CSRF/RateLimit, `/health` & `/metrics` |
| **`discordAuth`** | `cordjet/discord-auth` | Zero-Dep **Discord OAuth2 + PKCE (S256)**, CSRF `state`, **AES-256-GCM HttpOnly Sessions**, Auto-Token-Refresh, Rate-Limit-sicher gecachte Guilds & `canManageGuild()` IDOR-Schutz |
| **`webhooksServer`** | `cordjet/webhooks-server` | Eingehende Webhook-Verifizierung: **GitHub** (`X-Hub-Signature-256`), **Stripe** (Replay-Schutz), **Top.gg** Votes, **Discord Ed25519 HTTP Interactions** & Custom HMAC |
| **`cards`** | `cordjet/cards` | Zero-Dep **SVG-Generator** für Rank-Cards, Welcome-Banner, Stats-Cards, Dashboard-Sparkline-Charts & Live-Status-Badges (kein `node-canvas`/C++ auf Pterodactyl nötig!) |

### Rapid Discord Bot Framework & Community-Systeme
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`discordBot`** | `cordjet/discord-bot` | `defineCommand`, `defineEvent`, `createBot`, Zero-Dep REST v10 `deployCommands` (SHA-256 Diff-Cache) & rekursiver CJS/ESM Auto-Loader |
| **`discordComponents`** | `cordjet/discord-components` | **Discord Components V2** (`container`, `section`, `text`, `thumbnail`, `gallery`, `separator`, `file`, `v2Message`), Buttons/Selects, 2026 **Modal Labels (`type: 18`)**, `encodeCustomId` & `ComponentRouter` |
| **`discordInteractions`** | `cordjet/discord-interactions` | 1-Zeilen `smartReply`, `replySuccess`/`Error`/`Warn`/`Info`, `confirm()`, `paginate()`, `paginateItems()`, `promptModal()` & `selectPrompt()` |
| **`discordError`** | `cordjet/discord-errors` | **170+ Discord REST Codes**, Gateway Close Codes (`4000–4014`), HTTP Codes, rekursiver **`50035` Form-Error-Parser**, DE/EN Fix-Hints, `attachClient(client)`, Stats & Throttling |
| **`discordUtils`** | `cordjet/discord-utils` | Snowflakes, BigInt-Permissions, Markdown & `<t:...:R>` Timestamps, Code-Block-sicheres `splitMessage`, `validateEmbed`, CDN-URLs, Farben & Token-Inspector |
| **`webhook`** | `cordjet/webhook` | Ausgehender Discord Webhook Client mit `429 Retry-After`, `EmbedBuilder`, Auto-Split, Edit/Delete & Logger-Transport |
| **`economy`** | `cordjet/economy` | **Economy-Engine** (Wallet/Bank/Transfers mit Steuer, Daily-Streaks, Shop/Inventory, Leaderboards) + **XP-/Leveling-Engine** (Progressbars, Cooldown & Auto-Rollenbelohnungen) |
| **`moderation`** | `cordjet/moderation` | **ModCaseManager** (`#1`, `#2`, ..., Auto-Warn-Eskalation, Temp-Punishment-Expiry) + **AutoMod `ContentFilter`** (Invites, Phishing-Domains, Leetspeak-Badwords, Mass-Mentions, Caps, Zalgo, Duplicate-Spam) |
| **`tickets`** | `cordjet/tickets` | **TicketManager** (Open/Claim/Close, Max-Tickets-Limit, Prioritäten) + XSS-sicherer Discord Dark-Mode **HTML- & Markdown-Transcript-Generator** |
| **`giveaways`** | `cordjet/giveaways` | Kryptografisch faire CSPRNG-Giveaways (`crypto.randomInt`) mit gewichteten Losen, Reroll, Due-Check & Embed-Formatter |
| **`i18n`** | `cordjet/i18n` | Mehrsprachigkeits-Engine mit Dot-Keys, Interpolation, Pluralisierung, JSON-Loader, Coverage-Report & `forDiscord(interaction)` Auto-Locale |
| **`templates`** | `cordjet/templates` | Sichere Platzhalter-Engine (`{user.mention}`, Filter-Pipes, `{#if}`, `{#each}`) + `buildDiscordPlaceholders()` & Validator |
| **`cooldown`** | `cordjet/cooldown` | `CooldownManager` (mit Owner-Bypass), Sliding-Window `RateLimiter` & `ConcurrencyLimiter` (Semaphore) |

### Storage, Backup, Monitoring, Security & Dev Utilities
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`logger`** | `cordjet/logger` | Strukturierter Logger (Levels, JSON/Pretty/Compact, Child-Logger, Auto-Secret-Redaction, File-Rotation, Spinner, Progressbar, Box, Table & History) |
| **`terminal`** | `cordjet/terminal` | Interaktive Dev-Konsole mit Built-in Commands (`status`, `memory`, `env`, `logs`, `errors`, `checks`), Custom-Commands, Tab-Autocomplete & Security-Filter |
| **`runtimeChecks`** | `cordjet/runtime-checks` | Sync & Async Preflight-Checks (Node, Exports, `.env`, RAM, Pfade, Ports, DNS, Secret-Hygiene, Custom Plugins, ANSI/JSON/Markdown) |
| **`backup`** | `cordjet/backup` | Gzip-komprimierte, SHA-256-verifizierte & optional **AES-256-GCM-verschlüsselte `.cjbak`-Backups** mit Retention-Pruning & Restore |
| **`store`** | `cordjet/store` | Absturzsichere atomare JSON-Datenbank (Tempfile + `fsync` + `rename`), `.bak`-Recovery, Dot-Paths, Namespaces & optionale AES-256-GCM-Verschlüsselung |
| **`cache`** | `cordjet/cache` | O(1) LRU + TTL Cache mit Stampede-Schutz (`getOrSet`), Prefix/Tag-Invalidierung, Stats & `memoize` |
| **`env`** | `cordjet/env` | `.env`-Parser (Multiline, `${VAR}` Interpolation), typisierter Schema-Validator (`validateEnv`) & `.env.example`-Generator |
| **`health`** | `cordjet/health` | `SystemMonitor` (CPU, RAM, Event-Loop-Lag), `HealthRegistry`, `MetricsRegistry` (JSON & Prometheus) & HTTP-Server |
| **`lifecycle`** | `cordjet/lifecycle` | Priorisierter Graceful-Shutdown-Manager (`SIGINT`/`SIGTERM`, Timeout-Guard) & `watchMemory`-Watchdog |
| **`asyncUtils`** | `cordjet/async-utils` | `retry` (Exponential Backoff + Jitter + `AbortSignal`), `withTimeout`, `CircuitBreaker`, `AsyncQueue`, `mapConcurrent`, `batch`, `debounce`, `throttle`, `safeTry` |
| **`scheduler`** | `cordjet/scheduler` | 5-Feld Cron-Parser (`*/5`, `MON-FRI`, `@daily`, `getNextRuns`) + `Scheduler` für Cron-, Intervall- & One-Shot-Jobs |
| **`cryptoUtils`** | `cordjet/crypto-utils` | AES-256-GCM `encrypt`/`decrypt`, gesalzener `scrypt`-Passwort-Hash, Timing-Safe HMAC, signierte Ablauf-Tokens, `randomId`, `uuid`, `redactSecrets` |
| **`validator`** | `cordjet/validator` | Komponierbarer Schema-Validator im Zod-Stil (`v.string().email()`, `v.object()`, `v.array()`, `.snowflake()`, `.refine()`, `.transform()`, `.safeParse()`) |
| **`events`** | `cordjet/events` | Async Wildcard `EventBus` (`bot.*`, `discord.**`), Middleware-Pipeline, `waitFor()` & Replay-History |
| **`text`** | `cordjet/text` | Fuzzy-Search (`levenshtein`, `fuzzySearch`), LCS Line-Diff (`formatDiff`), DE-Slugify (`ä→ae`, `ß→ss`), RFC-4180 CSV (`parseCsv`/`toCsv`), HTML-Escape & Object-Utils |
| **`time`** | `cordjet/time` | DE/EN `parseDuration('2 Std 30 Min')`, `formatDuration`, `formatRelativeTime`, `formatBytes` & `Stopwatch` |
| **`http`** | `cordjet/http` | Zero-Dep `fetch`-Client mit Timeouts, Auto-Retry, `Retry-After`, Query-Builder, Interceptors & `HttpError` |
| **`cli`** | `cordjet/cli` | `parseArgv`, Quote-bewusster `tokenizeCommand`, ANSI-Styler (`rgb`/`hex`), Unicode `formatTable`, `formatBox`, `formatTree` & `formatKeyValue` |

---

## CLI: `cordjet`

```bash
npx cordjet init-dashboard mein-panel   # All-in-One Pterodactyl Bot + Vite 8 Dashboard + OAuth2
npx cordjet init-bot mein-bot           # Fertiges 2026 Discord-Bot-Projekt (Components V2)
npx cordjet backup ./data --out ./baks  # Komprimiertes, SHA-256-verifiziertes Backup erstellen
npx cordjet restore ./baks/x.cjbak      # Backup prüfen & sicher wiederherstellen
npx cordjet diff alt.txt neu.txt        # Sauberer Zeilen-Diff
npx cordjet badge Bot Online --color 57F287 > badge.svg
npx cordjet discord-error 50013 -l de   # Discord API & Gateway Fehler erklären
npx cordjet snowflake 175928847299117063
npx cordjet permissions 2147485696
npx cordjet cron "0 9 * * MON-FRI" --count 5
npx cordjet check --strict
npx cordjet sysinfo
npx cordjet token --bytes 32
npx cordjet terminal
```

## Entwicklung & Tests

```bash
npm test            # CJS + ESM + Types + alle Unit-Tests + Runtime-Checks
npm run build:esm   # ESM-Wrapper aus src/ neu generieren
npm run pack:dry-run
```

## Lizenz

MIT © Max
