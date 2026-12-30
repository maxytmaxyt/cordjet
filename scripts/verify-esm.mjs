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
} from 'cordjet';

import loggerSub, { info, createLogger } from 'cordjet/logger';
import discordErrorSub, { logFriendlyError, explainError } from 'cordjet/discord-errors';
import terminalSub, { initTerminal } from 'cordjet/terminal';
import runtimeChecksSub, { runRuntimeChecks, runRuntimeChecksAsync } from 'cordjet/runtime-checks';
import discordUtilsSub, { parseSnowflake, splitMessage } from 'cordjet/discord-utils';
import discordComponentsSub, { v2Message, container, ComponentRouter } from 'cordjet/discord-components';
import discordInteractionsSub, { smartReply, confirm, paginateItems, promptModal } from 'cordjet/discord-interactions';
import discordBotSub, { defineCommand, defineEvent, deployCommands, createBot } from 'cordjet/discord-bot';
import discordAuthSub, { createDiscordAuth, generatePkcePair } from 'cordjet/discord-auth';
import dashboardSub, { createDashboardServer, startBotWithDashboard, detectHostingEnv } from 'cordjet/dashboard';
import webhookSub, { EmbedBuilder, createWebhookClient } from 'cordjet/webhook';
import webhooksServerSub, { verifyGitHubSignature, verifyStripeSignature, verifyDiscordInteractionSignature } from 'cordjet/webhooks-server';
import cooldownSub, { CooldownManager, RateLimiter } from 'cordjet/cooldown';
import i18nSub, { createI18n, I18n } from 'cordjet/i18n';
import economySub, { createEconomy, createLeveling } from 'cordjet/economy';
import moderationSub, { createModCaseManager, createContentFilter } from 'cordjet/moderation';
import ticketsSub, { createTicketManager, generateTranscript } from 'cordjet/tickets';
import giveawaysSub, { createGiveawayManager, pickWeightedWinners } from 'cordjet/giveaways';
import templatesSub, { renderTemplate, buildDiscordPlaceholders } from 'cordjet/templates';
import backupSub, { createBackup, verifyBackup, restoreBackup } from 'cordjet/backup';
import textSub, { fuzzySearch, formatDiff, parseCsv, slugify } from 'cordjet/text';
import cardsSub, { renderRankCard, renderWelcomeCard, renderSparkline, renderBadge } from 'cordjet/cards';
import envSub, { validateEnv, parseEnv } from 'cordjet/env';
import cacheSub, { Cache, memoize } from 'cordjet/cache';
import storeSub, { JsonStore, createStore } from 'cordjet/store';
import asyncUtilsSub, { retry, CircuitBreaker } from 'cordjet/async-utils';
import schedulerSub, { parseCron, createScheduler } from 'cordjet/scheduler';
import healthSub, { createHealthServer, MetricsRegistry } from 'cordjet/health';
import lifecycleSub, { createLifecycle, watchMemory } from 'cordjet/lifecycle';
import cryptoUtilsSub, { encrypt, decrypt, signToken } from 'cordjet/crypto-utils';
import validatorSub, { v, ValidationError } from 'cordjet/validator';
import eventsSub, { EventBus, createEventBus } from 'cordjet/events';
import timeSub, { parseDuration, formatDuration } from 'cordjet/time';
import httpSub, { createHttpClient, HttpError } from 'cordjet/http';
import cliSub, { parseArgv, formatTable, ansi } from 'cordjet/cli';

const checks = [
  pkg.startAll, startAll, logger.info, discordError.init, terminal.initTerminal,
  runtimeChecks.runRuntimeChecks, discordUtils.parseSnowflake,
  discordComponents.v2Message, discordInteractions.confirm, discordBot.createBot,
  discordAuth.createDiscordAuth, dashboard.createDashboardServer,
  webhook.EmbedBuilder, webhooksServer.verifyGitHubSignature, cooldown.CooldownManager,
  i18n.createI18n, economy.createEconomy, moderation.createContentFilter,
  tickets.generateTranscript, giveaways.createGiveawayManager, templates.renderTemplate,
  backup.createBackup, text.fuzzySearch, cards.renderRankCard,
  env.validateEnv, cache.Cache, store.JsonStore, asyncUtils.retry, scheduler.parseCron,
  health.createHealthServer, lifecycle.createLifecycle, cryptoUtils.encrypt,
  validator.v.string, events.createEventBus, time.parseDuration, http.createHttpClient, cli.formatTable,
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
  webhooksServerSub.verifyGitHubSignature, verifyGitHubSignature, verifyStripeSignature, verifyDiscordInteractionSignature,
  cooldownSub.CooldownManager, CooldownManager, RateLimiter,
  i18nSub.createI18n, createI18n, I18n,
  economySub.createEconomy, createEconomy, createLeveling,
  moderationSub.createModCaseManager, createModCaseManager, createContentFilter,
  ticketsSub.generateTranscript, createTicketManager, generateTranscript,
  giveawaysSub.createGiveawayManager, createGiveawayManager, pickWeightedWinners,
  templatesSub.renderTemplate, renderTemplate, buildDiscordPlaceholders,
  backupSub.createBackup, createBackup, verifyBackup, restoreBackup,
  textSub.fuzzySearch, fuzzySearch, formatDiff, parseCsv, slugify,
  cardsSub.renderRankCard, renderRankCard, renderWelcomeCard, renderSparkline, renderBadge,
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

console.log('ESM root + all 35 subpath default & named exports verified.');
