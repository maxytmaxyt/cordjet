import type { Logger } from './logger';
import type { CooldownManager } from './cooldown';
import type { ComponentRouter, ModalFieldSpec, SelectOptionSpec } from './discord-components';
import type { ConfirmOptions, PaginateItemsOptions, PaginateOptions, StatusReplyOptions } from './discord-interactions';
import type { PermissionResolvable } from './discord-utils';

export type CommandOptionType = 'string' | 'str' | 'integer' | 'int' | 'boolean' | 'bool' | 'user' | 'member' | 'channel' | 'role' | 'mentionable' | 'number' | 'float' | 'attachment';

export interface CommandOptionSpec {
  type: CommandOptionType | number;
  description?: string;
  required?: boolean;
  default?: unknown;
  autocomplete?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  channelTypes?: number[];
  choices?: Array<string | number | { name: string; value: string | number }>;
}

export interface BotContext {
  interaction: any;
  client: any;
  bot: BotController;
  command: DefinedCommand;
  subcommand: string | null;
  args: Record<string, any>;
  user: any;
  member: any;
  guild: any;
  channel: any;
  logger: Logger;
  store: any;
  cache: any;
  reply(payload: string | Record<string, unknown>, opts?: Record<string, unknown>): Promise<any>;
  success(message: string, opts?: StatusReplyOptions): Promise<any>;
  error(message: string, opts?: StatusReplyOptions): Promise<any>;
  warn(message: string, opts?: StatusReplyOptions): Promise<any>;
  info(message: string, opts?: StatusReplyOptions): Promise<any>;
  defer(ephemeral?: boolean): Promise<any>;
  confirm(messageOrOptions: string | ConfirmOptions, opts?: ConfirmOptions): Promise<boolean>;
  paginate(pagesOrRenderer: unknown[] | ((idx: number, total: number) => unknown), opts?: PaginateOptions): Promise<any>;
  paginateItems<T>(items: Iterable<T>, opts?: PaginateItemsOptions<T>): Promise<any>;
  promptModal(spec: { id?: string; title: string; fields: ModalFieldSpec[]; useLabels?: boolean; timeoutMs?: number }): Promise<{ submitted: boolean; timedOut: boolean; values: Record<string, string>; submission: any | null }>;
  selectPrompt(spec: { content?: string; placeholder?: string; options: Array<string | SelectOptionSpec>; minValues?: number; maxValues?: number; ephemeral?: boolean; timeoutMs?: number }): Promise<{ selected: boolean; timedOut: boolean; values: string[]; interaction: any | null }>;
}

export interface SubcommandSpec {
  description?: string;
  options?: Record<string, CommandOptionType | CommandOptionSpec>;
  run?: (ctx: BotContext) => void | Promise<void>;
}

export interface CommandSpec {
  name: string;
  type?: 'chat' | 'slash' | 'user' | 'message' | 1 | 2 | 3;
  description?: string;
  options?: Record<string, CommandOptionType | CommandOptionSpec>;
  subcommands?: Record<string, SubcommandSpec>;
  permissions?: PermissionResolvable | PermissionResolvable[];
  botPermissions?: PermissionResolvable | PermissionResolvable[];
  cooldown?: number | string;
  guildOnly?: boolean;
  ownerOnly?: boolean;
  nsfw?: boolean;
  defer?: boolean | 'ephemeral';
  contexts?: number[];
  integrationTypes?: number[];
  autocomplete?: (ctx: { interaction: any; client: any; bot: BotController; focused: any }) => void | Promise<void>;
  run?: (ctx: BotContext) => void | Promise<void>;
}

export interface DefinedCommand extends CommandSpec {
  readonly _isDefinedCommand: true;
  toJSON(): Record<string, unknown>;
}

export interface DefinedEvent {
  readonly _isDefinedEvent: true;
  name: string;
  once: boolean;
  run: (...args: any[]) => void | Promise<void>;
}

export interface DeployCommandsOptions {
  token?: string;
  clientId?: string;
  guildId?: string;
  guildIds?: string[];
  commands?: Array<DefinedCommand | Record<string, unknown>>;
  clear?: boolean;
  cacheFile?: string;
  force?: boolean;
  retries?: number;
  apiBaseUrl?: string;
  fetch?: typeof fetch;
}

export interface BotController {
  client: any;
  commands: Map<string, DefinedCommand>;
  router: ComponentRouter;
  cooldowns: CooldownManager;
  logger: Logger;
  registerCommand(cmd: CommandSpec | DefinedCommand): BotController;
  registerEvent(evt: { name: string; once?: boolean; run: (...args: any[]) => void | Promise<void> }): BotController;
  handleInteraction(interaction: any): Promise<void>;
  loadAll(): Promise<BotController>;
  deploy(options?: DeployCommandsOptions): Promise<{ skipped: boolean; count: number; hash: string; deployed: Array<{ scope: string; count: number; commands: unknown }> }>;
  reloadCommand(name: string): Promise<DefinedCommand>;
  start(token?: string): Promise<BotController>;
  stop(): void;
}

export const OPTION_TYPES: Readonly<Record<string, number>>;
export const COMMAND_TYPES: Readonly<Record<string, number>>;

export function defineCommand(spec: CommandSpec): DefinedCommand;
export function defineEvent(spec: { name: string; once?: boolean; run: (...args: any[]) => void | Promise<void> }): DefinedEvent;
export function extractOptions(interaction: any, optionsMap: Record<string, CommandOptionType | CommandOptionSpec> | null): Record<string, any>;
export function deployCommands(options?: DeployCommandsOptions): Promise<{ skipped: boolean; reason?: string; count: number; hash: string; deployed: Array<{ scope: string; count: number; commands: unknown }> }>;
export function loadCommandsFromDir(dir: string): Promise<DefinedCommand[]>;
export function loadEventsFromDir(dir: string): Promise<DefinedEvent[]>;
export function createBot(options: {
  client: any;
  commands?: Array<CommandSpec | DefinedCommand>;
  commandsDir?: string;
  events?: Array<{ name: string; once?: boolean; run: (...args: any[]) => void | Promise<void> }>;
  eventsDir?: string;
  componentRouter?: ComponentRouter;
  owners?: string[];
  locale?: 'en' | 'de';
  defaultCooldown?: number | string;
  autoDeploy?: boolean;
  deployOptions?: DeployCommandsOptions;
  errorWebhook?: string | any;
  onCommandError?: (err: Error, interaction: any, diag: any) => void | Promise<void>;
  store?: any;
  cache?: any;
  logger?: Logger;
  lifecycle?: boolean;
}): BotController;

declare const discordBot: Record<string, unknown>;
export default discordBot;
