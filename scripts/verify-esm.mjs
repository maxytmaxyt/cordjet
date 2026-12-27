import assert from 'assert';
import pkg, {
  logger,
  discordError,
  terminal,
  runtimeChecks,
  discordUtils,
  discordComponents,
  discordInteractions,
  discordBot,
  discordAuth,
  dashboard,
  webhook,
  cooldown,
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
} from 'max-private-npm-package';

import loggerSub, { info, createLogger } from 'max-private-npm-package/logger';
import discordErrorSub, { logFriendlyError, explainError } from 'max-private-npm-package/discord-errors';
import terminalSub, { initTerminal } from 'max-private-npm-package/terminal';
import runtimeChecksSub, { runRuntimeChecks, runRuntimeChecksAsync } from 'max-private-npm-package/runtime-checks';
import discordUtilsSub, { parseSnowflake, splitMessage } from 'max-private-npm-package/discord-utils';
import discordComponentsSub, { v2Message, container, ComponentRouter } from 'max-private-npm-package/discord-components';
import discordInteractionsSub, { smartReply, confirm, paginateItems, promptModal } from 'max-private-npm-package/discord-interactions';
import discordBotSub, { defineCommand, defineEvent, deployCommands, createBot } from 'max-private-npm-package/discord-bot';
import discordAuthSub, { createDiscordAuth, generatePkcePair } from 'max-private-npm-package/discord-auth';
import dashboardSub, { createDashboardServer, startBotWithDashboard, detectHostingEnv } from 'max-private-npm-package/dashboard';
import webhookSub, { EmbedBuilder, createWebhookClient } from 'max-private-npm-package/webhook';
import cooldownSub, { CooldownManager, RateLimiter } from 'max-private-npm-package/cooldown';
import envSub, { validateEnv, parseEnv } from 'max-private-npm-package/env';
import cacheSub, { Cache, memoize } from 'max-private-npm-package/cache';
import storeSub, { JsonStore, createStore } from 'max-private-npm-package/store';
import asyncUtilsSub, { retry, CircuitBreaker } from 'max-private-npm-package/async-utils';
import schedulerSub, { parseCron, createScheduler } from 'max-private-npm-package/scheduler';
import healthSub, { createHealthServer, MetricsRegistry } from 'max-private-npm-package/health';
import lifecycleSub, { createLifecycle, watchMemory } from 'max-private-npm-package/lifecycle';
import cryptoUtilsSub, { encrypt, decrypt, signToken } from 'max-private-npm-package/crypto-utils';
import validatorSub, { v, ValidationError } from 'max-private-npm-package/validator';
import eventsSub, { EventBus, createEventBus } from 'max-private-npm-package/events';
import timeSub, { parseDuration, formatDuration } from 'max-private-npm-package/time';
import httpSub, { createHttpClient, HttpError } from 'max-private-npm-package/http';
import cliSub, { parseArgv, formatTable, ansi } from 'max-private-npm-package/cli';

const checks = [
  pkg.startAll, startAll, logger.info, discordError.init, terminal.initTerminal,
  runtimeChecks.runRuntimeChecks, discordUtils.parseSnowflake,
  discordComponents.v2Message, discordInteractions.confirm, discordBot.createBot,
  discordAuth.createDiscordAuth, dashboard.createDashboardServer,
  webhook.EmbedBuilder, cooldown.CooldownManager, env.validateEnv, cache.Cache,
  store.JsonStore, asyncUtils.retry, scheduler.parseCron, health.createHealthServer,
  lifecycle.createLifecycle, cryptoUtils.encrypt, validator.v.string, events.createEventBus,
  time.parseDuration, http.createHttpClient, cli.formatTable,
  loggerSub.info, info, createLogger,
  discordErrorSub.logFriendlyError, logFriendlyError, explainError,
  terminalSub.initTerminal, initTerminal,
  runtimeChecksSub.runRuntimeChecks, runRuntimeChecks, runRuntimeChecksAsync,
  discordUtilsSub.parseSnowflake, parseSnowflake, splitMessage,
  discordComponentsSub.v2Message, v2Message, container, ComponentRouter,
  discordInteractionsSub.confirm, smartReply, confirm, paginateItems, promptModal,
  discordBotSub.createBot, defineCommand, defineEvent, deployCommands, createBot,
  discordAuthSub.createDiscordAuth, createDiscordAuth, generatePkcePair,
  dashboardSub.createDashboardServer, createDashboardServer, startBotWithDashboard, detectHostingEnv,
  webhookSub.EmbedBuilder, EmbedBuilder, createWebhookClient,
  cooldownSub.CooldownManager, CooldownManager, RateLimiter,
  envSub.validateEnv, validateEnv, parseEnv,
  cacheSub.Cache, Cache, memoize,
  storeSub.JsonStore, JsonStore, createStore,
  asyncUtilsSub.retry, retry, CircuitBreaker,
  schedulerSub.parseCron, parseCron, createScheduler,
  healthSub.createHealthServer, createHealthServer, MetricsRegistry,
  lifecycleSub.createLifecycle, createLifecycle, watchMemory,
  cryptoUtilsSub.encrypt, encrypt, decrypt, signToken,
  validatorSub.ValidationError, v.object, ValidationError,
  eventsSub.EventBus, EventBus, createEventBus,
  timeSub.parseDuration, parseDuration, formatDuration,
  httpSub.HttpError, createHttpClient, HttpError,
  cliSub.ansi.bold, parseArgv, formatTable, ansi.red
];

for (const fn of checks) {
  assert.strictEqual(typeof fn, 'function');
}

console.log('ESM root + all 25 subpath default & named exports verified.');
