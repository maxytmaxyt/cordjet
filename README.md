# max-private-npm-package

> **All-in-One Zero-Dependency Node.js & Discord Developer Toolkit (v2.0.0)**
> 20 produktionsreife Module + `max-tools` CLI · CommonJS · ESM · TypeScript · Subpath-Imports · 0 Runtime-Dependencies

[![Node.js](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#)
[![Dual ESM/CJS](https://img.shields.io/badge/module-ESM%20%2B%20CJS%20%2B%20TS-purple.svg)](#unterst%C3%BCtzte-import-arten)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

---

## Highlights (Was ist neu in v2.0?)

- **20 spezialisierte Module** in einem einzigen, sauberen Package — **komplett ohne externe Dependencies**
- **100% abwärtskompatibel** zu `v1.x` (`logger`, `discordError`, `terminal`, `runtimeChecks`, `startAll`)
- **Zweisprachig (Deutsch & Englisch)** für Discord-Fehlererklärungen, Fix-Hints und Zeitformatierung
- **Sicherheitsfokus**: automatische Secret-Redaction (Discord-Tokens, Webhooks, GitHub/npm-Tokens, JWTs), AES-256-GCM-Verschlüsselung, `scrypt`-Passwort-Hashing, gehärteter Terminal-Sicherheitsfilter
- **Integrierte CLI (`max-tools`)**: Discord-Fehlercodes nachschlagen, Snowflakes & Permission-Bitfields decodieren, Cron-Vorschau, Runtime-Checks & Systemdiagnose direkt im Terminal

---

## Installation

```bash
npm install max-private-npm-package
```

Oder direkt von GitHub:

```bash
npm install github:maxytmaxyt/max-private-npm-package
```

---

## Schnellstart

### CommonJS
```js
const {
  logger,
  discordError,
  discordUtils,
  env,
  runtimeChecks,
  startAll
} = require('max-private-npm-package');

env.loadEnvFile();
const config = env.validateEnv({
  DISCORD_TOKEN: env.discordToken(),
  PORT: env.port().default(3000),
  NODE_ENV: env.enum(['development', 'production']).default('development')
});

discordError.init({ locale: 'de' });
logger.success(`Bot startet auf Port ${config.PORT}`, 'BOOT');
```

### ESM / TypeScript
```ts
import {
  logger,
  discordError,
  webhook,
  cache,
  asyncUtils,
  scheduler
} from 'max-private-npm-package';

// Subpath-Imports für minimales Tree-Shaking:
import { parseSnowflake, splitMessage, hasPermission } from 'max-private-npm-package/discord-utils';
import { EmbedBuilder, createWebhookClient } from 'max-private-npm-package/webhook';
import { v } from 'max-private-npm-package/validator';
```

---

## Alle 20 Module im Überblick

| Modul | Subpath-Import | Beschreibung |
| --- | --- | --- |
| **`logger`** | `/logger` | Strukturierter Logger mit Levels, JSON/Pretty/Compact, Child-Loggern, Auto-Secret-Redaction, File-Rotation, Spinner, Progressbar, Box, Table & Log-History |
| **`discordError`** | `/discord-errors` | **170+ Discord REST Codes**, Gateway Close Codes (`4000–4014`), HTTP Codes, rekursiver **`50035` Form-Error-Parser**, DE/EN Fix-Hints, `attachClient(client)`, Stats & Throttling |
| **`discordUtils`** | `/discord-utils` | Snowflakes (`parseSnowflake`, `createSnowflake`), BigInt-Permissions, Markdown & `<t:...:R>` Timestamps, Code-Block-sicheres `splitMessage`, `validateEmbed`, CDN-URLs, Farben & Token-Inspector |
| **`webhook`** | `/webhook` | Discord Webhook Client mit automatischem `429 Retry-After`, `EmbedBuilder`, Auto-Split, Edit/Delete & Logger-Transport (`createWebhookTransport`) |
| **`terminal`** | `/terminal` | Interaktive Dev-Konsole mit Built-in Commands (`status`, `memory`, `env`, `logs`, `errors`, `checks`), Custom-Commands, Tab-Autocomplete & gehärteter Security |
| **`runtimeChecks`** | `/runtime-checks` | Synchrone & asynchrone Preflight-Checks (Node, Exports, `.env`, Speicher, schreibbare Pfade, Ports, DNS, Secret-Hygiene, Custom Plugins, ANSI/JSON/Markdown Report) |
| **`cooldown`** | `/cooldown` | `CooldownManager` (mit Admin-Bypass), Sliding-Window `RateLimiter` & `ConcurrencyLimiter` (Semaphore) |
| **`env`** | `/env` | `.env`-Parser (Multiline, Kommentare, `${VAR}` Interpolation), typisierter Schema-Validator (`validateEnv`) & `.env.example`-Generator |
| **`cache`** | `/cache` | O(1) LRU + TTL In-Memory Cache mit Stampede-Schutz (`getOrSet`), Prefix/Tag-Invalidierung, Hit-Rate-Statistiken & `memoize` |
| **`store`** | `/store` | Absturzsichere atomare JSON-Datenbank (Tempfile + `fsync` + `rename`), `.bak`-Auto-Recovery, Dot-Paths (`guilds.123.prefix`), Namespaces & optionale AES-256-GCM-Verschlüsselung |
| **`asyncUtils`** | `/async-utils` | `retry` (Exponential Backoff + Jitter + `AbortSignal`), `withTimeout`, `CircuitBreaker`, `AsyncQueue` (Priority + Pause/Resume), `mapConcurrent`, `batch`, `debounce`, `throttle`, `safeTry` |
| **`scheduler`** | `/scheduler` | 5-Feld Cron-Parser (`*/5`, `MON-FRI`, `@daily`, `getNextRuns`) + `Scheduler` für Cron-, Intervall- & One-Shot-Jobs mit Overlap-Schutz |
| **`health`** | `/health` | `SystemMonitor` (CPU, RAM, Event-Loop-Lag), `HealthRegistry`, `MetricsRegistry` (JSON & Prometheus) & eingebauter HTTP-Server (`/health`, `/live`, `/ready`, `/metrics`) |
| **`lifecycle`** | `/lifecycle` | Priorisierter Graceful-Shutdown-Manager (`SIGINT`/`SIGTERM`, Timeout-Guard) & `watchMemory`-Watchdog |
| **`cryptoUtils`** | `/crypto-utils` | AES-256-GCM `encrypt`/`decrypt`, gesalzener `scrypt`-Passwort-Hash, Timing-Safe HMAC, signierte Ablauf-Tokens (`signToken`/`verifyToken`), `randomId`, `uuid`, `redactSecrets` |
| **`validator`** | `/validator` | Komponierbarer Schema-Validator im Zod-Stil (`v.string().email()`, `v.object()`, `v.array()`, `.snowflake()`, `.refine()`, `.transform()`, `.safeParse()`) |
| **`events`** | `/events` | Async Wildcard `EventBus` (`bot.*`, `discord.**`), Middleware-Pipeline, `waitFor()`-Promises & Event-History |
| **`time`** | `/time` | DE/EN `parseDuration('2 Std 30 Min')`, `formatDuration`, `formatRelativeTime`, `formatBytes` & hochauflösende `Stopwatch` |
| **`http`** | `/http` | Moderner `fetch`-Client mit Timeouts, Auto-Retry, `Retry-After`-Unterstützung, Query-Builder, Interceptors & `HttpError` |
| **`cli`** | `/cli` | `parseArgv`, Quote-bewusster `tokenizeCommand`, ANSI-Styler (`rgb`/`hex`), Unicode `formatTable`, `formatBox`, `formatTree` & `formatKeyValue` |

---

## CLI: `max-tools`

Nach der Installation (oder via `npx max-tools`):

```bash
# Runtime-Diagnose ausführen (Text, JSON oder Markdown)
npx max-tools check
npx max-tools check --strict --json

# Discord API & Gateway Fehlercodes direkt nachschlagen (DE oder EN)
npx max-tools discord-error 50013 --lang de
npx max-tools discord-error 4014 --lang de
npx max-tools discord-error search "webhook"

# Discord Snowflake ID decodieren
npx max-tools snowflake 175928847299117063

# Discord Permission-Bitfield aufschlüsseln
npx max-tools permissions 8
npx max-tools permissions 2147485696

# Live System- & Node.js-Diagnose
npx max-tools sysinfo

# Cron-Ausdruck testen & nächste 5 Ausführungen anzeigen
npx max-tools cron "0 9 * * MON-FRI" --count 5

# Sichere Tokens, UUIDs & Hashes generieren
npx max-tools token --bytes 32
npx max-tools token --uuid
npx max-tools hash "mein-text" --alg sha256

# .env-Datei sicher prüfen (Secrets automatisch maskiert)
npx max-tools env-check .env

# Interaktive Entwickler-Konsole starten
npx max-tools terminal
```

---

## Praxisbeispiele

### 1. Discord Error Interpreter + `50035` Form-Body-Analyse
```js
const { discordError } = require('max-private-npm-package');

// Globaler Auto-Translator + discord.js Client-Integration
discordError.init({ locale: 'de', throttleMs: 5000 });
// discordError.attachClient(client);

const diag = discordError.explainError(50035, {
  locale: 'de',
  originalError: {
    message: 'Invalid Form Body',
    rawError: {
      errors: {
        embeds: {
          0: {
            fields: {
              2: { value: { _errors: [{ code: 'BASE_TYPE_MAX_LENGTH', message: 'Must be 1024 or fewer in length.' }] } }
            }
          }
        }
      }
    }
  }
});

console.log(diag.meaning);     // Ungültiger Form Body: ...
console.log(diag.fieldErrors); // ['embeds[0].fields[2].value: Must be 1024 or fewer in length. (BASE_TYPE_MAX_LENGTH)']
console.log(diag.suggestion);  // Prüfe die aufgelisteten Feld-Fehler...
```

### 2. Strukturierter Logger mit Auto-Redaction, Child-Loggern & File-Rotation
```js
const { logger } = require('max-private-npm-package');

const appLog = logger.createLogger({
  level: 'debug',
  format: 'pretty', // oder 'json' für Docker / Cloud Run
  transports: [
    logger.createFileTransport({ dir: './logs', filename: 'bot.log', maxSizeBytes: 5_000_000, maxFiles: 5 })
  ]
});

const dbLog = appLog.child('DATABASE', { cluster: 'eu-1' });
dbLog.info('Verbindung hergestellt'); // Secrets in Messages/Meta werden automatisch zu [REDACTED] maskiert!

const spin = appLog.spinner('Lade Slash-Commands...');
spin.succeed('42 Slash-Commands synchronisiert!');
```

### 3. Discord Webhooks + EmbedBuilder + Logger-Weiterleitung
```js
const { logger, webhook } = require('max-private-npm-package');

const client = webhook.createWebhookClient(process.env.WEBHOOK_URL, {
  username: 'Bot Monitor'
});

const embed = new webhook.EmbedBuilder()
  .setTitle('Deployment erfolgreich')
  .setColor('Blurple')
  .addField('Version', 'v2.0.0', true)
  .addField('Status', 'Online', true)
  .setTimestamp();

await client.sendEmbed(embed);

// Fehler automatisch gebündelt an Discord senden:
logger.addTransport(webhook.createWebhookTransport(client, { minLevel: 'error' }));
```

### 4. Atomarer JSON-Store + LRU-Cache + Cooldowns
```js
const { store, cache, cooldown } = require('max-private-npm-package');

const db = store.createStore('./data/bot.json', {
  defaults: { guilds: {} },
  backup: true
  // encryptKey: process.env.STORE_SECRET // optional: AES-256-GCM at rest!
});
db.set('guilds.123456789012345678.prefix', '!');

const userCache = cache.createCache({ maxSize: 5000, defaultTtlMs: '5m' });
const profile = await userCache.getOrSet('user:42', async () => fetchUserFromDb('42'));

const cd = cooldown.createCooldownManager({ defaultDurationMs: '10s', bypassIds: ['OWNER_ID'] });
const check = cd.check('daily', userId, { locale: 'de' });
if (!check.allowed) {
  console.log(`Bitte warte noch ${check.retryAfterFormatted}!`);
}
```

### 5. Resilience (`retry`, `CircuitBreaker`), Cron-Scheduler & Health-Server
```js
const { asyncUtils, scheduler, health, lifecycle } = require('max-private-npm-package');

const data = await asyncUtils.retry(() => fetchExternalApi(), {
  retries: 4,
  minDelayMs: 300,
  jitter: true
});

const jobs = scheduler.createScheduler();
jobs.cron('daily-backup', '0 3 * * *', async () => { /* Backup */ });
jobs.every('heartbeat', '30s', async () => { /* Heartbeat */ });

const srv = health.createHealthServer({ port: 8080 });
srv.registry.addCheck('memory', () => process.memoryUsage().heapUsed < 512 * 1024 * 1024);
await srv.start(); // GET /health, /live, /ready, /metrics (Prometheus & JSON)

const life = lifecycle.createLifecycle({ timeoutMs: 10000 }).installSignalHandlers();
life.onShutdown('scheduler', () => jobs.stopAll(), { priority: 20 });
life.onShutdown('health-server', () => srv.stop(), { priority: 10 });
```

---

## Unterstützte Import-Arten

| Art | Status |
| --- | --- |
| `require('max-private-npm-package')` | unterstützt |
| `require('max-private-npm-package/<subpath>')` (alle 20 Module) | unterstützt |
| `import pkg, { ... } from 'max-private-npm-package'` | unterstützt |
| `import mod, { ... } from 'max-private-npm-package/<subpath>'` | unterstützt |
| TypeScript `.d.ts` (Root + alle 20 Subpaths) | unterstützt |
| CLI Binary (`npx max-tools`) | unterstützt |
| Zero Runtime Dependencies | garantiert |

---

## Entwicklung & Tests

```bash
# Vollständige Test-Suite (CJS + ESM + Types + Unit-Tests + Runtime-Checks)
npm test

# Nur Unit-Tests
npm run test:unit

# ESM-Wrapper nach Änderungen neu generieren
npm run build:esm

# Runtime-Checks ausführen
npm run runtime:check

# Package-Inhalt vor npm publish prüfen
npm run pack:dry-run
```

## Lizenz

MIT © Max
