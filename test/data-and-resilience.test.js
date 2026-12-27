'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  env,
  cache,
  store,
  cooldown,
  asyncUtils,
  scheduler
} = require('../src/index.js');

describe('env module', () => {
  it('parses .env content with quotes, multiline, comments, and interpolation', () => {
    const content = `
      # Comment
      export APP_NAME="MaxBot"
      HOST=localhost # inline comment
      BASE_URL="http://\${HOST}:3000"
      FALLBACK=\${MISSING_VAR:-default_val}
      MULTILINE="line1\\nline2"
    `;
    const parsed = env.parseEnv(content, {});
    assert.equal(parsed.APP_NAME, 'MaxBot');
    assert.equal(parsed.HOST, 'localhost');
    assert.equal(parsed.BASE_URL, 'http://localhost:3000');
    assert.equal(parsed.FALLBACK, 'default_val');
    assert.equal(parsed.MULTILINE, 'line1\nline2');
  });

  it('validates typed schemas, masks secrets on errors, and generates .env.example', () => {
    const schema = {
      PORT: env.port().default(8080).describe('HTTP server port'),
      DEBUG: env.bool().default(false),
      GUILD_ID: env.snowflake(),
      TAGS: env.list(),
      MODE: env.enum(['dev', 'prod']).default('dev'),
      API_KEY: env.string({ minLength: 10 }).secret()
    };

    const config = env.validateEnv(schema, {
      PORT: '4000',
      DEBUG: 'yes',
      GUILD_ID: '175928847299117063',
      TAGS: 'alpha, beta, gamma',
      API_KEY: 'super_secret_api_key_123'
    });

    assert.equal(config.PORT, 4000);
    assert.equal(config.DEBUG, true);
    assert.deepEqual(config.TAGS, ['alpha', 'beta', 'gamma']);
    assert.equal(config.MODE, 'dev');

    assert.throws(() => env.validateEnv(schema, { GUILD_ID: 'bad', TAGS: 'a', API_KEY: 'short' }), env.EnvValidationError);

    const example = env.generateEnvExample(schema);
    assert.ok(example.includes('PORT=8080'));
    assert.ok(example.includes('API_KEY=your_api_key_here'));
  });
});

describe('cache module', () => {
  it('enforces LRU eviction, TTL expiration, tags/prefixes, and stampede protection', async () => {
    const evicted = [];
    const c = cache.createCache({
      maxSize: 2,
      onEvict: (k, _v, reason) => evicted.push([k, reason])
    });

    c.set('user:1', 'Alice', { tags: ['users'] });
    c.set('user:2', 'Bob', { tags: ['users'] });
    // Access user:1 so user:2 becomes LRU
    assert.equal(c.get('user:1'), 'Alice');
    c.set('guild:1', 'Server', { tags: ['guilds'] });

    assert.equal(c.has('user:2'), false);
    assert.deepEqual(evicted[0], ['user:2', 'lru']);

    // Stampede protection: 5 parallel calls invoke loader only once
    let calls = 0;
    const loader = async () => {
      calls += 1;
      await asyncUtils.sleep(20);
      return 'computed';
    };
    const results = await Promise.all(Array.from({ length: 5 }, () => c.getOrSet('expensive', loader, { ttlMs: 500 })));
    assert.equal(calls, 1);
    assert.deepEqual(results, ['computed', 'computed', 'computed', 'computed', 'computed']);

    // TTL expiration
    c.set('ephemeral', 123, { ttlMs: 25 });
    await asyncUtils.sleep(40);
    assert.equal(c.get('ephemeral'), undefined);

    // Memoize
    let count = 0;
    const fast = cache.memoize((x) => { count += 1; return x * 2; });
    assert.equal(fast(5), 10);
    assert.equal(fast(5), 10);
    assert.equal(count, 1);
  });
});

describe('store module', () => {
  it('persists atomically, recovers from .bak corruption, supports encryption & blocks prototype pollution', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-store-test-'));
    const file = path.join(tmpDir, 'db.json');

    const db = store.createStore(file, { defaults: { count: 0 } });
    db.set('guilds.123.prefix', '!');
    assert.equal(db.increment('count', 5), 5);
    assert.equal(db.push('items', 'a', 'b'), 2);
    assert.throws(() => db.set('__proto__.polluted', true), /Forbidden key segment/);

    // Corrupt main file and verify .bak recovery
    db.set('guilds.123.prefix', '?'); // ensures .bak has previous valid snapshot
    fs.writeFileSync(file, '{corrupted json', 'utf8');
    const recovered = store.createStore(file, { backup: true });
    assert.equal(recovered.get('guilds.123.prefix'), '!');

    // Encrypted store at rest
    const encFile = path.join(tmpDir, 'secret.db');
    const secretStore = store.createStore(encFile, { encryptKey: 'master-passphrase' });
    secretStore.set('api.token', 'very-sensitive-value');
    const rawDisk = fs.readFileSync(encFile, 'utf8');
    assert.ok(!rawDisk.includes('very-sensitive-value'));

    const reopened = store.createStore(encFile, { encryptKey: 'master-passphrase' });
    assert.equal(reopened.get('api.token'), 'very-sensitive-value');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

describe('cooldown module', () => {
  it('enforces cooldowns with bypass, sliding-window rate limits, and semaphore concurrency', async () => {
    const cd = cooldown.createCooldownManager({ defaultDurationMs: 100, bypassIds: ['admin'] });
    assert.equal(cd.check('ping', 'user1').allowed, true);
    const blocked = cd.check('ping', 'user1', { locale: 'de' });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.remainingMs > 0);
    assert.equal(cd.check('ping', 'admin').allowed, true);
    assert.equal(cd.check('ping', 'admin').bypassed, true);

    const limiter = cooldown.createRateLimiter({ limit: 3, windowMs: 100 });
    assert.equal(limiter.consume('ip1').allowed, true);
    assert.equal(limiter.consume('ip1').allowed, true);
    assert.equal(limiter.consume('ip1').allowed, true);
    assert.equal(limiter.consume('ip1').allowed, false);

    const sem = cooldown.createSemaphore(2);
    let maxConcurrent = 0;
    let active = 0;
    await Promise.all(Array.from({ length: 6 }, () => sem.run(async () => {
      active += 1;
      maxConcurrent = Math.max(maxConcurrent, active);
      await asyncUtils.sleep(15);
      active -= 1;
    })));
    assert.equal(maxConcurrent, 2);
  });
});

describe('async-utils module', () => {
  it('handles retry, withTimeout, CircuitBreaker, AsyncQueue priorities, and safeTry', async () => {
    let attempts = 0;
    const val = await asyncUtils.retry(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error('temporary');
      return 'ok';
    }, { retries: 3, minDelayMs: 5, jitter: false });
    assert.equal(val, 'ok');
    assert.equal(attempts, 3);

    await assert.rejects(
      () => asyncUtils.withTimeout(() => asyncUtils.sleep(100), 15),
      asyncUtils.TimeoutError
    );

    const breaker = new asyncUtils.CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 30, halfOpenSuccesses: 1 });
    await assert.rejects(() => breaker.execute(() => { throw new Error('boom'); }));
    await assert.rejects(() => breaker.execute(() => { throw new Error('boom'); }));
    assert.equal(breaker.state, 'OPEN');
    await assert.rejects(() => breaker.execute(() => 'nope'), asyncUtils.CircuitOpenError);
    await asyncUtils.sleep(35);
    assert.equal(await breaker.execute(() => 'recovered'), 'recovered');
    assert.equal(breaker.state, 'CLOSED');

    const queue = asyncUtils.createAsyncQueue({ concurrency: 1, paused: true });
    const order = [];
    queue.add(async () => order.push('low'), { priority: 1 });
    queue.add(async () => order.push('high'), { priority: 10 });
    queue.add(async () => order.push('mid'), { priority: 5 });
    queue.resume();
    await queue.onIdle();
    assert.deepEqual(order, ['high', 'mid', 'low']);

    const [err, okVal] = asyncUtils.safeTry(() => JSON.parse('{"a":1}'));
    assert.equal(err, null);
    assert.deepEqual(okVal, { a: 1 });

    const [badErr] = await asyncUtils.safeTryAsync(async () => { throw new Error('fail'); });
    assert.equal(badErr.message, 'fail');
  });
});

describe('scheduler module', () => {
  it('parses cron expressions, forecasts next runs, and runs interval/manual jobs cleanly', async () => {
    const base = new Date(2026, 0, 1, 8, 30, 0); // Thu Jan 1 2026 08:30
    const nextRuns = scheduler.getNextRuns('0 9 * * MON-FRI', 2, base);
    assert.equal(nextRuns.length, 2);
    assert.equal(nextRuns[0].getHours(), 9);
    assert.equal(nextRuns[0].getMinutes(), 0);
    assert.equal(nextRuns[0].getDate(), 1);
    assert.equal(nextRuns[1].getDate(), 2);

    const s = scheduler.createScheduler();
    let count = 0;
    s.every('tick', 20, () => { count += 1; });
    await asyncUtils.sleep(65);
    s.pause('tick');
    const pausedCount = count;
    await asyncUtils.sleep(45);
    assert.equal(count, pausedCount);
    await s.runNow('tick');
    assert.equal(count, pausedCount); // paused stays skipped
    s.resume('tick');
    await s.runNow('tick');
    assert.ok(count > pausedCount);
    s.stopAll();
  });
});
