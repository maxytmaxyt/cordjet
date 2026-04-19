import logger from './logger';
import discordError from './discord-errors';
import terminal from './terminal';
import runtimeChecks from './runtime-checks';

export { logger, discordError, terminal, runtimeChecks };

export function startAll(): void;

declare const api: {
  logger: typeof logger;
  discordError: typeof discordError;
  terminal: typeof terminal;
  runtimeChecks: typeof runtimeChecks;
  startAll: typeof startAll;
};

export default api;