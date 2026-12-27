'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const path = require('path');

const {
  health,
  lifecycle,
  cryptoUtils,
  validator,
  events,
  time,
  http,
  cli
} = require('../src/index.js');

describe('health & metrics module', () => {
  it('serves /health, /live, and /metrics (Prometheus & JSON) over HTTP', async () => {
    const srv = health.createHealthServer({ port: 0, host: '127.0.0.1' });
    srv.registry.addCheck('db', async () => ({ ok: true, details: { latencyMs: 3 } }));
    srv.metrics.inc('commands_total', 5, 'Total executed commands');
    srv.metrics.gauge('active_guilds', 42);
    srv.metrics.observe('command_duration_ms', 12);
    srv.metrics.observe('command_duration_ms', 28);

    const addr = await srv.start();
    try {
      const liveRes = await fetch(`${addr.url}/live`);
      assert.equal(liveRes.status, 200);

      const healthRes = await fetch(`${addr.url}/health`);
      assert.equal(healthRes.status, 200);
      const body = await healthRes.json();
      assert.equal(body.status, 'healthy');
      assert.equal(body.checks.db.status, 'pass');

      const promRes = await fetch(`${addr.url}/metrics`);
      const promText = await promRes.text();
      assert.ok(promText.includes('app_commands_total 5'));
      assert.ok(promText.includes('app_active_guilds 42'));

      const jsonRes = await fetch(`${addr.url}/metrics?format=json`);
      const metricsJson = await jsonRes.json();
      assert.equal(metricsJson.histograms.app_command_duration_ms.avg, 20);
    } finally {
      await srv.stop();
    }
  });
});

describe('lifecycle module', () => {
  it('executes shutdown hooks in priority order and guarantees idempotency', async () => {
    const order = [];
    const manager = lifecycle.createLifecycle({
      exitOnComplete: false,
      logger: { warn() {}, error() {}, success() {} }
    });

    manager.onShutdown('low', () => order.push('low'), { priority: 1 });
    manager.onShutdown('high', () => order.push('high'), { priority: 10 });
    manager.onShutdown('mid', () => order.push('mid'), { priority: 5 });

    const res1 = await manager.shutdown('SIGTERM', 0);
    assert.equal(res1.alreadyShuttingDown, false);
    assert.deepEqual(order, ['high', 'mid', 'low']);

    const res2 = await manager.shutdown('SIGTERM', 0);
    assert.equal(res2.alreadyShuttingDown, true);
  });
});

describe('crypto-utils module', () => {
  it('encrypts/decrypts AES-256-GCM, hashes passwords, signs/verifies tokens, and redacts secrets', () => {
    const secret = 'super-strong-key';
    const cipher = cryptoUtils.encrypt('Hallo Welt 🔐', secret);
    assert.equal(cryptoUtils.decrypt(cipher, secret), 'Hallo Welt 🔐');
    assert.throws(() => cryptoUtils.decrypt(cipher, 'wrong-key'));

    const pwHash = cryptoUtils.hashPassword('my-password-123');
    assert.equal(cryptoUtils.verifyPassword('my-password-123', pwHash), true);
    assert.equal(cryptoUtils.verifyPassword('wrong-password', pwHash), false);

    const sig = cryptoUtils.hmac('payload', 'key');
    assert.equal(cryptoUtils.verifyHmac('payload', 'key', sig), true);
    assert.equal(cryptoUtils.verifyHmac('payload', 'key', 'bad'), false);

    const token = cryptoUtils.signToken({ userId: '123', role: 'admin' }, 'jwt-secret', { expiresInSec: 60 });
    const verified = cryptoUtils.verifyToken(token, 'jwt-secret');
    assert.equal(verified.valid, true);
    assert.equal(verified.payload.userId, '123');

    const expired = cryptoUtils.verifyToken(token, 'jwt-secret', { now: Date.now() + 120_000 });
    assert.equal(expired.valid, false);
    assert.equal(expired.error, 'Token expired.');

    assert.equal(cryptoUtils.randomId(16).length, 16);
    assert.match(cryptoUtils.uuid(), /^[0-9a-f-]{36}$/);

    const syntheticPat = ['ghp', '1234567890abcdefghijklmnopqrstuvwxyz'].join('_');
    const redacted = cryptoUtils.redactSecrets(`Auth: ${syntheticPat}`);
    assert.equal(redacted, 'Auth: [REDACTED]');
  });
});

describe('validator module', () => {
  it('validates nested objects, arrays, Discord snowflakes, refinements, and transforms', () => {
    const { v, ValidationError } = validator;
    const GuildConfig = v.object({
      guildId: v.string().snowflake(),
      prefix: v.string().trim().min(1).max(5).default('!'),
      email: v.string().email().optional(),
      maxWarns: v.number().int().min(1).max(10),
      roles: v.array(v.string().snowflake()).nonempty()
    }, { strict: true });

    const valid = GuildConfig.parse({
      guildId: '175928847299117063',
      prefix: '  ?  ',
      maxWarns: 3,
      roles: ['175928847299117064']
    });
    assert.equal(valid.prefix, '?');

    const invalid = GuildConfig.safeParse({
      guildId: 'not-a-snowflake',
      maxWarns: 99,
      roles: [],
      extraField: true
    });
    assert.equal(invalid.success, false);
    assert.ok(invalid.error instanceof ValidationError);
    assert.ok(invalid.issues.length >= 4);
  });
});

describe('events module', () => {
  it('supports wildcard patterns, middleware cancellation, and waitFor()', async () => {
    const bus = events.createEventBus();
    const seen = [];

    bus.use(async (ctx, next) => {
      if (ctx.payload && ctx.payload.block) {
        ctx.cancel();
        return;
      }
      await next();
    });

    bus.on('discord.*', (p, ctx) => seen.push(`${ctx.event}:${p.id}`));
    bus.on('discord.**', (p, ctx) => seen.push(`deep:${ctx.event}`));

    await bus.emit('discord.message', { id: 1 });
    assert.deepEqual(seen, ['discord.message:1', 'deep:discord.message']);

    const blocked = await bus.emit('discord.message', { id: 2, block: true });
    assert.equal(blocked.cancelled, true);

    const waiter = bus.waitFor('bot.ready', { timeoutMs: 500 });
    setTimeout(() => bus.emit('bot.ready', { shards: 2 }), 15);
    const readyPayload = await waiter;
    assert.deepEqual(readyPayload, { shards: 2 });
  });
});

describe('time module', () => {
  it('parses & formats EN/DE durations, relative times, bytes, and stopwatches', () => {
    assert.equal(time.parseDuration('2d 4h 30m'), ((2 * 24 + 4) * 60 + 30) * 60 * 1000);
    assert.equal(time.parseDuration('2 Std 15 Min'), (2 * 60 + 15) * 60 * 1000);

    assert.equal(time.formatDuration(3661000, { style: 'compact' }), '01:01:01');
    assert.equal(time.formatDuration(90000, { style: 'long', locale: 'de' }), '1 Minute, 30 Sekunden');

    const now = Date.now();
    assert.equal(time.formatRelativeTime(now - 5 * 60 * 1000, { locale: 'de', now }), 'vor 5 Minuten');
    assert.equal(time.formatRelativeTime(now + 2 * 60 * 60 * 1000, { locale: 'en', now }), 'in 2 hours');

    assert.equal(time.formatBytes(1024 * 1024 * 5), '5.00 MiB');

    const sw = time.createStopwatch();
    sw.lap('step1');
    sw.stop();
    assert.equal(sw.getLaps().length, 1);
    assert.ok(sw.elapsedMs() >= 0);
  });
});

describe('http module', () => {
  it('serializes queries, handles JSON responses, retries on 503, and throws rich HttpError', async () => {
    let tries = 0;
    const client = http.createHttpClient({
      baseUrl: 'https://api.example.com',
      retries: 2,
      retryDelayMs: 5,
      fetch: async (url) => {
        tries += 1;
        if (tries === 1) {
          return { ok: false, status: 503, statusText: 'Unavailable', headers: new Map(), text: async () => 'retry' };
        }
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: new Map([['content-type', 'application/json']]),
          text: async () => JSON.stringify({ url })
        };
      }
    });

    const res = await client.get('/users', { query: { active: true, limit: 10 } });
    assert.equal(tries, 2);
    assert.equal(res.data.url, 'https://api.example.com/users?active=true&limit=10');

    const failing = http.createHttpClient({
      retries: 0,
      fetch: async () => ({ ok: false, status: 404, statusText: 'Not Found', headers: new Map(), text: async () => 'missing' })
    });
    await assert.rejects(() => failing.get('https://api.example.com/404'), (err) => err instanceof http.HttpError && err.status === 404);
  });
});

describe('cli module & max-tools binary', () => {
  it('parses argv, tokenizes quotes, and renders tables, boxes, and trees', () => {
    const parsed = cli.parseArgv(['deploy', '--port', '8080', '--no-color', '-vf', '--tag=v2', '--', 'extra'], {
      aliases: { v: 'verbose', f: 'force' },
      booleans: ['verbose', 'force']
    });
    assert.deepEqual(parsed.positionals, ['deploy']);
    assert.equal(parsed.flags.port, '8080');
    assert.equal(parsed.flags.color, false);
    assert.equal(parsed.flags.verbose, true);
    assert.equal(parsed.flags.tag, 'v2');
    assert.deepEqual(parsed.rest, ['extra']);

    assert.deepEqual(cli.tokenizeCommand('say "hello world" --flag=\'a b\''), ['say', 'hello world', '--flag=a b']);

    const tbl = cli.formatTable([{ Name: 'Bot', Ping: '18ms' }], { color: false });
    assert.ok(tbl.includes('Bot') && tbl.includes('18ms'));

    const box = cli.formatBox(['Hello', 'World'], { title: 'INFO', color: false });
    assert.ok(box.includes('INFO') && box.includes('Hello'));

    const tree = cli.formatTree({ bot: { commands: { ping: 'ok' } } }, { root: 'root' });
    assert.ok(tree.includes('ping: ok'));
  });

  it('executes max-tools CLI commands end-to-end', () => {
    const binPath = path.resolve(__dirname, '..', 'bin', 'max-tools.js');
    const runCli = (args) => execFileSync(process.execPath, [binPath, ...args], { encoding: 'utf8' });

    assert.equal(runCli(['--version']).trim(), '2.1.0');

    const errJson = JSON.parse(runCli(['discord-error', '50013', '--lang', 'de', '--json']));
    assert.equal(errJson.code, 50013);
    assert.ok(errJson.meaning.includes('Fehlende Berechtigungen'));

    const sfJson = JSON.parse(runCli(['snowflake', '175928847299117063', '--json']));
    assert.equal(sfJson.iso, '2016-04-30T11:18:25.796Z');

    const permsJson = JSON.parse(runCli(['permissions', '8', '--json']));
    assert.deepEqual(permsJson.permissions, ['ADMINISTRATOR']);

    const cronJson = JSON.parse(runCli(['cron', '0 9 * * MON-FRI', '--count', '3', '--json']));
    assert.equal(cronJson.nextRuns.length, 3);

    const checkJson = JSON.parse(runCli(['check', '--json']));
    assert.equal(checkJson.ok, true);
  });
});
