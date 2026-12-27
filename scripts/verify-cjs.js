'use strict';

const assert = require('assert');
const pkg = require('max-private-npm-package');

const SUBPATHS = [
  ['logger', 'info'],
  ['discord-errors', 'explainError'],
  ['terminal', 'initTerminal'],
  ['runtime-checks', 'runRuntimeChecks'],
  ['discord-utils', 'parseSnowflake'],
  ['discord-components', 'v2Message'],
  ['discord-interactions', 'paginateItems'],
  ['discord-bot', 'createBot'],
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
assert.strictEqual(typeof pkg.discordComponents.container, 'function');
assert.strictEqual(typeof pkg.discordInteractions.confirm, 'function');
assert.strictEqual(typeof pkg.discordBot.defineCommand, 'function');

for (const [subpath, member] of SUBPATHS) {
  const mod = require(`max-private-npm-package/${subpath}`);
  assert.ok(mod && mod[member] !== undefined, `Subpath "${subpath}" missing export "${member}"`);
}

console.log(`CommonJS root + ${SUBPATHS.length} subpath exports verified.`);
