export interface CacheOptions<K = string, V = unknown> {
  maxSize?: number;
  defaultTtlMs?: number | string;
  cleanupIntervalMs?: number | string;
  onEvict?: (key: K, value: V, reason: 'lru' | 'expired') => void;
}

export interface CacheSetOptions {
  ttlMs?: number | string;
  tags?: string[];
  cacheUndefined?: boolean;
}

export interface CacheStats {
  hits: number;
  misses: number;
  sets: number;
  evictions: number;
  expirations: number;
  size: number;
  maxSize: number;
  hitRate: number;
}

export class Cache<K = string, V = unknown> {
  constructor(options?: CacheOptions<K, V>);
  set(key: K, value: V, options?: number | string | CacheSetOptions): this;
  get(key: K): V | undefined;
  peek(key: K): V | undefined;
  has(key: K): boolean;
  ttl(key: K): number;
  touch(key: K, ttlMs?: number | string): boolean;
  getOrSet(key: K, loader: (key: K) => V | Promise<V>, options?: CacheSetOptions): Promise<V>;
  delete(key: K): boolean;
  deleteByPrefix(prefix: string): number;
  deleteByTag(tag: string): number;
  prune(): number;
  clear(): void;
  destroy(): void;
  keys(): K[];
  readonly size: number;
  stats(): CacheStats;
}

export function createCache<K = string, V = unknown>(options?: CacheOptions<K, V>): Cache<K, V>;
export function memoize<T extends (...args: any[]) => any>(fn: T, options?: CacheOptions & CacheSetOptions & { key?: (...args: Parameters<T>) => string }): T & { cache: Cache; clear: () => void };

declare const cache: {
  Cache: typeof Cache;
  createCache: typeof createCache;
  memoize: typeof memoize;
};
export default cache;
