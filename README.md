# max-private-npm-package

> **All-in-One Zero-Dependency Rapid Discord Bot & Node.js Toolkit (v2.1.0)**
> 23 Module + `max-tools` CLI · Discord.js v14.29+ & Components V2 Ready · Node 22/24/26 LTS · CommonJS · ESM · TypeScript · 0 Runtime-Dependencies

[![Node.js](https://img.shields.io/badge/node-%3E%3D22.0.0%20LTS-brightgreen.svg)](https://nodejs.org)
[![Discord.js](https://img.shields.io/badge/discord.js-14.29%2B%20%26%20Components%20V2-5865F2.svg)](https://discord.js.org)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#)
[![Dual ESM/CJS](https://img.shields.io/badge/module-ESM%20%2B%20CJS%20%2B%20TS-purple.svg)](#unterst%C3%BCtzte-import-arten)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

---

## Discord-Bots 10x schneller bauen (80–90 % weniger Code!)

Statt Hunderte Zeilen `SlashCommandBuilder`, `REST/Routes`-Deployment, `interactionCreate`-Weichen, Button-Collectors, Pagination und Modal-Logik jedes Mal neu zu schreiben:

### In 1 Sekunde ein fertiges 2026-Bot-Projekt generieren
```bash
npx max-tools init-bot mein-bot
cd mein-bot && cp .env.example .env && npm install && npm run dev
```

### Kompletter Slash-Command mit Permissions, Cooldown, Confirm, Pagination & Modal in wenigen Zeilen
```js
const { discordBot, discordComponents: ui } = require('max-private-npm-package');

module.exports = discordBot.defineCommand({
  name: 'purge',
  description: 'Löscht Nachrichten oder zeigt eine paginierte Liste',
  permissions: ['MANAGE_MESSAGES'],
  cooldown: '5s',
  guildOnly: true,
  options: {
    amount: { type: 'int', description: 'Anzahl', min: 1, max: 100, default: 10 }
  },
  async run(ctx) {
    // 1 Zeile: Ja/Nein-Bestätigungsdialog (statt ~70 Zeilen Collector-Boilerplate!)
    const ok = await ctx.confirm(`Wirklich **${ctx.args.amount}** Nachrichten löschen?`, { danger: true });
    if (!ok) return ctx.info('Abgebrochen.', { ephemeral: true });

    // 1 Zeile: Modernes Discord Components V2 Layout (mit automatischem IS_COMPONENTS_V2 Flag!)
    await ctx.reply(ui.v2Message([
      ui.container([
        ui.text('### 🧹 Bereinigung abgeschlossen'),
        ui.separator(),
        ui.text(`**${ctx.args.amount}** Nachrichten wurden entfernt.`)
      ], { color: 'Success' })
    ], { ephemeral: true }));
  }
});
```

### Kompletter Bot-Start inkl. Auto-Loader, Auto-Deploy (mit SHA-256 Diff-Cache) & Error-Handling
```js
const path = require('path');
const { Client, GatewayIntentBits } = require('discord.js');
const { env, discordBot } = require('max-private-npm-package');

env.loadEnvFile();
const config = env.validateEnv({
  DISCORD_TOKEN: env.discordToken(),
  DISCORD_CLIENT_ID: env.snowflake(),
  DEV_GUILD_ID: env.snowflake().optional()
});

const bot = discordBot.createBot({
  client: new Client({ intents: [GatewayIntentBits.Guilds] }),
  locale: 'de',
  commandsDir: path.join(__dirname, 'commands'),
  eventsDir: path.join(__dirname, 'events'),
  autoDeploy: true,
  deployOptions: {
    clientId: config.DISCORD_CLIENT_ID,
    guildId: config.DEV_GUILD_ID,
    cacheFile: '.command-deploy-cache.json'
  }
});

bot.start(config.DISCORD_TOKEN);
```

### Vorher vs. Nachher (gesparte Codezeilen)

| Aufgabe | Standard `discord.js` | Mit diesem Toolkit |
| --- | --- | --- |
| Slash Command + Optionen + Guards | ~55 Zeilen | **~10 Zeilen** (`defineCommand`) |
| REST Command Deploy + Diff-Check | ~80 Zeilen | **1 Aufruf** (`deployCommands` / `autoDeploy`) |
| `interactionCreate` + Cooldowns + Permissions + Fehler | ~180 Zeilen | **1 Aufruf** (`createBot`) |
| Button-Pagination mit Auto-Disable | ~120 Zeilen | **1 Zeile** (`ctx.paginateItems(list)`) |
| Ja/Nein-Bestätigungsdialog | ~65 Zeilen | **1 Zeile** (`await ctx.confirm(...)`) |
| Modal anzeigen + auslesen | ~75 Zeilen | **1 Zeile** (`await ctx.promptModal(...)`) |
| Discord Components V2 Karte | ~50 Zeilen rohes JSON | **5 Zeilen** (`ui.v2Message([ui.container(...)])`) |

---

## Installation

```bash
npm install max-private-npm-package
# oder direkt von GitHub:
npm install github:maxytmaxyt/max-private-npm-package
```

---

## Alle 23 Module im Überblick

### Rapid Discord Bot Toolkit
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`discordBot`** | `/discord-bot` | `defineCommand`, `defineEvent`, `createBot`, Zero-Dep REST v10 `deployCommands` (mit SHA-256 Diff-Cache) & rekursiver CJS/ESM Auto-Loader |
| **`discordComponents`** | `/discord-components` | **Discord Components V2** (`container`, `section`, `text`, `thumbnail`, `gallery`, `separator`, `file`, `v2Message`), Buttons/Selects, 2026 **Modal Labels (`type: 18`)**, `encodeCustomId` & `ComponentRouter` |
| **`discordInteractions`** | `/discord-interactions` | 1-Zeilen `smartReply` (kein `40060`), `replySuccess`/`Error`/`Warn`/`Info`, `confirm()`, `paginate()`, `paginateItems()`, `promptModal()` & `selectPrompt()` |
| **`discordError`** | `/discord-errors` | **170+ Discord REST Codes**, Gateway Close Codes (`4000–4014`), HTTP Codes, rekursiver **`50035` Form-Error-Parser**, DE/EN Fix-Hints, `attachClient(client)`, Stats & Throttling |
| **`discordUtils`** | `/discord-utils` | Snowflakes, BigInt-Permissions, Markdown & `<t:...:R>` Timestamps, Code-Block-sicheres `splitMessage`, `validateEmbed`, CDN-URLs, Farben & Token-Inspector |
| **`webhook`** | `/webhook` | Discord Webhook Client mit automatischem `429 Retry-After`, `EmbedBuilder`, Auto-Split, Edit/Delete & Logger-Transport (`createWebhookTransport`) |
| **`cooldown`** | `/cooldown` | `CooldownManager` (mit Owner-Bypass), Sliding-Window `RateLimiter` & `ConcurrencyLimiter` (Semaphore) |

### Core Logging, Terminal & Diagnostics
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`logger`** | `/logger` | Strukturierter Logger mit Levels, JSON/Pretty/Compact, Child-Loggern, Auto-Secret-Redaction, File-Rotation, Spinner, Progressbar, Box, Table & History |
| **`terminal`** | `/terminal` | Interaktive Dev-Konsole mit Built-in Commands (`status`, `memory`, `env`, `logs`, `errors`, `checks`), Custom-Commands, Tab-Autocomplete & Security-Filter |
| **`runtimeChecks`** | `/runtime-checks` | Synchrone & asynchrone Preflight-Checks (Node, Exports, `.env`, Speicher, schreibbare Pfade, Ports, DNS, Secret-Hygiene, Custom Plugins, ANSI/JSON/Markdown) |
| **`health`** | `/health` | `SystemMonitor` (CPU, RAM, Event-Loop-Lag), `HealthRegistry`, `MetricsRegistry` (JSON & Prometheus) & eingebauter HTTP-Server (`/health`, `/live`, `/ready`, `/metrics`) |
| **`lifecycle`** | `/lifecycle` | Priorisierter Graceful-Shutdown-Manager (`SIGINT`/`SIGTERM`, Timeout-Guard) & `watchMemory`-Watchdog |

### Config, Storage, Resilience, Security & Dev Utilities
| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`env`** | `/env` | `.env`-Parser (Multiline, Kommentare, `${VAR}` Interpolation), typisierter Schema-Validator (`validateEnv`) & `.env.example`-Generator |
| **`cache`** | `/cache` | O(1) LRU + TTL Cache mit Stampede-Schutz (`getOrSet`), Prefix/Tag-Invalidierung, Hit-Rate-Statistiken & `memoize` |
| **`store`** | `/store` | Absturzsichere atomare JSON-Datenbank (Tempfile + `fsync` + `rename`), `.bak`-Recovery, Dot-Paths, Namespaces & optionale AES-256-GCM-Verschlüsselung |
| **`asyncUtils`** | `/async-utils` | `retry` (Exponential Backoff + Jitter + `AbortSignal`), `withTimeout`, `CircuitBreaker`, `AsyncQueue`, `mapConcurrent`, `batch`, `debounce`, `throttle`, `safeTry` |
| **`scheduler`** | `/scheduler` | 5-Feld Cron-Parser (`*/5`, `MON-FRI`, `@daily`, `getNextRuns`) + `Scheduler` für Cron-, Intervall- & One-Shot-Jobs |
| **`cryptoUtils`** | `/crypto-utils` | AES-256-GCM `encrypt`/`decrypt`, gesalzener `scrypt`-Passwort-Hash, Timing-Safe HMAC, signierte Ablauf-Tokens (`signToken`/`verifyToken`), `randomId`, `uuid`, `redactSecrets` |
| **`validator`** | `/validator` | Komponierbarer Schema-Validator im Zod-Stil (`v.string().email()`, `v.object()`, `v.array()`, `.snowflake()`, `.refine()`, `.transform()`, `.safeParse()`) |
| **`events`** | `/events` | Async Wildcard `EventBus` (`bot.*`, `discord.**`), Middleware-Pipeline, `waitFor()`-Promises & Replay-History |
| **`time`** | `/time` | DE/EN `parseDuration('2 Std 30 Min')`, `formatDuration`, `formatRelativeTime`, `formatBytes` & `Stopwatch` |
| **`http`** | `/http` | Zero-Dep `fetch`-Client mit Timeouts, Auto-Retry, `Retry-After`, Query-Builder, Interceptors & `HttpError` |
| **`cli`** | `/cli` | `parseArgv`, Quote-bewusster `tokenizeCommand`, ANSI-Styler (`rgb`/`hex`), Unicode `formatTable`, `formatBox`, `formatTree` & `formatKeyValue` |

---

## CLI: `max-tools`

```bash
npx max-tools init-bot mein-bot          # Fertiges 2026 Discord-Bot-Projekt generieren
npx max-tools check --strict             # Runtime-Diagnose
npx max-tools discord-error 50013 -l de  # Discord API & Gateway Fehler erklären
npx max-tools discord-error search poll  # 170+ Fehlercodes durchsuchen
npx max-tools snowflake 175928847299117063
npx max-tools permissions 2147485696
npx max-tools cron "0 9 * * MON-FRI" --count 5
npx max-tools sysinfo
npx max-tools env-check .env
npx max-tools token --bytes 32
npx max-tools hash "text" --alg sha256
npx max-tools terminal
```

---

## Unterstützte Import-Arten

| Art | Status |
| --- | --- |
| `require('max-private-npm-package')` & alle 23 Subpaths | unterstützt |
| `import pkg, { ... } from 'max-private-npm-package'` & alle 23 Subpaths | unterstützt |
| TypeScript `.d.ts` (Root + alle 23 Subpaths) | unterstützt |
| CLI Binary (`npx max-tools`) | unterstützt |
| Node.js 22 / 24 / 26 LTS & `discord.js` v14.29+ | getestet |

## Entwicklung & Tests

```bash
npm test            # CJS + ESM + Types + alle Unit-Tests + Runtime-Checks
npm run build:esm   # ESM-Wrapper aus src/ neu generieren
npm run pack:dry-run
```

## Lizenz

MIT © Max
