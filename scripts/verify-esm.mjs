import assert from 'assert';
import pkg, { logger, discordError, terminal, startAll } from 'max-private-npm-package';
import loggerSub, { info } from 'max-private-npm-package/logger';
import discordErrorSub, { logFriendlyError } from 'max-private-npm-package/discord-errors';
import terminalSub, { initTerminal } from 'max-private-npm-package/terminal';

assert.strictEqual(typeof pkg.startAll, 'function');
assert.strictEqual(typeof startAll, 'function');
assert.strictEqual(typeof logger.info, 'function');
assert.strictEqual(typeof discordError.init, 'function');
assert.strictEqual(typeof terminal.initTerminal, 'function');
assert.strictEqual(typeof loggerSub.info, 'function');
assert.strictEqual(typeof info, 'function');
assert.strictEqual(typeof discordErrorSub.logFriendlyError, 'function');
assert.strictEqual(typeof logFriendlyError, 'function');
assert.strictEqual(typeof terminalSub.initTerminal, 'function');
assert.strictEqual(typeof initTerminal, 'function');

console.log('ESM exports verified.');
