import logger from './logger';
import discordError, { type DiscordErrorInitOptions } from './discord-errors';
import terminal, { type TerminalController, type TerminalOptions } from './terminal';
import runtimeChecks, { type RuntimeCheckOptions, type RuntimeCheckReport } from './runtime-checks';
import discordUtils from './discord-utils';
import discordComponents from './discord-components';
import discordInteractions from './discord-interactions';
import discordBot from './discord-bot';
import discordAuth from './discord-auth';
import dashboard from './dashboard';
import webhook from './webhook';
import cooldown from './cooldown';
import env from './env';
import cache from './cache';
import store from './store';
import asyncUtils from './async-utils';
import scheduler from './scheduler';
import health from './health';
import lifecycle, { type LifecycleManager, type LifecycleOptions } from './lifecycle';
import cryptoUtils from './crypto-utils';
import validator from './validator';
import events from './events';
import time from './time';
import http from './http';
import cli from './cli';

export {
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
  cli
};

export interface StartAllOptions {
  runtimeChecks?: RuntimeCheckOptions;
  discordError?: DiscordErrorInitOptions;
  terminal?: boolean | TerminalOptions;
  lifecycle?: boolean | LifecycleOptions;
}

export interface StartAllHandle {
  report: RuntimeCheckReport;
  discordError: { dispose: () => void };
  terminal: TerminalController | null;
  lifecycle: LifecycleManager | null;
  stop(): void;
}

export function startAll(options?: StartAllOptions): StartAllHandle;

declare const api: {
  logger: typeof logger;
  discordError: typeof discordError;
  terminal: typeof terminal;
  runtimeChecks: typeof runtimeChecks;
  discordUtils: typeof discordUtils;
  discordComponents: typeof discordComponents;
  discordInteractions: typeof discordInteractions;
  discordBot: typeof discordBot;
  discordAuth: typeof discordAuth;
  dashboard: typeof dashboard;
  webhook: typeof webhook;
  cooldown: typeof cooldown;
  env: typeof env;
  cache: typeof cache;
  store: typeof store;
  asyncUtils: typeof asyncUtils;
  scheduler: typeof scheduler;
  health: typeof health;
  lifecycle: typeof lifecycle;
  cryptoUtils: typeof cryptoUtils;
  validator: typeof validator;
  events: typeof events;
  time: typeof time;
  http: typeof http;
  cli: typeof cli;
  startAll: typeof startAll;
};

export default api;
