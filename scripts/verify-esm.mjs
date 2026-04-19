import assert from 'assert';
import pkg, { logger, discordError, terminal, runtimeChecks, startAll } from 'max-private-npm-package';
import loggerSub, { info } from 'max-private-npm-package/logger';
import discordErrorSub, { logFriendlyError } from 'max-private-npm-package/discord-errors';
import terminalSub, { initTerminal } from 'max-private-npm-package/terminal';
import runtimeChecksSub, { runRuntimeChecks } from 'max-private-npm-package/runtime-checks';

assert.strictEqual(typeof pkg.startAll, 'function');
assert.strictEqual(typeof startAll, 'function');
assert.strictEqual(typeof logger.info, 'function');
assert.strictEqual(typeof discordError.init, 'function');
assert.strictEqual(typeof terminal.initTerminal, 'function');
assert.strictEqual(typeof runtimeChecks.runRuntimeChecks, 'function');
assert.strictEqual(typeof loggerSub.info, 'function');
assert.strictEqual(typeof info, 'function');
assert.strictEqual(typeof discordErrorSub.logFriendlyError, 'function');
assert.strictEqual(typeof logFriendlyError, 'function');
assert.strictEqual(typeof terminalSub.initTerminal, 'function');
assert.strictEqual(typeof initTerminal, 'function');
assert.strictEqual(typeof runtimeChecksSub.runRuntimeChecks, 'function');
assert.strictEqual(typeof runRuntimeChecks, 'function');

console.log('ESM exports verified.');
