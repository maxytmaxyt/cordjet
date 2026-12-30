'use strict';

const assert = require('assert');
const pkg = require('cordjet');

const SUBPATHS = [
  ['logger', 'info'],
  ['discord-errors', 'explainError'],
  ['terminal', 'initTerminal'],
  ['runtime-checks', 'runRuntimeChecks'],
  ['discord-utils', 'parseSnowflake'],
  ['discord-components', 'v2Message'],
  ['discord-interactions', 'paginateItems'],
  ['discord-bot', 'createBot'],
  ['discord-auth', 'createDiscordAuth'],
  ['dashboard', 'createDashboardServer'],
  ['webhook', 'createWebhookClient'],
  ['webhooks-server', 'verifyDiscordInteractionSignature'],
  ['cooldown', 'createCooldownManager'],
  ['i18n', 'createI18n'],
  ['economy', 'createEconomy'],
  ['moderation', 'createModCaseManager'],
  ['tickets', 'createTicketManager'],
  ['giveaways', 'createGiveawayManager'],
  ['templates', 'renderTemplate'],
  ['backup', 'createBackup'],
  ['text', 'fuzzySearch'],
  ['cards', 'renderRankCard'],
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
assert.strictEqual(typeof pkg.i18n.createI18n, 'function');
assert.strictEqual(typeof pkg.economy.createLeveling, 'function');
assert.strictEqual(typeof pkg.moderation.createContentFilter, 'function');
assert.strictEqual(typeof pkg.tickets.generateTranscript, 'function');
assert.strictEqual(typeof pkg.giveaways.createGiveawayManager, 'function');
assert.strictEqual(typeof pkg.templates.buildDiscordPlaceholders, 'function');
assert.strictEqual(typeof pkg.backup.createBackup, 'function');
assert.strictEqual(typeof pkg.webhooksServer.verifyGitHubSignature, 'function');
assert.strictEqual(typeof pkg.text.fuzzySearch, 'function');
assert.strictEqual(typeof pkg.cards.renderRankCard, 'function');

for (const [subpath, member] of SUBPATHS) {
  const mod = require(`cordjet/${subpath}`);
  assert.ok(mod && mod[member] !== undefined, `Subpath "${subpath}" missing export "${member}"`);
}

console.log(`CommonJS root + ${SUBPATHS.length} subpath exports verified.`);
