const assert = require('assert');

const pkg = require('max-private-npm-package');
const logger = require('max-private-npm-package/logger');
const discordError = require('max-private-npm-package/discord-errors');
const terminal = require('max-private-npm-package/terminal');

assert.strictEqual(typeof pkg.startAll, 'function');
assert.strictEqual(typeof pkg.logger.info, 'function');
assert.strictEqual(typeof pkg.discordError.init, 'function');
assert.strictEqual(typeof pkg.terminal.initTerminal, 'function');
assert.strictEqual(typeof logger.info, 'function');
assert.strictEqual(typeof discordError.logFriendlyError, 'function');
assert.strictEqual(typeof terminal.initTerminal, 'function');

console.log('CommonJS exports verified.');
