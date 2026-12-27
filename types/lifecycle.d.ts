import type { Logger } from './logger';

export interface LifecycleOptions {
  timeoutMs?: number;
  signals?: NodeJS.Signals[];
  logger?: Logger;
  exitOnComplete?: boolean;
}

export class LifecycleManager {
  constructor(options?: LifecycleOptions);
  onShutdown(name: string, handler: (reason: string) => void | Promise<void>, options?: { priority?: number }): () => void;
  installSignalHandlers(): this;
  uninstallSignalHandlers(): this;
  shutdown(reason?: string, exitCode?: number): Promise<{ alreadyShuttingDown: boolean; reason?: string; exitCode?: number; results: Array<{ name: string; ok: boolean; durationMs: number; error?: string }> }>;
  isShuttingDown(): boolean;
}

export function createLifecycle(options?: LifecycleOptions): LifecycleManager;
export function watchMemory(options?: { maxHeapMB?: number; intervalMs?: number; onWarning?: (info: { heapUsedBytes: number; heapUsedMB: number; rssMB: number; limitMB: number }) => void }): { stop: () => void };

declare const lifecycle: {
  LifecycleManager: typeof LifecycleManager;
  createLifecycle: typeof createLifecycle;
  watchMemory: typeof watchMemory;
};
export default lifecycle;
