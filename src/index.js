'use strict';

const logger = require('./logger.js');
const discordError = require('./discord-errors.js');
const terminal = require('./terminal.js');
const runtimeChecks = require('./runtime-checks.js');
const discordUtils = require('./discord-utils.js');
const discordComponents = require('./discord-components.js');
const discordInteractions = require('./discord-interactions.js');
const discordBot = require('./discord-bot.js');
const discordAuth = require('./discord-auth.js');
const dashboard = require('./dashboard.js');
const webhook = require('./webhook.js');
const webhooksServer = require('./webhooks-server.js');
const cooldown = require('./cooldown.js');
const i18n = require('./i18n.js');
const economy = require('./economy.js');
const moderation = require('./moderation.js');
const tickets = require('./tickets.js');
const giveaways = require('./giveaways.js');
const templates = require('./templates.js');
const backup = require('./backup.js');
const text = require('./text.js');
const cards = require('./cards.js');
const env = require('./env.js');
const cache = require('./cache.js');
const store = require('./store.js');
const asyncUtils = require('./async-utils.js');
const scheduler = require('./scheduler.js');
const health = require('./health.js');
const lifecycle = require('./lifecycle.js');
const cryptoUtils = require('./crypto-utils.js');
const validator = require('./validator.js');
const events = require('./events.js');
const time = require('./time.js');
const http = require('./http.js');
const cli = require('./cli.js');

/**
 * Bootstraps runtime checks, Discord error interpreter, optional terminal,
 * and optional lifecycle signal handlers in one call.
 */
function startAll(options = {}) {
  const report = runtimeChecks.runRuntimeChecks({
    api: {
      logger,
      discordError,
      terminal
    },
    ...(options.runtimeChecks || {})
  });

  const errorHandle = discordError.init(options.discordError || {});

  let terminalHandle = null;
  if (options.terminal !== false) {
    terminalHandle = terminal.initTerminal(typeof options.terminal === 'object' ? options.terminal : {});
  }

  let lifecycleHandle = null;
  if (options.lifecycle) {
    lifecycleHandle = lifecycle.createLifecycle(typeof options.lifecycle === 'object' ? options.lifecycle : {});
    lifecycleHandle.installSignalHandlers();
    lifecycleHandle.onShutdown('core-tools', () => {
      if (terminalHandle) terminalHandle.stop();
      errorHandle.dispose();
    }, { priority: -10 });
  }

  logger.success('All systems (cordjet 35-module Discord Bot, Dashboard & Node Toolkit) active.', 'INIT');

  return {
    report,
    discordError: errorHandle,
    terminal: terminalHandle,
    lifecycle: lifecycleHandle,
    stop() {
      if (terminalHandle) terminalHandle.stop();
      errorHandle.dispose();
      if (lifecycleHandle) lifecycleHandle.uninstallSignalHandlers();
    }
  };
}

module.exports = {
  logger,
  discordError,
  runtimeChecks,
  terminal,
  discordUtils,
  discordComponents,
  discordInteractions,
  discordBot,
  discordAuth,
  dashboard,
  webhook,
  webhooksServer,
  cooldown,
  i18n,
  economy,
  moderation,
  tickets,
  giveaways,
  templates,
  backup,
  text,
  cards,
  env,
  cache,
  store,
  asyncUtils,
  scheduler,
  health,
  lifecycle,
  cryptoUtils,
  validator,
  events,
  time,
  http,
  cli,
  startAll
};
