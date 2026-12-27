export interface CooldownCheckResult {
  allowed: boolean;
  remainingMs: number;
  expiresAt: number | null;
  bypassed: boolean;
  retryAfterFormatted: string;
}

export class CooldownManager {
  constructor(options?: { defaultDurationMs?: number | string; bypassIds?: string[] });
  addBypass(id: string): this;
  removeBypass(id: string): this;
  check(scope: string, id?: string, options?: { durationMs?: number | string; consume?: boolean; locale?: 'en' | 'de' }): CooldownCheckResult;
  consume(scope: string, id?: string, durationMs?: number | string): CooldownCheckResult;
  remaining(scope: string, id?: string): number;
  reset(scope?: string, id?: string): void;
  prune(): number;
  readonly size: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterMs: number;
  resetAt: number;
}

export class RateLimiter {
  constructor(options?: { limit?: number; windowMs?: number | string });
  consume(key?: string, cost?: number): RateLimitResult;
  check(key?: string): RateLimitResult;
  reset(key?: string): void;
}

export class ConcurrencyLimiter {
  constructor(maxConcurrent?: number);
  run<T>(fn: () => Promise<T> | T): Promise<T>;
  readonly activeCount: number;
  readonly pendingCount: number;
}

export function createCooldownManager(options?: { defaultDurationMs?: number | string; bypassIds?: string[] }): CooldownManager;
export function createRateLimiter(options?: { limit?: number; windowMs?: number | string }): RateLimiter;
export function createSemaphore(maxConcurrent?: number): ConcurrencyLimiter;

declare const cooldown: {
  CooldownManager: typeof CooldownManager;
  RateLimiter: typeof RateLimiter;
  ConcurrencyLimiter: typeof ConcurrencyLimiter;
  createCooldownManager: typeof createCooldownManager;
  createRateLimiter: typeof createRateLimiter;
  createSemaphore: typeof createSemaphore;
};
export default cooldown;
