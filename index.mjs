import logger from './logger.js';
import discordError from './discord-errors.js';
import terminal from './terminal.js';

export { logger, discordError, terminal };

export function startAll() {
  discordError.init();
  terminal.initTerminal();
  logger.success('All systems (Error-Translator, Terminal, Logger) active.', 'INIT');
}

const api = {
  logger,
  discordError,
  terminal,
  startAll
};

export default api;