const { logger, discordError, terminal, runtimeChecks } = require('max-private-npm-package');

runtimeChecks.runRuntimeChecks({
  api: {
    logger,
    discordError,
    terminal
  }
});