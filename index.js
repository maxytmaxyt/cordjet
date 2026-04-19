const logger = require('./logger.js');
const discordError = require('./discord-errors.js');
const terminal = require('./terminal.js');

module.exports = {
  logger,
  discordError,
  terminal,
  // Shortcut to start everything at once
  startAll: () => {
    discordError.init();
    terminal.initTerminal();
    logger.success("All systems (Error-Translator, Terminal, Logger) active.", "INIT");
  }
};