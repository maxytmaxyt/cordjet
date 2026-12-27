import type { Server } from 'http';

export interface SystemSnapshot {
  timestamp: string;
  pid: number;
  nodeVersion: string;
  platform: string;
  hostname: string;
  cpuCount: number;
  loadAvg: number[];
  uptimeMs: number;
  uptimeFormatted: string;
  eventLoopLagMs: number;
  memory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    externalBytes: number;
    rssFormatted: string;
    heapUsedFormatted: string;
    heapTotalFormatted: string;
    heapUsagePercent: number;
    systemTotalBytes: number;
    systemFreeBytes: number;
    systemFreeFormatted: string;
    systemTotalFormatted: string;
  };
}

export class SystemMonitor {
  constructor(options?: { trackEventLoopLag?: boolean; lagIntervalMs?: number });
  startEventLoopTracker(intervalMs?: number): void;
  stop(): void;
  getSnapshot(): SystemSnapshot;
}

export class HealthRegistry {
  addCheck(name: string, checkFn: () => boolean | { ok?: boolean; details?: unknown } | Promise<boolean | { ok?: boolean; details?: unknown }>, options?: { timeoutMs?: number; critical?: boolean }): this;
  removeCheck(name: string): boolean;
  evaluate(): Promise<{ status: 'healthy' | 'degraded' | 'unhealthy'; ok: boolean; timestamp: string; durationMs: number; checks: Record<string, { status: string; durationMs: number; details?: unknown; error?: string }> }>;
}

export class MetricsRegistry {
  constructor(prefix?: string);
  inc(name: string, delta?: number, help?: string): number;
  gauge(name: string, value: number, help?: string): number;
  observe(name: string, value: number, help?: string): { count: number; sum: number; min: number; max: number };
  toJSON(): { counters: Record<string, number>; gauges: Record<string, number>; histograms: Record<string, { count: number; sum: number; avg: number; min: number; max: number }> };
  toPrometheus(): string;
}

export interface HealthServerHandle {
  server: Server;
  registry: HealthRegistry;
  metrics: MetricsRegistry;
  monitor: SystemMonitor;
  start(): Promise<{ host: string; port: number; url: string }>;
  stop(): Promise<void>;
}

export function createSystemMonitor(options?: { trackEventLoopLag?: boolean; lagIntervalMs?: number }): SystemMonitor;
export function createHealthRegistry(): HealthRegistry;
export function createMetricsRegistry(prefix?: string): MetricsRegistry;
export function createHealthServer(options?: { host?: string; port?: number; registry?: HealthRegistry; metrics?: MetricsRegistry; monitor?: SystemMonitor }): HealthServerHandle;

declare const health: Record<string, unknown>;
export default health;
