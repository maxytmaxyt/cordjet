# Changelog

## [2.1.0] - 2026-12-27

### Rapid Discord Bot Development Layer (80–90% Less Boilerplate!)
- **`discord-components`**: Declarative builders for **Discord Components V2 (2025/2026 API v10)** (`container`, `section`, `text`, `thumbnail`, `gallery`, `separator`, `file`, `v2Message` with automatic `IS_COMPONENTS_V2 = 32768` flag & 40-component / 4000-char validator), classic & 2026 **Modal Label (`type: 18`)** builders, plus `encodeCustomId`/`decodeCustomId` and `ComponentRouter`.
- **`discord-interactions`**: 1-line interactive helpers eliminating collector/modal boilerplate — `smartReply` (modern `MessageFlags.Ephemeral`, never hits `40060`), `replySuccess`/`replyError`/`replyWarn`/`replyInfo`, `confirm()` (`Promise<boolean>`), `paginate()`, `paginateItems()`, `promptModal()`, and `selectPrompt()`.
- **`discord-bot`**: Declarative `defineCommand` (with subcommands, options, permissions, cooldowns, owner/guild guards, auto-defer, autocomplete), `defineEvent`, zero-dependency REST v10 `deployCommands` with SHA-256 diff caching, recursive CJS/ESM `loadCommandsFromDir`/`loadEventsFromDir`, and `createBot` all-in-one controller.
- **`max-tools init-bot [dir]`**: Scaffolds a ready-to-run 2026 Discord bot using `discord.js@^14.29.0`, Components V2, auto-deploy, and 1-line interactive demo commands.
- **Latest Dec 2026 Standards**: Updated `engines.node` to `>=22.0.0` (Node 22/24/26 LTS), optional `peerDependencies` for `discord.js >=14.25.0`, and GitHub Actions CI to `actions/checkout@v7`, `actions/setup-node@v7`, and Node `[22.x, 24.x, 26.x]`.

## [2.0.0] - 2026-12-27

### Consolidated & Rebuilt from the Ground Up
- Consolidated `max-private-npm-package` and `max-private-npm-package-1776599091044` into a single canonical repository (`maxytmaxyt/max-private-npm-package`) with clean `src/`, `esm/`, `types/`, `bin/`, and `test/` architecture.
- Zero runtime dependencies (Node.js >= 18 built-ins only) with full CommonJS, ESM, TypeScript `.d.ts`, and subpath exports.

### Upgraded Existing Modules (100% Backwards-Compatible APIs)
- **`logger`**: Added log levels (`trace`..`fatal`/`silent`), `createLogger`, `.child()`, JSON & compact modes, automatic secret redaction, rotating file transport, timers (`time`/`timeEnd`/`measure`), animated `spinner`, `progressBar`, `box`, `table`, `banner`, and ring-buffer log history.
- **`discord-errors`**: Expanded to **170+ official Discord REST API error codes**, **Gateway Close Codes (4000–4014)**, and **HTTP Status Codes**, plus recursive `50035` Invalid Form Body flattener, bilingual (`en`/`de`) fix hints, `explainError`, `attachClient`, storm throttling, stats, search, and clean `dispose()`.
- **`terminal`**: Added built-in dev commands (`help`, `status`, `memory`, `env`, `logs`, `errors`, `checks`, `history`, `clear`, `exit`), extensible command registry, tab autocomplete, quote-aware command parser, hardened regex security filter & optional allowlist, command timeouts, and clean controller handle.
- **`runtime-checks`**: Added `runRuntimeChecksAsync`, custom check plugins, required env & writable path verification, memory headroom, `.npmrc` secret hygiene check, async port & DNS probes, and ANSI/JSON/Markdown report formatters.

### 16 Brand-New Tools + CLI Binary
- **`discord-utils`**: Snowflakes (`parseSnowflake`, `createSnowflake`), full BigInt Permissions bitfield helpers, Markdown & dynamic timestamps, code-block-aware `splitMessage`, `validateEmbed`, color resolver, CDN URLs, invite/message URL parsers, and safe bot token inspector.
- **`webhook`**: Zero-dependency Discord Webhook Client, fluent `EmbedBuilder`, automatic `429 Retry-After` handling, auto-splitting, edit/delete, and `createWebhookTransport` logger adapter.
- **`cooldown`**: `CooldownManager` (with bypasses), sliding-window `RateLimiter`, and `ConcurrencyLimiter` semaphore.
- **`env`**: `.env` file parser with interpolation & multiline support, type-safe schema validator (`validateEnv`), and `.env.example` generator.
- **`cache`**: O(1) LRU + TTL cache with concurrent stampede protection (`getOrSet`), prefix/tag invalidation, hit-rate stats, and `memoize`.
- **`store`**: Crash-safe atomic JSON database with `.bak` recovery, dot-path queries, namespaces, change events, and optional AES-256-GCM encryption at rest.
- **`async-utils`**: `retry` (exponential backoff + jitter + `AbortSignal`), `withTimeout`, `CircuitBreaker`, `AsyncQueue` (priority + pause/resume), `mapConcurrent`, `batch`, `debounce`, `throttle`, `createDeferred`, `safeTry`/`safeTryAsync`.
- **`scheduler`**: Full 5-field Cron parser & next-run forecaster + `Scheduler` (`cron`, `every`, `in`, overlap guard, pause/resume, manual triggers).
- **`health`**: `SystemMonitor` (CPU/RAM/event loop lag), `HealthRegistry`, `MetricsRegistry` (JSON & Prometheus text format), and built-in HTTP server (`/health`, `/live`, `/ready`, `/metrics`).
- **`lifecycle`**: Prioritized graceful shutdown manager (`SIGINT`/`SIGTERM` + timeout guard) and `watchMemory` watchdog.
- **`crypto-utils`**: AES-256-GCM `encrypt`/`decrypt`, salted `scrypt` password hashing, timing-safe HMAC, HS256 expiring tokens (`signToken`/`verifyToken`), `randomId`, `uuid`, `maskSecret`, `redactSecrets`.
- **`validator`**: Composable Zod-inspired schema validator (`v.string()`, `v.object()`, `v.array()`, `v.enum()`, `.snowflake()`, `.email()`, `.refine()`, `.transform()`, `.safeParse()`).
- **`events`**: Async wildcard `EventBus` (`bot.*`, `discord.**`) with middleware pipeline, `waitFor()` promises, and replay history.
- **`time`**: Bilingual (`en`/`de`) `parseDuration`, `formatDuration`, `formatRelativeTime`, `formatBytes`, and high-resolution `Stopwatch`.
- **`http`**: Zero-dependency `fetch`-based HTTP client with timeouts, automatic retries, `Retry-After`, query serialization, and interceptors.
- **`cli` + `max-tools` binary**: `parseArgv`, quote-aware `tokenizeCommand`, ANSI styler (with RGB/hex), Unicode `formatTable`, `formatBox`, `formatTree`, and executable `npx max-tools` CLI.

## [1.2.0] - 2026-04-19
- Added runtime checks, dual ESM/CJS support, and TypeScript declarations.
