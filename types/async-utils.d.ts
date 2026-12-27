export class TimeoutError extends Error {
  code: 'ETIMEDOUT';
}

export class CircuitOpenError extends Error {
  code: 'ECIRCUITOPEN';
  nextAttemptAt: number;
}

export interface RetryOptions {
  retries?: number;
  minDelayMs?: number;
  maxDelayMs?: number;
  factor?: number;
  jitter?: boolean;
  shouldRetry?: (err: unknown, attempt: number) => boolean;
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void | Promise<void>;
  signal?: AbortSignal;
}

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  resetTimeoutMs?: number;
  halfOpenSuccesses?: number;
  onStateChange?: (change: { from: string; to: string }) => void;
}

export class CircuitBreaker {
  constructor(options?: CircuitBreakerOptions);
  readonly state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  execute<T>(fn: () => Promise<T> | T): Promise<T>;
  reset(): void;
  stats(): { state: string; failures: number; totalCalls: number; totalFailures: number };
}

export class AsyncQueue {
  constructor(options?: { concurrency?: number; paused?: boolean });
  add<T>(taskFn: () => Promise<T> | T, options?: { priority?: number }): Promise<T>;
  pause(): void;
  resume(): void;
  onIdle(): Promise<void>;
  readonly size: number;
  readonly activeCount: number;
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void>;
export function withTimeout<T>(promiseOrFn: Promise<T> | (() => Promise<T> | T), timeoutMs: number, message?: string): Promise<T>;
export function retry<T>(fn: (attempt: number) => Promise<T> | T, options?: RetryOptions): Promise<T>;
export function debounce<T extends (...args: any[]) => any>(fn: T, waitMs: number, options?: { leading?: boolean }): T & { cancel: () => void; flush: () => ReturnType<T> | undefined };
export function throttle<T extends (...args: any[]) => any>(fn: T, intervalMs: number): T & { cancel: () => void };
export function mapConcurrent<T, R>(items: Iterable<T>, concurrency: number, mapper: (item: T, index: number) => Promise<R> | R): Promise<R[]>;
export function batch<T, R>(items: Iterable<T>, batchSize: number, handler: (chunk: T[], batchIndex: number) => Promise<R> | R, options?: { delayBetweenBatchesMs?: number }): Promise<R[]>;
export function createDeferred<T = unknown>(): { promise: Promise<T>; resolve: (value: T | PromiseLike<T>) => void; reject: (reason?: unknown) => void };
export function createAsyncQueue(options?: { concurrency?: number; paused?: boolean }): AsyncQueue;
export function safeTry<T>(fn: () => T): [null, T] | [Error, null];
export function safeTryAsync<T>(fnOrPromise: Promise<T> | (() => Promise<T> | T)): Promise<[null, T] | [Error, null]>;

declare const asyncUtils: Record<string, unknown>;
export default asyncUtils;
