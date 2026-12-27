'use strict';

const assert = require('assert');
const pkg = require('max-private-npm-package');

const SUBPATHS = [
  ['logger', 'info'],
  ['discord-errors', 'explainError'],
  ['terminal', 'initTerminal'],
  ['runtime-checks', 'runRuntimeChecks'],
  ['discord-utils', 'parseSnowflake'],
  ['webhook', 'createWebhookClient'],
  ['cooldown', 'createCooldownManager'],
  ['env', 'validateEnv'],
  ['cache', 'createCache'],
  ['store', 'createStore'],
  ['async-utils', 'retry'],
  ['scheduler', 'createScheduler'],
  ['health', 'createHealthServer'],
  ['lifecycle', 'createLifecycle'],
  ['crypto-utils', 'encrypt'],
  ['validator', 'v'],
  ['events', 'createEventBus'],
  ['time', 'parseDuration'],
  ['http', 'createHttpClient'],
  ['cli', 'formatTable']
];

assert.strictEqual(typeof pkg.startAll, 'function');
assert.strictEqual(typeof pkg.logger.info, 'function');
assert.strictEqual(typeof pkg.discordError.init, 'function');
assert.strictEqual(typeof pkg.discordError.logFriendlyError, 'function');
assert.strictEqual(typeof pkg.terminal.initTerminal, 'function');
assert.strictEqual(typeof pkg.runtimeChecks.runRuntimeChecks, 'function');
assert.strictEqual(typeof pkg.discordUtils.parseSnowflake, 'function');
assert.strictEqual(typeof pkg.webhook.EmbedBuilder, 'function');
assert.strictEqual(typeof pkg.cooldown.CooldownManager, 'function');
assert.strictEqual(typeof pkg.env.validateEnv, 'function');
assert.strictEqual(typeof pkg.cache.Cache, 'function');
assert.strictEqual(typeof pkg.store.JsonStore, 'function');
assert.strictEqual(typeof pkg.asyncUtils.CircuitBreaker, 'function');
assert.strictEqual(typeof pkg.scheduler.parseCron, 'function');
assert.strictEqual(typeof pkg.health.createHealthServer, 'function');
assert.strictEqual(typeof pkg.lifecycle.createLifecycle, 'function');
assert.strictEqual(typeof pkg.cryptoUtils.encrypt, 'function');
assert.strictEqual(typeof pkg.validator.v.object, 'function');
assert.strictEqual(typeof pkg.events.EventBus, 'function');
assert.strictEqual(typeof pkg.time.formatDuration, 'function');
assert.strictEqual(typeof pkg.http.createHttpClient, 'function');
assert.strictEqual(typeof pkg.cli.parseArgv, 'function');

for (const [subpath, member] of SUBPATHS) {
  const mod = require(`max-private-npm-package/${subpath}`);
  assert.ok(mod && mod[member] !== undefined, `Subpath "${subpath}" missing export "${member}"`);
}

console.log(`CommonJS root + ${SUBPATHS.length} subpath exports verified.`);
