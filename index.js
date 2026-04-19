const logger = require('./logger.js');
const discordError = require('./discord-errors.js');
const terminal = require('./terminal.js');
const runtimeChecks = require('./runtime-checks.js');

module.exports = {
  logger,
  discordError,
  runtimeChecks,
  terminal,
  startAll: () => {
    runtimeChecks.runRuntimeChecks({
      api: {
        logger,
        discordError,
        terminal
      }
    });
    discordError.init();
    terminal.initTerminal();
    logger.success("All systems (Error-Translator, Terminal, Logger) active.", "INIT");
  }
};