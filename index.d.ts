import logger from './logger';
import discordError from './discord-errors';
import terminal from './terminal';

export { logger, discordError, terminal };

export function startAll(): void;

declare const api: {
  logger: typeof logger;
  discordError: typeof discordError;
  terminal: typeof terminal;
  startAll: typeof startAll;
};

export default api;