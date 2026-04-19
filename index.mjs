import logger from './logger.js';
import discordError from './discord-errors.js';
import terminal from './terminal.js';
import runtimeChecks from './runtime-checks.js';

export { logger, discordError, terminal, runtimeChecks };

export function startAll() {
  runtimeChecks.runRuntimeChecks({
    api: {
      logger,
      discordError,
      terminal
    }
  });
  discordError.init();
  terminal.initTerminal();
  logger.success('All systems (Error-Translator, Terminal, Logger) active.', 'INIT');
}

const api = {
  logger,
  discordError,
  terminal,
  runtimeChecks,
  startAll
};

export default api;