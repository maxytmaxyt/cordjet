import type { IncomingMessage, Server, ServerResponse } from 'http';
import type { Logger } from './logger';
import type { DiscordAuthController, DiscordAuthSession, DiscordUserProfile } from './discord-auth';
import type { HealthRegistry, MetricsRegistry, SystemMonitor } from './health';
import type { LifecycleManager } from './lifecycle';
import type { BotController } from './discord-bot';
import type { JsonStore } from './store';

export interface HostingEnvironmentInfo {
  provider: 'pterodactyl' | 'container' | 'local';
  isPterodactyl: boolean;
  isContainer: boolean;
  host: string;
  port: number;
  publicUrl: string;
  serverUuid: string | null;
  location: string | null;
  memoryLimitMB: number | null;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  guildId: string;
  userId: string;
  username: string;
  action: string;
  changes: unknown;
}

export interface DashboardRouteContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
  session: DiscordAuthSession | null;
  user: DiscordUserProfile | null;
  client: any;
  bot: BotController | null;
  store: JsonStore | null;
  broadcast(eventName: string, payload: unknown): void;
  recordAudit(guildId: string, user: DiscordUserProfile | null | undefined, action: string, changes: unknown): AuditEntry;
  json(data: unknown, status?: number): void;
  redirect(location: string, status?: number): void;
}

export type DashboardRouteHandler = (ctx: DashboardRouteContext) => void | Promise<void>;

export interface DashboardServerOptions {
  host?: string;
  port?: number;
  distDir?: string;
  viteDevUrl?: string;
  client?: any;
  bot?: BotController;
  auth?: DiscordAuthController;
  store?: JsonStore;
  logger?: Logger;
  title?: string;
  trustProxy?: boolean;
  corsOrigin?: string;
  apiRateLimit?: false | { limit?: number; windowMs?: number | string };
  sseStatsIntervalMs?: number;
  validateSettings?: (incoming: Record<string, unknown>, guildId: string) => Record<string, unknown> | Promise<Record<string, unknown>>;
  monitor?: SystemMonitor;
  healthRegistry?: HealthRegistry;
  metrics?: MetricsRegistry;
  silent?: boolean;
}

export interface DashboardServerHandle {
  server: Server;
  hosting: HostingEnvironmentInfo;
  monitor: SystemMonitor;
  healthRegistry: HealthRegistry;
  metrics: MetricsRegistry;
  broadcast(eventName: string, payload: unknown): void;
  recordAudit(guildId: string, user: DiscordUserProfile | null | undefined, action: string, changes: unknown): AuditEntry;
  getAuditEntries(guildId: string, limit?: number): AuditEntry[];
  get(pattern: string, handler: DashboardRouteHandler, opts?: { requireAuth?: boolean; requireGuildAdmin?: boolean }): this;
  post(pattern: string, handler: DashboardRouteHandler, opts?: { requireAuth?: boolean; requireGuildAdmin?: boolean }): this;
  put(pattern: string, handler: DashboardRouteHandler, opts?: { requireAuth?: boolean; requireGuildAdmin?: boolean }): this;
  patch(pattern: string, handler: DashboardRouteHandler, opts?: { requireAuth?: boolean; requireGuildAdmin?: boolean }): this;
  delete(pattern: string, handler: DashboardRouteHandler, opts?: { requireAuth?: boolean; requireGuildAdmin?: boolean }): this;
  start(): Promise<{ host: string; port: number; url: string; publicUrl: string; hosting: HostingEnvironmentInfo }>;
  stop(): Promise<void>;
}

export const MIME_TYPES: Readonly<Record<string, string>>;
export function detectHostingEnv(envSource?: Record<string, string | undefined>): HostingEnvironmentInfo;
export function generateViteConfig(options?: { apiPort?: number; outDir?: string; react?: boolean; tailwind?: boolean }): string;
export function createDashboardServer(options?: DashboardServerOptions): DashboardServerHandle;
export function startBotWithDashboard(options: {
  bot?: BotController;
  dashboard: DashboardServerHandle;
  token?: string;
  pterodactylReadyMessage?: string | false;
  exitOnComplete?: boolean;
}): Promise<{ address: { host: string; port: number; url: string; publicUrl: string; hosting: HostingEnvironmentInfo }; lifecycle: LifecycleManager; stop(): Promise<void> }>;

declare const dashboard: {
  MIME_TYPES: typeof MIME_TYPES;
  detectHostingEnv: typeof detectHostingEnv;
  generateViteConfig: typeof generateViteConfig;
  createDashboardServer: typeof createDashboardServer;
  startBotWithDashboard: typeof startBotWithDashboard;
};
export default dashboard;
